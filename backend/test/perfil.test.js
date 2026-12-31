const test = require("node:test");
const assert = require("node:assert/strict");
const { calcularEdad, hoyIso, reglasDeCarga, topeRetorno } = require("../../shared/perfilDeportista");
const { calcularCargaSemanal } = require("../../shared/cargaSemanal");
const { generatePeriodizationPlan } = require("../../shared/periodizationEngine");
const { EJERCICIOS_POR_CODIGO } = require("../../shared/catalogoEjercicios");

const semanasDe = (plan) => plan.mesociclos.flatMap((m) => m.microciclos);
const sesionesDe = (plan) => semanasDe(plan).flatMap((s) => s.sesiones);
const conSaltos = (s) => s.ejercicios.some((e) => EJERCICIOS_POR_CODIGO.get(e.codigo).impacto === "alto");
const conPeso = (s) => s.ejercicios.some((e) => EJERCICIOS_POR_CODIGO.get(e.codigo).versionSinPeso);
// Sin lo que completa el tiempo: es trabajo suave y depende de cuánto ocupa lo principal.
const seriesDe = (s) => s.ejercicios.filter((e) => !e.complemento).reduce((total, e) => total + e.series, 0);

const ADULTO = { fecha_nacimiento: "2002-01-01", grado: "1dan", nivel: "competitivo" };
const generar = (opciones) =>
  generatePeriodizationPlan({
    modalidad: "kyorugi",
    dias_entrenamiento: ["lunes", "martes", "jueves", "viernes"],
    fecha_inicio: "2027-01-04",
    fecha_fin: "2027-04-25",
    ...ADULTO,
    ...opciones,
  });

test("edad: cambia justo el día del cumpleaños", () => {
  assert.equal(calcularEdad("2012-05-10", "2026-05-09"), 13);
  assert.equal(calcularEdad("2012-05-10", "2026-05-10"), 14);
  assert.equal(calcularEdad("2012-02-29", "2026-02-28"), 13);
  assert.equal(calcularEdad(null), null);
  assert.equal(hoyIso(new Date("2027-01-02T03:00:00Z")), "2027-01-01");
});

test("reglas: el extremo alto exige edad, grado y nivel a la vez", () => {
  const alto = { edad: 22, grado: "1dan", nivel: "competitivo" };
  assert.deepEqual(reglasDeCarga(alto), { restringido: false, extremo: "alto" });
  for (const cambio of [{ edad: 17 }, { edad: 36 }, { grado: "3gup" }, { nivel: "intermedio" }, { edad: null }, { grado: null }]) {
    assert.equal(reglasDeCarga({ ...alto, ...cambio }).extremo, "bajo", JSON.stringify(cambio));
  }
  assert.deepEqual(reglasDeCarga(), { restringido: false, extremo: "bajo" });
});

test("reglas: menores, grados iniciales e iniciación van sin alto impacto ni peso", () => {
  const casos = [
    { fecha_nacimiento: "2014-01-01" },
    { fecha_nacimiento: "1970-01-01" },
    { grado: "8gup" },
    { nivel: "iniciacion" },
    { fecha_nacimiento: "2010-06-01", sin_club: true },
  ];
  for (const caso of casos) {
    const sesiones = sesionesDe(generar(caso));
    assert.ok(sesiones.every((s) => !conSaltos(s) && !conPeso(s)), JSON.stringify(caso));
  }
  // De 14 a 17 años en un club no aplica la regla de "menor sin club".
  assert.ok(sesionesDe(generar({ fecha_nacimiento: "2010-06-01" })).some(conSaltos));
});

test("restricción: carga mínima y nunca más exigente que el plan normal", () => {
  const normal = sesionesDe(generar());
  const restringido = sesionesDe(generar({ con_restriccion: true }));
  restringido.forEach((s, i) => {
    assert.ok(!conSaltos(s) && !conPeso(s));
    assert.ok(seriesDe(s) <= seriesDe(normal[i]), s.fecha_sesion);
  });
});

test("pausa: cada rango tiene su vuelta gradual", () => {
  const normal = semanasDe(generar());
  for (const pausa of ["activo", "menos_3m", null]) assert.deepEqual(semanasDe(generar({ pausa })), normal);

  for (const [pausa, suaves, total] of [["3_12m", 3, 6], ["mas_1a", 6, 12]]) {
    const semanas = semanasDe(generar({ pausa }));
    semanas.slice(0, suaves).forEach((s) => {
      assert.ok(s.volumen_carga <= 50 && s.intensidad_carga <= 60);
      assert.ok(s.sesiones.every((x) => !conSaltos(x)));
    });
    semanas.slice(0, total).forEach((s, i) => {
      assert.notEqual(s.tipo_microciclo, "choque");
      assert.ok(s.volumen_carga <= normal[i].volumen_carga && s.intensidad_carga <= normal[i].intensidad_carga);
      s.sesiones.forEach((x, j) => assert.ok(seriesDe(x) <= seriesDe(normal[i].sesiones[j])));
    });
    assert.deepEqual(semanas.slice(total), normal.slice(total));
    const topes = Array.from({ length: total }, (_, i) => topeRetorno(pausa, i + 1).volumen);
    assert.deepEqual(topes, [...topes].sort((a, b) => a - b));
    assert.equal(topeRetorno(pausa, total + 1), null);
  }
});

test("torneo: últimos 7 días de descarga y sin sesión ese día", () => {
  for (const torneo of ["2027-04-24", "2027-04-19", "2027-01-08"]) {
    const sesiones = sesionesDe(generar({ fecha_torneo: torneo, fecha_fin: torneo }));
    assert.ok(sesiones.every((s) => s.fecha_sesion !== torneo));
    const ultimas = sesiones.filter((s) => Date.parse(torneo) - Date.parse(s.fecha_sesion) < 7 * 86400000);
    assert.ok(ultimas.length > 0);
    for (const s of ultimas) {
      assert.ok(!conSaltos(s));
      assert.ok(s.ejercicios.some((e) => /descarga/i.test(e.notas_tecnicas || "")));
    }
  }
});

const sesion = (cambios) => ({
  id: 1, sesion_origen_id: null, fecha_sesion: "2027-01-05", estado: "completada",
  rpe_reportado: 6, duracion_min: 60, suspendida: 0, rutina_reemplazo_id: null, ...cambios,
});

test("carga semanal: suma plan e independiente sin contar dos veces", () => {
  const [semana, ...resto] = calcularCargaSemanal(
    [
      sesion({}),
      sesion({ id: 2, rpe_reportado: null, estado: "planificada", rutina_reemplazo_id: 9 }),
      sesion({ id: 3, duracion_min: null }),
      sesion({ id: 4, rpe_reportado: null, estado: "omitida" }),
      // Original sin reporte y su copia ligera hecha: un solo entrenamiento.
      sesion({ id: 5, rpe_reportado: null, estado: "planificada" }),
      sesion({ id: 6, sesion_origen_id: 5, rpe_reportado: 4, duracion_min: 30 }),
    ],
    [{ fecha: "2027-01-10", duracion_min: 40, rpe: 5 }]
  );
  assert.equal(resto.length, 0);
  assert.equal(semana.lunes, "2027-01-04");
  assert.equal(semana.planificadas, 5);
  assert.equal(semana.cumplidas, 3);
  assert.equal(semana.reemplazadas, 1);
  assert.equal(semana.no_asistidas, 1);
  assert.equal(semana.carga_plan, 360 + 120);
  assert.equal(semana.carga_independiente, 200);
  assert.equal(semana.carga_total, 680);
  assert.equal(semana.reportes_sin_duracion, 1);
});
