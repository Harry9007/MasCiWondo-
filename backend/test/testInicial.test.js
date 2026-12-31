const test = require("node:test");
const assert = require("node:assert/strict");
const { generatePeriodizationPlan } = require("../../shared/periodizationEngine");
const { CONFIG_ENTRENAMIENTO } = require("../../shared/configEntrenamiento");
const { CAMPOS_TEST, ajusteDelTest, explicarAjuste, revisarSeguridad } = require("../../shared/testInicial");
const { TIPOS_PLAN, proponerPlan, tipoDePlan } = require("../../shared/tiposPlan");

const HOY = "2026-06-01"; // lunes
const testCon = (r) => ({
  deporte: "taekwondo", fecha_evaluacion: HOY, ...Object.fromEntries(CAMPOS_TEST.map((c) => [c, null])), ...r,
});
const EXCELENTE = testCon({ flexiones: 120, sentadillas: 120, plancha_seg: 900, flexibilidad_cm: 40, patadas: 60, patadas_izq: 40, patadas_der: 40, salto_cm: 350 });
const FLOJO = testCon({ flexiones: 3, sentadillas: 6, plancha_seg: 10, flexibilidad_cm: -30, patadas: 9, patadas_izq: 3, patadas_der: 8 });
const plan = (t, extra = {}) => {
  const modalidad = extra.modalidad ?? "kyorugi";
  return generatePeriodizationPlan({
    ...proponerPlan({ tipo: "mesociclo", fecha_inicio: HOY }),
    modalidad, dias_entrenamiento: ["lunes", "martes", "jueves", "viernes"],
    nivel: "competitivo", grado: "1dan", fecha_nacimiento: "2000-01-01",
    ajuste_test: t === undefined ? null : ajusteDelTest(t, { modalidad, fecha: HOY }),
    ...extra,
  });
};
const semanas = (p) => p.mesociclos.flatMap((m) => m.microciclos);
const filas = (p) => semanas(p).flatMap((mi) => mi.sesiones.flatMap((s) => s.ejercicios.filter((e) => !e.complemento).map((e) => ({ ...e, descarga: mi.es_descarga, fecha: s.fecha_sesion }))));
const numero = (e) => Number.parseInt(e.repeticiones_o_tiempo, 10);

const PERSONAS = {
  adulto: {},
  nino: { fecha_nacimiento: "2016-01-01", grado: "8gup", nivel: "iniciacion" },
  mayor: { fecha_nacimiento: "1960-01-01" },
  principiante: { grado: "10gup", nivel: "iniciacion" },
  restriccion: { con_restriccion: true },
  pausa: { pausa: "mas_1a" },
  menorSolo: { fecha_nacimiento: "2010-06-02", grado: "3gup", sin_club: true },
  poomsae: { modalidad: "poomsae" },
};

test("ningún resultado del test supera lo que ya permitían edad, restricción, pausa o descarga", () => {
  for (const [nombre, persona] of Object.entries(PERSONAS)) {
    const tope = filas(plan(undefined, persona));
    for (const t of [EXCELENTE, FLOJO, null]) {
      const con = filas(plan(t, persona));
      for (const e of con) {
        const limite = tope.find((x) => x.fecha === e.fecha && x.codigo === e.codigo);
        if (!limite) {
          assert.ok(["flexiones_tecnica", "plancha_frontal"].includes(e.codigo), `${nombre}: ${e.codigo}`);
          assert.ok(!e.descarga && !["restriccion"].includes(nombre));
          continue;
        }
        assert.ok(numero(e) <= numero(limite) && numero(e) >= 1, `${nombre} ${e.codigo}: ${e.repeticiones_o_tiempo} > ${limite.repeticiones_o_tiempo}`);
        // Como mucho una serie más, y nunca en semana de descarga ni con restricción.
        const extra = e.series - limite.series;
        assert.ok(extra <= (e.descarga || persona.con_restriccion ? 0 : 1), `${nombre} ${e.codigo} +${extra}`);
      }
    }
  }
});

test("sin test, o con uno viejo, el plan queda en el extremo bajo", () => {
  const viejo = { ...EXCELENTE, fecha_evaluacion: "2025-01-01" };
  assert.deepEqual(filas(plan(null)), filas(plan(viejo)));
  assert.match(explicarAjuste(ajusteDelTest(viejo, { modalidad: "kyorugi", fecha: HOY })), /Repítelo/);
  const suma = (p) => filas(p).reduce((n, e) => n + numero(e), 0);
  assert.ok(suma(plan(null)) < suma(plan(EXCELENTE)));
});

test("refuerza la capacidad más baja y el lado más débil solo si la diferencia es clara", () => {
  const ajuste = (r) => ajusteDelTest(testCon(r), { modalidad: "kyorugi", fecha: HOY });
  assert.equal(ajuste({ flexiones: 2, sentadillas: 40, plancha_seg: 60 }).refuerzo.codigo, "flexiones_tecnica");
  assert.equal(ajuste({ flexiones: 20, sentadillas: 40, plancha_seg: 10 }).refuerzo.codigo, "plancha_frontal");
  assert.equal(ajuste({ flexiones: 2 }).refuerzo, null); // una sola prueba no compara
  assert.equal(ajuste({ patadas_izq: 14, patadas_der: 15 }).ladoDebil, null);
  assert.equal(ajuste({ patadas_izq: 14, patadas_der: 20 }).ladoDebil, "izquierda");
  assert.equal(ajuste({ patadas_izq: 0, patadas_der: 0 }).ladoDebil, null);
  assert.equal(ajuste({ patadas_izq: 20 }).ladoDebil, null);
});

test("seguridad: bloqueo, alarma y lesión detienen el test", () => {
  const persona = { edad: 25, grado: "1dan", nivel: "competitivo", fecha_nacimiento: "2000-01-01", pausa_entrenamiento: "activo" };
  const sano = { alarma: false, lesion: "no" };
  assert.equal(revisarSeguridad(persona, sano).pruebas.length, 7);
  assert.equal(revisarSeguridad({ ...persona, bloqueado: true }, sano).permitido, false);
  assert.equal(revisarSeguridad(persona, { ...sano, alarma: true }).permitido, false);
  assert.ok(!revisarSeguridad({ ...persona, conRestriccion: true }, sano).pruebas.includes("salto"));
});

test("tipos de plan: fechas y reconocimiento de planes antiguos", () => {
  assert.equal(proponerPlan({ tipo: "microciclo", fecha_inicio: "2026-06-03" }).fecha_fin, "2026-06-07");
  assert.equal(proponerPlan({ tipo: "mesociclo", fecha_inicio: HOY, semanas: 3 }).fecha_fin, "2026-06-21");
  assert.throws(() => proponerPlan({ tipo: "mesociclo", fecha_inicio: HOY, fecha_torneo: "2026-12-01" }), /macrociclo/);
  for (const [tipo, { semanas: s }] of Object.entries(TIPOS_PLAN)) {
    for (const n of [s.minimo, s.maximo]) assert.equal(tipoDePlan(proponerPlan({ tipo, fecha_inicio: "2026-06-03", semanas: n })), tipo);
  }
  assert.equal(tipoDePlan({ granularidad_generacion: "mes", fecha_inicio: HOY, fecha_fin: "2026-09-30" }), "macrociclo");
  assert.ok(CONFIG_ENTRENAMIENTO.test.porcentajeMaximo.alto < 1);
});
