(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(root);
  else root.RxI18n = factory(root);
})(typeof self !== "undefined" ? self : this, function (root) {
  "use strict";
  // Idiomas: español (por defecto, fuente de verdad) e inglés. La CLAVE de cada traducción es el TEXTO EN ESPAÑOL
  // tal como está en el código o en el HTML: con lang="es" no se transforma nada, así que el español no puede cambiar.
  //
  //  - Texto estático (index.html y plantillas montadas por JS): se traduce «en caliente» recorriendo el DOM
  //    (apply) y con un MutationObserver para lo que se añada después. Unidad de traducción = elemento con solo
  //    texto y marcas en línea (clave: su innerHTML normalizado) o nodo de texto suelto / atributo.
  //  - Texto generado en tiempo de ejecución (mensajes, avisos, documentos que se imprimen): t("texto {x}", {x: …}).
  //  - Fechas y listas que cambian de idioma: pick(es, en).
  //
  // El idioma se elige con ?lang=en (o el botón) y NO se guarda en el navegador (la herramienta no usa almacenamiento).

  var EN = {};            // clave canónica (español) → inglés
  var KEEP = {};          // claves que se quedan igual en inglés (nombres propios, siglas…)
  var lang = "es";
  var listeners = [];
  var records = [];       // {node, kind, attr, orig, en}: lo traducido en el DOM, para poder revertir
  var written = typeof WeakMap === "function" ? new WeakMap() : null; // nodo → último valor inglés que escribimos
  var observer = null;
  var observing = false;

  var ATTRS = ["placeholder", "aria-label", "title", "alt"];
  var INLINE = { A: 1, B: 1, STRONG: 1, I: 1, EM: 1, CODE: 1, SPAN: 1, SMALL: 1, BR: 1, SUP: 1, SUB: 1, MARK: 1, U: 1, ABBR: 1, KBD: 1, WBR: 1 };
  // No se entra nunca en estas etiquetas; INPUT/TEXTAREA solo aportan sus atributos (placeholder…), no su contenido.
  var SKIP = { SCRIPT: 1, STYLE: 1, SVG: 1, NOSCRIPT: 1, TEMPLATE: 1 };
  var NOCONTENT = { INPUT: 1, TEXTAREA: 1 };

  function norm(s) { return String(s).replace(/\s+/g, " ").trim(); }

  function interpolate(s, p) {
    if (!p) return s;
    return String(s).replace(/\{(\w+)\}/g, function (m, k) { return p[k] !== undefined && p[k] !== null ? p[k] : m; });
  }

  // Clave canónica de un fragmento HTML (el navegador serializa distinto de como se escribe: comillas, entidades…)
  function canon(k) {
    k = norm(k);
    if (/[<&]/.test(k) && typeof document !== "undefined" && document.createElement) {
      var d = document.createElement("div");
      d.innerHTML = k;
      return norm(d.innerHTML);
    }
    return k;
  }

  function addEN(map) {
    Object.keys(map).forEach(function (k) { EN[canon(k)] = map[k]; });
  }
  function addKeep(list) { list.forEach(function (k) { KEEP[canon(k)] = 1; }); }

  // ¿Hay traducción (o no hace falta: sin letras, o declarada igual)?
  function has(key) {
    var c = canon(key);
    return Object.prototype.hasOwnProperty.call(EN, c) || KEEP[c] === 1 || !/[A-Za-zÁÉÍÓÚÑáéíóúñ]/.test(c.replace(/<[^>]*>/g, "").replace(/&[a-z#0-9]+;/gi, ""));
  }

  function t(es, params) {
    var s = es;
    if (lang === "en") {
      if (Object.prototype.hasOwnProperty.call(EN, es)) s = EN[es];
      else { var c = norm(es); if (Object.prototype.hasOwnProperty.call(EN, c)) s = EN[c]; }
    }
    return interpolate(s, params);
  }
  function pick(es, en) { return lang === "en" ? en : es; }

  function isEN() { return lang === "en"; }
  // Los avisos de festivo/fin de semana dependen del país: español → festivos de España; inglés → federales de EE. UU.
  function region() { return lang === "en" ? "US" : "ES"; }

  // ---------------------------------------------------------------- recorrido del DOM
  function noTranslate(el) {
    for (var e = el; e && e.nodeType === 1; e = e.parentNode) {
      if (e.getAttribute && e.getAttribute("translate") === "no") return true;
    }
    return false;
  }
  function tag(el) { return el.tagName ? el.tagName.toUpperCase() : ""; }

  // Elemento «unidad»: solo texto y marcas en línea (sin controles ni bloques).
  function isUnit(el) {
    var hasText = false;
    for (var n = el.firstChild; n; n = n.nextSibling) {
      if (n.nodeType === 3) { if (norm(n.nodeValue)) hasText = true; }
      else if (n.nodeType === 1) {
        if (!INLINE[tag(n)]) return false;
        if (!isUnit(n) && n.firstChild) return false;
        if (norm(n.textContent)) hasText = true;
      }
    }
    return hasText;
  }

  // Candidatos a traducir bajo root: [{kind:"unit"|"text"|"attr", el|node, attr, key}]
  function candidates(rootEl, out) {
    out = out || [];
    (function walk(el) {
      if (el.nodeType !== 1) return;
      var T = tag(el);
      if (SKIP[T] === 1 || noTranslate(el)) return;
      ATTRS.forEach(function (a) {
        if (el.hasAttribute && el.hasAttribute(a) && norm(el.getAttribute(a))) out.push({ kind: "attr", el: el, attr: a, key: canon(el.getAttribute(a)) });
      });
      if (T === "META" && el.getAttribute("content") && /^(description|og:title|og:description)$/.test(el.getAttribute("name") || el.getAttribute("property") || "")) {
        out.push({ kind: "attr", el: el, attr: "content", key: canon(el.getAttribute("content")) });
      }
      if (NOCONTENT[T] === 1) return;
      if (T !== "HTML" && T !== "HEAD" && T !== "BODY" && isUnit(el)) { out.push({ kind: "unit", el: el, key: canon(el.innerHTML) }); return; }
      for (var n = el.firstChild; n; n = n.nextSibling) {
        if (n.nodeType === 3) { var k = norm(n.nodeValue); if (k) out.push({ kind: "text", node: n, key: k }); }
        else if (n.nodeType === 1) walk(n);
      }
    })(rootEl);
    return out;
  }

  function remember(rec) { records.push(rec); if (written) written.set(rec.node || rec.el, rec.en); }

  function applyOne(c) {
    if (!Object.prototype.hasOwnProperty.call(EN, c.key)) return false;
    var en = EN[c.key];
    if (c.kind === "unit") {
      if (written && written.get(c.el) === c.el.innerHTML) return false;
      var orig = c.el.innerHTML;
      c.el.innerHTML = en;
      remember({ el: c.el, kind: "unit", orig: orig, en: c.el.innerHTML });
    } else if (c.kind === "text") {
      var o = c.node.nodeValue, lead = /^\s*/.exec(o)[0], trail = /\s*$/.exec(o)[0];
      c.node.nodeValue = lead + en + trail;
      remember({ node: c.node, kind: "text", orig: o, en: c.node.nodeValue });
    } else {
      var oa = c.el.getAttribute(c.attr);
      c.el.setAttribute(c.attr, en);
      remember({ el: c.el, kind: "attr", attr: c.attr, orig: oa, en: en });
    }
    return true;
  }

  function apply(rootEl) {
    if (lang !== "en") return;
    rootEl = rootEl || (typeof document !== "undefined" ? document.documentElement : null);
    if (!rootEl) return;
    pause();
    candidates(rootEl).forEach(applyOne);
    resume();
  }

  function revertAll() {
    pause();
    records.forEach(function (r) {
      if (r.kind === "unit") { if (r.el.isConnected !== false && r.el.innerHTML === r.en) r.el.innerHTML = r.orig; }
      else if (r.kind === "text") { if (r.node.nodeValue === r.en) r.node.nodeValue = r.orig; }
      else if (r.el.getAttribute(r.attr) === r.en) r.el.setAttribute(r.attr, r.orig);
    });
    records = [];
    resume();
  }

  // ---------------------------------------------------------------- observador (lo que JS añade después)
  function blockAncestor(n) {
    var e = n.nodeType === 1 ? n : n.parentNode;
    while (e && e.nodeType === 1 && INLINE[tag(e)] && e.parentNode && e.parentNode.nodeType === 1) e = e.parentNode;
    return e && e.nodeType === 1 ? e : null;
  }
  function onMutations(list) {
    if (lang !== "en" || typeof document === "undefined" || !document.documentElement) return;
    var seen = [];
    var add = function (el) { if (el && seen.indexOf(el) === -1) seen.push(el); };
    list.forEach(function (m) {
      if (m.type === "childList") {
        add(blockAncestor(m.target));
        Array.prototype.forEach.call(m.addedNodes, function (n) { add(blockAncestor(n)); });
      } else if (m.type === "attributes") add(m.target);
      else if (m.type === "characterData") add(blockAncestor(m.target));
    });
    pause();
    seen.forEach(function (el) { if (el.isConnected !== false) candidates(el).forEach(applyOne); });
    resume();
  }
  function startObserver() {
    if (observer || typeof MutationObserver !== "function" || typeof document === "undefined" || !document.body) return;
    observer = new MutationObserver(onMutations);
    resume();
  }
  function resume() {
    if (observer && !observing && lang === "en") {
      observer.observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS.concat(["content"]) });
      observing = true;
    }
  }
  function pause() {
    if (observer && observing) { var pend = observer.takeRecords(); observer.disconnect(); observing = false; if (pend.length) { /* escrituras propias: se descartan */ } }
  }

  // ---------------------------------------------------------------- idioma
  function onChange(fn) { listeners.push(fn); }

  function setLang(l) {
    l = l === "en" ? "en" : "es";
    if (l === lang) return;
    if (l === "es") { revertAll(); pause(); }
    lang = l;
    if (typeof document !== "undefined" && document.documentElement) document.documentElement.lang = l;
    if (l === "en") { startObserver(); apply(); }
    listeners.forEach(function (fn) { try { fn(l); } catch (e) { /* un módulo no debe romper el cambio */ } });
    if (l === "en") apply();   // lo que los oyentes hayan vuelto a pintar
  }

  // Idioma inicial: ?lang=en en la URL (nunca del navegador ni del almacenamiento: no se guarda nada).
  function initial() {
    try {
      var m = /[?&]lang=(en|es)\b/i.exec(root.location && root.location.search || "");
      return m ? m[1].toLowerCase() : "es";
    } catch (e) { return "es"; }
  }
  function init() { setLang(initial()); }
  // Desconecta el observador (p. ej. antes de destruir un documento en las pruebas).
  function destroy() { pause(); observer = null; listeners = []; }

  return {
    t: t, pick: pick, lang: function () { return lang; }, isEN: isEN, region: region,
    setLang: setLang, init: init, destroy: destroy, onChange: onChange, apply: apply,
    addEN: addEN, addKeep: addKeep, has: has, interpolate: interpolate, norm: norm, canon: canon,
    // Para pruebas
    _candidates: candidates, _dict: function () { return EN; }, _initial: initial
  };
});
