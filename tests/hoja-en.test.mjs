import test from "node:test";
import assert from "node:assert/strict";
import { loadPage } from "./helpers/loadPage.mjs";
import { definirPauta, setValue, PAUTA_REF } from "./helpers/pauta.mjs";
import { pareceEspanol } from "./helpers/idioma.mjs";

// Hoja del paciente en inglés: pauta fija (PAUTA_REF desde el jueves 2026-11-19, para que una visita caiga en Thanksgiving, 2026-11-26).
async function preparar() {
  const dom = await loadPage();
  const w = dom.window, d = w.document;
  w.RxCalendar.hoy = () => "2026-11-23";
  w.print = () => {};
  definirPauta(dom, { ...PAUTA_REF, inicio: "2026-11-19", n: 2 });
  setValue(dom, d.getElementById("cal_paciente"), "Patient One");
  setValue(dom, d.getElementById("inf_hospital"), "Test Hospital");
  return dom;
}
const texto = (html) => html.replace(/<[^>]+>/g, " ").replace(/&[a-z#0-9]+;/g, " ").replace(/\s+/g, " ").trim();

test("hoja en inglés: fechas MM/DD/YYYY, días y meses en inglés, banner y textos fijos", async () => {
  const dom = await preparar();
  const w = dom.window, d = w.document;
  const es = d.getElementById("informe_preview").innerHTML;
  assert.ok(es.includes("ESQUEMA PENDIENTE DE VALIDACIÓN — NO ENTREGAR AL PACIENTE") && es.includes("Sus próximas administraciones"));
  w.RxI18n.setLang("en");
  const prev = d.getElementById("informe_preview").innerHTML;
  const t = texto(prev);
  assert.ok(t.includes("REGIMEN PENDING VALIDATION — DO NOT GIVE TO THE PATIENT"), "banner");
  assert.ok(!prev.includes("NO ENTREGAR"));
  for (const frase of ["Your treatment calendar", "Your upcoming doses", "Medication at home", "Days you need to come to the hospital", "How to read the calendar", "Come to the hospital that day.", "Page 1 of"])
    assert.ok(t.includes(frase), frase);
  assert.ok(t.includes("Thursday") && t.includes("November 2026") && t.includes("December 2026"), "días y meses en inglés");
  assert.ok(/Thu Nov 19, 2026/.test(t), "fecha corta");
  assert.ok(/Thursday, Nov 19, 2026/.test(t), "fecha larga");
  assert.ok(!/\b(lunes|jueves|noviembre|diciembre|Noviembre|Diciembre)\b/.test(t));
  assert.ok(!/\d{2}\/\d{2}\/\d{4}/.test(t) || /\b(0\d|1[0-2])\/[0-3]\d\/20\d\d\b/.test(t));
  // Fecha numérica de la pauta indefinida: MM/DD/YYYY
  setValue(dom, d.getElementById("cal_indefinida"), true, "change");
  setValue(dom, d.getElementById("cal_hasta"), "2027-02-28", "change");
  const t2 = texto(d.getElementById("informe_preview").innerHTML);
  assert.ok(t2.includes("Ongoing regimen:") && t2.includes("This calendar runs through 02/28/2027."), t2.slice(0, 600));
  // Vuelta a español: como al principio
  setValue(dom, d.getElementById("cal_indefinida"), false, "change");
  w.RxI18n.setLang("es");
  assert.equal(d.getElementById("informe_preview").innerHTML.includes("Sus próximas administraciones"), true);
  assert.ok(!d.getElementById("informe_preview").innerHTML.includes("Your upcoming"));
  assert.deepEqual(dom.errors, []);
  w.RxI18n.destroy(); w.close();
});

test("hoja en inglés: festivo de EE. UU. señalado (Thanksgiving) y no el festivo español", async () => {
  const dom = await preparar();
  const w = dom.window, d = w.document;
  w.RxI18n.setLang("en");
  const prev = d.getElementById("informe_preview");
  const celda = (iso) => prev.querySelector(`.hoja-dia[data-date="${iso}"]`);
  assert.ok(celda("2026-11-26").classList.contains("hoja-festivo"), "Thanksgiving");
  assert.ok(celda("2026-11-26").classList.contains("hoja-dia-hospital"));
  assert.ok(celda("2026-11-26").querySelector(".hoja-alerta"), "visita en festivo: aviso ⚠");
  assert.ok(celda("2026-12-25").classList.contains("hoja-festivo"), "Christmas");
  for (const iso of ["2026-12-08", "2026-12-06", "2026-11-19"]) assert.ok(!celda(iso).classList.contains("hoja-festivo"), "festivo español " + iso);
  assert.ok(texto(prev.innerHTML).includes("Holiday"));
  // En español, al revés
  w.RxI18n.setLang("es");
  const celdaEs = (iso) => d.getElementById("informe_preview").querySelector(`.hoja-dia[data-date="${iso}"]`);
  assert.ok(celdaEs("2026-12-08").classList.contains("hoja-festivo"), "Inmaculada");
  assert.ok(!celdaEs("2026-11-26").classList.contains("hoja-festivo"));
  assert.deepEqual(dom.errors, []);
  w.RxI18n.destroy(); w.close();
});

test("hoja en inglés: la hoja impresa sale traducida en origen y sin español residual; el texto del usuario no se traduce", async () => {
  const dom = await preparar();
  const w = dom.window, d = w.document;
  w.RxI18n.setLang("en");
  setValue(dom, d.getElementById("cal_paciente"), "Patient One");
  d.getElementById("cal_imprimir").click();
  const html = d.getElementById("hojaPaciente").innerHTML;
  const t = texto(html);
  assert.ok(t.includes("DO NOT GIVE TO THE PATIENT") && t.includes("Patient One") && t.includes("Test Hospital") && t.includes("Lenalidomida") && t.includes("Pauta de referencia"));
  assert.ok(t.includes("Home:") && t.includes("Hospital Pharmacy Service") && t.includes("Which days") && t.includes("Times per day"));
  assert.ok(/1 time per day/.test(t) && /Which days/.test(t));
  // Sin español: se quitan los datos que escribió el usuario (nombre de pauta y fármacos)
  const limpio = t.replace(/Pauta de referencia|Pauta propia|Lenalidomida|Daratumumab SC/g, " ");
  const frases = limpio.split(/(?<=[.:])\s+|\s{2,}/).filter((x) => pareceEspanol(x));
  assert.deepEqual(frases, []);
  d.body.removeAttribute("data-printing");
  assert.deepEqual(dom.errors, []);
  w.RxI18n.destroy(); w.close();
});

test("hoja en inglés: las páginas son las mismas que en español", async () => {
  const dom = await preparar();
  const w = dom.window, d = w.document;
  const pags = (h) => (h.match(/class="hoja-pagina /g) || []).length;
  const nEs = pags(d.getElementById("informe_preview").innerHTML);
  w.RxI18n.setLang("en");
  assert.equal(pags(d.getElementById("informe_preview").innerHTML), nEs);
  w.RxI18n.destroy(); w.close();
});
