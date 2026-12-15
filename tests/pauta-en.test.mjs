import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { cargar, cerrar, wait } from "./helpers/idioma.mjs";
import { setValue } from "./helpers/pauta.mjs";

const require = createRequire(import.meta.url);
const I = require("../js/i18n.js");
globalThis.window = { RxI18n: I };
require("../js/i18n/en-pauta.js");
const RxBuilder = require("../js/constructor-pauta.js");
const RxData = require("../js/regimen-data.js");
const RxCima = require("../js/cima.js");
const RxPosologia = require("../js/posologia-ft.js");

const base = (over = {}) => ({ tipo: "ciclos", ciclo_dias: "28", items: [Object.assign({ farmaco: "Drug A", dosis: "10 mg", lugar: "casa", dias: [1, 2] }, over)] });
const msg = (fn) => { try { fn(); } catch (e) { return e.message; } return null; };

test("validación de pautas: en español como siempre y en inglés con RxI18n en inglés", () => {
  I.setLang("es");
  assert.equal(msg(() => RxBuilder.buildRegimen(base({ dosis: "" }))), "Escriba la dosis de Drug A (texto libre, por ejemplo \"40 mg\").");
  assert.equal(msg(() => RxBuilder.buildRegimen(base({ dias: [1, 40] }))), "El día 40 de Drug A está fuera del ciclo (debe estar entre 1 y 28).");
  assert.equal(msg(() => RxBuilder.parseDias("5-2")), "El rango \"5-2\" está al revés: escriba primero el día menor (por ejemplo 1-21).");
  assert.equal(RxBuilder.buildRegimen(base()).linea, "Pauta propia");
  I.setLang("en");
  try {
    assert.equal(msg(() => RxBuilder.buildRegimen(base({ dosis: "" }))), "Enter the dose for Drug A (free text, e.g. “40 mg”).");
    assert.equal(msg(() => RxBuilder.buildRegimen(base({ dias: [1, 40] }))), "Day 40 of Drug A is outside the cycle (it must be between 1 and 28).");
    assert.equal(msg(() => RxBuilder.parseDias("5-2")), "The range \"5-2\" is reversed: write the lower day first (for example 1-21).");
    assert.match(msg(() => RxBuilder.buildRegimen(base({ horas: "08:00, 20:00", veces_al_dia: 3 }))), /^The times for Drug A \(2\) do not match the times per day \(3\)/);
    assert.match(msg(() => RxBuilder.buildRegimen(base({ horas: "25:00" }))), /is not a valid time for Drug A/);
    assert.match(msg(() => RxBuilder.buildRegimen(base({ horas: "08:00, 08:00" }))), /The time 08:00 for Drug A is repeated/);
    assert.match(msg(() => RxBuilder.buildRegimen(base({ lugar: "x" }))), /^Choose the administration location for Drug A/);
    assert.match(msg(() => RxBuilder.buildRegimen({ tipo: "ciclos", ciclo_dias: "0", items: base().items })), /^The cycle length must be/);
    assert.equal(RxBuilder.buildRegimen(base()).linea, "Custom regimen");
    assert.equal(RxBuilder.EJEMPLOS.biologico().items[0].farmaco, "Biologic drug");
    // regimen-data: el nombre del campo es técnico y no se traduce; el motivo sí
    const r = RxBuilder.buildRegimen(base());
    assert.equal(msg(() => RxData.check(Object.assign({}, r, { id: "" }))), "Invalid schema, field 'id': required");
    assert.match(msg(() => RxData.check(Object.assign({}, r, { estado: "x" }))), /^Invalid schema, field 'estado': must be one of validado, pendiente$/);
  } finally { I.setLang("es"); }
  assert.equal(msg(() => RxData.check({})), "Esquema inválido, campo 'id': obligatorio");
});

test("CIMA y posología: mensajes en inglés, la frase de la ficha no se toca", async () => {
  const cima = RxCima.create({ fetch: async () => ({ ok: false, status: 503, text: async () => "" }) });
  I.setLang("en");
  try {
    await assert.rejects(cima.buscarDetalle("alpha"), (e) => /^CIMA responded with an error \(HTTP 503\) while searching for the medicine\.$/.test(e.message) && /^Diagnostics: brand name: HTTP 503, failed; active ingredient: HTTP 503, failed\.$/.test(e.diagnostico));
    await assert.rejects(cima.apartado("123", "4.2"), /CIMA responded with an error \(HTTP 503\) while reading the SmPC\./);
    const r = RxPosologia.extraer("Se inyecta cada 8 semanas.");
    assert.equal(r.propuestas[0].frase, "Se inyecta cada 8 semanas.");
    assert.match(r.propuestas[0].notas, /^Only the frequency has been read;/);
    const x = RxPosologia.extraer("Una vez al día hasta un máximo de dos.");
    assert.equal(x.propuestas.length, 0);
    assert.match(x.avisos[0], /^No regimen was recognized/);
    assert.match(x.avisos.join("|"), /“Una vez al día hasta un máximo de dos\.”: contains “hasta un maximo”/);
    assert.deepEqual(x.avisosDet.map((d) => d.frase), ["", "Una vez al día hasta un máximo de dos."]);
    assert.match(RxPosologia.aBorrador(r.propuestas[0], { nombre: "ALPHA", nregistro: "1" }).origen, /^Draft from the SmPC of ALPHA \(reg\. no\. 1\)/);
  } finally { I.setLang("es"); }
  const r = RxPosologia.extraer("Se inyecta cada 8 semanas.");
  assert.match(r.propuestas[0].notas, /^Solo se ha leído la frecuencia;/);
});

