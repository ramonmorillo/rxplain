(function () {
  "use strict";
  // Sub-pestaña Fármacos: búsqueda en CIMA (solo al pulsar Buscar / Enter) y lectura
  // del apartado 4.2. Todo el texto externo se inserta con textContent.
  var selected = null; // fármaco normalizado: { nregistro, pactivos, nombre, url } (solo memoria)
  var seq = 0;
  var t = function (s, p) { return window.RxI18n.t(s, p); };
  var repintar = null; // repinta lo ya generado (estado, ficha, resultados, propuestas) al cambiar de idioma

  // Rellena `host` con la frase traducida; los valores de `esKeys` (texto que llega de CIMA o de la ficha, en español)
  // van en <span lang="es">. El textContent resultante es el de la frase completa.
  function llenar(host, es, params, esKeys) {
    var p = {};
    Object.keys(params).forEach(function (k) { p[k] = params[k]; });
    (esKeys || []).forEach(function (k) { p[k] = "\u0001" + k + "\u0002"; });
    host.textContent = "";
    t(es, p).split(/(\u0001\w+\u0002)/).forEach(function (part) {
      var m = /^\u0001(\w+)\u0002$/.exec(part);
      if (m) host.appendChild(el("span", { lang: "es" }, String(params[m[1]])));
      else if (part) host.appendChild(document.createTextNode(part));
    });
  }

  // « · principio activo · forma · laboratorio » (datos de CIMA en español)
  function meta(m) {
    var s = el("span", { class: "far-meta" });
    s.appendChild(document.createTextNode(" · "));
    if (m.pactivos) s.appendChild(el("span", { lang: "es" }, m.pactivos)); else s.appendChild(document.createTextNode(t("sin principio activo")));
    if (m.formaFarmaceutica) { s.appendChild(document.createTextNode(" · ")); s.appendChild(el("span", { lang: "es" }, m.formaFarmaceutica)); }
    if (m.labtitular) { s.appendChild(document.createTextNode(" · ")); s.appendChild(el("span", { lang: "es" }, m.labtitular)); }
    return s;
  }

  function el(tag, attrs, text) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    if (text != null) n.textContent = text;
    return n;
  }

  function mount(rootEl, opts) {
    opts = opts || {};
    if (!rootEl) return;
    var cima = opts.cima || null;
    function client() {
      if (!cima) {
        var w = typeof window !== "undefined" ? window : {};
        cima = window.RxCima.create({ fetch: typeof w.fetch === "function" ? w.fetch.bind(w) : null });
      }
      return cima;
    }

    rootEl.textContent = "";
    var form = el("form", { id: "far_form", class: "cal-form", novalidate: "" });
    var lab = el("label");
    lab.appendChild(document.createTextNode("Buscar fármaco en CIMA "));
    var inp = el("input", { type: "search", id: "far_buscar", autocomplete: "off", placeholder: "Nombre comercial o principio activo" });
    lab.appendChild(inp);
    var btn = el("button", { type: "submit", id: "far_buscar_btn", class: "btn" }, "Buscar");
    form.appendChild(lab); form.appendChild(document.createTextNode(" ")); form.appendChild(btn);
    var nota = el("p", { class: "tiny far-nota" },
      "Solo se envía a CIMA/AEMPS el nombre del fármaco al pulsar Buscar; nunca datos del paciente.");
    var estado = el("p", { id: "far_estado", class: "far-estado", role: "status", "aria-live": "polite" });
    var diag = el("p", { id: "far_diag", class: "tiny far-diag" });
    var lista = el("ul", { id: "far_resultados", class: "far-resultados" });
    var ficha = el("section", { id: "far_ficha", class: "far-ficha", hidden: "", translate: "no", "aria-label": t("Apartado 4.2 de la ficha técnica") });
    estado.setAttribute("translate", "no"); diag.setAttribute("translate", "no"); lista.setAttribute("translate", "no");
    rootEl.appendChild(form); rootEl.appendChild(nota); rootEl.appendChild(estado);
    rootEl.appendChild(diag); rootEl.appendChild(lista); rootEl.appendChild(ficha);

    var estadoFn = null;
    // fn devuelve el texto en el idioma actual (se vuelve a llamar al cambiar de idioma)
    function setEstado(fn) { estadoFn = fn || null; estado.textContent = fn ? fn() : ""; }
    var fichaRepintar = null, listaRepintar = null, propRepintar = null;
    repintar = function () {
      estado.textContent = estadoFn ? estadoFn() : "";
      ficha.setAttribute("aria-label", t("Apartado 4.2 de la ficha técnica"));
      if (listaRepintar) listaRepintar();
      if (fichaRepintar) fichaRepintar();
      if (propRepintar) propRepintar();
    };

    // Empezar de nuevo: vacía búsqueda, resultados, diagnóstico y apartado 4.2.
    resetImpl = function () {
      inp.value = "";
      setEstado(null);
      diag.textContent = "";
      lista.textContent = "";
      ficha.textContent = "";
      ficha.hidden = true;
      selected = null;
      fichaRepintar = null; listaRepintar = null; propRepintar = null;
    };

    function describir(p) {
      if (p.tipo === "diaria") return t("Diaria: {n} vez/veces al día.", { n: p.veces_al_dia });
      if (p.tipo === "ciclo") {
        return p.veces_al_dia
          ? t("Ciclo de {c} días; días {d}; {n} vez/veces al día.", { c: p.ciclo_dias, d: p.dias_ciclo, n: p.veces_al_dia })
          : t("Ciclo de {c} días; días {d}; veces al día: sin dato en la ficha.", { c: p.ciclo_dias, d: p.dias_ciclo });
      }
      if (p.desplazamientos_dias && p.desplazamientos_dias.length) {
        return p.primer_mantenimiento_dia === ""
          ? t("Intervalo: cada {n} días; dosis iniciales en los días {lista}; primer mantenimiento: sin determinar.", { n: p.cada_dias, lista: p.desplazamientos_dias.join(", ") })
          : t("Intervalo: cada {n} días; dosis iniciales en los días {lista}; primer mantenimiento: día {pm}.", { n: p.cada_dias, lista: p.desplazamientos_dias.join(", "), pm: p.primer_mantenimiento_dia });
      }
      return t("Intervalo: cada {n} días.", { n: p.cada_dias });
    }

    // Borrador para la pestaña Calendario (la conversión vive en RxPosologia.aBorrador).
    function usar(p) {
      if (window.RxCalendar) window.RxCalendar.precargar(window.RxPosologia.aBorrador(p, selected || {}));
    }

    function elegir(m, li) {
      var my = ++seq;
      propRepintar = null;
      // Marca el resultado elegido (la lista puede tener decenas de filas).
      Array.prototype.forEach.call(lista.querySelectorAll("li"), function (x) {
        x.classList.remove("far-elegido"); x.removeAttribute("aria-current");
      });
      if (li) { li.classList.add("far-elegido"); li.setAttribute("aria-current", "true"); }
      selected = { nregistro: m.nregistro, pactivos: m.pactivos, nombre: m.nombre, url: m.url };
      ficha.hidden = false;
      ficha.textContent = "";
      var h = el("h3", { lang: "es" }, m.nombre || m.nregistro);
      var sub = el("p", { class: "tiny" });
      var a = el("a", { href: m.url, target: "_blank", rel: "noopener" });
      var pre = el("pre", { id: "far_texto", class: "far-texto", lang: "es" }, "");
      var prop = el("button", { type: "button", id: "far_proponer", class: "btn btn-sec", disabled: "" });
      var borrador = el("p", { class: "aviso far-borrador", id: "far_borrador" });
      fichaRepintar = function () {
        llenar(sub, "Principio activo: {p} · nº registro {n}", { p: m.pactivos || "—", n: m.nregistro }, ["p", "n"]);
        a.textContent = t("Ver ficha técnica en CIMA");
        prop.textContent = t("Proponer pauta");
        borrador.textContent = t("Borrador automático: revíselo y complételo; no sustituye la validación farmacéutica.");
      };
      fichaRepintar();
      var propLista = el("ul", { id: "far_propuestas", class: "far-propuestas" });
      var avLista = el("ul", { id: "far_avisos", class: "far-avisos" });
      ficha.appendChild(h); ficha.appendChild(sub);
      var p = el("p"); p.appendChild(a); ficha.appendChild(p);
      ficha.appendChild(pre); ficha.appendChild(borrador); ficha.appendChild(prop);
      ficha.appendChild(propLista); ficha.appendChild(avLista);
      // El apartado se pinta tras toda la lista de resultados: se lleva a la vista y se enfoca su título
      // (si no, al pulsar «Ver 4.2» parece que no ocurre nada).
      h.setAttribute("tabindex", "-1");
      if (typeof ficha.scrollIntoView === "function") { try { ficha.scrollIntoView({ block: "start" }); } catch (e) { /* entorno sin scroll */ } }
      try { h.focus({ preventScroll: true }); } catch (e) { /* sin foco */ }
      var textoFt = "";
      // Las propuestas se generan al pulsar «Proponer pauta» (el análisis lee la ficha en español; solo los mensajes cambian de idioma).
      function proponer(irA) {
        propLista.textContent = ""; avLista.textContent = "";
        var r = window.RxPosologia.extraer(textoFt);
        r.propuestas.forEach(function (pp) {
          var li = el("li", { class: "far-propuesta" });
          li.appendChild(el("blockquote", { class: "far-frase", lang: "es" }, pp.frase));
          li.appendChild(el("p", { class: "tiny" }, describir(pp)));
          li.appendChild(el("p", { class: "tiny" }, pp.notas));
          (pp.avisos || []).forEach(function (av) { li.appendChild(el("p", { class: "aviso far-aviso-prop" }, t("Aviso: {aviso}", { aviso: av }))); });
          var b = el("button", { type: "button", class: "btn" }, t("Usar en el calendario"));
          b.addEventListener("click", function () { usar(pp); });
          li.appendChild(b);
          propLista.appendChild(li);
        });
        (r.avisosDet || []).forEach(function (d) {
          var li = el("li");
          if (d.frase) llenar(li, "«{frase}»: {aviso}", { frase: d.frase, aviso: d.aviso }, ["frase"]);
          else li.textContent = d.aviso;
          avLista.appendChild(li);
        });
        var np = r.propuestas.length;
        setEstado(function () {
          return np
            ? t("{n} propuesta(s) de pauta. Compruebe cada una con la frase de la ficha.", { n: np })
            : t("No se propone ninguna pauta.");
        });
        if (irA) {
          var destino = propLista.firstChild || avLista;
          if (destino && typeof destino.scrollIntoView === "function") { try { destino.scrollIntoView({ block: "nearest" }); } catch (e) { /* sin scroll */ } }
        }
      }
      prop.addEventListener("click", function () { propRepintar = function () { proponer(false); }; proponer(true); });
      setEstado(function () { return t("Cargando el apartado 4.2…"); });
      var c;
      try { c = client().apartado(m.nregistro, "4.2"); } catch (e) { c = Promise.reject(e); }
      c.then(function (r) {
        if (my !== seq) return;
        pre.textContent = r.texto;
        textoFt = r.texto;
        prop.disabled = false;
        setEstado(function () { return t("Apartado 4.2 cargado. Compruebe siempre el texto en la ficha técnica oficial."); });
      }, function (e) {
        if (my !== seq) return;
        var motivo = (e && e.message) || "";
        setEstado(function () { return t("No se pudo obtener el apartado 4.2 ({motivo}). Consulte la ficha técnica en CIMA con el enlace.", { motivo: motivo || t("error") }); });
      });
    }

    function pintar(items) {
      lista.textContent = "";
      listaRepintar = function () {
        var marcado = lista.querySelector(".far-elegido");
        var idx = marcado ? Array.prototype.indexOf.call(lista.children, marcado) : -1;
        pintar(items);
        if (idx >= 0 && lista.children[idx]) { lista.children[idx].classList.add("far-elegido"); lista.children[idx].setAttribute("aria-current", "true"); }
      };
      items.forEach(function (m) {
        var li = el("li");
        li.appendChild(el("strong", { lang: "es" }, m.nombre || m.nregistro));
        li.appendChild(meta(m));
        li.appendChild(document.createTextNode(" "));
        var b = el("button", { type: "button", class: "btn btn-sec far-elegir" }, t("Ver 4.2"));
        b.addEventListener("click", function () { elegir(m, li); });
        li.appendChild(b);
        li.appendChild(document.createTextNode(" "));
        li.appendChild(el("a", { href: m.url, target: "_blank", rel: "noopener" }, "CIMA"));
        lista.appendChild(li);
      });
    }

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var q = inp.value.trim();
      if (!q) { setEstado(function () { return t("Escriba un nombre de fármaco para buscar."); }); return; }
      var my = ++seq;
      lista.textContent = "";
      ficha.hidden = true; ficha.textContent = "";
      fichaRepintar = null; listaRepintar = null; propRepintar = null;
      selected = null;
      diag.textContent = "";
      setEstado(function () { return t("Buscando en CIMA…"); });
      var c;
      try {
        var cl = client();
        c = typeof cl.buscarDetalle === "function"
          ? cl.buscarDetalle(q)
          : cl.buscar(q).then(function (items) { return { items: items, diagnostico: "", mensajeVacio: t("Sin resultados en CIMA para \u00ab{q}\u00bb.", { q: q }) }; });
      } catch (err) { c = Promise.reject(err); }
      c.then(function (r) {
        if (my !== seq) return;
        diag.textContent = r.diagnostico || "";
        if (!r.items.length) { setEstado(function () { return r.mensajeVacio; }); return; }
        var nres = r.items.length;
        setEstado(function () { return t("{n} resultado(s). Elija uno para ver el apartado 4.2.", { n: nres }); });
        pintar(r.items);
      }, function (err) {
        if (my !== seq) return;
        diag.textContent = (err && err.diagnostico) || "";
        var emsg = err && err.message;
        setEstado(function () { return emsg || t("No se pudo consultar CIMA."); });
      });
    });
  }

  var resetImpl = null;
  if (window.RxI18n && window.RxI18n.onChange) window.RxI18n.onChange(function () { if (repintar) repintar(); });
  window.RxFarmacos = { mount: mount, reset: function () { if (resetImpl) resetImpl(); }, seleccionado: function () { return selected ? Object.assign({}, selected) : null; } };
})();
