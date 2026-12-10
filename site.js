(function () {
  "use strict";

  const toggle = document.getElementById("langToggle");
  let lang = "en";

  try {
    lang = localStorage.getItem("jvr-index-lang") || "en";
  } catch (_) {}

  function applyLanguage(next) {
    lang = next === "ru" ? "ru" : "en";
    document.documentElement.lang = lang;

    document.querySelectorAll("[data-en][data-ru]").forEach((element) => {
      const value = element.getAttribute("data-" + lang);
      if (value !== null) {
        if (element.id === "accountTitle") element.innerHTML = value;
        else element.textContent = value;
      }
    });

    toggle.textContent = lang === "en" ? "EN / RU" : "RU / EN";
    toggle.setAttribute("aria-label", lang === "en" ? "Switch to Russian" : "Switch to English");

    try {
      localStorage.setItem("jvr-index-lang", lang);
    } catch (_) {}

    window.dispatchEvent(new CustomEvent("jvr:language-change", { detail: { language: lang } }));
  }

  toggle.addEventListener("click", () => applyLanguage(lang === "en" ? "ru" : "en"));
  applyLanguage(lang);
  document.getElementById("year").textContent = String(new Date().getFullYear());
})();
