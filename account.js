(function () {
  "use strict";

  const config = window.JVR_ACCOUNT_CONFIG || {};
  const API_BASE = String(config.apiBaseUrl || "").trim().replace(/\/+$/, "");
  const STORAGE_KEY = "jvr.telegram.session";
  const EXPIRY_KEY = "jvr.telegram.expiry";
  const modal = document.getElementById("accountModal");
  const openButton = document.getElementById("accountOpen");
  const accountAvatar = document.getElementById("accountAvatar");
  const accountIcon = document.getElementById("accountIcon");
  const profileMenuWrap = document.getElementById("accountMenuWrap");
  const profileMenu = document.getElementById("profileMenu");
  const profileMenuAvatar = document.getElementById("profileMenuAvatar");
  const profileMenuUsername = document.getElementById("profileMenuUsername");
  const profileMenuRole = document.getElementById("profileMenuRole");
  const workspaceEntryLink = document.getElementById("workspaceEntryLink");
  const accountRole = document.getElementById("accountRole");
  const accountWorkspaceEntryLink = document.getElementById("accountWorkspaceEntryLink");
  const profileSignOut = document.getElementById("profileSignOut");
  const twoFactorLoginPanel = document.getElementById("loginTwoFactorPanel");
  const twoFactorCode = document.getElementById("loginTwoFactorCode");
  const twoFactorBack = document.getElementById("twoFactorBack");
  const closeButton = document.getElementById("accountClose");
  const feedback = document.getElementById("accountFeedback");
  const loginPanel = document.getElementById("loginPanel");
  const registerPanel = document.getElementById("registerPanel");
  const authFlow = document.getElementById("accountAuthFlow");
  const signedInPanel = document.getElementById("accountSignedIn");
  const rememberMe = document.getElementById("rememberMe");
  const usernameNode = document.getElementById("accountUsername");
  const expiryNode = document.getElementById("accountSessionExpiry");
  const logoutButton = document.getElementById("logoutButton");
  const tabs = Array.from(document.querySelectorAll("[data-auth-tab]"));
  let previousFocus = null;
  let currentSession = null;
  let pendingTwoFactorChallenge = "";
  let pendingTwoFactorMethod = "TOTP";
  let busy = false;

  function language() {
    return document.documentElement.lang === "ru" ? "ru" : "en";
  }

  const copy = {
    apiMissing: ["Account service is not connected yet. The Telegram bot API URL must be configured.", "Сервис аккаунтов ещё не подключён. Нужно указать URL API Telegram-бота."],
    serviceUnavailable: ["The JVR account service is temporarily unavailable. Try again later.", "Сервис аккаунтов JVR временно недоступен. Попробуйте позже."],
    sessionExpired: ["Your session has expired. Please sign in again.", "Срок действия сессии истёк. Войдите снова."],
    registrationConflict: ["That username is already in use. Choose another one.", "Это имя пользователя уже занято. Выберите другое."],
    invalidCredentials: ["Username or password is incorrect.", "Неверное имя пользователя или пароль."],
    weakPassword: ["Use a password containing at least 12 characters.", "Используйте пароль длиной не менее 12 символов."],
    invalidUsername: ["Username must be 3–24 characters and use Latin letters, numbers, + . _ - or @.", "Имя пользователя должно содержать 3–24 символа: латинские буквы, цифры, + . _ - или @."],
    accountBlocked: ["This account is unavailable. Contact the JVR administrator.", "Этот аккаунт недоступен. Обратитесь к администратору JVR."],
    signedOut: ["You are signed out.", "Вы вышли из аккаунта."],
    signedIn: ["You are signed in.", "Вы вошли в аккаунт."],
    connecting: ["Connecting to the JVR account service…", "Подключаемся к сервису аккаунтов JVR…"],
    loading: ["Checking your saved session…", "Проверяем сохранённую сессию…"],
    signOutButton: ["SIGN OUT →", "ВЫЙТИ →"],
    until: ["Session expires", "Сессия истекает"],
    passwordMismatch: ["The passwords do not match.", "Пароли не совпадают."],
    tooManyAttempts: ["Too many attempts. Try again later.", "Слишком много попыток. Попробуйте позже."],
    invalidTwoFactorCode: ["The verification code is invalid or expired.", "Код подтверждения неверный или устаревший."],
    enterTwoFactorCode: ["Enter the current 6-digit code from your authenticator app.", "Введите текущий 6-значный код из приложения-аутентификатора."],
    enterTelegramCode: ["A one-time sign-in code was sent to your linked Telegram chat. Enter the 8-digit code below.", "Одноразовый код для входа отправлен в привязанный Telegram-чат. Введите код из 8 цифр."],
    twoFactorNotConfigured: ["Two-factor authentication needs to be reconnected. Contact support.", "Двухфакторную защиту нужно подключить заново. Обратитесь в поддержку."],
    currentPasswordRequired: ["Enter your current password to confirm this change.", "Введите текущий пароль для подтверждения изменения."],
    passwordUnchanged: ["Choose a password different from your current one.", "Новый пароль должен отличаться от текущего."],
    passwordChanged: ["Password updated. Other sessions were signed out.", "Пароль изменён. Остальные активные сессии завершены."],
    profileSaved: ["Profile updated.", "Профиль обновлён."],
    avatarSaved: ["Avatar updated.", "Аватар обновлён."]
  };

  function message(key, state) {
    const value = copy[key] || [key, key];
    feedback.textContent = value[language() === "ru" ? 1 : 0];
    feedback.dataset.state = state || "info";
  }

  function showMessage(en, ru, state) {
    feedback.textContent = language() === "ru" ? ru : en;
    feedback.dataset.state = state || "info";
  }

  function setBusy(value) {
    busy = value;
    document.querySelectorAll("#loginPanel button, #loginTwoFactorPanel button, #registerPanel button, #logoutButton").forEach((button) => {
      button.disabled = value;
    });
    logoutButton.textContent = value ? "…" : copy.signOutButton[language() === "ru" ? 1 : 0];
  }

  function safeGet(storage, key) {
    try { return storage.getItem(key); } catch (_) { return null; }
  }

  function safeSet(storage, key, value) {
    try { storage.setItem(key, value); return true; } catch (_) { return false; }
  }

  function safeRemove(storage, key) {
    try { storage.removeItem(key); } catch (_) {}
  }

  function clearSavedSession() {
    safeRemove(localStorage, STORAGE_KEY);
    safeRemove(localStorage, EXPIRY_KEY);
    safeRemove(sessionStorage, STORAGE_KEY);
    safeRemove(sessionStorage, EXPIRY_KEY);
    currentSession = null;
  }

  function readSavedSession() {
    const localToken = safeGet(localStorage, STORAGE_KEY);
    if (localToken) return { token: localToken, rememberMe: true, expiresAt: Number(safeGet(localStorage, EXPIRY_KEY) || 0) };
    const tabToken = safeGet(sessionStorage, STORAGE_KEY);
    if (tabToken) return { token: tabToken, rememberMe: false, expiresAt: Number(safeGet(sessionStorage, EXPIRY_KEY) || 0) };
    return null;
  }

  function saveSession(data) {
    clearSavedSession();
    const storage = data.rememberMe ? localStorage : sessionStorage;
    let persisted = safeSet(storage, STORAGE_KEY, data.sessionToken) &&
      safeSet(storage, EXPIRY_KEY, String(data.expiresAt));
    let remembered = Boolean(data.rememberMe);
    if (!persisted && remembered) {
      remembered = false;
      persisted = safeSet(sessionStorage, STORAGE_KEY, data.sessionToken) &&
        safeSet(sessionStorage, EXPIRY_KEY, String(data.expiresAt));
    }
    if (!persisted) throw new Error("browser_storage_unavailable");
    currentSession = { ...data, rememberMe: remembered };
  }

  async function api(path, options, token) {
    if (!API_BASE) throw new Error("api_not_configured");
    const headers = { "Content-Type": "application/json" };
    if (token) headers.Authorization = "Bearer " + token;
    const response = await fetch(API_BASE + path, {
      method: (options && options.method) || "GET",
      headers,
      body: options && options.body,
      mode: "cors",
      cache: "no-store"
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(data.error || "request_failed");
      error.status = response.status;
      throw error;
    }
    return data;
  }

  function hideProfileMenu() {
    profileMenu.classList.remove("open");
    profileMenu.setAttribute("aria-hidden", "true");
    openButton.setAttribute("aria-expanded", "false");
  }

  function showProfileMenu() {
    profileMenu.classList.add("open");
    profileMenu.setAttribute("aria-hidden", "false");
    openButton.setAttribute("aria-expanded", "true");
  }

  function toggleProfileMenu() {
    if (profileMenu.classList.contains("open")) hideProfileMenu();
    else showProfileMenu();
  }

  function handleAccountButtonClick() {
    if (currentSession?.user) {
      toggleProfileMenu();
      return;
    }
    openModal();
  }

  function updateRolePresentation(user) {
    const allowedRoles = new Set(["user", "moderator", "admin"]);
    const suppliedRole = String(user && user.role || "user").trim().toLowerCase();
    const role = allowedRoles.has(suppliedRole) ? suppliedRole : "user";
    const privileged = Boolean(user) && (role === "moderator" || role === "admin");

    [profileMenuRole, accountRole].forEach((node) => {
      if (!node) return;
      node.textContent = role.toUpperCase();
      node.dataset.role = role;
      node.hidden = !user;
    });

    if (workspaceEntryLink) workspaceEntryLink.hidden = !privileged;
    if (accountWorkspaceEntryLink) accountWorkspaceEntryLink.hidden = !privileged;
  }

  function updateAccountButton(user) {
    const label = openButton.querySelector("span");
    updateRolePresentation(user);
    if (user) {
      label.textContent = "@" + user.username;
      openButton.setAttribute("aria-label", "JVR account: " + user.username);
      profileMenuUsername.textContent = "@" + user.username;
      const avatarData = user.avatarData || "";
      if (avatarData) {
        accountAvatar.src = avatarData;
        accountAvatar.hidden = false;
        accountIcon.hidden = true;
        profileMenuAvatar.src = avatarData;
        profileMenuAvatar.hidden = false;
      } else {
        accountAvatar.hidden = true;
        accountAvatar.removeAttribute("src");
        accountIcon.hidden = false;
        profileMenuAvatar.hidden = true;
        profileMenuAvatar.removeAttribute("src");
      }
    } else {
      hideProfileMenu();
      label.textContent = language() === "ru" ? "АККАУНТ" : "ACCOUNT";
      openButton.setAttribute("aria-label", language() === "ru" ? "Открыть аккаунт JVR" : "Open JVR account");
      profileMenuUsername.textContent = "JVR_USER";
      accountAvatar.hidden = true;
      accountAvatar.removeAttribute("src");
      accountIcon.hidden = false;
      profileMenuAvatar.hidden = true;
      profileMenuAvatar.removeAttribute("src");
    }
  }

  function formatExpiry(timestamp) {
    if (!timestamp) return "";
    return new Date(timestamp * 1000).toLocaleString(language() === "ru" ? "ru-RU" : "en-GB", {
      dateStyle: "medium", timeStyle: "short"
    });
  }

  function renderSession(user, expiresAt) {
    authFlow.hidden = true;
    signedInPanel.hidden = false;
    usernameNode.textContent = "@" + user.username;
    expiryNode.textContent = copy.until[language() === "ru" ? 1 : 0] + ": " + formatExpiry(expiresAt);
    updateAccountButton(user);
  }

  function renderSignedOut() {
    authFlow.hidden = false;
    signedInPanel.hidden = true;
    updateAccountButton(null);
  }

  function setTab(name) {
    const login = name === "login";
    pendingTwoFactorChallenge = "";
    pendingTwoFactorMethod = "TOTP";
    twoFactorLoginPanel.hidden = true;
    loginPanel.hidden = !login;
    registerPanel.hidden = login;
    tabs.forEach((tab) => tab.setAttribute("aria-selected", String(tab.dataset.authTab === name)));
    message("connecting", "info");
  }

  function openModal() {
    previousFocus = document.activeElement;
    modal.hidden = false;
    modal.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    const focusTarget = currentSession ? logoutButton : loginPanel.querySelector("input");
    window.setTimeout(() => focusTarget?.focus(), 0);
  }

  function closeModal() {
    modal.hidden = true;
    modal.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
    if (previousFocus && typeof previousFocus.focus === "function") previousFocus.focus();
  }

  function showRequestError(error, fallbackKey) {
    const map = {
      api_not_configured: "apiMissing",
      username_already_exists: "registrationConflict",
      invalid_credentials: "invalidCredentials",
      invalid_username: "invalidUsername",
      weak_password: "weakPassword",
      account_blocked: "accountBlocked",
      too_many_attempts: "tooManyAttempts",
      invalid_two_factor_code: "invalidTwoFactorCode",
      username_already_exists: "usernameTaken",
      login_challenge_expired: "invalidTwoFactorCode",
      two_factor_not_configured: "twoFactorNotConfigured",
      current_password_required: "currentPasswordRequired",
      password_unchanged: "passwordUnchanged"
    };
    const key = map[error.message] || fallbackKey || "serviceUnavailable";
    message(key, "error");
  }

  function completeAuthentication(payload) {
    if (!payload.sessionToken || !payload.user || !payload.expiresAt) {
      throw new Error("invalid_session_response");
    }
    saveSession(payload);
    loginPanel.reset();
    registerPanel.reset();
    twoFactorLoginPanel.reset();
    pendingTwoFactorChallenge = "";
    pendingTwoFactorMethod = "TOTP";
    renderSession(payload.user, payload.expiresAt);
    hideProfileMenu();
    message("signedIn", "success");
    closeModal();
    window.location.assign("./#top");
  }

  async function submitAuth(mode) {
    if (busy) return;
    const login = mode === "login";
    const username = document.getElementById(login ? "loginUsername" : "registerUsername").value.trim();
    const password = document.getElementById(login ? "loginPassword" : "registerPassword").value;
    if (!login) {
      const confirm = document.getElementById("registerPasswordConfirm").value;
      if (password !== confirm) {
        message("passwordMismatch", "error");
        return;
      }
    }
    const usernamePattern = /^[A-Za-z0-9+._@-]{3,24}$/;
    if (!usernamePattern.test(username)) {
      message("invalidUsername", "error");
      return;
    }
    if (password.length < 12 || new TextEncoder().encode(password).length > 128) {
      message("weakPassword", "error");
      return;
    }
    setBusy(true);
    try {
      const payload = await api(login ? "/auth/login" : "/auth/register", {
        method: "POST",
        body: JSON.stringify({ username, password, rememberMe: rememberMe.checked })
      });
      if (payload.requiresTwoFactor) {
        pendingTwoFactorChallenge = payload.challengeToken;
        pendingTwoFactorMethod = String(payload.method || "TOTP").toUpperCase();
        document.getElementById("loginPassword").value = "";
        loginPanel.hidden = true;
        twoFactorLoginPanel.hidden = false;
        const telegramLogin = pendingTwoFactorMethod === "TELEGRAM";
        const codeLabel = document.getElementById("loginTwoFactorLabel");
        const codeHint = document.getElementById("loginTwoFactorHint");
        if (codeLabel) {
          codeLabel.dataset.en = telegramLogin ? "TELEGRAM CODE" : "AUTHENTICATOR CODE";
          codeLabel.dataset.ru = telegramLogin ? "КОД ИЗ TELEGRAM" : "КОД АУТЕНТИФИКАТОРА";
          codeLabel.textContent = codeLabel.dataset[language()];
        }
        if (codeHint) {
          const value = copy[telegramLogin ? "enterTelegramCode" : "enterTwoFactorCode"];
          codeHint.dataset.en = value[0];
          codeHint.dataset.ru = value[1];
          codeHint.textContent = value[language() === "ru" ? 1 : 0];
        }
        twoFactorCode.inputMode = "numeric";
        twoFactorCode.pattern = telegramLogin ? "[0-9]{8}" : "[0-9]{6}";
        twoFactorCode.minLength = telegramLogin ? 8 : 6;
        twoFactorCode.maxLength = telegramLogin ? 8 : 6;
        twoFactorCode.value = "";
        message(telegramLogin ? "enterTelegramCode" : "enterTwoFactorCode", "info");
        twoFactorCode.focus();
        return;
      }
      completeAuthentication(payload);
    } catch (error) {
      showRequestError(error, "serviceUnavailable");
    } finally {
      setBusy(false);
    }
  }

  async function submitTwoFactorLogin(event) {
    event.preventDefault();
    if (busy || !pendingTwoFactorChallenge) return;
    const code = twoFactorCode.value.trim();
    const expectedLength = pendingTwoFactorMethod === "TELEGRAM" ? 8 : 6;
    const codePattern = expectedLength === 8 ? /^[0-9]{8}$/ : /^[0-9]{6}$/;
    if (!codePattern.test(code)) {
      message("invalidTwoFactorCode", "error");
      return;
    }
    setBusy(true);
    try {
      const payload = await api("/auth/login/2fa", {
        method: "POST",
        body: JSON.stringify({ challengeToken: pendingTwoFactorChallenge, code })
      });
      completeAuthentication(payload);
    } catch (error) {
      showRequestError(error, "serviceUnavailable");
    } finally {
      setBusy(false);
    }
  }

  async function restoreSession() {
    const saved = readSavedSession();
    if (!saved) {
      renderSignedOut();
      if (!API_BASE) message("apiMissing", "info");
      else message("connecting", "info");
      return;
    }
    if (saved.expiresAt && saved.expiresAt <= Math.floor(Date.now() / 1000)) {
      clearSavedSession();
      renderSignedOut();
      message("sessionExpired", "info");
      return;
    }
    message("loading", "info");
    try {
      const payload = await api("/auth/me", null, saved.token);
      currentSession = {
        sessionToken: saved.token,
        rememberMe: saved.rememberMe,
        expiresAt: payload.session?.expiresAt || saved.expiresAt,
        user: payload.user
      };
      renderSession(payload.user, currentSession.expiresAt);
      message("signedIn", "success");
    } catch (error) {
      if (error.status === 401 || error.status === 403) {
        clearSavedSession();
        renderSignedOut();
        message(error.message === "account_blocked" ? "accountBlocked" : "sessionExpired", "info");
      } else {
        renderSignedOut();
        showRequestError(error, "serviceUnavailable");
      }
    }
  }

  async function signOut() {
    if (busy) return;
    setBusy(true);
    const saved = readSavedSession();
    let failed = false;
    try {
      if (saved?.token) await api("/auth/logout", { method: "POST", body: "{}" }, saved.token);
    } catch (_) {
      failed = true;
    }
    clearSavedSession();
    renderSignedOut();
    setBusy(false);
    message(failed ? "serviceUnavailable" : "signedOut", failed ? "error" : "success");
  }

  openButton.addEventListener("click", handleAccountButtonClick);
  profileSignOut.addEventListener("click", () => {
    hideProfileMenu();
    signOut();
  });
  document.addEventListener("click", (event) => {
    if (!profileMenuWrap.contains(event.target)) hideProfileMenu();
  });
  twoFactorLoginPanel.addEventListener("submit", submitTwoFactorLogin);
  twoFactorBack.addEventListener("click", () => {
    pendingTwoFactorChallenge = "";
    pendingTwoFactorMethod = "TOTP";
    twoFactorLoginPanel.hidden = true;
    loginPanel.hidden = false;
    twoFactorLoginPanel.reset();
    message("connecting", "info");
  });
  closeButton.addEventListener("click", closeModal);
  modal.querySelector("[data-account-close]").addEventListener("click", closeModal);
  tabs.forEach((tab) => tab.addEventListener("click", () => setTab(tab.dataset.authTab)));
  loginPanel.addEventListener("submit", (event) => {
    event.preventDefault();
    submitAuth("login");
  });
  registerPanel.addEventListener("submit", (event) => {
    event.preventDefault();
    submitAuth("register");
  });
  logoutButton.addEventListener("click", signOut);

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      hideProfileMenu();
      if (!modal.hidden) closeModal();
      return;
    }
    if (modal.hidden) return;
    if (event.key === "Tab") {
      const focusable = Array.from(modal.querySelectorAll("button:not([disabled]),input:not([disabled]),[href]"))
        .filter((element) => !element.closest("[hidden]"));
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  });

  window.addEventListener("jvr:language-change", () => {
    if (currentSession?.user) renderSession(currentSession.user, currentSession.expiresAt);
    else {
      logoutButton.textContent = copy.signOutButton[language() === "ru" ? 1 : 0];
      updateAccountButton(null);
    }
  });

  restoreSession();
})();