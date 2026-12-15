import test from "node:test";
import assert from "node:assert/strict";
import { cargar, cerrar, wait } from "./helpers/idioma.mjs";
import { definirPauta, setValue } from "./helpers/pauta.mjs";

const pauta = {
  tipo: "ciclos", ciclo_dias: 28, inicio: "2026-11-21", n: 3,
  items: [
    { farmaco: "Drug A", abrev: "DrA", dosis: "10 mg", lugar: "hospital", dias: "1,6", horas: "09:30" },
    { farmaco: "Drug B", abrev: "DrB", dosis: "5 mg", lugar: "casa", dias: "1-14", horas: "08:00, 20:00" },
    { farmaco: "Drug C", abrev: "DrC", dosis: "1 mg", lugar: "casa_inyeccion", dias: "3", veces_al_dia: "2" },
  ],
};
const txt = (el) => el.textContent.replace(/\s+/g, " ").trim();

test("calendario en inglés: avisos, festivos de EE. UU., meses, días, tooltips, retrasos y recortes", async () => {
  const dom = await cargar("en");
  const w = dom.window, d = w.document, $ = (id) => d.getElementById(id);
  w.RxTabs.show("calendario");
  definirPauta(dom, pauta);
  await wait(60);
  const av = txt($("cal_avisos"));
  assert.match(av, /Hospital visits on a weekend or holiday:/);
  assert.match(av, /Sat Nov 21/);
  assert.match(av, /Thanksgiving/);
  assert.doesNotMatch(av, /Navidad|Nochebuena|Acción de Gracias|fin de semana/);
  assert.match(av, /Regimen pending validation/);
  assert.match(txt($("cal_resumen_txt")), /pending validation$/);
  const meses = txt($("cal_meses"));
  assert.match(meses, /November 2026/);
  assert.match(meses, /December 2026/);
  assert.doesNotMatch(meses, /Noviembre|Diciembre/);
  assert.equal(Array.from(d.querySelector(".mes-grid").querySelectorAll(".cab")).map((c) => c.textContent).join(" "), "M T W T F S S");
  assert.match(meses, /HOSPITAL/);
  const tips = Array.from(d.querySelectorAll(".pildora")).map((p) => p.title);
  assert.ok(tips.some((x) => /^Drug B · 5 mg · 2 times per day · at 08:00 and 20:00$/.test(x)), tips.join("|"));
  assert.ok(tips.some((x) => /^Drug C · 1 mg · 2 times per day$/.test(x)));
  assert.ok(d.querySelector('.dia.festivo[title="Thanksgiving Day"]') || d.querySelector(".dia.festivo"));
  // retrasos
  assert.match(txt($("cal_retrasos")), /Delay C2 \(days\)/);
  // ajuste de ciclos
  setValue(dom, $("cal_ciclos"), "0");
  assert.match(txt($("cal_avisos")), /Cycles value adjusted\. You entered “0”; 1 scheduled/);
  setValue(dom, $("cal_ciclos"), "3");
  // recorte por el tope de 60 ciclos
  setValue(dom, $("cal_indefinida"), true, "change");
  setValue(dom, $("cal_hasta"), "2031-12-31", "change");
  assert.match(txt($("cal_avisos")), /Calendar truncated at \d\d\/\d\d\/\d{4}\./);
  setValue(dom, $("cal_hasta"), "2026-11-01", "change");
  assert.match(txt($("cal_avisos")), /The start date is after “Calendar through” \(11\/01\/2026\)/);
  assert.deepEqual(dom.errors, []);
  cerrar(dom);
});

test("calendario: ES → EN → ES conserva la pauta escrita y repinta en cada idioma", async () => {
  const dom = await cargar("es");
  const w = dom.window, d = w.document, $ = (id) => d.getElementById(id);
  w.RxTabs.show("calendario");
  definirPauta(dom, pauta);
  await wait(60);
  const campo = d.querySelector('[data-f="farmaco"]');
  const esAv = txt($("cal_avisos"));
  assert.match(esAv, /Visitas al hospital en fin de semana o festivo/);
  assert.doesNotMatch(esAv, /Thanksgiving/);
  const retraso = d.querySelector('[data-delay="2"]');
  setValue(dom, retraso, "3");
  w.RxI18n.setLang("en"); await wait(60);
  assert.equal(d.querySelector('[data-f="farmaco"]'), campo, "el campo no se recrea");
  assert.equal(campo.value, "Drug A");
  assert.equal(d.querySelector('[data-f="horas"]').value, "09:30");
  assert.equal($("cal_inicio").value, "2026-11-21");
  assert.equal(d.querySelector('[data-delay="2"]'), retraso);
  assert.equal(retraso.value, "3");
  assert.match(txt($("cal_avisos")), /Hospital visits on a weekend or holiday/);
  assert.match(txt($("cal_avisos")), /Thanksgiving/);
  assert.match(txt($("cal_retrasos")), /Delay C2 \(days\)/);
  w.RxI18n.setLang("es"); await wait(60);
  assert.equal(campo.value, "Drug A");
  assert.equal(retraso.value, "3");
  assert.match(txt($("cal_retrasos")), /Retraso C2 \(días\)/);
  assert.match(txt($("cal_meses")), /Noviembre 2026/);
  assert.doesNotMatch(txt($("cal_avisos")), /Thanksgiving/);
  assert.deepEqual(dom.errors, []);
  cerrar(dom);
});
