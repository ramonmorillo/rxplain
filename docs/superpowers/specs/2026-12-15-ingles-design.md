# RxPlain 2.1: versión en inglés — diseño

Fecha: 2026-12-15 · Estado: aprobado por Ramón («simplemente un botón donde puedan usar la herramienta en inglés, además de en español»; destinatarios: colaboradores de EE. UU.)

## Intención
Que colaboradores de EE. UU. usen **toda** la herramienta en inglés (interfaz, guía, aviso legal y los documentos que se imprimen), con un botón **English / Español** en la barra superior. El español sigue siendo el idioma por defecto y no puede cambiar.

## Objetivos / no objetivos / anti-objetivos
- Objetivos: botón en la barra superior; todo el texto visible en inglés; documentos impresos en inglés; festivos de EE. UU. en los avisos; enlace compartible.
- No objetivos: traducir el contenido que escribe el usuario ni las fichas de CIMA (llegan en español); más idiomas (la arquitectura lo permitiría); detección automática del idioma del navegador.
- **Anti-objetivos (fallo aunque «funcione»)**: que el español cambie (ni una letra, ni lo impreso); que quede español visible en inglés; que se guarde el idioma en el navegador (se declara «sin almacenamiento»); que el cambio de idioma borre lo que el usuario ha escrito.

## Decisiones
- **Defecto = español siempre.** El inglés se activa con `?lang=en` (enlace compartible) o con el botón; el botón actualiza la dirección con `history.replaceState`. **No** se usa el idioma del navegador (los PC de hospital suelen tener el navegador en inglés) **ni** almacenamiento local (privacidad).
- **Clave = texto en español.** Con `lang="es"` no se transforma nada, por construcción: el español no puede cambiar. Cada traducción vive en `js/i18n/en-<zona>.js` (`RxI18n.addEN({"español": "english"})`).
- **Dos mecanismos** (`js/i18n.js`):
  1. *Texto estático* (index.html y plantillas que monta JS): recorrido del DOM al cambiar de idioma + `MutationObserver` para lo que se añade después. Unidad de traducción = elemento con solo texto y marcas en línea (clave: su `innerHTML` normalizado), nodo de texto suelto de un contenedor con controles, o atributo (`placeholder`, `aria-label`, `title`, `alt`, `meta content`). Se revierte exactamente al volver a español.
  2. *Texto generado en ejecución* (mensajes, avisos, nombres de meses y días, y **todo lo que se imprime**): `t("texto {x}", {x: valor})` en el código. Los contenedores de contenido generado o del usuario llevan `translate="no"` para que el recorrido no los toque. Lo impreso se traduce en origen (el observador es asíncrono y `window.print()` es síncrono).
- **Festivos**: en inglés se usan los **festivos federales de EE. UU.** (día «observado» si cae en sábado/domingo) en lugar de los de España; sin festivos estatales/locales. `RxEngine.holidayName(iso, RxI18n.region())`.
- **Fechas**: en inglés, numéricas `MM/DD/YYYY`, días y meses en inglés; horas 24 h tal como se escriben.
- **Cambiar de idioma no pierde datos**: se traduce en caliente y los módulos se repintan (`RxI18n.onChange`).

