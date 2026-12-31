const crypto = require("node:crypto");
const pool = require("../config/db");
const { errorHttp } = require("./sesionEjerciciosService");
const {
  JOIN_AUTORIZACION,
  CAMPOS_HABILITACION,
  esEntrenadorDeClub,
  puedeUsarCodigos,
} = require("./entrenadorService");
const { CLUBES_ACTIVOS } = require("../config/funciones");

const DIAS_ACCESO = 14;
const hashToken = (token) => crypto.createHash("sha256").update(token).digest("hex");

// --- Token de acceso: se entrega una vez y en la base solo queda su hash ---

async function crearAcceso(usuarioId) {
  const token = crypto.randomBytes(32).toString("hex");
  await pool.query("DELETE FROM accesos WHERE usuario_id = ? AND expira_en <= UTC_TIMESTAMP()", [
    usuarioId,
  ]);
  await pool.query(
    `INSERT INTO accesos (usuario_id, token_hash, expira_en, perfil)
     SELECT id, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL ? DAY), ultimo_perfil FROM usuarios WHERE id = ?`,
    [hashToken(token), DIAS_ACCESO, usuarioId]
  );
  return token;
}

const cerrarAcceso = (token) =>
  pool.query("DELETE FROM accesos WHERE token_hash = ?", [hashToken(token)]);

/** Deja abierta solo la sesión de `token`. */
const cerrarOtrosAccesos = (conn, usuarioId, token) =>
  conn.query("DELETE FROM accesos WHERE usuario_id = ? AND token_hash <> ?", [usuarioId, hashToken(token)]);

/**
 * `usuarios.rol` dice qué puede ser la cuenta: 'entrenador' tiene los dos perfiles. Con cuál se está
 * usando se guarda en cada sesión, así que el celular y el computador pueden ir distintos.
 * En req.usuario, `rol` es el perfil en uso y `es_entrenador` dice si la cuenta tiene los dos.
 */
const PERFIL_EN_USO = "IF(u.rol = 'entrenador', COALESCE(a.perfil, u.rol), u.rol)";

async function usarPerfil(conn, { id }, token, perfil) {
  await conn.query("UPDATE accesos SET perfil = ? WHERE usuario_id = ? AND token_hash = ?", [perfil, id, hashToken(token)]);
}

async function buscarUsuarioPorToken(token) {
  const [filas] = await pool.query(
    `SELECT u.id, u.nombre, u.email, ${PERFIL_EN_USO} AS rol, u.rol = 'entrenador' AS es_entrenador, u.modalidad, u.nivel, u.fecha_nacimiento, u.grado,
            u.club_id, u.club_estado, u.club_desde, u.comparte_historial, u.deporte, u.lesion_en,
            u.privacidad_version, u.acudiente_en, u.correo_confirmado_en, ${CAMPOS_HABILITACION}
     FROM accesos a JOIN usuarios u ON u.id = a.usuario_id ${JOIN_AUTORIZACION}
     WHERE a.token_hash = ? AND a.expira_en > UTC_TIMESTAMP() LIMIT 1`,
    [hashToken(token)]
  );
  return filas[0] || null;
}

// --- Permisos ---

const visibleParaClub = (alias, fecha) =>
  `(${alias}.comparte_historial = 1 OR ${fecha} >= ${alias}.club_desde)`;

/**
 * Condición SQL: el deportista `alias` (fila de usuarios) está a la vista de este entrenador.
 * Es el único lugar que lo decide para listas, planes, sesiones y rutinas.
 * - Por código: la persona le dio acceso y no lo ha retirado, aunque también sea entrenadora.
 * - Por club, si los clubes están activos: es miembro aprobado del suyo.
 * Con `fecha` (una columna) aplica también desde qué día ve, salvo que le compartan el historial.
 */
