import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { cargar, cerrar, wait, root } from "./helpers/idioma.mjs";
import { definirPauta } from "./helpers/pauta.mjs";

const norm = (s) => String(s).replace(/\s+/g, " ").trim();
const unesc = (s) => s.replace(/\\"/g, '"').replace(/\\'/g, "'").replace(/\\\\/g, "\\");

// La guía en inglés cita nombres de botones y campos (<b class="ui">). Deben coincidir con lo que muestra la interfaz en inglés.
// La búsqueda EXCLUYE el diccionario de la propia guía (si no, cada etiqueta se encontraría a sí misma).
test("guía en inglés: cada etiqueta de interfaz citada (.ui) existe en la interfaz en inglés", async () => {
  const dom = await cargar("en");
  const d = dom.window.document;
  // Estados que muestran etiquetas generadas: 3 ciclos (campos «Delay C2/C3»), subpestañas, Fármacos con ficha y propuesta
  dom.window.RxTabs.show("calendario");
  definirPauta(dom, { tipo: "ciclos", ciclo_dias: 28, inicio: "2026-11-30", n: 3, items: [{ farmaco: "Drug A", dosis: "1", lugar: "casa", dias: "1" }] });
  await wait(60);
  const clon = d.body.cloneNode(true);
  clon.querySelector("#tab-guia").remove();
  const attrs = Array.from(d.querySelectorAll("[placeholder],[title],[aria-label]")).filter((e) => !e.closest("#tab-guia")).map((e) => [e.getAttribute("placeholder"), e.getAttribute("title"), e.getAttribute("aria-label")].join(" ")).join(" ");
  const diccionarios = fs.readdirSync(path.join(root, "js/i18n")).filter((f) => f !== "en-guia.js").map((f) => unesc(fs.readFileSync(path.join(root, "js/i18n", f), "utf8"))).join("\n");
  const codigo = fs.readdirSync(path.join(root, "js")).filter((f) => f.endsWith(".js")).map((f) => fs.readFileSync(path.join(root, "js", f), "utf8")).join("\n");
  const universo = norm(clon.textContent) + " " + norm(attrs) + " " + norm(diccionarios) + " " + norm(codigo);
  const etiquetas = Array.from(d.querySelectorAll("#tab-guia .ui")).map((e) => norm(e.textContent));
  assert.ok(etiquetas.length >= 40, "la guía en inglés conserva las etiquetas .ui (" + etiquetas.length + ")");
  const faltan = etiquetas.filter((t) => !universo.includes(t));
  cerrar(dom);
  assert.deepEqual(faltan, [], "etiquetas que la guía en inglés cita y la interfaz en inglés no muestra:\n");
});

test("guía en inglés: mismo nº de etiquetas .ui, de secciones y de enlaces del índice que en español", async () => {
  const es = await cargar("es"), en = await cargar("en");
  const cuenta = (dom) => {
    const g = dom.window.document.getElementById("tab-guia");
    return { ui: g.querySelectorAll(".ui").length, secciones: g.querySelectorAll("section[id^='g-']").length, indice: g.querySelectorAll(".guiaToc a").length, tablas: g.querySelectorAll("table").length, filas: g.querySelectorAll("tr").length };
  };
  assert.deepEqual(cuenta(en), cuenta(es));
  // los destinos del índice siguen resolviendo en inglés
  const d = en.window.document;
  for (const a of d.querySelectorAll("#tab-guia a[href^='#g-']")) assert.ok(d.getElementById(a.getAttribute("href").slice(1)), a.getAttribute("href"));
  cerrar(es); cerrar(en);
});
