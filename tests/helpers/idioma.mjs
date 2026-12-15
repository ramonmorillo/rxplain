// Utilidades de pruebas de traducción (ES ⇄ EN): arranque, recorrido de todos los flujos y detección de «fugas» de español.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { loadPage } from "./loadPage.mjs";
import { definirPauta, setValue } from "./pauta.mjs";

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const indexUrl = pathToFileURL(path.join(root, "index.html")).href;
export const wait = (ms = 30) => new Promise((r) => setTimeout(r, ms));

// jsdom no implementa scrollIntoView (el código lo usa en varios flujos); fetch de CIMA simulado.
export function respuestaCima() {
  const lista = { resultados: [{ nregistro: "111", nombre: "ALPHADRUG 10 MG TABLETS", pactivos: "alphadrug", formaFarmaceutica: { nombre: "TABLET" }, labtitular: "Lab Inc" }] };
  const ficha = "Se inyecta cada 8 semanas.";
  return (url) => {
    const ok = (b, json) => ({ ok: true, status: 200, text: async () => (json ? JSON.stringify(b) : String(b)) });
    if (/docSegmentado/.test(url)) return ok(ficha);
    if (/nombre=zzz/.test(url) || /practiv1=zzz/.test(url)) return ok({ resultados: [] }, true);
    return ok(lista, true);
  };
}

export async function cargar(lang = "es", extra = {}) {
  const calls = [];
  const dom = await loadPage({
    url: indexUrl + (lang === "en" ? "?lang=en" : ""),
    beforeParse(w) {
      w.Element.prototype.scrollIntoView = function () {};
      const f = respuestaCima();
      w.fetch = async (u) => { calls.push(u); return f(u); };
      if (extra.beforeParse) extra.beforeParse(w);
    },
  });
  dom.calls = calls;
  return dom;
}
export const cerrar = (dom) => { try { dom.window.RxI18n.destroy(); } catch (e) { /* sin núcleo */ } dom.window.close(); };

// ---------------------------------------------------------------- detección de español
const PALABRAS = /\b(el|los|las|del|para|que|sus|por|hasta|desde|cada|también|más|pauta|pautas|ficha|días|veces|toma|tomas|esquema|fármaco|fármacos|paciente|dosis|ciclos?|hospital(?:es)?|calendario|infografía|hoja)\b/i;
const ACENTOS = /[áéíóúñ¿¡ÁÉÍÓÚÑ]/;
const STOP_ES = /\b(el|los|las|del|para|que|sus|por|hasta|desde|cada|también|más|pauta|pautas|ficha|días|veces|toma|tomas|esquema|fármaco|fármacos)\b/i;

// ¿Parece español? (acentos o varias palabras típicas). Se ignoran nombres propios y siglas sueltas.
// Nombres propios y de idioma que llevan tilde aunque el texto sea inglés.
const PROPIOS = /Ramón Morillo|Español|Andalucía|España/g;
export function pareceEspanol(t) {
  const s = String(t).replace(PROPIOS, " ").replace(/\s+/g, " ").trim();
  if (s.length < 3) return false;
  if (ACENTOS.test(s)) return true;
  return STOP_ES.test(s) && /[a-z]{3,}/i.test(s);
}