function condicionDeportista(usuario, alias, fecha = null) {
  const partes = [];
  const params = [];
  if (puedeUsarCodigos(usuario)) {
    partes.push(`EXISTS (SELECT 1 FROM accesos_entrenador ae
      WHERE ae.entrenador_id = ? AND ae.deportista_id = ${alias}.id AND ae.retirado_en IS NULL
        ${fecha ? `AND (ae.historial = 1 OR ${fecha} >= ae.desde)` : ""})`);
    params.push(usuario.id);
  }
  if (esEntrenadorDeClub(usuario)) {
    partes.push(`(${alias}.rol = 'practicante' AND ${alias}.club_estado = 'aprobado' AND ${alias}.club_id = ?
      ${fecha ? `AND ${visibleParaClub(alias, fecha)}` : ""})`);
    params.push(usuario.club_id);
  }
  if (partes.length === 0) return { sql: "FALSE", params };
  return { sql: `(${partes.join(" OR ")})`, params };
}

/**
 * Condición SQL de acceso a un plan o sesión. Requiere los alias `mc` (macrociclos)
 * y `dep` (LEFT JOIN usuarios: el deportista, si hay).
 * - Cada quien ve lo suyo y los planes sin deportista que creó.
 * - El entrenador ve, además, lo de los deportistas que tiene a la vista.
 * - Sin clubes, conserva a la vista los planes que hizo, salvo que el deportista haya dejado de
 *   compartirle; sin acceso vigente no ve lo que el deportista reporta (ver `ocultarReporte`).
 * `fecha` es la columna que se compara con el día desde el que puede ver.
 */
function condicionAcceso(usuario, fecha = "s.fecha_sesion") {
  const partes = ["dep.id = ?", "(dep.id IS NULL AND mc.creador_id = ?)"];
  const params = [usuario.id, usuario.id];
  if (usuario.rol === "entrenador") {
    const deportista = condicionDeportista(usuario, "dep", fecha);
    partes.push(deportista.sql);
    params.push(...deportista.params);
    if (!CLUBES_ACTIVOS) {
      const previo = `SELECT 1 FROM accesos_entrenador previo
        WHERE previo.entrenador_id = mc.creador_id AND previo.deportista_id = dep.id`;
      partes.push(`(mc.creador_id = ? AND (NOT EXISTS (${previo})
        OR EXISTS (${previo} AND previo.retirado_en IS NULL)))`);
      params.push(usuario.id);
    }
  }
  return { sql: `(${partes.join(" OR ")})`, params };
}

/**
 * Qué puede hacer este entrenador con cada deportista a la vista, por id:
 * `ajustar` (cambiar sesiones, planes y estado) y `desde` (null: ve todo el historial).
 */
async function accesosDelEntrenador(db, usuario, deportistaIds) {
  const ids = [...new Set(deportistaIds.filter(Boolean))];
  const { sql, params } = condicionDeportista(usuario, "u");
  if (ids.length === 0 || usuario.rol !== "entrenador") return new Map();
  const [filas] = await db.query(
    `SELECT u.id, u.club_id, u.club_estado, u.club_desde, u.comparte_historial,
            ae.id AS acceso_id, ae.permiso, ae.historial, ae.desde
     FROM usuarios u LEFT JOIN accesos_entrenador ae
       ON ae.deportista_id = u.id AND ae.entrenador_id = ? AND ae.retirado_en IS NULL
     WHERE u.id IN (?) AND ${sql}`,
    [usuario.id, ids, ...params]
  );
  const porCodigo = puedeUsarCodigos(usuario);
  return new Map(
    filas.map((f) => {
      const delClub =
        esEntrenadorDeClub(usuario) && f.club_estado === "aprobado" && f.club_id === usuario.club_id;
      const codigo = porCodigo && f.acceso_id !== null;
      const inicios = [
        ...(delClub ? [f.comparte_historial ? null : f.club_desde] : []),
        ...(codigo ? [f.historial ? null : f.desde] : []),
      ];
      return [
        f.id,
        {
          origen: delClub ? "club" : "codigo",
          acceso_id: codigo ? f.acceso_id : null,
          ajustar: delClub || (codigo && f.permiso === "ajustar"),
          desde: inicios.includes(null) ? null : inicios.sort()[0],
        },
      ];
    })
  );
}

const JOIN_SESION = `
  JOIN microciclos mi ON mi.id = s.microciclo_id
  JOIN mesociclos me ON me.id = mi.mesociclo_id
  JOIN macrociclos mc ON mc.id = me.macrociclo_id
  LEFT JOIN usuarios dep ON dep.id = COALESCE(s.practicante_id, mc.practicante_id)`;

