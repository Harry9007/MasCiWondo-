const crypto = require("node:crypto");
const { errorHttp } = require("./sesionEjerciciosService");
const { enTransaccion } = require("./transaccion");
const { crearLimite } = require("./limiteIntentos");
const { estadoDelClub } = require("./estadoDeportistaService");
const { cerrarAutorizaciones, exigirRequisitos, clubAprobado } = require("./entrenadorService");
const { hoyIso } = require("../../../shared/perfilDeportista");

// Sin caracteres que se confunden (0/O, 1/I/L).
const ALFABETO = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const LARGO_CODIGO = 8;
const LETRAS_BUSQUEDA = 3;
const MAXIMO_RESULTADOS = 8;

const limiteCodigos = crearLimite(10);
const limiteBusquedas = crearLimite(120);

// Sin tildes ni mayúsculas, igual en cualquier base de datos.
const paraBuscar = (valor) =>
  valor.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();

const generarCodigo = () =>
  Array.from({ length: LARGO_CODIGO }, () => ALFABETO[crypto.randomInt(ALFABETO.length)]).join("");

const normalizarCodigo = (valor) =>
  typeof valor === "string" ? valor.toUpperCase().replace(/[^A-Z0-9]/g, "") : "";

// `origen` identifica a quien intenta (usuario o IP) para limitar los códigos errados.
async function buscarClubPorCodigo(db, valor, origen) {
  if (limiteCodigos.bloqueado(origen)) {
    throw errorHttp(429, "Demasiados códigos incorrectos. Espera 15 minutos.");
  }
  const [filas] = await db.query(`SELECT c.id, c.nombre FROM clubes c WHERE c.codigo = ? AND ${clubAprobado("c.id")} LIMIT 1`, [
    normalizarCodigo(valor),
  ]);
  if (filas.length === 0) {
    limiteCodigos.fallar(origen);
    throw errorHttp(400, "El código del club no es válido");
  }
  return filas[0];
}

// Al club se entra solo con código. El deportista entra directo; el entrenador queda
// 'pendiente', sin acceso a nada, hasta que lo aprueben (ver entrenadorService).
const estadoInicial = (rol) => (rol === "practicante" ? "aprobado" : "pendiente");

async function exigirNoResponsable(conn, usuarioId) {
  const [filas] = await conn.query("SELECT id FROM clubes WHERE responsable_id = ? LIMIT 1", [
    usuarioId,
  ]);
  if (filas.length > 0) {
    throw errorHttp(409, "Eres responsable de tu club: no puedes salir ni cambiarte a otro");
  }
}

/**
 * Saca a la persona de su club actual. Si estaba bloqueada, el bloqueo deja de aplicarse
 * pero debe responder de nuevo el cuestionario antes de generar entrenamientos. Si era un
 * entrenador autorizado, la autorización de ese club termina. `actorId`: quién lo hace.
 */
async function desvincular(conn, usuarioId, actorId) {
  const [[usuario]] = await conn.query(
    "SELECT id, club_id, club_estado FROM usuarios WHERE id = ? FOR UPDATE",
    [usuarioId]
  );
  const estado = await estadoDelClub(conn, usuario);
  if (estado?.estado === "bloqueado") {
    await conn.query(
      `UPDATE usuarios SET pausa_entrenamiento = NULL, dias_disponibles = NULL, lesion = NULL,
              lesion_zona = NULL, cuestionario_pendiente = 1 WHERE id = ?`,
      [usuarioId]
    );
  }
  await cerrarAutorizaciones(conn, usuarioId, actorId);
  await conn.query(
    `UPDATE usuarios SET club_id = NULL, club_estado = NULL, club_desde = NULL, comparte_historial = 0
     WHERE id = ?`,
    [usuarioId]
  );
}

// Lo que se le muestra al deportista antes de entrar al club.
const VISIBLE_PARA_EL_CLUB = [
  "Tu perfil deportivo: edad, grado, modalidad, nivel, tiempo sin entrenar, días disponibles, institución y próximo torneo.",
  "Tu respuesta actual sobre lesión o molestia, con la zona si la escribiste.",
  "Las sesiones y rutinas con fecha desde hoy, con tu esfuerzo, duración y notas.",
  "Las sesiones y rutinas anteriores, solo si marcas compartir tu historial.",
];