const SKIP = new Set(["SCRIPT", "STYLE", "SVG", "NOSCRIPT", "TEMPLATE", "TEXTAREA"]);
// Todos los textos visibles y atributos de la página. Se omiten los subárboles con lang distinto de «en»
// (p. ej. el texto de la ficha de CIMA, que llega en español, y el botón «Español») y el contenido que el usuario escribe.
export function textosVisibles(dom) {
  const d = dom.window.document;
  const out = [];
  (function walk(el, ctx) {
    if (el.nodeType !== 1 || SKIP.has(el.tagName.toUpperCase())) return;
    const lang = el.getAttribute("lang");
    if (lang && lang.toLowerCase() !== "en") return;
    for (const a of ["placeholder", "aria-label", "title", "alt"]) {
      const v = el.getAttribute(a);
      if (v && v.trim()) out.push({ texto: v, donde: `<${el.tagName.toLowerCase()}${el.id ? "#" + el.id : ""}> [${a}]` });
    }
    if (el.tagName === "INPUT") return;
    for (let n = el.firstChild; n; n = n.nextSibling) {
      if (n.nodeType === 3 && n.nodeValue.trim()) out.push({ texto: n.nodeValue, donde: `<${el.tagName.toLowerCase()}${el.id ? "#" + el.id : el.className ? "." + String(el.className).split(" ")[0] : ""}>` });
      else if (n.nodeType === 1) walk(n, ctx);
    }
  })(d.body, null);
  d.querySelectorAll("title").forEach((t) => out.push({ texto: t.textContent, donde: "<title>" }));
  d.querySelectorAll("meta[name=description],meta[property='og:title'],meta[property='og:description']").forEach((m) => out.push({ texto: m.getAttribute("content"), donde: "<meta>" }));
  return out;
}
export function fugas(dom, etapa) {
  return textosVisibles(dom).filter((x) => pareceEspanol(x.texto)).map((x) => ({ etapa, texto: x.texto.replace(/\s+/g, " ").trim().slice(0, 110), donde: x.donde }));
}

