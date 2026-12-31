const test = require("node:test");
const assert = require("node:assert/strict");
const { generatePeriodizationPlan } = require("../../shared/periodizationEngine");
const { CATALOGO_EJERCICIOS, EJERCICIOS_POR_CODIGO } = require("../../shared/catalogoEjercicios");

const CUATRO_DIAS = ["lunes", "martes", "jueves", "viernes"];
const MS_DIA = 86400000;

const generar = (opciones) =>
  generatePeriodizationPlan({ modalidad: "kyorugi", dias_entrenamiento: CUATRO_DIAS, ...opciones });
const semanasDe = (plan) => plan.mesociclos.flatMap((m) => m.microciclos);
const sesionesDe = (plan) => semanasDe(plan).flatMap((s) => s.sesiones);
const fechasDe = (plan) => sesionesDe(plan).map((s) => s.fecha_sesion);
const codigosDe = (sesion) => sesion.ejercicios.map((e) => e.codigo);
const tieneSaltos = (sesion) =>
  codigosDe(sesion).some((c) => EJERCICIOS_POR_CODIGO.get(c).impacto === "alto");

function fechasEsperadas(inicio, fin, dias) {
  const nombres = ["domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado"];
  const fechas = [];
  for (let t = Date.parse(inicio); t <= Date.parse(fin); t += MS_DIA) {
    const fecha = new Date(t);
    if (dias.includes(nombres[fecha.getUTCDay()])) fechas.push(fecha.toISOString().slice(0, 10));
  }
  return fechas;
}

function comprobarCoherencia(plan, inicio, fin, dias) {
  assert.deepEqual(fechasDe(plan), fechasEsperadas(inicio, fin, dias));
  const semanas = semanasDe(plan);
  semanas.forEach((semana, i) => {
    assert.equal(semana.numero_semana, i + 1);
    assert.equal(new Date(semana.fecha_lunes).getUTCDay(), 1);
    for (const s of semana.sesiones) {
      const distancia = (Date.parse(s.fecha_sesion) - Date.parse(semana.fecha_lunes)) / MS_DIA;
      assert.ok(distancia >= 0 && distancia < 7);
    }
  });
  plan.mesociclos.forEach((m, i) => {
    assert.equal(m.numero_meso, i + 1);
    assert.equal(m.semanas_duracion, m.microciclos.length);
  });
}

test("fechas: inicio en miércoles, sin repetir ni perder sesiones", () => {
  const rango = { fecha_inicio: "2027-01-06", fecha_fin: "2027-02-02" };
  const plan = generar(rango);
  comprobarCoherencia(plan, rango.fecha_inicio, rango.fecha_fin, CUATRO_DIAS);
  const fechas = fechasDe(plan);
  assert.equal(new Set(fechas).size, fechas.length);
  assert.ok(fechas.includes("2027-02-01") && fechas.includes("2027-02-02"));
  assert.equal(semanasDe(plan).length, 5);
});

test("fechas: inicio en lunes", () => {
  const plan = generar({ fecha_inicio: "2027-01-04", fecha_fin: "2027-01-31" });
  comprobarCoherencia(plan, "2027-01-04", "2027-01-31", CUATRO_DIAS);
  assert.equal(semanasDe(plan).length, 4);
  assert.equal(plan.mesociclos.length, 1);
});

test("fechas: rango de un día", () => {
  const plan = generar({
    fecha_inicio: "2027-01-05",
    fecha_fin: "2027-01-05",
    granularidad_generacion: "dia",
  });
  comprobarCoherencia(plan, "2027-01-05", "2027-01-05", CUATRO_DIAS);
  assert.equal(sesionesDe(plan).length, 1);
});

test("fechas: un año, con cualquier día de inicio", () => {
  for (let d = 1; d <= 7; d++) {
    const inicio = `2027-03-0${d}`;
    const plan = generar({ fecha_inicio: inicio, granularidad_generacion: "anio" });
    comprobarCoherencia(plan, inicio, plan.macrociclo.fecha_fin, CUATRO_DIAS);
    assert.equal(plan.mesociclos.length, 12);
  }
});

test("fechas: granularidad anual con un rango corto no crea semanas de más", () => {
  const plan = generar({
    fecha_inicio: "2027-01-04",
    fecha_fin: "2027-01-10",
    granularidad_generacion: "anio",
  });
  comprobarCoherencia(plan, "2027-01-04", "2027-01-10", CUATRO_DIAS);
  assert.equal(semanasDe(plan).length, 1);
});

test("fechas: acepta días con tilde y rechaza fechas inválidas", () => {
  const plan = generar({
    fecha_inicio: "2027-01-04",
    fecha_fin: "2027-01-10",
    dias_entrenamiento: ["Miércoles", "sábado"],
  });
  assert.deepEqual(fechasDe(plan), ["2027-01-06", "2027-01-09"]);
  assert.throws(() => generar({ fecha_inicio: "hola" }), { status: 400 });
});

