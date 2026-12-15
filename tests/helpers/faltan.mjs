// Uso:  node tests/helpers/faltan.mjs [zona]      (zona = prefijo, p. ej. «tab-guia», «topbar», «tab-calendario»)
// Lista los textos ESTÁTICOS de la interfaz que aún no tienen traducción al inglés, con su zona de la página y la etapa
// del recorrido en que aparecen («carga» = nada más abrir la página). No es una prueba: es una ayuda para traducir.
import { cargar, ejercitar, cerrar } from "./idioma.mjs";

const filtro = process.argv[2] || "";
const dom = await cargar("es");
const I = dom.window.RxI18n;
const vistos = new Map();

function zona(c) {
  const el = c.el || c.node.parentElement;
  if (!el) return "?";
  if (el.closest("head")) return "head";
  if (el.closest("noscript")) return "noscript";
  if (el.closest(".topbar")) return "topbar";
  if (el.closest(".siteFooter")) return "footer";
  const p = el.closest("[role=tabpanel]");
  if (p) {
    const sub = el.closest(".cal-subpanel");
    return p.id + (sub ? "/" + sub.id : "");
  }
  return "otra";
}
function recoger(etapa) {
  for (const c of I._candidates(dom.window.document.documentElement)) {
    if (I.has(c.key) || vistos.has(c.key)) continue;
    vistos.set(c.key, { etapa, zona: zona(c), kind: c.kind + (c.attr ? ":" + c.attr : "") });
  }
}
recoger("carga");
await ejercitar(dom, async (d, etapa) => recoger(etapa));
cerrar(dom);

const filas = [...vistos].filter(([, v]) => v.zona.startsWith(filtro));
const porZona = {};
for (const [, v] of filas) porZona[v.zona + " · " + v.etapa.split(":")[0]] = (porZona[v.zona + " · " + v.etapa.split(":")[0]] || 0) + 1;
console.log(`Sin traducir: ${filas.length} claves${filtro ? " (zona «" + filtro + "*»)" : ""}`);
console.log("Por zona · etapa:", JSON.stringify(porZona, null, 1));
for (const [k, v] of filas) console.log(JSON.stringify({ zona: v.zona, etapa: v.etapa, tipo: v.kind, es: k }));
