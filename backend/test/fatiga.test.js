const test = require("node:test");
const assert = require("node:assert/strict");
const { CATALOGO_EJERCICIOS } = require("../../shared/catalogoEjercicios");

// Base simulada en memoria: reemplaza a config/db, así que nunca se abre una conexión real.
const CATALOGO = CATALOGO_EJERCICIOS.map((e, i) => ({ ...e, id: 500 + i }));
const idDe = (codigo) => CATALOGO.find((e) => e.codigo === codigo)?.id ?? null;
let bd;

const filaCatalogo = (e) => ({
  id: e.id,
  codigo: e.codigo,
  nombre: e.nombre,
  categoria: e.categoria,
  impacto: e.impacto,
  ejercicio_alternativo_id: idDe(e.alternativaCodigo),
});

async function query(sql, params = []) {
  const s = sql.replace(/\s+/g, " ").trim();
  if (s.startsWith("SELECT * FROM sesiones WHERE id")) {
    return [bd.sesiones.filter((x) => x.id === params[0]).map((x) => ({ ...x }))];
  }
  if (s.startsWith("SELECT id FROM sesiones WHERE sesion_origen_id")) {
    return [bd.sesiones.filter((x) => x.sesion_origen_id === params[0])];
  }
  if (s.includes("FROM rutinas_independientes")) return [[]];
  if (s.includes("FROM sesion_ejercicios se JOIN")) {
    return [
      bd.ejercicios
        .filter((x) => params[0].includes(x.sesion_id))
        .sort((a, b) => a.orden - b.orden)
        .map((x) => ({ ...x })),
    ];
  }
  if (s.startsWith("SELECT id, codigo, nombre")) return [CATALOGO.map(filaCatalogo)];
  if (s.startsWith("UPDATE sesiones")) {
    const [rpe, tipo_plan, estado, motivo_ajuste, duracion, aligerada, id] = params;
    Object.assign(bd.sesiones.find((x) => x.id === id), {
      rpe_reportado: rpe,
      tipo_plan,
      estado,
      motivo_ajuste,
      duracion_min: duracion,
      aligerada,
    });
    return [{}];
  }
  if (s.startsWith("DELETE FROM sesion_ejercicios")) {
    bd.ejercicios = bd.ejercicios.filter((x) => x.sesion_id !== params[0]);
    return [{}];
  }
  const columnas = s.match(/\(([^)]+)\) VALUES/)?.[1].split(",").map((c) => c.trim());
  if (s.startsWith("INSERT INTO sesion_ejercicios")) {
    for (const v of params[0]) {
      const fila = Object.fromEntries(columnas.map((c, i) => [c, v[i]]));
      bd.ejercicios.push({ id: ++bd.ultimoId, ...fila });
    }
    return [{}];
  }
  if (s.startsWith("INSERT INTO sesiones")) {
    const [microciclo_id, practicante_id, fecha_sesion, dia_semana, sesion_origen_id] = params;
    const id = ++bd.ultimoId;
    bd.sesiones.push({
      id,
      microciclo_id,
      practicante_id,
      fecha_sesion,
      dia_semana,
      sesion_origen_id,
      tipo_plan: "alternativa_ligera",
    });
    return [{ insertId: id }];
  }
  throw new Error(`Consulta no simulada: ${s}`);
}

const conexion = {
  query,
  beginTransaction: async () => {},
  commit: async () => {},
  rollback: async () => {},
  release: () => {},
};
const rutaDb = require.resolve("../src/config/db");
require.cache[rutaDb] = {
  id: rutaDb,
  filename: rutaDb,
  loaded: true,
  exports: { query, getConnection: async () => conexion },
};
const { registrarFatiga, crearAlternativaLigeraEnBD } = require("../src/services/autorregulacionService");

function ejercicioGuardado(id, codigo, orden, series, pausa_seg) {
  return {
    id,
    sesion_id: 1,
    ejercicio_id: idDe(codigo),
    orden,
    series,
    repeticiones_o_tiempo: "20 s",
    porcentaje_intensidad: "80%",
    pausa_seg,
    es_alternativa_ligera: 0,
    notas_tecnicas: null,
  };
}

test.beforeEach(() => {
  bd = {
    ultimoId: 100,
    sesiones: [
      {
        id: 1,
        microciclo_id: 9,
        practicante_id: null,
        fecha_sesion: "2027-01-14",
        dia_semana: "jueves",
        tipo_plan: "base_entrenador",
        lugar_terreno: "Dojang",
        sesion_origen_id: null,
      },
    ],
    ejercicios: [
      ejercicioGuardado(1, "calentamiento_movilidad", 1, 1, 0),
      ejercicioGuardado(2, "pliometria_cajon", 2, 3, 60),
      ejercicioGuardado(3, "tactica_linea_escudo", 3, 4, 40),
    ],
  };
});

const resumen = (sesionId = 1) =>
  bd.ejercicios
    .filter((e) => e.sesion_id === sesionId)
    .map((e) => [e.ejercicio_id, e.series, e.pausa_seg, Boolean(e.es_alternativa_ligera)]);

test("fatiga: RPE alto aligera una sola vez y cambia el alto impacto", async () => {
  const primera = await registrarFatiga(1, { rpeReportado: 8 });
  assert.equal(primera.aligerada, true);
  const esperado = [
    [idDe("calentamiento_movilidad"), 1, 0, true],
    [idDe("disco_apoyo_unilateral"), 2, 81, true],
    [idDe("tactica_linea_escudo"), 2, 54, true],
  ];
  assert.deepEqual(resumen(), esperado);
  assert.equal(bd.sesiones[0].estado, "ajustada_fatiga");

  const segunda = await registrarFatiga(1, { rpeReportado: 10 });
  assert.equal(segunda.aligerada, false);
  assert.deepEqual(resumen(), esperado);
  assert.equal(bd.sesiones[0].rpe_reportado, 10);
});

test("fatiga: RPE normal no recorta, ni devuelve a base una sesión aligerada", async () => {
  const antes = resumen();
  await registrarFatiga(1, { rpeReportado: 6 });
  assert.deepEqual(resumen(), antes);
  assert.equal(bd.sesiones[0].estado, "completada");
  assert.equal(bd.sesiones[0].tipo_plan, "base_entrenador");

  await registrarFatiga(1, { rpeReportado: 9 });
  const aligerada = resumen();
  await registrarFatiga(1, { rpeReportado: 5 });
  assert.equal(bd.sesiones[0].tipo_plan, "alternativa_ligera");
  assert.deepEqual(resumen(), aligerada);
});

test("fatiga: sesión inexistente da 404", async () => {
  await assert.rejects(registrarFatiga(77, { rpeReportado: 8 }), { status: 404 });
});

test("plan ligero: crea otra sesión en la misma fecha y no toca la original", async () => {
  const antes = resumen();
  const nueva = await crearAlternativaLigeraEnBD(1, { rpeReportado: 8 });
  assert.deepEqual(resumen(), antes);
  assert.equal(bd.sesiones.find((s) => s.id === nueva.sesionId).fecha_sesion, "2027-01-14");
  assert.deepEqual(resumen(nueva.sesionId), [
    [idDe("calentamiento_movilidad"), 1, 0, true],
    [idDe("disco_apoyo_unilateral"), 2, 75, true],
    [idDe("tactica_linea_escudo"), 3, 50, true],
  ]);
  await assert.rejects(crearAlternativaLigeraEnBD(1), { status: 409 });
  await assert.rejects(crearAlternativaLigeraEnBD(nueva.sesionId), { status: 409 });
});
