import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { JSDOM } from "jsdom";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = fs.readFileSync(path.join(root, "js/i18n.js"), "utf8");
const wait = (ms = 20) => new Promise((r) => setTimeout(r, ms));

// Página mínima con el núcleo cargado y un diccionario de prueba.
function pagina(body, url = "http://localhost/") {
  const dom = new JSDOM(`<!doctype html><html lang="es"><head><title>Hola mundo</title><meta name="description" content="Una descripción"></head><body>${body}</body></html>`, { url, runScripts: "outside-only", pretendToBeVisual: true });
  dom.window.eval(src);
  dom.window.RxI18n.addEN({
    "Hola mundo": "Hello world", "Una descripción": "A description",
    "Guardar": "Save", "Nombre": "Name", "Escriba aquí": "Type here", "Cerrar": "Close", "Opción uno": "Option one",
    "Esto es <b>importante</b> y <a href=\"#x\">este enlace</a>.": "This is <b>important</b> and <a href=\"#x\">this link</a>.",
    "Texto nuevo": "New text", "Hasta {n} elementos": "Up to {n} items",
  });
  return dom;
}
const I = (dom) => dom.window.RxI18n;
const cerrar = (dom) => { I(dom).destroy(); dom.window.close(); };

test("por defecto es español y t() no cambia nada; el idioma sale de ?lang=en y nunca del navegador ni del almacenamiento", async () => {
  const dom = pagina("<p>Guardar</p>");
  assert.equal(I(dom).lang(), "es");
  assert.equal(I(dom).t("Hasta {n} elementos", { n: 3 }), "Hasta 3 elementos");
  assert.equal(I(dom).region(), "ES");
  cerrar(dom);
  const en = pagina("<p>Guardar</p>", "http://localhost/?lang=en");
  assert.equal(I(en)._initial(), "en");
  const raro = pagina("<p>Guardar</p>", "http://localhost/?lang=fr");
  assert.equal(I(raro)._initial(), "es", "un idioma no soportado vuelve al español");
  // el idioma del navegador no lo cambia (los hospitales tienen Chrome en inglés)
  const nav = pagina("<p>Guardar</p>");
  Object.defineProperty(nav.window.navigator, "language", { value: "en-US" });
  assert.equal(I(nav)._initial(), "es");
  for (const d of [en, raro, nav]) cerrar(d);
});

test("traduce unidades con marcas en línea, texto suelto de contenedores con controles, atributos y <select>", async () => {
  const dom = pagina(`<main>
    <p>Esto es <b>importante</b> y <a href="#x">este enlace</a>.</p>
    <label>Nombre <input id="i" placeholder="Escriba aquí"></label>
    <textarea id="t" placeholder="Escriba aquí"></textarea>
    <button id="b" title="Cerrar">Guardar</button>
    <select id="s"><option>Opción uno</option></select>
  </main>`);
  const d = dom.window.document;
  I(dom).setLang("en");
  assert.equal(d.documentElement.lang, "en");
  assert.equal(d.querySelector("p").innerHTML, 'This is <b>important</b> and <a href="#x">this link</a>.');
  assert.match(d.querySelector("label").textContent, /^\s*Name\s*$/);
  assert.equal(d.getElementById("i").getAttribute("placeholder"), "Type here");
  assert.equal(d.getElementById("t").getAttribute("placeholder"), "Type here");
  assert.equal(d.getElementById("b").textContent, "Save");
  assert.equal(d.getElementById("b").getAttribute("title"), "Close");
  assert.equal(d.querySelector("option").textContent, "Option one");
  assert.equal(d.title, "Hello world");
  assert.equal(d.querySelector("meta[name=description]").getAttribute("content"), "A description");
  assert.equal(I(dom).region(), "US");
  cerrar(dom);
});

