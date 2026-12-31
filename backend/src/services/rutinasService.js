const { errorHttp } = require("./sesionEjerciciosService");
const { enTransaccion } = require("./transaccion");

const SELECT_RUTINA = `
  SELECT r.id, r.practicante_id, r.fecha, r.motivo, r.sesion_reemplazada_id, r.duracion_min, r.rpe,
         r.notas, r.revisada_en, r.comentario_entrenador,
         u.nombre AS deportista_nombre, rev.nombre AS revisor_nombre,
         s.fecha_sesion AS sesion_fecha, s.dia_semana AS sesion_dia
  FROM rutinas_independientes r
  JOIN usuarios u ON u.id = r.practicante_id
  LEFT JOIN usuarios rev ON rev.id = r.revisada_por
  LEFT JOIN sesiones s ON s.id = r.sesion_reemplazada_id`;

async function agregarEjercicios(db, rutinas) {
  if (rutinas.length === 0) return rutinas;
  const [filas] = await db.query(
    `SELECT re.rutina_id, re.ejercicio_id, re.nombre_libre, re.series, re.repeticiones_o_tiempo,
            COALESCE(c.nombre, re.nombre_libre) AS nombre
     FROM rutina_ejercicios re LEFT JOIN ejercicios_catalogo c ON c.id = re.ejercicio_id
     WHERE re.rutina_id IN (?) ORDER BY re.rutina_id, re.orden`,
    [rutinas.map((r) => r.id)]
  );
  return rutinas.map((r) => ({
    ...r,
    ejercicios: filas.filter((f) => f.rutina_id === r.id).map(({ rutina_id, ...e }) => e),
  }));
}

async function comprobarReemplazo(conn, practicanteId, sesionId, rutinaId) {
  if (!sesionId) return;
  const [[sesion]] = await conn.query(
    "SELECT id, rpe_reportado, estado, suspendida FROM sesiones WHERE id = ? AND practicante_id = ? FOR UPDATE",
    [sesionId, practicanteId]
  );
  if (!sesion) throw errorHttp(404, "La sesión que reemplaza no existe");
  if (sesion.rpe_reportado !== null || sesion.estado === "completada") {
    throw errorHttp(409, "Ya reportaste esa sesión como hecha: no se puede reemplazar");
  }
  if (sesion.suspendida) throw errorHttp(409, "Esa sesión está suspendida por el entrenador");
  const [otras] = await conn.query(
    "SELECT id FROM rutinas_independientes WHERE sesion_reemplazada_id = ? AND id <> ?",
    [sesionId, rutinaId ?? 0]
  );
  if (otras.length > 0) throw errorHttp(409, "Otra rutina ya reemplaza esa sesión");
}

async function guardarEjercicios(conn, rutinaId, ejercicios) {
  const ids = [...new Set(ejercicios.map((e) => e.ejercicio_id).filter(Boolean))];
  if (ids.length > 0) {
    const [conocidos] = await conn.query("SELECT id FROM ejercicios_catalogo WHERE id IN (?)", [ids]);
    if (conocidos.length !== ids.length) {
      throw errorHttp(400, "Hay un ejercicio que no está en la biblioteca");
    }
  }
  await conn.query("DELETE FROM rutina_ejercicios WHERE rutina_id = ?", [rutinaId]);
  await conn.query(
    "INSERT INTO rutina_ejercicios (rutina_id, orden, ejercicio_id, nombre_libre, series, repeticiones_o_tiempo) VALUES ?",
    [
      ejercicios.map((e, i) => [
        rutinaId,
        i + 1,
        e.ejercicio_id,
        e.nombre_libre,
        e.series,
        e.repeticiones_o_tiempo,
      ]),
    ]
  );
}

const CAMPOS = ["fecha", "motivo", "sesion_reemplazada_id", "duracion_min", "rpe", "notas"];

async function crearRutina(practicanteId, rutina) {
  return enTransaccion(async (conn) => {
    await comprobarReemplazo(conn, practicanteId, rutina.sesion_reemplazada_id);
    const [resultado] = await conn.query(
      `INSERT INTO rutinas_independientes (practicante_id, ${CAMPOS.join(", ")}) VALUES (?)`,
      [[practicanteId, ...CAMPOS.map((c) => rutina[c])]]
    );
    await guardarEjercicios(conn, resultado.insertId, rutina.ejercicios);
    return resultado.insertId;
  });
}

// Solo el dueño, y solo mientras el entrenador no la haya revisado.
async function exigirEditable(conn, rutinaId, practicanteId) {
  const [[rutina]] = await conn.query(
    "SELECT id, revisada_en FROM rutinas_independientes WHERE id = ? AND practicante_id = ? FOR UPDATE",
    [rutinaId, practicanteId]
  );
  if (!rutina) throw errorHttp(404, "La rutina no existe");
  if (rutina.revisada_en) {
    throw errorHttp(409, "El entrenador ya revisó esta rutina: no se puede cambiar");
  }
}

async function editarRutina(rutinaId, practicanteId, rutina) {
  return enTransaccion(async (conn) => {
    await exigirEditable(conn, rutinaId, practicanteId);
    await comprobarReemplazo(conn, practicanteId, rutina.sesion_reemplazada_id, rutinaId);
    await conn.query(
      `UPDATE rutinas_independientes SET ${CAMPOS.map((c) => `${c} = ?`).join(", ")} WHERE id = ?`,
      [...CAMPOS.map((c) => rutina[c]), rutinaId]
    );
    await guardarEjercicios(conn, rutinaId, rutina.ejercicios);
  });
}

async function borrarRutina(rutinaId, practicanteId) {
  return enTransaccion(async (conn) => {
    await exigirEditable(conn, rutinaId, practicanteId);
    await conn.query("DELETE FROM rutinas_independientes WHERE id = ?", [rutinaId]);
  });
}

module.exports = { SELECT_RUTINA, agregarEjercicios, crearRutina, editarRutina, borrarRutina };
