(() => {
  "use strict";

  const config = window.JVR_ACCOUNT_CONFIG || {};
  const API_BASE = String(config.apiBaseUrl || "").trim().replace(/\/+$/, "");
  const SESSION_KEY = "jvr.telegram.session";
  const EXPIRY_KEY = "jvr.telegram.expiry";
  const $ = (id) => document.getElementById(id);
  const statusNode = $("pageStatus");
  const contentNode = $("settingsContent");
  let sessionToken = "";
  let profile = null;
  let language = "en";
  let busy = false;
  let telegramDisableChallenge = "";

  const messages = {
    loading: ["Loading your account…", "Загружаем ваш аккаунт…"],
    loaded: ["Account settings are ready.", "Настройки аккаунта загружены."],
    signedOut: ["You are signed out. Open the homepage and sign in first.", "Вы вышли из аккаунта. Сначала войдите на главной странице."],
    sessionExpired: ["Your session has expired. Sign in again from the homepage.", "Сессия истекла. Войдите снова на главной странице."],
    serviceUnavailable: ["The JVR account service is temporarily unavailable.", "Сервис аккаунтов JVR временно недоступен."],
    invalidCredentials: ["The current password is incorrect.", "Текущий пароль неверный."],
    invalidUsername: ["Username must be 3–24 Latin letters, numbers, + . _ - or @.", "Имя пользователя: 3–24 символа, латиница, цифры и + . _ - @."],
    usernameTaken: ["That username is already in use.", "Это имя пользователя уже занято."],
    passwordWeak: ["Use a new password containing at least 12 characters.", "Новый пароль должен содержать не менее 12 символов."],
    passwordMismatch: ["The new passwords do not match.", "Новые пароли не совпадают."],
    passwordChanged: ["Password updated. Other sessions have been signed out.", "Пароль изменён. Остальные активные сессии завершены."],
    profileSaved: ["Profile updated.", "Профиль обновлён."],
    usernameTaken: ["That username is already in use.", "Это имя пользователя уже занято."],
    usernameUnchanged: ["That is already your current username.", "Это уже ваше текущее имя пользователя."],
    passwordUnchanged: ["Choose a password different from your current one.", "Новый пароль должен отличаться от текущего."],
    avatarSaved: ["Avatar updated.", "Аватар обновлён."],
    avatarInvalid: ["Choose a PNG, JPEG or WebP image up to 512 KB.", "Выберите PNG, JPEG или WebP до 512 КБ."],
    twoFactorSetup: ["Scan or manually enter the secret in your authenticator app, then enter its current 6-digit code.", "Добавьте секрет в приложение-аутентификатор вручную, затем введите текущий 6-значный код."],
    twoFactorEnabled: ["Two-factor authentication is enabled.", "Двухфакторная защита включена."],
    twoFactorDisabled: ["Two-factor authentication is disabled.", "Двухфакторная защита отключена."],
    twoFactorCodeInvalid: ["The verification code is invalid or expired.", "Код подтверждения неверный или устарел."],
    telegramLinkReady: ["Code generated. Open the JVR 2FA bot and enter it there. The code expires in 5 minutes.", "Код создан. Откройте JVR 2FA-бот и введите его там. Срок действия — 5 минут."],
    telegramLinked: ["Telegram is connected and enabled as your second factor.", "Telegram подключён и включён как второй фактор."],
    telegramNotLinked: ["Telegram has not been linked yet. Generate a new code and enter it in the bot.", "Telegram ещё не подключён. Создайте новый код и введите его в боте."],
    telegramCodeSent: ["A confirmation code was sent to your linked Telegram chat.", "Код подтверждения отправлен в привязанный Telegram-чат."],
    telegramAlreadyConnected: ["A Telegram account is already linked to this JVR account.", "К этому аккаунту JVR уже привязан Telegram."],
    telegramBotUnavailable: ["The dedicated JVR 2FA bot is unavailable. Try again later.", "Отдельный JVR 2FA-бот недоступен. Попробуйте позже."],
    telegramCodeDeliveryFailed: ["Telegram could not deliver the code. Open the dedicated JVR bot and try again.", "Telegram не смог доставить код. Откройте отдельный JVR-бот и повторите попытку."],
    tooManyAttempts: ["Too many security requests. Try again later.", "Слишком много запросов безопасности. Попробуйте позже."],
    copySuccess: ["Individual ID copied.", "Индивидуальный ID скопирован."]
  };

  function setStatus(key, state = "info") {
    const text = messages[key] || [key, key];
    statusNode.textContent = text[language === "ru" ? 1 : 0];
    statusNode.dataset.state = state;
  }

  function showResult(en, ru, state = "success") {
    statusNode.textContent = language === "ru" ? ru : en;
    statusNode.dataset.state = state;
  }

  function readStorage(storage, key) {
    try { return storage.getItem(key); } catch (_) { return null; }
  }

  function removeStorage(storage, key) {
    try { storage.removeItem(key); } catch (_) {}
  }

  function clearSession() {
    removeStorage(localStorage, SESSION_KEY);
    removeStorage(localStorage, EXPIRY_KEY);
    removeStorage(sessionStorage, SESSION_KEY);
    removeStorage(sessionStorage, EXPIRY_KEY);
    sessionToken = "";
  }

  function sessionFromStorage() {
    const localToken = readStorage(localStorage, SESSION_KEY);
    if (localToken) {
      return { token: localToken, expiry: Number(readStorage(localStorage, EXPIRY_KEY) || 0) };
    }
    const tabToken = readStorage(sessionStorage, SESSION_KEY);
    if (tabToken) {
      return { token: tabToken, expiry: Number(readStorage(sessionStorage, EXPIRY_KEY) || 0) };
    }
    return null;
  }

  async function api(path, options = {}) {
    if (!API_BASE) throw new Error("api_not_configured");
    const headers = { "Content-Type": "application/json" };
    if (sessionToken) headers.Authorization = "Bearer " + sessionToken;
    const response = await fetch(API_BASE + path, {
      method: options.method || "GET",
      headers,
      body: options.body,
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

  function updateImage(imageData) {
    if (imageData) {
      $("profileAvatar").src = imageData;
      $("profileAvatar").hidden = false;
      $("avatarPlaceholder").hidden = true;
    } else {
      $("profileAvatar").removeAttribute("src");
      $("profileAvatar").hidden = true;
      $("avatarPlaceholder").hidden = false;
    }
  }

  function renderProfile(user) {
    profile = user;
    $("profileUsername").textContent = "@" + user.username;
    $("individualId").textContent = user.individualId || "—";
    $("newUsername").value = user.username || "";
    updateImage(user.avatarData || "");
    $("profileTwoFactor").textContent = user.twoFactorEnabled ? "2FA ON" : "2FA OFF";
    $("profileTwoFactor").dataset.state = user.twoFactorEnabled ? "on" : "off";
    $("twoFactorBadge").textContent = user.twoFactorEnabled ? "ENABLED" : "OFF";
    $("twoFactorBadge").dataset.state = user.twoFactorEnabled ? "on" : "off";
    $("profilePassword").textContent = user.passwordConfigured ? "PASSWORD SET" : "PASSWORD MISSING";
    $("profilePassword").dataset.state = user.passwordConfigured ? "on" : "off";
    const factorEnabled = Boolean(user.twoFactorEnabled);
    const factorProvider = String(user.twoFactorProvider || "").toUpperCase();
    const isTelegram = factorEnabled && factorProvider === "TELEGRAM";
    const isTotp = factorEnabled && factorProvider === "TOTP";
    $("profileTwoFactor").textContent = factorEnabled ? "2FA " + factorProvider : "2FA OFF";
    $("twoFactorBadge").textContent = factorEnabled ? factorProvider : "OFF";
    $("twoFactorOff").hidden = factorEnabled;
    $("telegramTwoFactorOff").hidden = factorEnabled;
    $("twoFactorOn").hidden = !isTotp;
    $("telegramTwoFactorOn").hidden = !isTelegram;
    $("twoFactorSetup").hidden = true;
    $("telegramLinkedAccount").hidden = !isTelegram || !user.telegramUsername;
    $("telegramLinkedAccount").textContent = user.telegramUsername
      ? (language === "ru" ? "Подключённый аккаунт: @" : "Linked account: @") + String(user.telegramUsername).replace(/^@/, "")
      : "";
    if (factorEnabled) {
      $("totpSecret").textContent = "";
      $("openAuthenticator").removeAttribute("href");
      $("telegramLinkResult").hidden = true;
      $("telegramLinkCode").textContent = "••••••••";
      $("telegramBotLink").removeAttribute("href");
    }
    contentNode.hidden = false;
  }

  function setBusy(value, formId) {
    busy = value;
    const form = formId ? $(formId) : null;
    if (form) form.querySelectorAll("button").forEach(button => { button.disabled = value; });
    $("signOut").disabled = value;
    $("copyIndividualId").disabled = value;
  }

  function mapError(error) {
    switch (error.message) {
      case "invalid_credentials": return "invalidCredentials";
      case "username_already_exists": return "usernameTaken";
      case "username_unchanged": return "usernameUnchanged";
      case "password_unchanged": return "passwordUnchanged";
      case "invalid_username": return "invalidUsername";
      case "weak_password": return "passwordWeak";
      case "invalid_username": return "invalidUsername";
      case "username_already_exists": return "usernameTaken";
      case "weak_password": return "passwordWeak";
      case "invalid_two_factor_code": return "twoFactorCodeInvalid";
      case "two_factor_already_enabled": return "twoFactorEnabled";
      case "telegram_already_connected": return "telegramAlreadyConnected";
      case "telegram_bot_unavailable": return "telegramBotUnavailable";
      case "telegram_code_delivery_failed": return "telegramCodeDeliveryFailed";
      case "too_many_attempts": return "tooManyAttempts";
      case "account_blocked": return "sessionExpired";
      default: return "serviceUnavailable";
    }
  }

  async function loadProfile() {
    setStatus("loading");
    const saved = sessionFromStorage();
    if (!saved) {
      setStatus("signedOut", "error");
      return;
    }
    if (saved.expiry && saved.expiry <= Math.floor(Date.now() / 1000)) {
      clearSession();
      setStatus("sessionExpired", "error");
      return;
    }
    sessionToken = saved.token;
    try {
      const payload = await api("/auth/me");
      renderProfile(payload.user);
      setStatus("loaded", "success");
    } catch (error) {
      if (error.status === 401 || error.status === 403) {
        clearSession();
        setStatus("sessionExpired", "error");
      } else {
        setStatus("serviceUnavailable", "error");
      }
    }
  }

  function applyLanguage(next) {
    language = next === "ru" ? "ru" : "en";
    document.documentElement.lang = language;
    document.querySelectorAll("[data-en][data-ru]").forEach(node => {
      const text = node.getAttribute("data-" + language);
      if (text !== null) node.textContent = text;
    });
    $("languageToggle").textContent = language === "en" ? "EN / RU" : "RU / EN";
    try { localStorage.setItem("jvr-index-lang", language); } catch (_) {}
  }

  async function submitUsername(event) {
    event.preventDefault();
    if (busy) return;
    const username = $("newUsername").value.trim();
    const currentPassword = $("usernameCurrentPassword").value;
    if (!/^[A-Za-z0-9+._@-]{3,24}$/.test(username)) {
      setStatus("invalidUsername", "error");
      return;
    }
    setBusy(true, "usernameForm");
    try {
      const data = await api("/auth/profile", {
        method: "PATCH",
        body: JSON.stringify({ username, currentPassword })
      });
      renderProfile(data.user);
      $("usernameCurrentPassword").value = "";
      setStatus("profileSaved", "success");
    } catch (error) {
      const key = mapError(error);
      setStatus(key, "error");
    } finally {
      $("usernameCurrentPassword").value = "";
      setBusy(false, "usernameForm");
    }
  }

  async function submitPassword(event) {
    event.preventDefault();
    if (busy) return;
    const currentPassword = $("passwordCurrent").value;
    const newPassword = $("passwordNew").value;
    const confirmPassword = $("passwordConfirm").value;
    if (newPassword.length < 12 || new TextEncoder().encode(newPassword).length > 128) {
      setStatus("passwordWeak", "error");
      return;
    }
    if (newPassword !== confirmPassword) {
      setStatus("passwordMismatch", "error");
      return;
    }
    setBusy(true, "passwordForm");
    try {
      await api("/auth/password", {
        method: "POST",
        body: JSON.stringify({ currentPassword, newPassword })
      });
      $("passwordForm").reset();
      await loadProfile();
      setStatus("passwordChanged", "success");
    } catch (error) {
      setStatus(mapError(error), "error");
    } finally {
      $("passwordCurrent").value = "";
      $("passwordNew").value = "";
      $("passwordConfirm").value = "";
      setBusy(false, "passwordForm");
    }
  }

  function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("avatar_read_failed"));
      reader.onload = () => resolve(String(reader.result || ""));
      reader.readAsDataURL(file);
    });
  }

  async function submitAvatar(event) {
    event.preventDefault();
    if (busy) return;
    const file = $("avatarFile").files?.[0];
    if (!file) {
      setStatus("avatarInvalid", "error");
      return;
    }
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 512 * 1024) {
      setStatus("avatarInvalid", "error");
      return;
    }
    setBusy(true, "avatarForm");
    try {
      const imageData = await readFileAsDataUrl(file);
      const data = await api("/auth/avatar", {
        method: "POST",
        body: JSON.stringify({ imageData })
      });
      renderProfile(data.user);
      $("avatarForm").reset();
      setStatus("avatarSaved", "success");
    } catch (error) {
      setStatus(error.message === "invalid_avatar" ? "avatarInvalid" : mapError(error), "error");
    } finally {
      setBusy(false, "avatarForm");
    }
  }

  async function startTwoFactorSetup() {
    if (busy) return;
    const currentPassword = $("twoFactorSetupPassword").value;
    if (!currentPassword) {
      setStatus("invalidCredentials", "error");
      $("twoFactorSetupPassword").focus();
      return;
    }
    setBusy(true);
    try {
      const data = await api("/auth/2fa/setup", {
        method: "POST",
        body: JSON.stringify({ currentPassword })
      });
      $("totpSecret").textContent = data.secret;
      $("openAuthenticator").href = data.otpauthUrl;
      $("twoFactorSetup").hidden = false;
      $("twoFactorOff").hidden = true;
      $("twoFactorSetupPassword").value = "";
      setStatus("twoFactorSetup", "info");
      $("enableTwoFactorCode").focus();
    } catch (error) {
      setStatus(mapError(error), "error");
    } finally {
      $("twoFactorSetupPassword").value = "";
      setBusy(false);
    }
  }

  async function enableTwoFactor(event) {
    event.preventDefault();
    if (busy) return;
    const code = $("enableTwoFactorCode").value.trim();
    if (!/^[0-9]{6}$/.test(code)) {
      setStatus("twoFactorCodeInvalid", "error");
      return;
    }
    setBusy(true, "enableTwoFactorForm");
    try {
      await api("/auth/2fa/enable", {
        method: "POST",
        body: JSON.stringify({ code })
      });
      $("enableTwoFactorForm").reset();
      await loadProfile();
      setStatus("twoFactorEnabled", "success");
    } catch (error) {
      setStatus(mapError(error), "error");
    } finally {
      $("enableTwoFactorCode").value = "";
      setBusy(false, "enableTwoFactorForm");
    }
  }

  async function startTelegramLink() {
    if (busy) return;
    const currentPassword = $("telegramLinkPassword").value;
    if (!currentPassword) {
      setStatus("invalidCredentials", "error");
      $("telegramLinkPassword").focus();
      return;
    }
    setBusy(true, "telegramTwoFactorOff");
    try {
      const data = await api("/auth/telegram/link", {
        method: "POST",
        body: JSON.stringify({ currentPassword })
      });
      $("telegramLinkCode").textContent = data.code || "";
      $("telegramBotLink").href = data.botUrl || "#";
      $("telegramLinkResult").hidden = false;
      setStatus("telegramLinkReady", "success");
    } catch (error) {
      setStatus(mapError(error), "error");
    } finally {
      $("telegramLinkPassword").value = "";
      setBusy(false, "telegramTwoFactorOff");
    }
  }

  async function refreshTelegramLinkStatus() {
    await loadProfile();
    if (profile?.twoFactorEnabled && String(profile.twoFactorProvider || "").toUpperCase() === "TELEGRAM") {
      setStatus("telegramLinked", "success");
    } else {
      setStatus("telegramNotLinked", "info");
    }
  }

  async function requestTelegramDisableCode() {
    if (busy) return;
    const currentPassword = $("telegramDisablePassword").value;
    if (!currentPassword) {
      setStatus("invalidCredentials", "error");
      $("telegramDisablePassword").focus();
      return;
    }
    setBusy(true, "telegramDisableForm");
    try {
      const data = await api("/auth/telegram/disable/request", {
        method: "POST",
        body: JSON.stringify({ currentPassword })
      });
      telegramDisableChallenge = data.challengeToken || "";
      if (!telegramDisableChallenge) throw new Error("telegram_code_delivery_failed");
      $("telegramDisableConfirm").hidden = false;
      $("telegramDisableCode").focus();
      setStatus("telegramCodeSent", "info");
    } catch (error) {
      setStatus(mapError(error), "error");
    } finally {
      setBusy(false, "telegramDisableForm");
    }
  }

  async function disableTelegramTwoFactor(event) {
    event.preventDefault();
    if (busy || !telegramDisableChallenge) return;
    const currentPassword = $("telegramDisablePassword").value;
    const code = $("telegramDisableCode").value.trim();
    if (!/^[0-9]{8}$/.test(code) || !currentPassword) {
      setStatus("twoFactorCodeInvalid", "error");
      return;
    }
    setBusy(true, "telegramDisableForm");
    try {
      await api("/auth/2fa/disable", {
        method: "POST",
        body: JSON.stringify({ currentPassword, code, challengeToken: telegramDisableChallenge })
      });
      telegramDisableChallenge = "";
      $("telegramDisableForm").reset();
      $("telegramDisableConfirm").hidden = true;
      await loadProfile();
      setStatus("twoFactorDisabled", "success");
    } catch (error) {
      setStatus(mapError(error), "error");
    } finally {
      $("telegramDisablePassword").value = "";
      $("telegramDisableCode").value = "";
      setBusy(false, "telegramDisableForm");
    }
  }

  async function disableTwoFactor(event) {
    event.preventDefault();
    if (busy) return;
    const currentPassword = $("disableTwoFactorPassword").value;
    const code = $("disableTwoFactorCode").value.trim();
    if (!/^[0-9]{6}$/.test(code)) {
      setStatus("twoFactorCodeInvalid", "error");
      return;
    }
    setBusy(true, "disableTwoFactorForm");
    try {
      await api("/auth/2fa/disable", {
        method: "POST",
        body: JSON.stringify({ currentPassword, code })
      });
      $("disableTwoFactorForm").reset();
      await loadProfile();
      setStatus("twoFactorDisabled", "success");
    } catch (error) {
      setStatus(mapError(error), "error");
    } finally {
      $("disableTwoFactorPassword").value = "";
      $("disableTwoFactorCode").value = "";
      setBusy(false, "disableTwoFactorForm");
    }
  }

  async function signOut() {
    if (busy) return;
    setBusy(true);
    try {
      await api("/auth/logout", { method: "POST", body: "{}" });
    } catch (_) {
      // Local session is cleared even if the API is unreachable; it then expires server-side.
    }
    clearSession();
    window.location.assign("./#top");
  }

  async function copyIndividualId() {
    if (!profile?.individualId) return;
    try {
      await navigator.clipboard.writeText(profile.individualId);
      setStatus("copySuccess", "success");
    } catch (_) {
      const range = document.createRange();
      const node = $("individualId");
      range.selectNodeContents(node);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      setStatus("copySuccess", "success");
    }
  }

  async function copyTotpSecret() {
    const secret = $("totpSecret").textContent.trim();
    if (!secret || secret.includes("••")) return;
    try {
      await navigator.clipboard.writeText(secret);
      showResult("Authenticator secret copied. Keep it private.", "Секрет аутентификатора скопирован. Не передавайте его другим.", "success");
    } catch (_) {
      const range = document.createRange();
      range.selectNodeContents($("totpSecret"));
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      showResult("Select and copy the highlighted secret.", "Выделите и скопируйте выделенный секрет.", "info");
    }
  }

  $("usernameForm").addEventListener("submit", submitUsername);
  $("passwordForm").addEventListener("submit", submitPassword);
  $("avatarForm").addEventListener("submit", submitAvatar);
  $("startTwoFactor").addEventListener("click", startTwoFactorSetup);
  $("enableTwoFactorForm").addEventListener("submit", enableTwoFactor);
  $("disableTwoFactorForm").addEventListener("submit", disableTwoFactor);
  $("startTelegramLink").addEventListener("click", startTelegramLink);
  $("refreshTelegramLink").addEventListener("click", refreshTelegramLinkStatus);
  $("sendTelegramDisableCode").addEventListener("click", requestTelegramDisableCode);
  $("telegramDisableForm").addEventListener("submit", disableTelegramTwoFactor);
  $("cancelTwoFactorSetup").addEventListener("click", () => {
    $("twoFactorSetup").hidden = true;
    $("twoFactorOff").hidden = false;
    $("telegramTwoFactorOff").hidden = false;
    $("totpSecret").textContent = "";
    $("openAuthenticator").removeAttribute("href");
    $("enableTwoFactorForm").reset();
    setStatus("loaded", "info");
  });
  $("copyIndividualId").addEventListener("click", copyIndividualId);
  $("copyTotpSecret").addEventListener("click", copyTotpSecret);
  $("signOut").addEventListener("click", signOut);
  $("languageToggle").addEventListener("click", () => applyLanguage(language === "en" ? "ru" : "en"));

  let savedLanguage = "en";
  try { savedLanguage = localStorage.getItem("jvr-index-lang") || "en"; } catch (_) {}
  applyLanguage(savedLanguage);
  loadProfile();
})();