test("volver al español restaura el DOM original exacto, incluidos nodos de texto y atributos", async () => {
  const dom = pagina(`<main><p>Esto es <b>importante</b> y <a href="#x">este enlace</a>.</p><label>Nombre <input placeholder="Escriba aquí"></label><button>Guardar</button></main>`);
  const d = dom.window.document;
  const antes = d.documentElement.outerHTML;
  I(dom).setLang("en");
  assert.notEqual(d.documentElement.outerHTML, antes);
  I(dom).setLang("es");
  assert.equal(d.documentElement.outerHTML.replace(' lang="es"', ""), antes.replace(' lang="es"', ""));
  assert.equal(d.documentElement.lang, "es");
  I(dom).setLang("en"); I(dom).setLang("es"); I(dom).setLang("en");
  assert.equal(d.querySelector("button").textContent, "Save", "se puede alternar varias veces");
  cerrar(dom);
});

test("lo que JS añade o cambia después también se traduce (observador), sin bucles, y se revierte", async () => {
  const dom = pagina(`<main id="m"><p id="p">Texto nuevo</p></main>`);
  const d = dom.window.document;
  I(dom).setLang("en");
  assert.equal(d.getElementById("p").textContent, "New text");
  // nodo nuevo
  const b = d.createElement("button"); b.textContent = "Guardar"; d.getElementById("m").appendChild(b);
  // cambio de contenido de un elemento existente
  d.getElementById("p").textContent = "Cerrar";
  // atributo nuevo
  const inp = d.createElement("input"); d.getElementById("m").appendChild(inp); inp.setAttribute("placeholder", "Nombre");
  await wait();
  assert.equal(b.textContent, "Save");
  assert.equal(d.getElementById("p").textContent, "Close");
  assert.equal(inp.getAttribute("placeholder"), "Name");
  // el texto sin traducción queda en español y no entra en bucle
  d.getElementById("p").textContent = "Frase sin traducción";
  await wait();
  assert.equal(d.getElementById("p").textContent, "Frase sin traducción");
  I(dom).setLang("es");
  assert.equal(b.textContent, "Guardar");
  assert.equal(inp.getAttribute("placeholder"), "Nombre");
  // en español el observador no toca nada
  b.textContent = "Cerrar"; await wait();
  assert.equal(b.textContent, "Cerrar");
  cerrar(dom);
});

test('translate="no" protege el contenido del usuario y los documentos generados', async () => {
  const dom = pagina(`<main><div id="doc" translate="no"><p>Guardar</p><p>Nombre</p></div><p>Guardar</p></main>`);
  const d = dom.window.document;
  I(dom).setLang("en");
  assert.equal(d.querySelector("#doc p").textContent, "Guardar");
  assert.equal(d.querySelectorAll("main > p")[0].textContent, "Save");
  // contenido añadido dentro de la zona protegida tampoco se toca
  const p = d.createElement("p"); p.textContent = "Nombre"; d.getElementById("doc").appendChild(p);
  await wait();
  assert.equal(p.textContent, "Nombre");
  cerrar(dom);
});

test("onChange avisa a los módulos en ambos sentidos; has() y las claves canónicas", async () => {
  const dom = pagina("<p>Guardar</p>");
  const log = [];
  I(dom).onChange((l) => log.push(l));
  I(dom).setLang("en"); I(dom).setLang("en"); I(dom).setLang("es");
  assert.deepEqual(log, ["en", "es"], "solo cuando cambia");
  assert.equal(I(dom).has("Guardar"), true);
  assert.equal(I(dom).has("Frase sin traducción"), false);
  assert.equal(I(dom).has("123 — 45%"), true, "sin letras no necesita traducción");
  I(dom).addKeep(["RxPlain"]);
  assert.equal(I(dom).has("RxPlain"), true);
  // la clave HTML se canoniza como la serializa el navegador (comillas, espacios)
  assert.equal(I(dom).has("Esto es   <b>importante</b>  y <a href='#x'>este enlace</a>."), true);
  cerrar(dom);
});

test("t() con parámetros no inventa texto y mantiene los marcadores que falten", async () => {
  const dom = pagina("<p>Guardar</p>");
  I(dom).setLang("en");
  assert.equal(I(dom).t("Hasta {n} elementos", { n: 5 }), "Up to 5 items");
  assert.equal(I(dom).t("Hasta {n} elementos"), "Up to {n} items");
  assert.equal(I(dom).t("Nada de esto está en el diccionario {x}", { x: "ok" }), "Nada de esto está en el diccionario ok");
  cerrar(dom);
});