## Convenciones de código (para quien traduzca)
1. **El español no se toca.** Existe una batería de tests (≥ 250) que fija el español; si un cambio la rompe, está mal.
2. **Texto generado** → `t("Frase completa con {marcadores}", { marcadores: valores })`. El primer argumento debe ser un **literal** (sin `+`, sin plantillas `` ` ``): así se puede comprobar y traducir. Frases enteras, nunca fragmentos pegados (el orden de las palabras cambia en inglés). Los valores que se inserten en HTML se escapan como antes (`esc()`).
   - Módulos del navegador: `var t = function (s, p) { return window.RxI18n.t(s, p); };`
   - Módulos UMD que también se ejecutan en Node: `var I18n = (typeof module === "object" && module.exports) ? require("./i18n.js") : root.RxI18n; function t(s, p) { return I18n ? I18n.t(s, p) : String(s).replace(/\{(\w+)\}/g, function (m, k) { return p && p[k] !== undefined ? p[k] : m; }); }`
3. **Listas de idioma** (días, meses): `RxI18n.pick(arrayES, arrayEN)`; fechas numéricas: según `RxI18n.lang()`.
4. **Plantillas estáticas montadas por JS** (etiquetas, placeholders, títulos): pueden quedar en español en el código; el recorrido las traduce. Si se vuelven a crear más tarde (filas nuevas…) también (observador).
5. **Contenedores de contenido generado**: `translate="no"` y traducción en origen con `t()`.
6. Contenido que llega de fuera en español (texto de la ficha de CIMA, nombres de medicamentos): se marca con `lang="es"` para accesibilidad y para que la prueba de fugas lo ignore.
7. Diccionario: una entrada por clave exacta; marcadores `{x}` y etiquetas/enlaces HTML idénticos al original; sin dejar español en el valor.
8. Hacia el usuario, el español de siempre; si una cadena se edita, hay que actualizar su clave en el diccionario (la prueba de cobertura lo detecta).

## Glosario (inglés de EE. UU., coherente en toda la herramienta)
| Español | Inglés |
|---|---|
| RxPlain, CIMA, AEMPS | (igual). Primera mención útil: «CIMA (the Spanish Medicines Agency's drug database)» |
| Infografía | Infographic · pestaña/herramienta: «Infographic» |
| Calendario (herramienta) | Calendar · título: «Treatment calendar» |
| Guía de uso | User guide |
| Aviso legal y propiedad / Privacidad | Legal notice and ownership / Privacy |
| Farmacia Hospitalaria | Hospital Pharmacy |
| farmacéutico de hospital | hospital pharmacist |
| paciente | patient |
| pauta | regimen (pauta propia → «custom regimen») |
| Pauta indefinida | Ongoing regimen |
| ciclo / ciclos | cycle / cycles |
| dosis (texto libre) | dose (free text) |
| toma / tomas | dose (intake) / doses · «veces al día» → «times per day» |
| administración / próximas administraciones | administration / «Your upcoming doses» (hoja del paciente) |
| Lugar: Casa (oral) / Casa (inyección) / Hospital | Home (oral) / Home (injection) / Hospital |
| Horas (opcional) | Times of day (optional) |
| Fármaco / Abreviatura | Drug / Abbreviation |
| Nombre de la pauta (opcional) | Regimen name (optional) |
| ficha técnica | SmPC (summary of product characteristics) · prospecto → patient leaflet |
| apartado 4.2 | section 4.2 |
| pendiente de validación / validada | pending validation / validated |
| NO ENTREGAR AL PACIENTE | DO NOT GIVE TO THE PATIENT |
| Empezar de nuevo | Start over |
| Retraso C2 (días) | Delay C2 (days) |
| Calendario recortado hasta… | Calendar truncated at… |
| visita al hospital en fin de semana o festivo | hospital visit on a weekend or holiday |
| Medicación en casa / Días que tiene que venir al hospital | Medication at home / Days you need to come to the hospital |
| Uso gratuito para fines profesionales y docentes | Free to use for professional and teaching purposes |
| Todos los derechos reservados | All rights reserved |

Estilo: inglés de EE. UU., claro y profesional; en los documentos para el paciente, lenguaje sencillo. Fechas `MM/DD/YYYY`.

## Verificación
`tests/i18n-core.test.mjs` (núcleo) · `tests/i18n-cobertura.test.mjs` (cobertura del DOM y del código, higiene del diccionario, **fugas de español en inglés** recorriendo todos los flujos, botón, ida y vuelta sin pérdidas) · `tests/engine-festivos-us.test.mjs` (festivos con fechas calculadas por otro método) · comparación de PDF de impresión antes/después para el español (texto, páginas, píxeles).

## Pendiente
La traducción clínica al inglés debe revisarla un hablante nativo del ámbito sanitario (en especial lo que ve el paciente). Las fichas de CIMA y el extractor de pautas siguen siendo solo para español.