test("plantilla: cada día lleva sus ejercicios, lugar, calentamiento y vuelta a la calma", () => {
  // La semana 2 es corriente: sin descarga.
  const semana = semanasDe(generar({ fecha_inicio: "2027-01-04", fecha_fin: "2027-01-31" }))[1];
  const esperado = [
    ["Dojang", ["pies_aro_ap_chagi", "pateo_salto_reactivo"]],
    [
      "Gimnasio",
      [
        "movilidad_unilateral",
        "impulso_banco_unilateral",
        "saltos_balon_medicinal",
        "sentadilla_bulgara",
        "disco_apoyo_unilateral",
        "desplazamiento_lateral_reactivo",
      ],
    ],
    ["Dojang", ["pliometria_cajon", "tactica_linea_escudo"]],
    [
      "Mixto (Dojang y gimnasio)",
      ["pliometria_discos", "pies_aro_ap_chagi", "movilidad_unilateral"],
    ],
  ];
  semana.sesiones.forEach((s, i) => {
    assert.equal(s.lugar_terreno, esperado[i][0]);
    assert.deepEqual(s.ejercicios.filter((e) => !e.complemento).map((e) => e.codigo), [
      "calentamiento_movilidad",
      ...esperado[i][1],
      "estiramiento_descarga",
    ]);
    assert.deepEqual(s.ejercicios.map((e) => e.orden), s.ejercicios.map((_, n) => n + 1));
  });
});

test("plantilla: con más de 4 días los tipos se repiten en orden", () => {
  const plan = generar({
    fecha_inicio: "2027-01-04",
    fecha_fin: "2027-01-10",
    dias_entrenamiento: ["domingo", "sabado", "viernes", "jueves", "miercoles", "martes", "lunes"],
  });
  assert.deepEqual(sesionesDe(plan).map((s) => s.tipo_dia), [1, 2, 3, 4, 1, 2, 3]);
});

test("poomsae: Poomsae en todas las sesiones, sin saltos ni combate", () => {
  const plan = generar({ modalidad: "poomsae", fecha_inicio: "2027-01-04", fecha_fin: "2027-03-28" });
  for (const s of sesionesDe(plan)) {
    assert.ok(codigosDe(s).includes("poomsae_control"));
    assert.equal(tieneSaltos(s), false);
    for (const c of codigosDe(s)) {
      assert.notEqual(EJERCICIOS_POR_CODIGO.get(c).categoria, "tecnica_kyorugi");
    }
  }
});

test("saltos: el Día 3 pegado a un Día 2 va sin saltos; separado, los conserva", () => {
  const rango = { fecha_inicio: "2027-01-04", fecha_fin: "2027-01-31" };
  const dia3 = (dias) =>
    semanasDe(generar({ ...rango, dias_entrenamiento: dias }))
      .filter((s) => !s.es_descarga)
      .flatMap((s) => s.sesiones)
      .filter((s) => s.tipo_dia === 3);

  const separados = dia3(CUATRO_DIAS);
  assert.ok(separados.length > 0 && separados.every(tieneSaltos));

  const pegados = dia3(["lunes", "martes", "miercoles", "viernes"]);
  assert.ok(pegados.length > 0 && pegados.every((s) => !tieneSaltos(s)));
});

test("saltos: ninguno en descarga ni para nivel iniciación", () => {
  const rango = { fecha_inicio: "2027-01-04", fecha_fin: "2027-01-31" };
  const descarga = semanasDe(generar(rango)).filter((s) => s.es_descarga);
  assert.ok(descarga.length > 0);
  assert.ok(descarga.flatMap((s) => s.sesiones).every((s) => !tieneSaltos(s)));
  assert.ok(sesionesDe(generar({ ...rango, nivel: "iniciacion" })).every((s) => !tieneSaltos(s)));
});

test("carga: las series no salen del rango en semanas normales y bajan en descarga", () => {
  const plan = generar({ fecha_inicio: "2027-01-04", fecha_fin: "2027-01-31" });
  const [, corriente, choque, descarga] = semanasDe(plan).map((s) =>
    s.sesiones[0].ejercicios.find((e) => e.codigo === "pies_aro_ap_chagi")
  );
  assert.deepEqual([corriente.series, choque.series, descarga.series], [3, 4, 2]);
});

test("biblioteca: códigos únicos, alternativas válidas y textos que caben en la base", () => {
  assert.equal(EJERCICIOS_POR_CODIGO.size, CATALOGO_EJERCICIOS.length);
  for (const e of CATALOGO_EJERCICIOS) {
    assert.ok(e.nombre.length <= 160 && e.codigo.length <= 60);
    assert.ok((e.correccionTecnica || "").length <= 255);
    if (e.videoUrl) assert.ok(e.videoUrl.startsWith("https://"));
    if (e.alternativaCodigo) assert.ok(EJERCICIOS_POR_CODIGO.has(e.alternativaCodigo));
    if (e.impacto === "alto") {
      assert.notEqual(EJERCICIOS_POR_CODIGO.get(e.alternativaCodigo).impacto, "alto");
    }
  }
});
