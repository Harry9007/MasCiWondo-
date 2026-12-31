const { errorHttp, cargarEjerciciosPorSesion, insertarEjerciciosSesion } = require("./sesionEjerciciosService");
const { enTransaccion } = require("./transaccion");
const { lunesDe } = require("../../../shared/cargaSemanal");

const DIAS = ["domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado"];
const diaDeLaSemana = (fecha) => DIAS[new Date(`${fecha}T00:00:00Z`).getUTCDay()];

async function bloquear(conn, sesionId) {
  const [filas] = await conn.query("SELECT * FROM sesiones WHERE id = ? FOR UPDATE", [sesionId]);
  if (filas.length === 0) throw errorHttp(404, "La sesión no existe");
  return filas[0];
}

async function exigirSinReemplazo(conn, sesionId) {
  const [filas] = await conn.query(
    "SELECT id FROM rutinas_independientes WHERE sesion_reemplazada_id = ? LIMIT 1",
    [sesionId]
  );
  if (filas.length > 0) {
    throw errorHttp(409, "Esta sesión ya fue reemplazada por una rutina independiente");
  }
}

function exigirNoCompletada(sesion) {
  if (sesion.rpe_reportado !== null || sesion.estado === "completada") {
    throw errorHttp(409, "La sesión ya fue completada");
  }
}

// Evita que dos personas se pisen los cambios.
function exigirVersion(sesion, version) {
  if (sesion.version !== version) {
    throw errorHttp(409, "Otra persona cambió esta sesión. Vuelve a cargarla antes de guardar.");
  }
}

const registrarCambio = (conn, { sesionId, usuarioId, accion, nota, anteriores }) =>
  conn.query(
    "INSERT INTO sesion_cambios (sesion_id, usuario_id, accion, nota, valores_anteriores) VALUES (?, ?, ?, ?, ?)",
    [sesionId, usuarioId, accion, nota, anteriores ? JSON.stringify(anteriores) : null]
  );

// Si el plan tiene la semana de la nueva fecha, la sesión pasa a esa semana.
async function microcicloDe(conn, sesion, fecha) {
  const [filas] = await conn.query(
    `SELECT destino.id
     FROM microciclos actual
     JOIN mesociclos m1 ON m1.id = actual.mesociclo_id
     JOIN mesociclos m2 ON m2.macrociclo_id = m1.macrociclo_id
     JOIN microciclos destino ON destino.mesociclo_id = m2.id
     WHERE actual.id = ? AND destino.fecha_lunes = ? LIMIT 1`,
    [sesion.microciclo_id, lunesDe(fecha)]
  );
  return filas[0]?.id ?? sesion.microciclo_id;
}

/** Cambios del entrenador. `cambios.ejercicios` es la lista completa, en orden. */
async function modificarSesion(sesionId, usuario, { version, fecha, lugar, nota, ejercicios }) {
  return enTransaccion(async (conn) => {
    const sesion = await bloquear(conn, sesionId);
    exigirVersion(sesion, version);
    exigirNoCompletada(sesion);
    await exigirSinReemplazo(conn, sesionId);

    const previos = (await cargarEjerciciosPorSesion(conn, [sesionId])).get(sesionId) || [];
    const ids = [...new Set(ejercicios.map((e) => e.ejercicio_id))];
    const [conocidos] = await conn.query("SELECT id FROM ejercicios_catalogo WHERE id IN (?)", [ids]);
    if (conocidos.length !== ids.length) {
      throw errorHttp(400, "Hay un ejercicio que no está en la biblioteca");
    }

    await registrarCambio(conn, {
      sesionId,
      usuarioId: usuario.id,
      accion: "modificada",
      nota,
      anteriores: {
        fecha_sesion: sesion.fecha_sesion,
        lugar_terreno: sesion.lugar_terreno,
        nota_entrenador: sesion.nota_entrenador,
        ejercicios: previos.map((e) => ({
          nombre: e.ejercicio_nombre,
          series: e.series,
          repeticiones_o_tiempo: e.repeticiones_o_tiempo,
          pausa_seg: e.pausa_seg,
          porcentaje_intensidad: e.porcentaje_intensidad,
        })),
      },
    });

    // Una inasistencia que se reprograma vuelve a quedar planificada.
    const reprogramada = sesion.estado === "omitida" && fecha !== sesion.fecha_sesion;
    const yaAligerada = Boolean(sesion.aligerada) || previos.some((e) => e.es_alternativa_ligera);
    await conn.query(
      `UPDATE sesiones
       SET fecha_sesion = ?, dia_semana = ?, microciclo_id = ?, lugar_terreno = ?, nota_entrenador = ?,
           estado = ?, motivo_inasistencia = ?, aligerada = ?,
           modificada_en = CURRENT_TIMESTAMP, modificada_por = ?, version = version + 1
       WHERE id = ?`,
      [
        fecha,
        diaDeLaSemana(fecha),
        await microcicloDe(conn, sesion, fecha),
        lugar,
        nota,
        reprogramada ? "planificada" : sesion.estado,
        reprogramada ? null : sesion.motivo_inasistencia,
        yaAligerada ? 1 : 0,
        usuario.id,
        sesionId,
      ]
    );

    const previoPorId = new Map(previos.map((e) => [e.id, e]));
    await conn.query("DELETE FROM sesion_ejercicios WHERE sesion_id = ?", [sesionId]);
    await insertarEjerciciosSesion(
      conn,
      ejercicios.map(({ id, ...ejercicio }, i) => {
        const previo = previoPorId.get(id);
        const mismo = previo?.ejercicio_id === ejercicio.ejercicio_id;
        return {
          ...ejercicio,
          sesion_id: sesionId,
          orden: i + 1,
          es_alternativa_ligera: mismo && previo.es_alternativa_ligera ? 1 : 0,
          notas_tecnicas: mismo ? previo.notas_tecnicas : null,
        };
      })
    );
  });
}