/** Sin `confirmar` solo informa a qué club entraría y qué verá el entrenador. */
async function unirseConCodigo(usuario, { codigo, confirmar, compartirHistorial }) {
  return enTransaccion(async (conn) => {
    await exigirNoResponsable(conn, usuario.id);
    if (usuario.rol === "entrenador") exigirRequisitos(usuario);
    const [enRevision] = await conn.query(
      "SELECT id FROM solicitudes_club WHERE solicitante_id = ? AND estado = 'pendiente'",
      [usuario.id]
    );
    if (enRevision.length > 0) {
      throw errorHttp(409, "Tienes una solicitud para crear un club: cancélala antes de entrar a otro");
    }
    const club = await buscarClubPorCodigo(conn, codigo, `usuario:${usuario.id}`);
    if (club.id === usuario.club_id) {
      throw errorHttp(409, "Ya estás en ese club o esperando la aprobación");
    }
    if (!confirmar && usuario.rol === "practicante") {
      return { estado: "por_confirmar", club: club.nombre, visible: VISIBLE_PARA_EL_CLUB };
    }
    const estado = estadoInicial(usuario.rol);
    await desvincular(conn, usuario.id, usuario.id);
    await conn.query(
      `UPDATE usuarios SET club_id = ?, club_estado = ?, club_desde = ?, comparte_historial = ?
       WHERE id = ?`,
      [club.id, estado, hoyIso(), compartirHistorial ? 1 : 0, usuario.id]
    );
    return { estado, club: club.nombre };
  });
}

// Únicos datos de un club que se muestran sin iniciar sesión, y solo si está publicado.
const CAMPOS_PUBLICOS = `id, nombre, ciudad, descripcion, modalidades, horarios, direccion,
  telefono, correo_contacto, enlace, logo_tipo IS NOT NULL AS tiene_logo`;
const conLogo = (club) => ({ ...club, tiene_logo: Boolean(club.tiene_logo) });

async function buscarClubes(db, origen, valor) {
  const buscado = paraBuscar(typeof valor === "string" ? valor : "");
  if (buscado.replace(/[^\p{L}\p{N}]/gu, "").length < LETRAS_BUSQUEDA) {
    throw errorHttp(400, `Escribe al menos ${LETRAS_BUSQUEDA} letras del nombre del club`);
  }
  if (limiteBusquedas.bloqueado(origen)) {
    throw errorHttp(429, "Hiciste muchas búsquedas. Espera 15 minutos.");
  }
  limiteBusquedas.fallar(origen);
  const [filas] = await db.query(
    `SELECT id, nombre, ciudad, logo_tipo IS NOT NULL AS tiene_logo FROM clubes
     WHERE publicado = 1 AND ${clubAprobado("clubes.id")} AND nombre_busqueda LIKE ? ORDER BY nombre LIMIT ?`,
    [`%${buscado.replace(/[\\%_]/g, "\\$&")}%`, MAXIMO_RESULTADOS]
  );
  return filas.map(conLogo);
}

async function verClubPublicado(db, clubId) {
  const [filas] = await db.query(
    `SELECT ${CAMPOS_PUBLICOS} FROM clubes WHERE id = ? AND publicado = 1 AND ${clubAprobado("clubes.id")}`,
    [clubId]
  );
  if (filas.length === 0) throw errorHttp(404, "El club no existe o no tiene página pública");
  return conLogo(filas[0]);
}

async function salir(usuario) {
  return enTransaccion(async (conn) => {
    await exigirNoResponsable(conn, usuario.id);
    await desvincular(conn, usuario.id, usuario.id);
  });
}

module.exports = {
  normalizarCodigo,
  buscarClubPorCodigo,
  estadoInicial,
  generarCodigo,
  buscarClubes,
  verClubPublicado,
  paraBuscar,
  conLogo,
  CAMPOS_PUBLICOS,
  unirseConCodigo,
  desvincular,
  salir,
};
