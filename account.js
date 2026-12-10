(function () {
  "use strict";

  const config = window.JVR_AUTH_CONFIG || {};
  const API_BASE = String(config.apiBaseUrl || "").replace(/\/+$/, "");
  const AUDIENCE = config.auth0Audience || "";
  const STORAGE_KEY = "jvr.auth.session";
  const EXPIRY_KEY = "jvr.auth.expiry";
  const PENDING_REMEMBER_KEY = "jvr.auth.pendingRemember";
  const modal = document.getElementById("accountModal");
  const openButton = document.getElementById("accountOpen");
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
  let auth0ClientPromise = null;
  let currentSession = null;
  let busy = false;

  function language() {
    return document.documentElement.lang === "ru" ? "ru" : "en";
  }

  function showMessage(en, ru, state) {
    feedback.textContent = language() === "ru" ? ru : en;
    feedback.dataset.state = state || "info";
  }

  function strings(key) {
    const dictionary = {
      accountConfigMissing: [
        "Account sign-in is not configured yet. The site is ready; the identity-provider settings still need to be added.",
        "Вход пока не настроен. Сайт подготовлен, осталось добавить настройки провайдера авторизации."
      ],
      serviceUnavailable: [
        "The account service is temporarily unavailable. Your saved session has not been deleted.",
        "Сервис аккаунтов временно недоступен. Сохранённая сессия не удалена."
      ],
      sessionExpired: [
        "Your session has expired. Please sign in again.",
        "Срок действия сессии истёк. Войдите снова."
      ],
      registrationConflict: [
        "That username is already in use. Choose another one.",
        "Это имя пользователя уже занято. Выберите другое."
      ],
      signInFailed: [
        "Sign-in failed. Check the details and try again.",
        "Не удалось войти. Проверьте данные и повторите попытку."
      ],
      signOutFailed: [
        "The local session was cleared, but the server could not confirm revocation.",
        "Локальная сессия очищена, но сервер не подтвердил её отзыв."
      ],
      signedOut: ["You are signed out.", "Вы вышли из аккаунта."],
      signedIn: ["You are signed in.", "Вы вошли в аккаунт."],
      connecting: ["Connecting to the account service...", "Подключаемся к сервису аккаунтов..."],
      redirecting: ["Opening the secure sign-in page...", "Открываем защищённую страницу входа..."],
      loading: ["Checking your saved session...", "Проверяем сохранённую сессию..."],
      signOutButton: ["SIGN OUT →", "ВЫЙТИ →"],
      until: ["Session expires", "Сессия истекает"],
      rememberNote: ["Your session will be remembered on this browser for up to 30 days.", "Сессия будет сохранена в этом браузере на срок до 30 дней."]
    };
    return dictionary[key]?.[language() === "ru" ? 1 : 0] || key;
  }

  function setBusy(value) {
    busy = value;
    document.querySelectorAll("#loginPanel button, #registerPanel button, #logoutButton").forEach((button) => {
      button.disabled = value;
    });
    logoutButton.textContent = value ? "…" : strings("signOutButton");
  }

  function safeStorageGet(storage, key) {
    try { return storage.getItem(key); } catch (_) { return null; }
  }

  function safeStorageSet(storage, key, value) {
    try {
      storage.setItem(key, value);
      return true;
    } catch (_) {
      return false;
    }
  }

  function safeStorageRemove(storage, key) {
    try { storage.removeItem(key); } catch (_) {}
  }

  function saveSession(data) {
    safeStorageRemove(localStorage, STORAGE_KEY);
    safeStorageRemove(localStorage, EXPIRY_KEY);
    safeStorageRemove(sessionStorage, STORAGE_KEY);
    safeStorageRemove(sessionStorage, EXPIRY_KEY);

    let storedAsRemembered = data.rememberMe;
    let storage = data.rememberMe ? localStorage : sessionStorage;
    let saved = safeStorageSet(storage, STORAGE_KEY, data.sessionToken) &&
      safeStorageSet(storage, EXPIRY_KEY, String(data.expiresAt));

    if (!saved && data.rememberMe) {
      storedAsRemembered = false;
      storage = sessionStorage;
      safeStorageSet(storage, STORAGE_KEY, data.sessionToken);
      safeStorageSet(storage, EXPIRY_KEY, String(data.expiresAt));
      showMessage(
        "This browser blocked persistent storage. The session will last only in this tab.",
        "Браузер заблокировал постоянное хранилище. Сессия сохранится только в этой вкладке.",
        "info"
      );
    }

    currentSession = { ...data, rememberMe: storedAsRemembered };
  }

  function clearSavedSession() {
    safeStorageRemove(localStorage, STORAGE_KEY);
    safeStorageRemove(localStorage, EXPIRY_KEY);
    safeStorageRemove(sessionStorage, STORAGE_KEY);
    safeStorageRemove(sessionStorage, EXPIRY_KEY);
    safeStorageRemove(sessionStorage, PENDING_REMEMBER_KEY);
    currentSession = null;
  }

  function readSavedToken() {
    const localToken = safeStorageGet(localStorage, STORAGE_KEY);
    if (localToken) {
      return {
        token: localToken,
        rememberMe: true,
        expiresAt: Number(safeStorageGet(localStorage, EXPIRY_KEY) || 0)
      };
    }

    const tabToken = safeStorageGet(sessionStorage, STORAGE_KEY);
    if (tabToken) {
      return {
        token: tabToken,
        rememberMe: false,
        expiresAt: Number(safeStorageGet(sessionStorage, EXPIRY_KEY) || 0)
      };
    }

    return null;
  }

  function updateAccountButton(user) {
    const label = openButton.querySelector("span");
    if (user) {
      label.textContent = "@" + user.username;
      openButton.setAttribute("aria-label", "JVR account: " + user.username);
    } else {
      label.textContent = language() === "ru" ? "АККАУНТ" : "ACCOUNT";
      openButton.setAttribute("aria-label", "Open JVR account");
    }
  }

  function formatExpiry(timestamp) {
    if (!timestamp) return "";
    const date = new Date(timestamp * 1000);
    return date.toLocaleString(language() === "ru" ? "ru-RU" : "en-GB", {
      dateStyle: "medium",
      timeStyle: "short"
    });
  }

  function renderSession(user, expiresAt) {
    authFlow.hidden = true;
    signedInPanel.hidden = false;
    usernameNode.textContent = "@" + user.username;
    expiryNode.textContent = strings("until") + ": " + formatExpiry(expiresAt);
    updateAccountButton(user);
  }

  function renderSignedOut() {
    authFlow.hidden = false;
    signedInPanel.hidden = true;
    updateAccountButton(null);
  }

  function setTab(name) {
    const login = name === "login";
    loginPanel.hidden = !login;
    registerPanel.hidden = login;
    tabs.forEach((tab) => tab.setAttribute("aria-selected", String(tab.dataset.authTab === name)));
    showMessage(
      language() === "ru" ? "Выберите действие. Пароль будет вводиться на защищённой странице провайдера." : "Choose an action. Your password will be entered on the provider's secure page.",
      language() === "ru" ? "Выберите действие. Пароль будет вводиться на защищённой странице провайдера." : "Choose an action. Your password will be entered on the provider's secure page.",
      "info"
    );
  }

  function openModal() {
    previousFocus = document.activeElement;
    modal.hidden = false;
    modal.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    const focusTarget = currentSession ? logoutButton : loginPanel.querySelector("button");
    window.setTimeout(() => focusTarget?.focus(), 0);
  }

  function closeModal() {
    modal.hidden = true;
    modal.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
    if (previousFocus && typeof previousFocus.focus === "function") previousFocus.focus();
  }

  async function getAuth0Client() {
    if (!config.auth0Domain || !config.auth0ClientId || !AUDIENCE) {
      throw new Error("auth_config_missing");
    }
    if (!window.auth0 || typeof window.auth0.createAuth0Client !== "function") {
      throw new Error("auth0_sdk_unavailable");
    }
    if (!auth0ClientPromise) {
      auth0ClientPromise = window.auth0.createAuth0Client({
        domain: config.auth0Domain,
        clientId: config.auth0ClientId,
        cacheLocation: "memory",
        authorizationParams: {
          redirect_uri: window.location.origin + window.location.pathname,
          audience: AUDIENCE,
          scope: "openid profile"
        }
      });
    }
    return auth0ClientPromise;
  }

  async function beginAuthentication(mode) {
    if (busy) return;
    setBusy(true);
    try {
      const client = await getAuth0Client();
      if (!safeStorageSet(sessionStorage, PENDING_REMEMBER_KEY, rememberMe.checked ? "true" : "false")) {
        throw new Error("session_storage_unavailable");
      }
      showMessage(strings("redirecting"), strings("redirecting"), "info");

      const authorizationParams = {};
      if (mode === "register") authorizationParams.screen_hint = "signup";

      await client.loginWithRedirect({ authorizationParams });
    } catch (error) {
      setBusy(false);
      if (error?.message === "auth_config_missing") {
        showMessage(strings("accountConfigMissing"), strings("accountConfigMissing"), "error");
      } else {
        showMessage(
          "Could not open the secure sign-in page. Please try again.",
          "Не удалось открыть защищённую страницу входа. Попробуйте ещё раз.",
          "error"
        );
      }
    }
  }

  async function exchangeProviderToken(providerToken, remember) {
    const response = await fetch(API_BASE + "/auth/session", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + providerToken,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ rememberMe: remember })
    });

    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      const errors = {
        username_unavailable: [strings("registrationConflict"), strings("registrationConflict")],
        identity_provider_not_configured: [strings("accountConfigMissing"), strings("accountConfigMissing")]
      };
      const message = errors[payload.error]?.[0] || strings("signInFailed");
      throw new Error(message);
    }

    if (!payload.sessionToken || !payload.user || !payload.expiresAt) {
      throw new Error("invalid_session_response");
    }

    saveSession(payload);
    renderSession(payload.user, payload.expiresAt);
    showMessage(strings("signedIn"), strings("signedIn"), "success");
  }

  async function handleProviderCallback() {
    const params = new URLSearchParams(window.location.search);
    if (!params.has("code") || !params.has("state")) return;

    const remember = safeStorageGet(sessionStorage, PENDING_REMEMBER_KEY) === "true";
    const client = await getAuth0Client();

    try {
      await client.handleRedirectCallback();
      const providerToken = await client.getTokenSilently({
        authorizationParams: {
          audience: AUDIENCE,
          scope: "openid profile"
        }
      });
      await exchangeProviderToken(providerToken, remember);
    } catch (error) {
      const message = error?.message || "";
      showMessage(
        message.includes("username_unavailable") ? strings("registrationConflict") : strings("signInFailed"),
        message.includes("username_unavailable") ? strings("registrationConflict") : strings("signInFailed"),
        "error"
      );
    } finally {
      safeStorageRemove(sessionStorage, PENDING_REMEMBER_KEY);
      window.history.replaceState({}, document.title, window.location.pathname + window.location.hash);
      setBusy(false);
    }
  }

  async function restoreSession() {
    const saved = readSavedToken();
    if (!saved) {
      renderSignedOut();
      showMessage(strings("connecting"), strings("connecting"), "info");
      return;
    }

    showMessage(strings("loading"), strings("loading"), "info");
    try {
      const response = await fetch(API_BASE + "/auth/me", {
        headers: { Authorization: "Bearer " + saved.token }
      });

      if (response.status === 401) {
        clearSavedSession();
        renderSignedOut();
        showMessage(strings("sessionExpired"), strings("sessionExpired"), "info");
        return;
      }

      if (!response.ok) throw new Error("account_service_unavailable");
      const payload = await response.json();
      currentSession = {
        sessionToken: saved.token,
        rememberMe: saved.rememberMe,
        expiresAt: payload.session?.expiresAt || saved.expiresAt
      };
      renderSession(payload.user, currentSession.expiresAt);
      showMessage(strings("signedIn"), strings("signedIn"), "success");
    } catch (_) {
      renderSignedOut();
      showMessage(strings("serviceUnavailable"), strings("serviceUnavailable"), "error");
    }
  }

  async function signOut() {
    if (busy) return;
    setBusy(true);
    const saved = readSavedToken();
    let revokeFailed = false;

    try {
      if (saved?.token) {
        const response = await fetch(API_BASE + "/auth/logout", {
          method: "POST",
          headers: { Authorization: "Bearer " + saved.token }
        });
        if (!response.ok) revokeFailed = true;
      }
    } catch (_) {
      revokeFailed = true;
    }

    clearSavedSession();
    renderSignedOut();
    setBusy(false);

    try {
      const client = await getAuth0Client();
      client.logout({
        logoutParams: {
          returnTo: window.location.origin + window.location.pathname
        }
      });
      return;
    } catch (_) {
      showMessage(revokeFailed ? strings("signOutFailed") : strings("signedOut"),
        revokeFailed ? strings("signOutFailed") : strings("signedOut"),
        revokeFailed ? "error" : "success");
    }
  }

  openButton.addEventListener("click", openModal);
  closeButton.addEventListener("click", closeModal);
  modal.querySelector("[data-account-close]").addEventListener("click", closeModal);
  tabs.forEach((tab) => tab.addEventListener("click", () => setTab(tab.dataset.authTab)));
  loginPanel.addEventListener("submit", (event) => {
    event.preventDefault();
    beginAuthentication("login");
  });
  registerPanel.addEventListener("submit", (event) => {
    event.preventDefault();
    beginAuthentication("register");
  });
  logoutButton.addEventListener("click", signOut);

  document.addEventListener("keydown", (event) => {
    if (modal.hidden) return;
    if (event.key === "Escape") closeModal();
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
    if (currentSession) renderSession(
      { username: currentSession.user?.username || usernameNode.textContent.replace(/^@/, "") },
      currentSession.expiresAt
    );
  });

  (async function init() {
    try {
      await handleProviderCallback();
    } catch (_) {
      showMessage(strings("signInFailed"), strings("signInFailed"), "error");
      safeStorageRemove(sessionStorage, PENDING_REMEMBER_KEY);
      window.history.replaceState({}, document.title, window.location.pathname + window.location.hash);
    }

    await restoreSession();
  })();
})();
