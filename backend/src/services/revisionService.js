// Revisión de los entrenadores. Quien completa los requisitos pasa solo a la lista del
// administrador. La fila más reciente de revisiones_entrenador es la vigente.
const { errorHttp } = require("./sesionEjerciciosService");
const { enTransaccion } = require("./transaccion");
const { avisar } = require("./avisosService");
const { avisarRevisionEntrenador } = require("./correoService");
const { seminariosDe } = require("./seminariosService");
const { esAdministrador } = require("./solicitudesClubService");
const { JOIN_AUTORIZACION, CAMPOS_HABILITACION, cumpleRequisitos } = require("./entrenadorService");
const { nombreGrado, gradoPocoHabitual } = require("../../../shared/grados");
const { CLUBES_ACTIVOS } = require("../config/funciones");
const { calcularEdad } = require("../../../shared/perfilDeportista");

const MINUTOS_ENTRE_CORREOS = 60;
const DECISIONES_VISIBLES = 20;

const SELECT_ENTRENADOR = `SELECT u.id, u.nombre, u.rol, u.grado, u.fecha_nacimiento, u.club_id, u.club_estado,
  ${CAMPOS_HABILITACION} FROM usuarios u ${JOIN_AUTORIZACION}`;

/**
 * Único punto donde se guarda una decisión. `metodo` dice cómo se tomó: hoy solo existe
 * "administrador". Una aprobación automática o por código entraría por aquí.
 */
const registrarDecision = (conn, revisionId, { estado, metodo, decididoPor, motivo = null }) =>
  conn.query(
    `UPDATE revisiones_entrenador SET estado = ?, metodo = ?, decidido_por = ?, motivo = ?,
       decidido_en = CURRENT_TIMESTAMP WHERE id = ?`,
    [estado, metodo, decididoPor, motivo, revisionId]
  );

const vigenteDe = async (db, entrenadorId) =>
  (
    await db.query("SELECT * FROM revisiones_entrenador WHERE entrenador_id = ? ORDER BY id DESC LIMIT 1", [
      entrenadorId,
    ])
  )[0][0];

/**
 * Cambió lo que se revisó: lo decidido, o lo que se estaba mirando, deja de valer.
 * `soloAgregado`: sumó algo sin tocar lo revisado, así que solo sirve para corregir un rechazo.
 */
const anularRevision = (conn, entrenadorId, { soloAgregado = false } = {}) =>
  conn.query("UPDATE revisiones_entrenador SET estado = 'anulada' WHERE entrenador_id = ? AND estado IN (?)", [
    entrenadorId,
    soloAgregado ? ["rechazada"] : ["pendiente", "aprobada", "rechazada"],
  ]);

// Con los clubes activos la revisión la hace el club, y esta lista no recibe a nadie.
const porCrear = (entrenador) =>
  !CLUBES_ACTIVOS &&
  entrenador?.rol === "entrenador" &&
  [null, "anulada"].includes(entrenador.revision_estado) &&
  cumpleRequisitos(entrenador);

/** Si cumple todo y no tiene revisión vigente, crea una. Devuelve su id si queda esperando. */
async function sincronizarRevision(conn, entrenadorId) {
  await conn.query("SELECT id FROM usuarios WHERE id = ? FOR UPDATE", [entrenadorId]);
  const [[entrenador]] = await conn.query(`${SELECT_ENTRENADOR} WHERE u.id = ?`, [entrenadorId]);
  const crear = porCrear(entrenador);
  if (!crear && entrenador?.revision_estado !== "pendiente") return null;
  const revisionId = crear
    ? (await conn.query("INSERT INTO revisiones_entrenador (entrenador_id) VALUES (?)", [entrenadorId]))[0].insertId
    : (await vigenteDe(conn, entrenadorId)).id;
  // El administrador que cumple los requisitos queda aprobado y registrado así.
  if (cumpleRequisitos(entrenador) && (await esAdministrador(conn, entrenadorId))) {
    await registrarDecision(conn, revisionId, {
      estado: "aprobada",
      metodo: "administrador",
      decididoPor: entrenadorId,
    });
    return null;
  }
  return crear ? revisionId : null;
}

/** Se llama sin esperar: si el correo falla, la revisión sigue en la lista. */
async function notificarRevision(db, revisionId) {
  if (!revisionId) return;
  try {
    const [[{ recientes }]] = await db.query(
      `SELECT COUNT(*) AS recientes FROM revisiones_entrenador otra
       JOIN revisiones_entrenador esta ON esta.entrenador_id = otra.entrenador_id
       WHERE esta.id = ? AND otra.correo_en > DATE_SUB(CURRENT_TIMESTAMP, INTERVAL ? MINUTE)`,
      [revisionId, MINUTOS_ENTRE_CORREOS]
    );
    if (recientes > 0) return;
    await avisarRevisionEntrenador();
    await db.query("UPDATE revisiones_entrenador SET correo_en = CURRENT_TIMESTAMP WHERE id = ?", [revisionId]);
  } catch (error) {
    console.error("No se envió el correo de la revisión:", error.code || error.message);
  }
}

// Al entrar: pone en la lista a quien ya cumplía antes de que existiera esta revisión.
async function ponerAlDia(db, entrenador) {
  if (!porCrear(entrenador) && entrenador.revision_estado !== "pendiente") return;
  const revisionId = await enTransaccion((conn) => sincronizarRevision(conn, entrenador.id));
  notificarRevision(db, revisionId);
}

