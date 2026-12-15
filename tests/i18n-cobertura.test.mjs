import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { cargar, cerrar, ejercitar, fugas, pareceEspanol, root, wait } from "./helpers/idioma.mjs";

const norm = (s) => String(s).replace(/\s+/g, " ").trim();
const resumen = (lista, n = 60) => lista.slice(0, n).map((x) => "  - " + (typeof x === "string" ? x : JSON.stringify(x))).join("\n") + (lista.length > n ? `\n  … y ${lista.length - n} más` : "");

// ---------------------------------------------------------------- cobertura
test("cobertura (DOM): todo texto estático de la interfaz, tras recorrer todos los flujos, tiene traducción al inglés", async () => {
  const dom = await cargar("es");
  const I = dom.window.RxI18n;
  const faltan = new Map();
  await ejercitar(dom, async (d, etapa) => {
    for (const c of I._candidates(d.window.document.documentElement)) {
      if (!I.has(c.key) && !faltan.has(c.key)) faltan.set(c.key, etapa + (c.kind === "attr" ? ` [${c.attr}]` : ""));
    }
  });
  cerrar(dom);
  assert.deepEqual([...faltan].map(([k, e]) => `${e}: ${k.slice(0, 140)}`), [], "textos de la interfaz sin traducir (añádalos con RxI18n.addEN en js/i18n/en-*.js, o márquelos translate=\"no\" si son contenido generado que se traduce con t() en el código):\n");
});