// Lo que cuenta el deportista solo es para él y para quien tiene acceso vigente.
const REPORTE = ["rpe_reportado", "duracion_min", "motivo_ajuste", "motivo_inasistencia", "rutina_reemplazo_id"];
const ocultarReporte = (sesion) => ({
  ...sesion,
  ...Object.fromEntries(REPORTE.map((campo) => [campo, null])),
  estado: "planificada",
  solo_plan: true,
});

// Un plan modelo del entrenador: no es de nadie, así que no lleva reportes.
const ES_MODELO = "EXISTS (SELECT 1 FROM planes_modelo pm WHERE pm.macrociclo_id = mc.id)";

/**
 * Quita de unas sesiones lo que este entrenador no debe ver: con permiso de solo ver, el motivo
 * de una inasistencia; en lo que ve solo por haber hecho el plan, todo lo que el deportista reporta.
 * Cada sesión debe traer `deportista_id` y `fecha_sesion`.
 */
async function filtrarSesiones(db, sesiones, usuario) {
  if (usuario.rol !== "entrenador") return sesiones;
  const accesos = await accesosDelEntrenador(db, usuario, sesiones.map((s) => s.deportista_id));
  return sesiones.map((s) => {
    if (s.deportista_id === null || s.deportista_id === usuario.id) return s;
    const acceso = accesos.get(s.deportista_id);
    if (!acceso || (acceso.desde && s.fecha_sesion < acceso.desde)) return ocultarReporte(s);
    return acceso.ajustar ? s : { ...s, motivo_inasistencia: null };
  });
}

// Lo ajeno responde igual que lo inexistente, para no revelar que existe.
async function exigirSesionAccesible(db, sesionId, usuario) {
  const acceso = condicionAcceso(usuario);
  const [filas] = await db.query(
    `SELECT s.id, s.modificada_por, dep.id AS deportista_id, mc.creador_id, ${ES_MODELO} AS es_modelo
     FROM sesiones s ${JOIN_SESION} WHERE s.id = ? AND ${acceso.sql}`,
    [sesionId, ...acceso.params]
  );
  if (filas.length === 0) throw errorHttp(404, "La sesión no existe");
  return filas[0];
}

// Para cambiar algo de un deportista ajeno no basta con verlo.
async function exigirAjuste(db, deportistaId, usuario) {
  const acceso = (await accesosDelEntrenador(db, usuario, [deportistaId])).get(deportistaId);
  if (!acceso?.ajustar) throw errorHttp(403, "Solo tienes permiso para ver. El deportista puede cambiarlo.");
  return acceso;
}

/**
 * Deportista a la vista de este entrenador, con su `acceso`. `bloquear` lo reserva dentro de
 * una transacción. `ajustar` exige, además, ese permiso.
 */
async function exigirDeportista(db, deportistaId, entrenador, { bloquear = false, ajustar = false } = {}) {
  const [[deportista]] = await db.query(
    `SELECT id, nombre, rol, modalidad, nivel, fecha_nacimiento, grado, club_id, club_estado,
            club_desde, comparte_historial, pausa_entrenamiento, dias_disponibles, lesion, lesion_en,
            lesion_zona, institucion, proximo_torneo
     FROM usuarios WHERE id = ? ${bloquear ? "FOR UPDATE" : ""}`,
    [deportistaId]
  );
  const acceso = (await accesosDelEntrenador(db, entrenador, [deportistaId])).get(deportistaId);
  if (!deportista || !acceso) throw errorHttp(404, "Ese deportista no comparte contigo");
  if (ajustar) await exigirAjuste(db, deportistaId, entrenador);
  return { ...deportista, acceso };
}

module.exports = {
  hashToken,
  crearAcceso,
  cerrarAcceso,
  cerrarOtrosAccesos,
  buscarUsuarioPorToken,
  usarPerfil,
  esEntrenadorDeClub,
  condicionAcceso,
  condicionDeportista,
  accesosDelEntrenador,
  filtrarSesiones,
  exigirSesionAccesible,
  exigirAjuste,
  exigirDeportista,
  JOIN_SESION,
  ES_MODELO,
};
