import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { holidayName, isoAdd } = require("../js/schedule-engine.js");

// Fechas calculadas con otro método (calendar/datetime de Python), incluidos los días «observados».
const ESPERADO = {
  2026: { "2026-01-01": "New Year's Day", "2026-01-19": "Martin Luther King Jr. Day", "2026-02-16": "Presidents' Day", "2026-05-25": "Memorial Day",
    "2026-06-19": "Juneteenth", "2026-07-03": "Independence Day (observed)", "2026-09-07": "Labor Day", "2026-10-12": "Columbus / Indigenous Peoples' Day",
    "2026-11-11": "Veterans Day", "2026-11-26": "Thanksgiving", "2026-12-25": "Christmas Day" },
  2027: { "2027-01-01": "New Year's Day", "2027-01-18": "Martin Luther King Jr. Day", "2027-02-15": "Presidents' Day", "2027-05-31": "Memorial Day",
    "2027-06-18": "Juneteenth (observed)", "2027-07-05": "Independence Day (observed)", "2027-09-06": "Labor Day", "2027-10-11": "Columbus / Indigenous Peoples' Day",
    "2027-11-11": "Veterans Day", "2027-11-25": "Thanksgiving", "2027-12-24": "Christmas Day (observed)", "2027-12-31": "New Year's Day (observed)" },
  2028: { "2028-01-17": "Martin Luther King Jr. Day", "2028-02-21": "Presidents' Day", "2028-05-29": "Memorial Day", "2028-06-19": "Juneteenth",
    "2028-07-04": "Independence Day", "2028-09-04": "Labor Day", "2028-10-09": "Columbus / Indigenous Peoples' Day", "2028-11-10": "Veterans Day (observed)",
    "2028-11-23": "Thanksgiving", "2028-12-25": "Christmas Day" },
};

test("festivos federales de EE. UU. 2026-2028: exactamente los esperados (con día observado) y ningún otro día del año", () => {
  for (const [anio, esperados] of Object.entries(ESPERADO)) {
    const hallados = {};
    for (let d = anio + "-01-01"; d <= anio + "-12-31"; d = isoAdd(d, 1)) { const n = holidayName(d, "US"); if (n) hallados[d] = n; }
    for (const [iso, nombre] of Object.entries(esperados)) {
      if (iso.slice(0, 4) !== anio) assert.equal(holidayName(iso, "US"), nombre, iso); // observado del año siguiente (31/12)
      else assert.equal(hallados[iso], nombre, iso);
    }
    const propios = Object.keys(hallados).filter((i) => i.slice(0, 4) === anio);
    const esp = Object.keys(esperados).filter((i) => i.slice(0, 4) === anio);
    assert.deepEqual(propios, esp, "no hay festivos de más ni de menos en " + anio);
  }
});

test("los festivos de España no aparecen en la región US ni al revés", () => {
  for (const iso of ["2026-10-12", "2026-12-06", "2026-12-08", "2026-02-28", "2026-08-15", "2026-11-01", "2026-05-01", "2026-01-06", "2027-03-26"]) {
    assert.equal(holidayName(iso, "US"), iso === "2026-10-12" ? "Columbus / Indigenous Peoples' Day" : undefined, iso + " en US");
  }
  assert.equal(holidayName("2026-12-25", "ES"), "Navidad");
  assert.equal(holidayName("2026-02-28", "ES"), "Día de Andalucía");
  assert.equal(holidayName("2026-11-26", "ES"), undefined, "Acción de Gracias no es festivo en España");
  assert.equal(holidayName("2026-11-26", "US"), "Thanksgiving");
  // sin región = España, como siempre
  assert.equal(holidayName("2027-03-26"), "Viernes Santo");
  assert.equal(holidayName("2026-12-25"), "Navidad");
});
