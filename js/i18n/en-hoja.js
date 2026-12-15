(function () {
  "use strict";
  // Traducciones al inglés — zona «hoja» (hoja del paciente y su vista previa). Clave = texto en español EXACTO (para HTML: su innerHTML normalizado);
  // valor = inglés. Marcadores {x} y etiquetas/enlaces HTML deben coincidir con el original (lo comprueba tests/i18n-cobertura.test.mjs).
  if (!window.RxI18n) return;
  window.RxI18n.addEN({
    // Fechas (los nombres de días y meses salen de RxI18n.pick en js/hoja-paciente.js)
    "{dow} {dia} de {mes} {anio}": "{dow}, {mes} {dia}, {anio}",
    "{dow} {dia} {mes} {anio}": "{dow} {mes} {dia}, {anio}",

    // Banner, mensaje fijo, descargo y pie
    "ESQUEMA PENDIENTE DE VALIDACIÓN — NO ENTREGAR AL PACIENTE": "REGIMEN PENDING VALIDATION — DO NOT GIVE TO THE PATIENT",
    "Consulte con su farmacéutico ante cualquier cambio de día de administración.": "Check with your pharmacist if any of your dose days change.",
    "Este informe no sustituye las indicaciones de su farmacéutico o médico.": "This report does not replace the instructions of your pharmacist or doctor.",
    "Hoja {n} de {total}": "Page {n} of {total}",

    // Lugares
    "HOSPITAL": "HOSPITAL",
    "En casa": "At home",
    "Inyección en casa": "Injection at home",
    "En casa ({lugar})": "At home ({lugar})",
    "Casa:": "Home:",
    "Inyección:": "Injection:",
    "Festivo": "Holiday",
    "Ciclo {n}": "Cycle {n}",
    "Ciclo 2": "Cycle 2",
    "ciclo {n}": "cycle {n}",
    "ciclos {n}": "cycles {n}",

    // Veces al día y horas
    "{n} vez al día": "{n} time per day",
    "{n} veces al día": "{n} times per day",
    "({n} veces al día)": "({n} times per day)",
    "({n} veces al día: {horas})": "({n} times per day: {horas})",
    "(a las {hora})": "(at {hora})",
    "{a} y {b}": "{a} and {b}",
    "{lista} y {ultima}": "{lista}, and {ultima}",
    "Cada 1 días (ver calendario)": "Every day (see calendar)",
    "Cada {n} días (ver calendario)": "Every {n} days (see calendar)",
    "Según el calendario": "As shown on the calendar",

    // Portada
    "Servicio de Farmacia Hospitalaria": "Hospital Pharmacy Service",
    "Su calendario de tratamiento": "Your treatment calendar",
    "Paciente": "Patient",
    "Tratamiento": "Treatment",
    "Fecha de inicio": "Start date",
    "Ciclos": "Cycles",
    "Días con dosis": "Days with doses",
    "Pauta indefinida:": "Ongoing regimen:",
    "se continúa hasta que su médico indique otra cosa.": "continue until your doctor tells you otherwise.",
    "Este calendario llega hasta el {fecha}.": "This calendar runs through {fecha}.",
    "Calendario recortado hasta {fecha}.": "Calendar truncated at {fecha}.",
    "Sus próximas administraciones": "Your upcoming doses",
    "0 administraciones pendientes a partir de la fecha de hoy.": "No doses pending from today's date on.",

    // Leyenda y abreviaturas
    "Cómo leer el calendario": "How to read the calendar",
    "Venga al hospital ese día.": "Come to the hospital that day.",
    "Tómelo en casa.": "Take it at home.",
    "Inyección que se pone en casa.": "Injection you give yourself at home.",
    "Primer día de cada ciclo.": "First day of each cycle.",
    "Festivo o fin de semana: confirme la cita.": "Holiday or weekend: please confirm your appointment.",
    "Abreviaturas:": "Abbreviations:",

    // Contacto
    "Si tiene dudas, contacte con nosotros": "If you have questions, contact us",
    "Hospital": "Hospital",
    "Farmacéutico/a responsable": "Pharmacist in charge",
    "Teléfono": "Phone",
    "Fecha": "Date",

    // Resumen final
    "Días que tiene que venir al hospital": "Days you need to come to the hospital",
    "(continuación)": "(continued)",
    "Día": "Day",
    "Medicación en el hospital": "Medication at the hospital",
    "En cada visita:": "At each visit:",
    "No hay visitas al hospital en este calendario.": "There are no hospital visits on this calendar.",
    "Medicación en casa": "Medication at home",
    "Medicamento": "Medication",
    "Dosis": "Dose",
    "Veces al día": "Times per day",
    "Qué días": "Which days",
    "Dónde": "Where",
    "No hay medicación para tomar en casa.": "There is no medication to take at home.",
    "Tome la medicación solo los días marcados en el calendario.": "Take your medication only on the days marked on the calendar."
  });
})();
