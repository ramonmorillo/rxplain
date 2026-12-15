(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.RxData = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var I18n = (typeof module === "object" && module.exports) ? require("./i18n.js") : (typeof self !== "undefined" ? self.RxI18n : undefined);
  function t(s, p) { return I18n ? I18n.t(s, p) : String(s).replace(/\{(\w+)\}/g, function (m, k) { return p && p[k] !== undefined ? p[k] : m; }); }

  var ESTADOS = ["validado", "pendiente"];
  var LUGARES = ["hospital", "casa", "casa_inyeccion"];
  var DURACIONES = ["limitada", "indefinida"];

  // msg ya viene traducido (t()); el campo es el nombre técnico del esquema y no se traduce.
  function fail(field, msg) {
    throw new Error(t("Esquema inválido, campo '{campo}': {motivo}", { campo: field, motivo: msg }));
  }

  function isNum(v) {
    return typeof v === "number" && isFinite(v);
  }

  function nonEmptyStr(v) {
    return typeof v === "string" && v.trim() !== "";
  }

  function checkItemLugar(it) {
    if (!it || typeof it !== "object") fail("items", t("cada item debe ser un objeto"));
    ["farmaco", "abrev", "dosis"].forEach(function (k) {
      if (!nonEmptyStr(it[k])) fail(k, t("obligatorio en cada item (texto no vacío)"));
    });
    if (LUGARES.indexOf(it.lugar) === -1) {
      fail("lugar", t("debe ser uno de {lista} (recibido: {v})", { lista: LUGARES.join(", "), v: it.lugar }));
    }
  }

  function validate(r) {
    if (!r || typeof r !== "object") fail("id", t("el esquema debe ser un objeto"));
    if (!nonEmptyStr(r.id)) fail("id", t("obligatorio"));
    if (!nonEmptyStr(r.nombre)) fail("nombre", t("obligatorio"));
    if (!nonEmptyStr(r.linea)) fail("linea", t("obligatorio"));
    if (ESTADOS.indexOf(r.estado) === -1) fail("estado", t("debe ser uno de {lista}", { lista: ESTADOS.join(", ") }));
    if (!nonEmptyStr(r.fuente)) fail("fuente", t("obligatorio (texto no vacío)"));
    if (r.fecha_revision === null || r.fecha_revision === undefined) {
      if (r.estado !== "pendiente") fail("fecha_revision", t("solo puede ser null si estado es 'pendiente'"));
    } else if (typeof r.fecha_revision !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(r.fecha_revision)) {
      fail("fecha_revision", t("debe tener formato YYYY-MM-DD"));
    }
    if (!isNum(r.ciclos_defecto) || r.ciclos_defecto < 1) fail("ciclos_defecto", t("debe ser un número >= 1"));
    if (r.duracion !== undefined && DURACIONES.indexOf(r.duracion) === -1) {
      fail("duracion", t("debe ser uno de {lista} (recibido: {v})", { lista: DURACIONES.join(", "), v: r.duracion }));
    }
    ["notas", "supuestos"].forEach(function (k) {
      if (r[k] !== undefined && !Array.isArray(r[k])) fail(k, t("debe ser un array de textos"));
    });

    if (r.tipo === "intervalo") {
      if (!Array.isArray(r.items) || !r.items.length) fail("items", t("no puede estar vacío"));
      r.items.forEach(function (it) {
        checkItemLugar(it);
        if (!Array.isArray(it.desplazamientos_dias) ||
            !it.desplazamientos_dias.every(function (d) { return isNum(d) && d >= 0; })) {
          fail("desplazamientos_dias", t("debe ser un array de números >= 0"));
        }
        ["primer_mantenimiento_dia", "cada_dias", "dosis_totales"].forEach(function (k) {
          if (!isNum(it[k])) fail(k, t("debe ser numérico"));
        });
      });
      return;
    }

    if (!Array.isArray(r.fases) || !r.fases.length) fail("fases", t("no puede estar vacío"));
    r.fases.forEach(function (f) {
      if (!isNum(f.desde)) fail("desde", t("obligatorio en cada fase"));
      if (!isNum(f.duracion) || f.duracion < 1 || Math.floor(f.duracion) !== f.duracion) {
        fail("duracion", t("debe ser un entero positivo"));
      }
      if (!nonEmptyStr(f.etiqueta)) fail("etiqueta", t("obligatorio en cada fase"));
      if (!Array.isArray(f.items) || !f.items.length) fail("items", t("no puede estar vacío en cada fase"));
      f.items.forEach(function (it) {
        checkItemLugar(it);
        if (!Array.isArray(it.dias) || !it.dias.length) fail("dias", t("no puede estar vacío"));
        it.dias.forEach(function (d) {
          if (!isNum(d) || Math.floor(d) !== d || d < 1) fail("dias", t("deben ser enteros >= 1"));
          if (d > f.duracion) fail("dias", t("el día {d} supera la duración de la fase ({n})", { d: d, n: f.duracion }));
        });
      });
    });
  }

  // Valida la forma de una pauta (lanza Error con el campo y el motivo). Sin estado: no hay catálogo.
  function check(r) {
    validate(r);
    return r;
  }

  return { check: check };
});