test("cobertura (código): cada t(\"…\") del código tiene traducción al inglés", async () => {
  const dom = await cargar("es");
  const I = dom.window.RxI18n;
  const faltan = [];
  for (const f of fs.readdirSync(path.join(root, "js")).filter((x) => x.endsWith(".js") && x !== "i18n.js")) {
    const src = fs.readFileSync(path.join(root, "js", f), "utf8");
    for (const m of src.matchAll(/(?<![\w$.])t\(\s*("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*')/g)) {
      let lit;
      try { lit = m[1][0] === '"' ? JSON.parse(m[1]) : JSON.parse('"' + m[1].slice(1, -1).replace(/\\'/g, "'").replace(/"/g, '\\"') + '"'); } catch (e) { lit = null; }
      if (lit === null) { faltan.push(`${f}: literal ilegible ${m[1].slice(0, 80)}`); continue; }
      if (!I.has(lit)) faltan.push(`${f}: ${lit.slice(0, 120)}`);
    }
  }
  cerrar(dom);
  assert.deepEqual(faltan, [], "cadenas t(…) sin traducción:\n");
});

test("cobertura (código): ningún t(…) se construye por concatenación o plantilla (no se podrían comprobar ni traducir)", () => {
  const malos = [];
  for (const f of fs.readdirSync(path.join(root, "js")).filter((x) => x.endsWith(".js") && x !== "i18n.js")) {
    const src = fs.readFileSync(path.join(root, "js", f), "utf8");
    for (const m of src.matchAll(/(?<![\w$.])t\(\s*(?!["'])([^)\n]{0,60})/g)) {
      if (/^\s*$/.test(m[1])) continue;
      // t(variable) legítimo solo para valores que ya son claves (p. ej. TITLES[name]); se revisa a mano
      if (!/^(TITLES|nombre|msg|texto|k|s|es)\b/.test(m[1].trim())) malos.push(`${f}: t(${m[1].trim()}…`);
    }
    for (const m of src.matchAll(/(?<![\w$.])t\(\s*(["'])(?:(?!\1)[^\\\n]|\\.)*\1\s*\+/g)) malos.push(`${f}: concatenación en t(${m[0].slice(0, 60)}`);
    for (const m of src.matchAll(/(?<![\w$.])t\(\s*`/g)) malos.push(`${f}: plantilla de texto en t(\`…\`)`);
  }
  assert.deepEqual(malos, [], "usos de t() que no son un literal:\n");
});

// ---------------------------------------------------------------- higiene del diccionario
const marcadores = (s) => (String(s).match(/\{\w+\}/g) || []).sort().join(",");
const etiquetas = (s) => (String(s).match(/<\/?[a-zA-Z][^>]*>/g) || []).map((x) => x.replace(/\s+/g, " ")).sort().join("|");

test("higiene: cada traducción conserva marcadores {x}, etiquetas HTML y enlaces del original, y no deja español", async () => {
  const dom = await cargar("es");
  const D = dom.window.RxI18n._dict();
  const mal = [];
  const entradas = Object.entries(D);
  assert.ok(entradas.length > 300, "el diccionario inglés existe y es amplio (" + entradas.length + " entradas)");
  for (const [es, en] of entradas) {
    if (typeof en !== "string" || !en.trim()) { mal.push(`vacía: ${es.slice(0, 80)}`); continue; }
    if (marcadores(es) !== marcadores(en)) mal.push(`marcadores distintos {…}: ${es.slice(0, 70)} → ${en.slice(0, 70)}`);
    if (etiquetas(es) !== etiquetas(en)) mal.push(`etiquetas HTML distintas: ${es.slice(0, 70)} → ${en.slice(0, 70)}`);
    if (en === es && pareceEspanol(es)) mal.push(`sin traducir (igual al español): ${es.slice(0, 80)}`);
    else if (pareceEspanol(en.replace(/<[^>]+>/g, " ")) && !/Español|Ramón|Andalucía|Año Nuevo/.test(en)) mal.push(`el inglés parece español: ${en.slice(0, 90)}`);
  }
  cerrar(dom);
  assert.deepEqual(mal, [], "entradas del diccionario con problemas:\n");
});

// ---------------------------------------------------------------- fugas de español en inglés
test("en inglés no queda español visible en ningún flujo (interfaz, mensajes, calendario, informe, infografía, impresión)", async () => {
  const dom = await cargar("en");
  assert.equal(dom.window.RxI18n.lang(), "en");
  assert.equal(dom.window.document.documentElement.lang, "en");
  const todas = [];
  const vistos = new Set();
  await ejercitar(dom, async (d, etapa) => {
    for (const f of fugas(d, etapa)) { const k = f.texto; if (!vistos.has(k)) { vistos.add(k); todas.push(f); } }
  });
  assert.deepEqual(dom.errors, [], "errores de consola al recorrer la herramienta en inglés");
  cerrar(dom);
  assert.deepEqual(todas.map((f) => `[${f.etapa}] ${f.donde} «${f.texto}»`), [], "texto en español visible en inglés:\n");
});

// ---------------------------------------------------------------- el botón y la reversibilidad
test("el botón cambia de idioma en ambos sentidos, actualiza lang, título y dirección, y no guarda nada", async () => {
  // En file:// replaceState lanza SecurityError (también en un navegador): se registra la llamada para comprobar la lógica
  // de la dirección sin depender del origen. En https (GitHub Pages) sí actualiza la barra de direcciones.
  const dom = await cargar("es", { beforeParse(w) { w.__urls = []; w.history.replaceState = (a, b, u) => { w.__urls.push(String(u)); }; } });
  const w = dom.window, d = w.document;
  const b = d.getElementById("langToggle");
  assert.equal(b.textContent.replace(/\s+/g, " ").trim(), "English");
  assert.equal(b.getAttribute("lang"), "en");
  assert.equal(d.documentElement.lang, "es");
  const tituloEs = d.title;
  b.click();
  assert.equal(w.RxI18n.lang(), "en");
  assert.equal(d.documentElement.lang, "en");
  assert.equal(b.textContent.replace(/\s+/g, " ").trim(), "Español");
  assert.equal(b.getAttribute("lang"), "es");
  assert.equal(b.getAttribute("aria-pressed"), "true");
  assert.notEqual(d.title, tituloEs);
  assert.match(w.__urls.at(-1), /\?lang=en/, "la dirección lleva ?lang=en");
  w.RxTabs.show("calendario");
  assert.notEqual(d.title, tituloEs);
  assert.deepEqual(Array.from(d.querySelectorAll("#tabs [role=tab]")).map((x) => x.textContent.replace(/\s+/g, " ").trim()).filter(Boolean).length, 4);
  b.click();
  assert.equal(w.RxI18n.lang(), "es");
  assert.equal(d.documentElement.lang, "es");
  assert.doesNotMatch(w.__urls.at(-1), /lang=/, "al volver al español se quita ?lang");
  assert.equal(b.textContent.replace(/\s+/g, " ").trim(), "English");
  assert.equal(d.cookie === "" || d.cookie === undefined, true);
  assert.deepEqual(dom.errors, []);
  cerrar(dom);
});

test("ida y vuelta ES → EN → ES deja exactamente el mismo texto visible y no pierde lo que el usuario escribió", async () => {
  const dom = await cargar("es");
  const w = dom.window, d = w.document;
  w.RxTabs.show("calendario");
  const set = (el, v) => { el.value = v; el.dispatchEvent(new w.Event("input", { bubbles: true })); };
  set(d.querySelector('[data-f="farmaco"]'), "Dr"); // 2 letras: no abre el desplegable de CIMA (cuya respuesta llegaría después de la primera «foto») set(d.querySelector('[data-f="dosis"]'), "10 mg"); set(d.querySelector('[data-f="dias"]'), "1-3");
  set(d.getElementById("cal_inicio"), "2026-11-30");
  await wait(40);
  const texto = () => norm(d.body.textContent) + "|" + Array.from(d.querySelectorAll("[placeholder],[title],[aria-label]")).map((e) => [e.getAttribute("placeholder"), e.getAttribute("title"), e.getAttribute("aria-label")].join("~")).join("|");
  const antes = texto();
  w.RxI18n.setLang("en"); await wait(40);
  assert.notEqual(texto(), antes, "en inglés cambia");
  assert.equal(d.querySelector('[data-f="farmaco"]').value, "Dr", "lo escrito se conserva");
  assert.equal(d.getElementById("cal_inicio").value, "2026-11-30");
  w.RxI18n.setLang("es"); await wait(40);
  assert.equal(texto(), antes, "al volver al español queda exactamente igual");
  assert.deepEqual(dom.errors, []);
  cerrar(dom);
});
