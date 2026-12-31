const test = require("node:test");
const assert = require("node:assert/strict");
const { generatePeriodizationPlan } = require("../../shared/periodizationEngine");
const { CONFIG_ENTRENAMIENTO } = require("../../shared/configEntrenamiento");
const { EJERCICIOS_POR_CODIGO } = require("../../shared/catalogoEjercicios");
const { segundosDeSerie, estimarDuracion } = require("../../shared/duracionSesion");
const { ajusteDelTest, explicarAjuste, CAMPOS_TEST } = require("../../shared/testInicial");

const HOY = "2027-01-04"; // lunes
const generar = (extra) => generatePeriodizationPlan({
  modalidad: "kyorugi", dias_entrenamiento: ["lunes", "martes", "jueves", "viernes"], fecha_inicio: HOY,
  granularidad_generacion: "anio", nivel: "competitivo", grado: "1dan", fecha_nacimiento: "2000-01-01", ...extra,
});
const semanas = (p) => p.mesociclos.flatMap((m) => m.microciclos.map((mi) => ({ ...mi, periodo: m.periodo })));
const minutos = (s) => estimarDuracion(s.ejercicios).minutos;

const PERSONAS = {
  minimo: { nivel: "iniciacion", grado: "10gup" },
  activo: { nivel: "intermedio", grado: "4gup" },
  competitivo: {},
  menor13: { fecha_nacimiento: "2014-01-01", grado: "5gup", nivel: "intermedio", sin_club: true },
  mayor: { fecha_nacimiento: "1960-01-01" },
  restriccion: { con_restriccion: true },
  pausa: { pausa: "3_12m" },
  sinDatos: { nivel: null, grado: null, fecha_nacimiento: null },
};

test("duración: lee los textos de trabajo", () => {
  const segundos = (t) => segundosDeSerie(t, CONFIG_ENTRENAMIENTO.duracion);
  for (const [texto, esperado] of [
    ["30 s", 30], ["30 s por lado", 60], ["8 rep por lado", 64], ["6 saltos", 18], ["12 min", 720],
    ["20 s trabajo x 20 s pausa", 40], ["1 Poomsae completo", 75], ["1 min 30 seg", 90], ["12-15 rep", 54],
    ["15 s por variante", 45], ["", 45], [null, 45], ["hasta el fallo", 45],
  ]) assert.equal(segundos(texto), esperado, String(texto));
});

test("duración: un año completo queda entre lo elegido y 15 minutos más, sin pasar los topes", () => {
  for (const modalidad of ["kyorugi", "poomsae", "mixto"]) {
    for (const [nombre, persona] of Object.entries(PERSONAS)) {
      for (const duracion_min of [60, 75, 90]) {
        for (const semana of semanas(generar({ modalidad, ...persona, duracion_min }))) {
          for (const s of semana.sesiones) {
            const total = minutos(s);
            const donde = `${modalidad} ${nombre} ${duracion_min} día ${s.tipo_dia} ${s.fecha_sesion}: ${total}`;
            const suave = semana.es_descarga || semana.periodo === "descarga" || ["menor13", "restriccion"].includes(nombre);
            const minimo = suave ? 60 : nombre === "pausa" ? 60 : duracion_min;
            assert.ok(total >= minimo && total <= (suave ? 60 : duracion_min) + 15, donde);
            const { partes } = estimarDuracion(s.ejercicios);
            assert.ok(partes.calentamiento >= 12 && partes.calentamiento <= 15 && partes.vuelta_calma >= 8 && partes.vuelta_calma <= 10, donde);
            for (const e of s.ejercicios.filter((x) => x.complemento)) {
              const { impacto, equipamiento, prescripcion } = EJERCICIOS_POR_CODIGO.get(e.codigo);
              assert.deepEqual([impacto, equipamiento], ["bajo", "ninguno"]);
              assert.ok(e.series <= prescripcion.series[1]);
              assert.ok(e.porcentaje_intensidad === "Suave" || Number.parseInt(e.porcentaje_intensidad, 10) <= Math.min(60, semana.intensidad_carga), donde);
            }
          }
        }
      }
    }
  }
});

test("duración: elegir más tiempo no cambia los ejercicios principales", () => {
  const principales = (p) => semanas(p).map((mi) => mi.sesiones.map((s) => s.ejercicios.filter((e) => !e.complemento).map(({ orden, ...e }) => e)));
  assert.deepEqual(principales(generar({ duracion_min: 90 })), principales(generar({})));
});

test("duración: después de más de un año, las semanas suaves van de 40 a 45 minutos", () => {
  const { suaves } = CONFIG_ENTRENAMIENTO.retorno.semanas.mas_1a;
  semanas(generar({ pausa: "mas_1a", duracion_min: 90 })).forEach((mi, i) => {
    for (const s of mi.sesiones) assert.ok(i < suaves ? minutos(s) >= 40 && minutos(s) <= 45 : minutos(s) >= 60, `${i} ${minutos(s)}`);
  });
});

const testCon = (r) => ({ deporte: "taekwondo", anterior: false, fecha_evaluacion: HOY, ...Object.fromEntries(CAMPOS_TEST.map((c) => [c, null])), ...r });
const ajuste = (r, modalidad = "kyorugi") => ajusteDelTest(testCon(r), { modalidad, fecha: HOY });

test("test: con las referencias nuevas, cada perfil señala su propia capacidad más baja", () => {
  const base = { flexiones: 24, sentadillas: 46, plancha_seg: 72, flexibilidad_cm: -3, patadas: 17 };
  for (const [cambio, codigo] of [
    [{ flexiones: 10 }, "flexiones_tecnica"], [{ sentadillas: 24 }, "sentadilla_bulgara"], [{ plancha_seg: 30 }, "plancha_frontal"],
    [{ flexibilidad_cm: -14 }, "movilidad_unilateral"], [{ patadas: 12 }, "pies_aro_ap_chagi"],
  ]) assert.equal(ajuste({ ...base, ...cambio }).refuerzo.codigo, codigo);
  // El salto solo se compara con el propio historial.
  assert.deepEqual(ajuste({ ...base, salto_cm: 20 }), ajuste(base));
});

test("test: buen resultado es el 70 % de las referencias y un solo número alto no alcanza", () => {
  const justo = { flexiones: 21, sentadillas: 42, plancha_seg: 63 };
  assert.equal(ajuste(justo).permiteAlto, true);
  assert.equal(ajuste({ ...justo, flexiones: 20 }).permiteAlto, false);
  assert.equal(ajuste({ flexiones: 120, sentadillas: 20, plancha_seg: 30 }).permiteAlto, false);
});

test("test: el de la forma anterior solo pone topes, sin comparar, y pide repetirlo", () => {
  const viejo = ajusteDelTest({ ...testCon({ flexiones: 50, sentadillas: 60, plancha_seg: 90, patadas_izq: 12, patadas_der: 18 }), anterior: true }, { modalidad: "kyorugi", fecha: HOY });
  assert.deepEqual([viejo.permiteAlto, viejo.refuerzo, viejo.maximos.sentadilla_bulgara], [false, null, 30]);
  assert.match(explicarAjuste(viejo), /Repítelo/);
});