test("pestaña Fármacos en inglés: estados en inglés, textos de la ficha en español con lang=\"es\", y repintado al cambiar de idioma", async () => {
  const dom = await cargar("en");
  const w = dom.window, d = w.document, $ = (id) => d.getElementById(id);
  const txt = (id) => $(id).textContent.replace(/\s+/g, " ").trim();
  w.RxTabs.show("calendario");
  $("sub-btn-farmacos").click();
  for (const id of ["far_estado", "far_diag", "far_resultados", "far_ficha"]) assert.equal($(id).getAttribute("translate"), "no", id);
  $("far_buscar_btn").click();
  assert.equal(txt("far_estado"), "Enter a drug name to search.");
  setValue(dom, $("far_buscar"), "zzz"); $("far_buscar_btn").click(); await wait(80);
  assert.match(txt("far_estado"), /^CIMA returned no medicines for "zzz" \(searched by brand name and by active ingredient\)\./);
  setValue(dom, $("far_buscar"), "alpha"); $("far_buscar_btn").click();
  assert.equal(txt("far_estado"), "Searching CIMA…");
  await wait(80);
  assert.equal(txt("far_estado"), "1 result(s). Choose one to see section 4.2.");
  assert.match(txt("far_diag"), /^Diagnostics: brand name: HTTP 200, 1 item\(s\); active ingredient: HTTP 200, 1 item\(s\)\.$/);
  assert.equal(d.querySelector(".far-elegir").textContent, "View 4.2");
  assert.equal(d.querySelector("#far_resultados strong").getAttribute("lang"), "es");
  d.querySelector(".far-elegir").click(); await wait(100);
  assert.equal(txt("far_estado"), "Section 4.2 loaded. Always check the text in the official SmPC.");
  assert.equal($("far_texto").getAttribute("lang"), "es");
  assert.equal($("far_texto").textContent, "Se inyecta cada 8 semanas.");
  assert.equal($("far_proponer").textContent, "Propose regimen");
  assert.equal($("far_ficha").getAttribute("aria-label"), "Section 4.2 of the SmPC");
  $("far_proponer").click();
  assert.equal(txt("far_estado"), "1 regimen proposal(s). Check each one against the SmPC sentence.");
  const fr = d.querySelector(".far-frase");
  assert.equal(fr.getAttribute("lang"), "es");
  assert.equal(fr.textContent, "Se inyecta cada 8 semanas.");
  assert.match(d.querySelector(".far-propuesta .tiny").textContent, /^Interval: every 56 days\.$/);
  assert.equal(d.querySelector(".far-propuesta button").textContent, "Use in calendar");
  // Cambio de idioma en caliente: se repinta en español y no se pierde nada
  w.RxI18n.setLang("es"); await wait(40);
  assert.equal(txt("far_estado"), "1 propuesta(s) de pauta. Compruebe cada una con la frase de la ficha.");
  assert.equal(d.querySelector(".far-propuesta .tiny").textContent, "Intervalo: cada 56 días.");
  assert.equal(d.querySelector(".far-elegir").textContent, "Ver 4.2");
  assert.equal($("far_texto").textContent, "Se inyecta cada 8 semanas.");
  assert.equal($("far_ficha").getAttribute("aria-label"), "Apartado 4.2 de la ficha técnica");
  assert.equal($("far_buscar").value, "alpha");
  w.RxI18n.setLang("en"); await wait(40);
  assert.equal(txt("far_estado"), "1 regimen proposal(s). Check each one against the SmPC sentence.");
  assert.deepEqual(dom.errors, []);
  cerrar(dom);
});

test("desplegable de fármacos en inglés", async () => {
  const dom = await cargar("en");
  const w = dom.window, d = w.document;
  w.RxTabs.show("calendario"); d.getElementById("sub-btn-calendario").click();
  const f = d.querySelector('[data-f="farmaco"]'); f.focus();
  setValue(dom, f, "zzz"); await wait(600);
  const lista = f.closest("label,div").querySelector(".far-combo");
  assert.equal(lista.getAttribute("translate"), "no");
  assert.equal(lista.textContent, "No results in CIMA. You can type the drug name by hand.");
  setValue(dom, f, "alpha"); await wait(600);
  assert.equal(lista.querySelector("strong").getAttribute("lang"), "es");
  assert.deepEqual(dom.errors, []);
  cerrar(dom);
});
