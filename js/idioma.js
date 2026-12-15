(function () {
  "use strict";
  // Botón de idioma (ES ⇄ EN) y arranque de la traducción. Debe cargarse el ÚLTIMO: así los módulos ya han montado
  // sus plantillas cuando se traduce la página (si la dirección trae ?lang=en).
  var I = window.RxI18n;
  if (!I) return;

  function url(l) {
    // El idioma vive en la dirección (?lang=en) para poder enviar el enlace; no se guarda nada en el navegador.
    try {
      var u = new URL(window.location.href);
      if (l === "en") u.searchParams.set("lang", "en"); else u.searchParams.delete("lang");
      window.history.replaceState(null, "", u.pathname + (u.search || "") + u.hash);
    } catch (e) { /* algunos navegadores no permiten replaceState en file:// */ }
  }

  function pintarBoton(l) {
    var b = document.getElementById("langToggle"), tx = document.getElementById("langToggleText");
    if (!b || !tx) return;
    // El botón muestra el idioma AL QUE se cambia y se escribe en ese idioma.
    if (l === "en") { tx.textContent = "Español"; b.setAttribute("lang", "es"); b.title = "Ver esta herramienta en español"; b.setAttribute("aria-label", "Ver esta herramienta en español"); }
    else { tx.textContent = "English"; b.setAttribute("lang", "en"); b.title = "View this tool in English"; b.setAttribute("aria-label", "View this tool in English"); }
    b.setAttribute("aria-pressed", l === "en" ? "true" : "false");
  }

  function init() {
    var b = document.getElementById("langToggle");
    if (b) b.addEventListener("click", function () {
      var next = I.lang() === "en" ? "es" : "en";
      I.setLang(next);
      url(next);
    });
    I.onChange(pintarBoton);
    I.onChange(function () { if (window.RxTabs && window.RxTabs.refreshTitle) window.RxTabs.refreshTitle(); });
    pintarBoton(I.lang());
    I.init();
    pintarBoton(I.lang());
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
