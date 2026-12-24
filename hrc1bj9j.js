(function () {
  "use strict";

  const accountConfig = window.JVR_ACCOUNT_CONFIG || {};
  const apiBase = String(accountConfig.apiBaseUrl || "").trim().replace(/\/+$/, "");
  const clientDeliveryBase = String(accountConfig.clientDeliveryBaseUrl || apiBase).trim().replace(/\/+$/, "");
  const sessionKey = "jvr.telegram.session";
  const gate = document.getElementById("gate");
  const form = document.getElementById("nickname-form");
  const nicknameInput = document.getElementById("nickname");
  const enterButton = document.getElementById("enter-game");
  const errorNode = document.getElementById("gate-error");
  const gameMount = document.getElementById("game-mount");
  const menuLink = document.querySelector(".menu-link");

  function savedToken() {
    try {
      return localStorage.getItem(sessionKey) || sessionStorage.getItem(sessionKey) || "";
    } catch (_) {
      return "";
    }
  }

  function showGateError(message) {
    errorNode.textContent = message;
    errorNode.hidden = false;
  }

  function nicknameKey(individualId) {
    return "hrc1bj9j.player." + encodeURIComponent(String(individualId || ""));
  }

  function validateNickname(value) {
    const nickname = String(value || "").trim().replace(/\s+/g, " ");
    if (nickname.length < 2 || nickname.length > 24) {
      throw new Error("Use a nickname between 2 and 24 characters.");
    }
    if (!/^[\p{L}\p{N} _.-]+$/u.test(nickname)) {
      throw new Error("Use letters, numbers, spaces, dot, dash or underscore.");
    }
    return nickname;
  }

  async function checkAccount(token) {
    if (!apiBase || !token) return null;
    const response = await fetch(apiBase + "/auth/me", {
      method: "GET",
      headers: { Authorization: "Bearer " + token },
      cache: "no-store",
      credentials: "omit"
    });
    if (!response.ok) return null;
    const payload = await response.json();
    if (!payload || !payload.user || !payload.user.individualId) return null;
    const role = String(payload.user.role || "user").trim().toLowerCase();
    if (role !== "admin" && role !== "moderator") return null;
    return {
      username: String(payload.user.username || ""),
      individualId: String(payload.user.individualId),
      role
    };
  }

  async function loadProtectedClient(token, account, nickname) {
    const response = await fetch(clientDeliveryBase + "/hrc1bj9j/client.js", {
      method: "GET",
      headers: { Authorization: "Bearer " + token },
      cache: "no-store",
      credentials: "omit"
    });
    if (!response.ok) {
      if (response.status === 401) throw new Error("Your JVR session has expired. Sign in again from the main menu.");
      if (response.status === 403) throw new Error("This account does not have access.");
      if (response.status === 503) throw new Error("The private client is not available on the server yet.");
      throw new Error("The private client could not be loaded (" + response.status + ").");
    }

    const source = await response.text();
    if (!source || source.length > 32 * 1024 * 1024) throw new Error("The private client response is invalid.");

    const objectUrl = URL.createObjectURL(new Blob([source], { type: "text/javascript" }));
    await new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = objectUrl;
      script.async = true;
      script.onload = () => {
        URL.revokeObjectURL(objectUrl);
        resolve();
      };
      script.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        reject(new Error("The private client failed to initialise."));
      };
      document.head.appendChild(script);
    });

    if (!window.HRC1BJ9J || typeof window.HRC1BJ9J.mount !== "function") {
      throw new Error("The private client entry point is missing.");
    }

    gate.hidden = true;
    gameMount.hidden = false;
    menuLink.hidden = true;
    try {
      const app = await window.HRC1BJ9J.mount({
        mount: gameMount,
        nickname,
        account: {
          username: account.username,
          individualId: account.individualId,
          role: account.role
        }
      });
      window.__hrc1bj9jApp = app;
    } catch (error) {
      gameMount.replaceChildren();
      gate.hidden = false;
      gameMount.hidden = true;
      menuLink.hidden = false;
      throw error;
    }
  }

  async function initialise() {
    const token = savedToken();
    if (!token) return;

    let account = null;
    try {
      account = await checkAccount(token);
    } catch (_) {
      return;
    }
    // Guests and ordinary accounts keep the unmodified black shell. Do not
    // request the game bundle, level JSON, or any game-specific resource.
    if (!account) return;

    gate.hidden = false;
    try {
      nicknameInput.value = localStorage.getItem(nicknameKey(account.individualId)) || "";
    } catch (_) {}
    nicknameInput.focus({ preventScroll: true });

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      errorNode.hidden = true;
      enterButton.disabled = true;
      enterButton.textContent = "LOADING";
      try {
        const nickname = validateNickname(nicknameInput.value);
        try {
          localStorage.setItem(nicknameKey(account.individualId), nickname);
        } catch (_) {}
        await loadProtectedClient(token, account, nickname);
      } catch (error) {
        showGateError(error && error.message ? error.message : "Unable to enter.");
      } finally {
        enterButton.disabled = false;
        enterButton.textContent = "ENTER";
      }
    }, { once: false });
  }

  // No automatic asset preloading is performed on this page.
  initialise().catch(() => {});
})();
