const { errorHttp } = require("./sesionEjerciciosService");
const { enTransaccion } = require("./transaccion");
const { generarCodigo, paraBuscar } = require("./clubService");
const { avisar } = require("./avisosService");
const { avisarSolicitudClub } = require("./correoService");
const { seminariosDe } = require("./seminariosService");
const {
  JOIN_AUTORIZACION,
  CAMPOS_HABILITACION,
  exigirRequisitos,
  exigirPuedeCrearClub,
} = require("./entrenadorService");
const { nombreGrado, gradoPocoHabitual } = require("../../../shared/grados");
const { calcularEdad } = require("../../../shared/perfilDeportista");

const MINUTOS_ENTRE_CORREOS = 60;
const DECISIONES_VISIBLES = 20;

// La marca vive en su propia tabla y se consulta en cada petición.
const esAdministrador = async (db, usuarioId) =>
  (await db.query("SELECT 1 FROM administradores WHERE usuario_id = ?", [usuarioId]))[0].length > 0;

async function leerSolicitante(conn, id) {
  await conn.query("SELECT id FROM usuarios WHERE id = ? FOR UPDATE", [id]);
  const [[usuario]] = await conn.query(
    `SELECT u.id, u.rol, u.grado, u.fecha_nacimiento, u.club_id, u.club_estado, ${CAMPOS_HABILITACION}
     FROM usuarios u ${JOIN_AUTORIZACION} WHERE u.id = ?`,
    [id]
  );
  return usuario;
}

// Un club que ya existía se revisa con los requisitos generales: un azul puede quedar luego
// pendiente de autorización. Para crear uno nuevo hay que poder hacerlo por el propio grado.
const exigirQuePuede = (usuario, clubExistente) =>
  clubExistente ? exigirRequisitos(usuario) : exigirPuedeCrearClub(usuario);

async function aplicarAprobacion(conn, solicitud, adminId) {
  let clubId = solicitud.club_id;
  if (!clubId) {
    const [club] = await conn.query("INSERT INTO clubes SET ?", [
      {
        nombre: solicitud.nombre,
        nombre_busqueda: paraBuscar(solicitud.nombre),
        ciudad: solicitud.ciudad,
        codigo: generarCodigo(),
        responsable_id: solicitud.solicitante_id,
      },
    ]);
    clubId = club.insertId;
    await conn.query("UPDATE usuarios SET club_id = ?, club_estado = 'aprobado' WHERE id = ?", [
      clubId,
      solicitud.solicitante_id,
    ]);
  }
  await conn.query(
    `UPDATE solicitudes_club SET estado = 'aprobada', motivo = NULL, club_id = ?, decidido_por = ?,
       decidido_en = CURRENT_TIMESTAMP WHERE id = ?`,
    [clubId, adminId, solicitud.id]
  );
}

/** Pide crear un club, o que se revise otra vez el que ya tenía. El administrador se aprueba solo. */
async function solicitarClub(usuarioId, { nombre, ciudad }) {
  const resultado = await enTransaccion(async (conn) => {
    const usuario = await leerSolicitante(conn, usuarioId);
    const [[club]] = await conn.query("SELECT id FROM clubes WHERE id = ? AND responsable_id = ?", [
      usuario.club_id,
      usuarioId,
    ]);
    exigirQuePuede(usuario, Boolean(club));
    if (usuario.club_id && (!club || usuario.club_aprobado)) {
      throw errorHttp(409, "Ya tienes un club o una solicitud pendiente");
    }
    const [pendientes] = await conn.query(
      "SELECT id FROM solicitudes_club WHERE solicitante_id = ? AND estado = 'pendiente'",
      [usuarioId]
    );
    if (pendientes.length > 0) throw errorHttp(409, "Ya tienes una solicitud en revisión");
    if (club) {
      await conn.query("UPDATE clubes SET nombre = ?, nombre_busqueda = ?, ciudad = ? WHERE id = ?", [
        nombre, paraBuscar(nombre), ciudad, club.id,
      ]);
    }
    const solicitud = { solicitante_id: usuarioId, club_id: club?.id ?? null, nombre, ciudad };
    const [{ insertId }] = await conn.query("INSERT INTO solicitudes_club SET ?", [solicitud]);
    const aprobada = await esAdministrador(conn, usuarioId);
    if (aprobada) await aplicarAprobacion(conn, { ...solicitud, id: insertId }, usuarioId);
    return { id: insertId, aprobada };
  });
  return resultado;
}

/**
 * Se llama sin esperar, cuando la solicitud ya quedó guardada: si el correo falla, la
 * solicitud sigue en la lista. Con reenvíos seguidos de la misma persona va un solo correo.
 */
async function notificarSolicitud(db, solicitudId) {
  try {
    const [[{ recientes }]] = await db.query(
      `SELECT COUNT(*) AS recientes FROM solicitudes_club otra
       JOIN solicitudes_club esta ON esta.solicitante_id = otra.solicitante_id
       WHERE esta.id = ? AND otra.correo_en > DATE_SUB(CURRENT_TIMESTAMP, INTERVAL ? MINUTE)`,
      [solicitudId, MINUTOS_ENTRE_CORREOS]
    );
    if (recientes > 0) return;
    await avisarSolicitudClub();
    await db.query("UPDATE solicitudes_club SET correo_en = CURRENT_TIMESTAMP WHERE id = ?", [solicitudId]);
  } catch (error) {
    console.error("No se envió el correo de la solicitud de club:", error.code || error.message);
  }
}