// ---------------------------------------------------------------- recorrido de la herramienta
// Ejercita todos los flujos con datos NEUTROS (inglés/siglas) y llama a `revisar(dom, etapa)` en cada etapa.
// Sirve igual en español (cobertura de lo que se monta por JS) que en inglés (fugas de español).
export async function ejercitar(dom, revisar) {
  const w = dom.window, d = w.document;
  const $ = (id) => d.getElementById(id);
  const ir = (n) => w.RxTabs.show(n);
  const etapa = async (nombre) => { await wait(60); await revisar(dom, nombre); };

  for (const n of ["inicio", "infografia", "calendario", "guia", "legal"]) { ir(n); await etapa("pestaña " + n); }

  // Infografía: ejemplo, generación, lista de medicamentos, impresión
  ir("infografia");
  $("loadExample").click();
  await etapa("infografía: ejemplo cargado");
  $("generate").click();
  await etapa("infografía: generada");
  w.print = () => {};
  const pr = $("print"); if (pr && !pr.disabled) pr.click();
  await etapa("infografía: impresa");
  setValue(dom, $("cima_query"), "alpha");
  await wait(600);
  await etapa("infografía: búsqueda CIMA");
  $("clearAll").click();
  await etapa("infografía: borrar todo");

  // Calendario: pauta incompleta y mensajes de validación
  ir("calendario");
  await etapa("calendario: vacío");
  setValue(dom, d.querySelector('[data-f="farmaco"]'), "Drug A");
  await etapa("calendario: falta dosis");
  setValue(dom, d.querySelector('[data-f="dosis"]'), "10 mg");
  await etapa("calendario: faltan días");
  for (const [k, v] of [["dias", "1-40"], ["dias", "5-2"], ["dias", "1,1"], ["veces_al_dia", "9"], ["horas", "25:00"], ["horas", "08:00, 08:00"], ["dias", "x"]]) {
    setValue(dom, d.querySelector(`[data-f="${k}"]`), v); await etapa(`calendario: error ${k}=${v}`);
  }
  setValue(dom, d.querySelector('[data-f="veces_al_dia"]'), "1");
  setValue(dom, d.querySelector('[data-f="horas"]'), "");
  setValue(dom, $("cb_tipo"), "intervalo", "change");
  await etapa("calendario: tipo intervalo, faltan datos");
  setValue(dom, $("cb_tipo"), "ciclos", "change");

  // Calendario completo: visita al hospital en sábado y en el Día de Acción de Gracias (festivo US) + horas
  definirPauta(dom, {
    tipo: "ciclos", ciclo_dias: 28, inicio: "2026-11-21", n: 3,
    items: [
      { farmaco: "Drug A", abrev: "DrA", dosis: "10 mg", lugar: "hospital", dias: "1,6", horas: "09:30" },
      { farmaco: "Drug B", abrev: "DrB", dosis: "5 mg", lugar: "casa", dias: "1-14", horas: "08:00, 20:00" },
      { farmaco: "Drug C", abrev: "DrC", dosis: "1 mg", lugar: "casa_inyeccion", dias: "3", veces_al_dia: "2" },
    ],
  });
  await etapa("calendario: pauta con avisos");
  setValue(dom, $("cal_ciclos"), "0"); await etapa("calendario: ciclos ajustados");
  setValue(dom, $("cal_ciclos"), "3");
  setValue(dom, d.querySelector('[data-delay="2"]'), "3"); await etapa("calendario: retraso");
  setValue(dom, $("cal_indefinida"), true, "change"); await etapa("calendario: indefinida");
  setValue(dom, $("cal_hasta"), "2026-11-01", "change"); await etapa("calendario: hasta anterior al inicio");
  setValue(dom, $("cal_hasta"), "", "change"); await etapa("calendario: hasta vacío");
  setValue(dom, $("cal_hasta"), "2027-02-28", "change"); await etapa("calendario: indefinida con hasta");
  setValue(dom, $("cal_indefinida"), false, "change");
  setValue(dom, $("cal_inicio"), "", "change"); await etapa("calendario: sin fecha de inicio");
  setValue(dom, $("cal_inicio"), "2026-11-21", "change");
  setValue(dom, $("cb_validada"), true, "change"); await etapa("calendario: validada");
  setValue(dom, $("cb_validada"), false, "change");
  $("cb_add").click(); await etapa("calendario: fila nueva");
  d.querySelectorAll("[data-quitar]")[3]?.click();
  $("cal_ej_bio").click(); await etapa("calendario: ejemplo biológico");
  $("cal_ej_oral").click(); await etapa("calendario: ejemplo oral");
  definirPauta(dom, { tipo: "ciclos", ciclo_dias: 28, inicio: "2026-11-21", n: 3, items: [{ farmaco: "Drug A", abrev: "DrA", dosis: "10 mg", lugar: "hospital", dias: "1,6", horas: "09:30" }, { farmaco: "Drug B", abrev: "DrB", dosis: "5 mg", lugar: "casa", dias: "1-14", horas: "08:00, 20:00" }] });

  // Informe del paciente: vista previa, impresión
  $("sub-btn-informe").click(); await etapa("informe: vista previa");
  setValue(dom, $("cal_paciente"), "Patient One");
  setValue(dom, $("inf_hospital"), "Test Hospital");
  $("cal_imprimir").click(); await etapa("informe: impresa");
  d.body.removeAttribute("data-printing");
  $("hojaPaciente").hidden = true; $("hojaPaciente").innerHTML = "";

  // Fármacos (CIMA simulada): vacío, sin resultados, resultados, ficha 4.2, propuestas, usar en el calendario
  $("sub-btn-farmacos").click(); await etapa("fármacos: inicial");
  $("far_buscar_btn").click(); await etapa("fármacos: búsqueda vacía");
  setValue(dom, $("far_buscar"), "zzz"); $("far_buscar_btn").click(); await etapa("fármacos: sin resultados");
  setValue(dom, $("far_buscar"), "alpha"); $("far_buscar_btn").click(); await wait(80); await etapa("fármacos: resultados");
  d.querySelector(".far-elegir")?.click(); await wait(100); await etapa("fármacos: ficha 4.2");
  $("far_proponer")?.click(); await wait(60); await etapa("fármacos: propuestas");
  d.querySelector(".far-propuesta button")?.click(); await etapa("fármacos: usado en el calendario");

  // Desplegable de fármacos en el campo Fármaco
  ir("calendario"); $("sub-btn-calendario").click();
  const f = d.querySelector('[data-f="farmaco"]'); f.focus(); setValue(dom, f, "alpha"); await wait(600); await etapa("desplegable: opciones");
  setValue(dom, f, "zzz"); await wait(600); await etapa("desplegable: sin resultados");

  // Reiniciar
  $("cal_reiniciar").click(); await etapa("reiniciar: confirmación");
  $("cal_reinicio_no").click();
}
