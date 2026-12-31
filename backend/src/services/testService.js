// Test inicial: se guarda en evaluaciones_fisicas. Las reglas están en shared/testInicial.js.
const { errorHttp } = require("./sesionEjerciciosService");
const { entero } = require("./validacion");
const { conLesionVigente, estadoVigente, enClub } = require("./estadoDeportistaService");
const { CONFIG_ENTRENAMIENTO } = require("../../../shared/configEntrenamiento");
const { CAMPOS_TEST, PROTOCOLO_TEST, ZONAS, pruebasDe, revisarSeguridad, semanasEntre } = require("../../../shared/testInicial");
const { calcularEdad, hoyIso } = require("../../../shared/perfilDeportista");

const { limites, semanasRepetir } = CONFIG_ENTRENAMIENTO.test;
const GRAVEDAD = ["no", "molestia", "lesion"];
const TESTS_VISIBLES = 12;

/** `anterior`: se midió con otra forma del test. `desde`: para un entrenador, el día desde el que puede ver. */
async function listarTests(db, deportistaId, desde = null) {
  const [filas] = await db.query(
    `SELECT id, fecha_evaluacion, deporte, protocolo, ${CAMPOS_TEST.join(", ")} FROM evaluaciones_fisicas
     WHERE practicante_id = ? AND fecha_evaluacion >= ? ORDER BY fecha_evaluacion DESC, id DESC LIMIT ?`,
    [deportistaId, desde ?? "1000-01-01", TESTS_VISIBLES]
  );
  return filas.map(({ protocolo, ...test }) => ({ ...test, anterior: protocolo < PROTOCOLO_TEST }));
}

const ultimoTest = async (db, deportistaId) => (await listarTests(db, deportistaId))[0] ?? null;

/** Qué toca ahora: hacerlo por primera vez, repetirlo (por tiempo o porque cambió la forma de medir) o nada. */
function sugerencia(tests, hoy = hoyIso()) {
  if (tests.length === 0) return "primero";
  if (tests[0].anterior) return "cambio";
  return semanasEntre(tests[0].fecha_evaluacion, hoy) >= semanasRepetir[0] ? "repetir" : null;
}

function leerRespuestas(body) {
  const { alarma, lesion } = body ?? {};
  if (typeof alarma !== "boolean" || !GRAVEDAD.includes(lesion)) {
    throw errorHttp(400, "Antes del test responde las preguntas de seguridad.");
  }
  const zonas = Array.isArray(body.zonas) ? body.zonas.filter((z) => Object.hasOwn(ZONAS, z)) : [];
  if (lesion === "molestia" && zonas.length === 0) throw errorHttp(400, "Elige en qué zona tienes la molestia.");
  return { alarma, lesion, zonas };
}

/**
 * Decide qué pruebas puede hacer hoy. Una molestia o lesión nueva pasa a su perfil, para que
 * también la tengan en cuenta los planes; una respuesta más leve se cambia en el perfil.
 */
async function revisarAntes(conn, deportistaId, body) {
  const respuestas = leerRespuestas(body);
  const [[guardado]] = await conn.query(
    `SELECT id, deporte, nivel, grado, fecha_nacimiento, pausa_entrenamiento, lesion, lesion_en, lesion_zona,
            club_id, club_estado FROM usuarios WHERE id = ? FOR UPDATE`,
    [deportistaId]
  );
  if (!guardado.fecha_nacimiento || !guardado.grado) {
    throw errorHttp(400, "Antes del test completa tu fecha de nacimiento y tu grado.");
  }
  const persona = await conLesionVigente(conn, guardado);
  const anterior = Math.max(0, GRAVEDAD.indexOf(persona.lesion));
  if (GRAVEDAD.indexOf(respuestas.lesion) > anterior) {
    await conn.query("UPDATE usuarios SET lesion = ?, lesion_zona = ?, lesion_en = CURRENT_TIMESTAMP WHERE id = ?", [
      respuestas.lesion,
      respuestas.zonas.map((z) => ZONAS[z].split(":")[0]).join(", ") || null,
      deportistaId,
    ]);
  } else if (persona.lesion === "lesion") {
    respuestas.lesion = "lesion";
  }
  const { estado } = await estadoVigente(conn, persona);
  return {
    ...revisarSeguridad(
      {
        ...persona,
        edad: calcularEdad(persona.fecha_nacimiento),
        sinClub: !enClub(persona),
        bloqueado: estado === "bloqueado",
        conRestriccion: estado === "con_restriccion" || persona.lesion === "molestia",
      },
      respuestas
    ),
    deporte: persona.deporte,
  };
}

function leerResultados(body, permitidas, deporte) {
  const resultados = {};
  for (const prueba of pruebasDe(deporte)) {
    for (const { campo, etiqueta } of prueba.campos) {
      const valor = entero(body?.[campo], `${prueba.nombre}: ${etiqueta}`, ...limites[campo]);
      if (valor === null) continue;
      if (!permitidas.includes(prueba.codigo)) throw errorHttp(400, `Hoy no debes hacer esta prueba: ${prueba.nombre}`);
      resultados[campo] = valor;
    }
  }
  if (Object.keys(resultados).length === 0) throw errorHttp(400, "Escribe el resultado de al menos una prueba.");
  return resultados;
}

/** Devuelve la revisión de seguridad y, si se podía hacer, el id del test guardado. */
async function guardarTest(conn, deportistaId, { seguridad, resultados }) {
  const revision = await revisarAntes(conn, deportistaId, seguridad);
  if (!revision.permitido) return revision;
  const valores = leerResultados(resultados, revision.pruebas, revision.deporte);
  const [{ insertId }] = await conn.query("INSERT INTO evaluaciones_fisicas SET ?", [
    { practicante_id: deportistaId, fecha_evaluacion: hoyIso(), deporte: revision.deporte, protocolo: PROTOCOLO_TEST, ...valores },
  ]);
  return { ...revision, id: insertId };
}

module.exports = { listarTests, ultimoTest, sugerencia, revisarAntes, guardarTest };