async function cancelarSolicitud(db, usuarioId) {
  const [r] = await db.query(
    "UPDATE solicitudes_club SET estado = 'cancelada' WHERE solicitante_id = ? AND estado = 'pendiente' AND club_id IS NULL",
    [usuarioId]
  );
  if (r.affectedRows === 0) throw errorHttp(404, "No tienes una solicitud que se pueda cancelar");
}

// La última solicitud de quien la hizo, para mostrarle en qué va.
async function solicitudPropia(db, usuarioId) {
  const [[solicitud]] = await db.query(
    "SELECT nombre, ciudad, estado, motivo, creado_en FROM solicitudes_club WHERE solicitante_id = ? ORDER BY id DESC LIMIT 1",
    [usuarioId]
  );
  return ["pendiente", "rechazada"].includes(solicitud?.estado) ? solicitud : null;
}

/** Lo que ve el administrador: datos declarados del solicitante, nada de sus deportistas. */
async function listarSolicitudes(db) {
  const [filas] = await db.query(
    `SELECT s.id, s.nombre, s.ciudad, s.creado_en, s.club_id, u.id AS solicitante_id,
            u.nombre AS solicitante, u.grado, u.fecha_nacimiento
     FROM solicitudes_club s JOIN usuarios u ON u.id = s.solicitante_id
     WHERE s.estado = 'pendiente' ORDER BY s.id`
  );
  const seminarios = await seminariosDe(db, filas.map((f) => f.solicitante_id));
  const [decididas] = await db.query(
    `SELECT s.id, s.nombre, s.estado, s.motivo, s.decidido_en, u.nombre AS solicitante, a.nombre AS decidido_por
     FROM solicitudes_club s JOIN usuarios u ON u.id = s.solicitante_id
     LEFT JOIN usuarios a ON a.id = s.decidido_por
     WHERE s.estado IN ('aprobada', 'rechazada') ORDER BY s.decidido_en DESC, s.id DESC LIMIT ?`,
    [DECISIONES_VISIBLES]
  );
  return {
    pendientes: filas.map(({ fecha_nacimiento, club_id, ...f }) => {
      const edad = calcularEdad(fecha_nacimiento);
      return {
        ...f,
        ya_existia: club_id !== null,
        edad,
        grado_nombre: nombreGrado(f.grado, edad),
        grado_poco_habitual: gradoPocoHabitual(f.grado, edad),
        seminarios: seminarios.get(f.solicitante_id),
      };
    }),
    decididas,
  };
}

async function bloquearPendiente(conn, id) {
  const [[solicitud]] = await conn.query("SELECT * FROM solicitudes_club WHERE id = ? FOR UPDATE", [id]);
  if (solicitud?.estado !== "pendiente") throw errorHttp(404, "Esa solicitud ya no está pendiente");
  return solicitud;
}

const aprobarSolicitud = (id, adminId) =>
  enTransaccion(async (conn) => {
    const solicitud = await bloquearPendiente(conn, id);
    const solicitante = await leerSolicitante(conn, solicitud.solicitante_id);
    try {
      exigirQuePuede(solicitante, solicitud.club_id !== null);
    } catch {
      throw errorHttp(409, "Todavía no cumple los requisitos: revisa su edad, su grado y la foto de su seminario");
    }
    if (solicitud.club_id === null && solicitante.club_id) {
      throw errorHttp(409, "Esta persona ya está en otro club");
    }
    await aplicarAprobacion(conn, solicitud, adminId);
    if (solicitante.id !== adminId) {
      await avisar(conn, solicitante.id, `Tu solicitud del club «${solicitud.nombre}» fue aprobada. Ya puedes compartir su código.`);
    }
  });

const rechazarSolicitud = (id, adminId, motivo) =>
  enTransaccion(async (conn) => {
    const solicitud = await bloquearPendiente(conn, id);
    await conn.query(
      `UPDATE solicitudes_club SET estado = 'rechazada', motivo = ?, decidido_por = ?,
         decidido_en = CURRENT_TIMESTAMP WHERE id = ?`,
      [motivo, adminId, id]
    );
    await avisar(
      conn,
      solicitud.solicitante_id,
      `Tu solicitud del club «${solicitud.nombre}» no fue aprobada. Puedes corregirla y enviarla de nuevo en Perfil y club. Motivo: ${motivo}`
    );
  });

const contarPendientes = async (db) =>
  Number((await db.query("SELECT COUNT(*) AS n FROM solicitudes_club WHERE estado = 'pendiente'"))[0][0].n);

module.exports = {
  esAdministrador,
  solicitarClub,
  notificarSolicitud,
  cancelarSolicitud,
  solicitudPropia,
  listarSolicitudes,
  aprobarSolicitud,
  rechazarSolicitud,
  contarPendientes,
};