async function cambiarSuspension(sesionId, usuario, { version, suspendida, nota }) {
  return enTransaccion(async (conn) => {
    const sesion = await bloquear(conn, sesionId);
    exigirVersion(sesion, version);
    exigirNoCompletada(sesion);
    await exigirSinReemplazo(conn, sesionId);
    if (Boolean(sesion.suspendida) === suspendida) {
      throw errorHttp(409, suspendida ? "La sesión ya está suspendida" : "La sesión ya está activa");
    }
    await registrarCambio(conn, {
      sesionId,
      usuarioId: usuario.id,
      accion: suspendida ? "suspendida" : "reactivada",
      nota,
    });
    await conn.query(
      `UPDATE sesiones SET suspendida = ?, nota_entrenador = COALESCE(?, nota_entrenador),
              modificada_en = CURRENT_TIMESTAMP, modificada_por = ?, version = version + 1
       WHERE id = ?`,
      [suspendida ? 1 : 0, nota, usuario.id, sesionId]
    );
  });
}

// Suspende o reactiva de una vez las sesiones sin reporte desde `desde`.
async function cambiarSuspensionPendientes(conn, deportistaId, usuario, { suspender, desde }) {
  const [sesiones] = await conn.query(
    `SELECT s.id FROM sesiones s
     WHERE s.practicante_id = ? AND s.fecha_sesion >= ? AND s.suspendida = ?
       AND s.rpe_reportado IS NULL AND s.estado IN ('planificada', 'ajustada_fatiga')
       AND NOT EXISTS (SELECT 1 FROM rutinas_independientes r WHERE r.sesion_reemplazada_id = s.id)
     FOR UPDATE`,
    [deportistaId, desde, suspender ? 0 : 1]
  );
  if (sesiones.length === 0) return 0;
  const ids = sesiones.map((s) => s.id);
  await conn.query("INSERT INTO sesion_cambios (sesion_id, usuario_id, accion) VALUES ?", [
    ids.map((id) => [id, usuario.id, suspender ? "suspendida" : "reactivada"]),
  ]);
  await conn.query(
    `UPDATE sesiones SET suspendida = ?, modificada_en = CURRENT_TIMESTAMP, modificada_por = ?,
            version = version + 1 WHERE id IN (?)`,
    [suspender ? 1 : 0, usuario.id, ids]
  );
  return ids.length;
}

async function marcarNoAsistida(sesionId, motivo) {
  return enTransaccion(async (conn) => {
    const sesion = await bloquear(conn, sesionId);
    exigirNoCompletada(sesion);
    if (sesion.suspendida) throw errorHttp(409, "La sesión está suspendida por el entrenador");
    await exigirSinReemplazo(conn, sesionId);
    await conn.query(
      "UPDATE sesiones SET estado = 'omitida', motivo_inasistencia = ?, version = version + 1 WHERE id = ?",
      [motivo, sesionId]
    );
  });
}

async function listarCambios(db, sesionId) {
  const [filas] = await db.query(
    `SELECT c.accion, c.nota, c.creado_en, c.valores_anteriores, u.nombre AS usuario_nombre
     FROM sesion_cambios c LEFT JOIN usuarios u ON u.id = c.usuario_id
     WHERE c.sesion_id = ? ORDER BY c.id DESC`,
    [sesionId]
  );
  return filas.map((f) => ({
    ...f,
    valores_anteriores: f.valores_anteriores ? JSON.parse(f.valores_anteriores) : null,
  }));
}

module.exports = {
  exigirSinReemplazo,
  modificarSesion,
  cambiarSuspension,
  cambiarSuspensionPendientes,
  marcarNoAsistida,
  listarCambios,
};