// Lo mismo para quienes no han vuelto a entrar, cuando el administrador abre la lista.
async function ponerAlDiaTodos(db) {
  const [filas] = await db.query(
    `${SELECT_ENTRENADOR} WHERE u.rol = 'entrenador'
       AND EXISTS (SELECT 1 FROM seminarios_entrenador s JOIN certificados_foto f ON f.seminario_id = s.id WHERE s.usuario_id = u.id)
       AND NOT EXISTS (SELECT 1 FROM revisiones_entrenador r WHERE r.entrenador_id = u.id AND r.estado <> 'anulada')`
  );
  for (const { id } of filas.filter(porCrear)) {
    await enTransaccion((conn) => sincronizarRevision(conn, id));
  }
}

const contarRevisiones = async (db) => {
  await ponerAlDiaTodos(db);
  const [[{ n }]] = await db.query("SELECT COUNT(*) AS n FROM revisiones_entrenador WHERE estado = 'pendiente'");
  return Number(n);
};

/** Datos declarados de quien espera. Nada de sus deportistas. */
async function listarRevisiones(db) {
  await ponerAlDiaTodos(db);
  const [filas] = await db.query(
    `SELECT r.id, r.creado_en, u.id AS entrenador_id, u.nombre, u.grado, u.fecha_nacimiento
     FROM revisiones_entrenador r JOIN usuarios u ON u.id = r.entrenador_id
     WHERE r.estado = 'pendiente' ORDER BY r.id`
  );
  const seminarios = await seminariosDe(db, filas.map((f) => f.entrenador_id));
  const [decididas] = await db.query(
    `SELECT r.id, r.estado, r.metodo, r.motivo, r.decidido_en, u.nombre, a.nombre AS decidido_por
     FROM revisiones_entrenador r JOIN usuarios u ON u.id = r.entrenador_id
     LEFT JOIN usuarios a ON a.id = r.decidido_por
     WHERE r.decidido_en IS NOT NULL ORDER BY r.decidido_en DESC, r.id DESC LIMIT ?`,
    [DECISIONES_VISIBLES]
  );
  return {
    pendientes: filas.map(({ fecha_nacimiento, entrenador_id, ...f }) => {
      const edad = calcularEdad(fecha_nacimiento);
      return {
        ...f,
        edad,
        grado_nombre: nombreGrado(f.grado, edad),
        grado_poco_habitual: gradoPocoHabitual(f.grado, edad),
        seminarios: seminarios.get(entrenador_id),
      };
    }),
    decididas,
  };
}

async function bloquearPendiente(conn, revisionId) {
  const [[revision]] = await conn.query("SELECT * FROM revisiones_entrenador WHERE id = ? FOR UPDATE", [revisionId]);
  if (revision?.estado !== "pendiente") {
    throw errorHttp(404, "Esa revisión ya no está pendiente. Si la persona cambió sus datos, vuelve a cargar la página.");
  }
  return revision;
}

const aprobarRevision = (revisionId, adminId) =>
  enTransaccion(async (conn) => {
    const { entrenador_id } = await bloquearPendiente(conn, revisionId);
    const [[entrenador]] = await conn.query(`${SELECT_ENTRENADOR} WHERE u.id = ?`, [entrenador_id]);
    if (entrenador.rol !== "entrenador" || !cumpleRequisitos(entrenador)) {
      throw errorHttp(409, "Todavía no cumple los requisitos: revisa su edad, su grado y la foto de su seminario");
    }
    await registrarDecision(conn, revisionId, { estado: "aprobada", metodo: "administrador", decididoPor: adminId });
    await avisar(conn, entrenador_id, "Tu perfil de entrenador fue aprobado. Ya puedes usar los códigos que te den tus deportistas.");
  });

const rechazarRevision = (revisionId, adminId, motivo) =>
  enTransaccion(async (conn) => {
    const { entrenador_id } = await bloquearPendiente(conn, revisionId);
    await registrarDecision(conn, revisionId, {
      estado: "rechazada",
      metodo: "administrador",
      decididoPor: adminId,
      motivo,
    });
    await avisar(conn, entrenador_id, `Tu perfil de entrenador no fue aprobado. Corrígelo en Mi perfil y se envía de nuevo. Motivo: ${motivo}`);
  });

/** Para pedir otra revisión sin cambiar nada, por ejemplo si hubo una confusión. */
async function reenviarRevision(db, entrenadorId) {
  const revisionId = await enTransaccion(async (conn) => {
    if ((await vigenteDe(conn, entrenadorId))?.estado !== "rechazada") {
      throw errorHttp(409, "No hay nada que enviar de nuevo");
    }
    await anularRevision(conn, entrenadorId);
    return sincronizarRevision(conn, entrenadorId);
  });
  notificarRevision(db, revisionId);
}

async function revisionPropia(db, entrenadorId) {
  const revision = await vigenteDe(db, entrenadorId);
  if (!revision || revision.estado === "anulada") return null;
  return { estado: revision.estado, motivo: revision.motivo, fecha: revision.decidido_en ?? revision.creado_en };
}

module.exports = {
  anularRevision,
  sincronizarRevision,
  notificarRevision,
  ponerAlDia,
  contarRevisiones,
  listarRevisiones,
  aprobarRevision,
  rechazarRevision,
  reenviarRevision,
  revisionPropia,
};
