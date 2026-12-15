(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory(require("./regimen-data.js"));
  } else {
    root.RxBuilder = factory(root.RxData);
  }
})(typeof self !== "undefined" ? self : this, function (RxData) {
  "use strict";

  var I18n = (typeof module === "object" && module.exports) ? require("./i18n.js") : (typeof self !== "undefined" ? self.RxI18n : undefined);
  function t(s, p) { return I18n ? I18n.t(s, p) : String(s).replace(/\{(\w+)\}/g, function (m, k) { return p && p[k] !== undefined ? p[k] : m; }); }

  var LUGARES = ["hospital", "casa", "casa_inyeccion"];
  var FUENTE = "Pauta definida por el usuario (sin validar)";
  var FUENTE_VALIDADA = "Pauta definida y validada por el usuario";

  function fail(msg) { throw new Error(msg); }

  function txt(v) { return v === undefined || v === null ? "" : String(v).trim(); }

  // Entero desde número o texto ("28"); null si no lo es.
  function toInt(v) {
    if (typeof v === "number") return isFinite(v) && Math.floor(v) === v ? v : null;
    var s = txt(v);
    if (!/^-?\d+$/.test(s)) return null;
    return parseInt(s, 10);
  }

  // "1-21", "1,8,15", "1-3, 8" -> [1,2,3,8]. Conserva el orden escrito (la validación decide).
  function parseDias(text, opts) {
    var min = opts && opts.min !== undefined ? opts.min : 1;
    var s = txt(text);
    if (!s) return [];
    var out = [];
    s.split(/[,;]/).forEach(function (part) {
      var p = part.trim();
      if (!p) fail(t("Hay una coma sobrante o un valor vacío en la lista de días."));
      var m = /^(\d+)\s*[-–—]\s*(\d+)$/.exec(p);
      if (m) {
        var a = parseInt(m[1], 10), b = parseInt(m[2], 10);
        if (a > b) fail(t("El rango \"{p}\" está al revés: escriba primero el día menor (por ejemplo 1-21).", { p: p }));
        if (b - a > 400) fail(t("El rango \"{p}\" es demasiado largo.", { p: p }));
        for (var i = a; i <= b; i++) out.push(i);
      } else if (/^\d+$/.test(p)) {
        out.push(parseInt(p, 10));
      } else {
        fail(t("\"{p}\" no es un número de día válido. Use números separados por comas o rangos como 1-21.", { p: p }));
      }
    });
    return out;
  }

  // "08:00, 20:00" · "8:00 y 20.30" · ["08:00","20:00"] -> ["08:00","20:00"] (ordenadas). Lanza si no son horas 24 h.
  var MAX_HORAS = 6;
  function parseHoras(v, nombre) {
    var trozos = Array.isArray(v) ? v.map(String) : txt(v).replace(/\s+y\s+/gi, ",").split(/[,;]|\s+/);
    var out = [];
    trozos.forEach(function (tr) {
      tr = tr.trim();
      if (!tr) return;
      var m = /^([01]?\d|2[0-3])[:.]([0-5]\d)$/.exec(tr);
      if (!m) fail(t("«{h}» no es una hora válida en {f} (use formato 24 h, por ejemplo 08:00 o 20:30).", { h: tr, f: nombre }));
      out.push((m[1].length === 1 ? "0" : "") + m[1] + ":" + m[2]);
    });
    out.sort();
    out.forEach(function (h, i) { if (i > 0 && h === out[i - 1]) fail(t("La hora {h} de {f} está repetida.", { h: h, f: nombre })); });
    if (out.length > MAX_HORAS) fail(t("Como máximo {n} horas al día en {f}.", { n: MAX_HORAS, f: nombre }));
    return out;
  }

  function checkDias(dias, max, nombre) {
    if (!Array.isArray(dias) || !dias.length) fail(t("Indique al menos un día para {f}.", { f: nombre }));
    var prev = null;
    dias.forEach(function (d) {
      if (typeof d !== "number" || !isFinite(d) || Math.floor(d) !== d) {
        fail(t("Los días de {f} deben ser números enteros.", { f: nombre }));
      }
      if (d < 1 || d > max) {
        fail(t("El día {d} de {f} está fuera del ciclo (debe estar entre 1 y {max}).", { d: d, f: nombre, max: max }));
      }
      if (dias.indexOf(d) !== dias.lastIndexOf(d)) {
        fail(t("El día {d} de {f} está repetido.", { d: d, f: nombre }));
      }
      if (prev !== null && d < prev) {
        fail(t("Los días de {f} deben ir en orden creciente (hay un {d} después de un {prev}).", { f: nombre, d: d, prev: prev }));
      }
      prev = d;
    });
  }

  function buildItem(it, tipo, cicloDias) {
    if (!it || typeof it !== "object") fail(t("Fármaco no válido."));
    var farmaco = txt(it.farmaco);
    if (!farmaco) fail(t("Escriba el nombre del fármaco en cada fila."));
    var dosis = txt(it.dosis);
    if (!dosis) fail(t("Escriba la dosis de {f} (texto libre, por ejemplo \"40 mg\").", { f: farmaco }));
    var abrev = txt(it.abrev) || farmaco.slice(0, 4);
    if (LUGARES.indexOf(it.lugar) === -1) {
      fail(t("Elija el lugar de administración de {f} (hospital, casa o casa con inyección). Lugar recibido: {l}.", { f: farmaco, l: txt(it.lugar) }));
    }
    var veces = 1;
    if (it.veces_al_dia !== undefined && it.veces_al_dia !== null && txt(it.veces_al_dia) !== "") {
      veces = toInt(it.veces_al_dia);
      if (veces === null || veces < 1 || veces > 6) {
        fail(t("Las veces al día de {f} deben ser un entero entre 1 y 6.", { f: farmaco }));
      }
    }
    // Horas opcionales: nunca se inventan. Si se indican, deben cuadrar con las veces al día (o fijarlas si no se dieron).
    var horas = parseHoras(it.horas, farmaco);
    if (horas.length) {
      var explicita = it.veces_al_dia !== undefined && it.veces_al_dia !== null && txt(it.veces_al_dia) !== "";
      if (explicita && veces !== horas.length) {
        fail(t("Las horas de {f} ({n}) no coinciden con las veces al día ({v}): indique {n} veces al día o ajuste las horas.", { f: farmaco, n: horas.length, v: veces }));
      }
      veces = horas.length;
    }
    var out = { farmaco: farmaco, abrev: abrev, dosis: dosis, lugar: it.lugar, veces_al_dia: veces, horas: horas };
    if (tipo === "ciclos") {
      checkDias(it.dias, cicloDias, farmaco);
      out.dias = it.dias.slice();
      return out;
    }
    var desp = it.desplazamientos_dias;
    if (!Array.isArray(desp) || !desp.every(function (d) { return typeof d === "number" && isFinite(d) && Math.floor(d) === d && d >= 0; })) {
      fail(t("Los desplazamientos de {f} deben ser números enteros de 0 o más (días desde el inicio).", { f: farmaco }));
    }
    desp.forEach(function (d, i) {
      if (desp.indexOf(d) !== i) fail(t("El día {d} de las dosis iniciales de {f} está repetido.", { d: d, f: farmaco }));
      if (i > 0 && d < desp[i - 1]) {
        fail(t("Las dosis iniciales de {f} deben ir en orden creciente (hay un {d} después de un {prev}).", { f: farmaco, d: d, prev: desp[i - 1] }));
      }
    });
    var pm = toInt(it.primer_mantenimiento_dia);
    if (pm === null || pm < 0) fail(t("El día del primer mantenimiento de {f} debe ser un entero de 0 o más.", { f: farmaco }));
    if (desp.length && pm <= desp[desp.length - 1]) {
      fail(t("El primer mantenimiento (día {pm}) debe ser posterior a la última dosis inicial (día {last}) de {f}.", { pm: pm, last: desp[desp.length - 1], f: farmaco }));
    }
    var cada = toInt(it.cada_dias);
    if (cada === null || cada < 1) fail(t("El campo \"cada (días)\" de {f} debe ser un entero de 1 o más.", { f: farmaco }));
    out.desplazamientos_dias = desp.slice();
    out.primer_mantenimiento_dia = pm;
    out.cada_dias = cada;
    return out;
  }

  // Construye la pauta a partir del formulario ya interpretado. Pura: no guarda nada ni toca el DOM.
  // form.validada === true (casilla explícita del farmacéutico) la marca «validado» con form.fecha_revision;
  // en cualquier otro caso queda «pendiente» y la hoja lleva el aviso de no entregar.
  function buildRegimen(form) {
    if (!form || typeof form !== "object") fail(t("Formulario vacío."));
    if (form.tipo !== "ciclos" && form.tipo !== "intervalo") fail(t("Elija el tipo de pauta (por ciclos o por intervalo)."));
    if (!Array.isArray(form.items) || !form.items.length) fail(t("Añada al menos un fármaco."));

    var cicloDias = null;
    if (form.tipo === "ciclos") {
      cicloDias = toInt(form.ciclo_dias);
      if (cicloDias === null || cicloDias < 1 || cicloDias > 366) {
        fail(t("La duración del ciclo debe ser un entero entre 1 y 366 días."));
      }
    }
    var items = form.items.map(function (it) { return buildItem(it, form.tipo, cicloDias); });
    var nombre = txt(form.nombre) || items[0].farmaco;

    var validada = form.validada === true;
    var revision = null;
    if (validada) {
      revision = txt(form.fecha_revision);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(revision)) fail(t("Falta la fecha de revisión para marcar la pauta como validada."));
    }

    var r = {
      id: "pauta",
      nombre: nombre,
      linea: t("Pauta propia"),
      estado: validada ? "validado" : "pendiente",
      fecha_revision: revision,
      fuente: validada ? t("Pauta definida y validada por el usuario") : t("Pauta definida por el usuario (sin validar)"),
      ciclos_defecto: 1
    };
    if (!validada) r.supuestos = [t("Pauta definida por el usuario: no ha sido validada frente a ninguna fuente.")];
    if (form.tipo === "intervalo") {
      r.tipo = "intervalo";
      items.forEach(function (it) { it.dosis_totales = 1; });
      r.items = items;
    } else {
      r.fases = [{ desde: 1, hasta: null, duracion: cicloDias, etiqueta: t("Pauta propia"), items: items }];
    }
    return RxData.check(r);
  }

  // Convierte el formulario "de texto" (días como "1-21") en el que espera buildRegimen.
  function formFromText(f) {
    var out = {};
    Object.keys(f).forEach(function (k) { out[k] = f[k]; });
    out.items = (f.items || []).map(function (it) {
      var o = {};
      Object.keys(it).forEach(function (k) { o[k] = it[k]; });
      if (f.tipo === "intervalo") {
        o.desplazamientos_dias = parseDias(it.desplazamientos_dias, { min: 0 });
      } else {
        o.dias = parseDias(it.dias);
      }
      return o;
    });
    return out;
  }

  var EJEMPLOS = {
    biologico: function () {
      return {
        nombre: t("Biológico cada N semanas"), tipo: "intervalo", n: 8,
        items: [{ farmaco: t("Fármaco biológico"), abrev: "Bio", dosis: t("(indique la dosis)"), lugar: "casa_inyeccion",
          desplazamientos_dias: "0,14,28", primer_mantenimiento_dia: "56", cada_dias: "56" }]
      };
    },
    oral21de28: function () {
      return {
        nombre: t("Oral días 1–21 de 28"), tipo: "ciclos", n: 6, ciclo_dias: "28",
        items: [{ farmaco: t("Fármaco oral"), abrev: "Oral", dosis: t("(indique la dosis)"), lugar: "casa", dias: "1-21" }]
      };
    }
  };

  return {
    LUGARES: LUGARES, FUENTE: FUENTE, EJEMPLOS: EJEMPLOS,
    parseDias: parseDias, parseHoras: parseHoras, formFromText: formFromText, buildRegimen: buildRegimen
  };
});
