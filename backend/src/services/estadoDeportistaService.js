const { errorHttp } = require("./sesionEjerciciosService");
const { calcularEdad } = require("../../../shared/perfilDeportista");
const { CLUBES_ACTIVOS } = require("../config/funciones");

const DISPONIBLE = { estado: "disponible", motivo: null, fecha_inicio: null, fecha_revision: null };

const enClub = (deportista) =>
  CLUBES_ACTIVOS && Boolean(deportista.club_id) && deportista.club_estado === "aprobado";

// Último estado que puso el club actual, o null si no ha puesto ninguno o no tiene club.
async function estadoDelClub(db, deportista) {
  return enClub(deportista) ? ultimoDelClub(db, deportista) : null;
}

const ultimoDelClub = async (db, deportista) =>
  (
    await db.query(
      `SELECT e.estado, e.motivo, e.fecha_inicio, e.fecha_revision, e.creado_en, u.nombre AS entrenador_nombre
       FROM estados_deportista e LEFT JOIN usuarios u ON u.id = e.entrenador_id
       WHERE e.practicante_id = ? AND e.club_id = ? ORDER BY e.id DESC LIMIT 1`,
      [deportista.id, deportista.club_id]
    )
  )[0][0] ?? null;

// Lo que puso cada entrenador con acceso por código vigente y permiso de ajustar.
async function estadosPorCodigo(db, deportista) {
  const [filas] = await db.query(
    `SELECT e.estado, e.motivo, e.fecha_inicio, e.fecha_revision, u.nombre AS entrenador_nombre
     FROM accesos_entrenador a JOIN usuarios u ON u.id = a.entrenador_id
     JOIN estados_entrenador e ON e.acceso_id = a.id
     WHERE a.deportista_id = ? AND a.retirado_en IS NULL AND a.permiso = 'ajustar'
       AND NOT EXISTS (SELECT 1 FROM estados_entrenador nuevo WHERE nuevo.acceso_id = a.id AND nuevo.id > e.id)`,
    [deportista.id]
  );
  return filas;
}

// Si hay varios, manda el más estricto.
const ORDEN_ESTADOS = ["disponible", "con_restriccion", "bloqueado"];
async function estadoVigente(db, deportista) {
  const estados = [await estadoDelClub(db, deportista), ...(await estadosPorCodigo(db, deportista))];
  return estados
    .filter(Boolean)
    .reduce((a, b) => (ORDEN_ESTADOS.indexOf(b.estado) > ORDEN_ESTADOS.indexOf(a.estado) ? b : a), DISPONIBLE);
}

/**
 * Con los clubes apagados, el bloqueo o la restricción que puso un club ya no se aplica, pero la
 * persona debe responder de nuevo si tiene una lesión: hasta entonces, su respuesta no cuenta.
 */
async function conLesionVigente(db, deportista) {
  if (CLUBES_ACTIVOS || !deportista.club_id || deportista.club_estado !== "aprobado") return deportista;
  const estado = await ultimoDelClub(db, deportista);
  const sinResponder =
    estado && estado.estado !== "disponible" && !(deportista.lesion_en >= estado.creado_en && deportista.lesion_en);
  return sinResponder ? { ...deportista, lesion: null, lesion_zona: null } : deportista;
}

// Respuestas obligatorias para que un deportista genere por su cuenta.
const OBLIGATORIOS = [
  ["fecha_nacimiento", "fecha de nacimiento"],
  ["grado", "grado"],
  ["modalidad", "modalidad"],
  ["nivel", "nivel"],
  ["pausa_entrenamiento", "tiempo sin entrenar"],
  ["dias_disponibles", "días disponibles por semana"],
  ["lesion", "si tienes una lesión o molestia"],
];
const datosFaltantes = (deportista) =>
  OBLIGATORIOS.filter(([campo]) => !deportista[campo]).map(([, nombre]) => nombre);

// Sin club, o al salir de uno estando bloqueado, hay que responder todo el cuestionario. También
// el entrenador que entrena: nadie más pone su estado.
const necesitaCuestionario = (deportista) =>
  deportista.rol === "entrenador" || !enClub(deportista) || Boolean(deportista.cuestionario_pendiente);

const MENSAJE_LESION =
  "Se reportó una lesión, por eso no se genera el entrenamiento. Lo recomendable es consultar " +
  "a un profesional de salud. Cuando la situación cambie, se actualiza la respuesta en Mi perfil.";

/**
 * Obligatorio en toda ruta que cree ciclos o sesiones para un deportista. Usar dentro
 * de la transacción: reserva su fila para que un bloqueo simultáneo no se cuele.
 */
async function exigirPuedeGenerar(conn, deportistaId, usuario) {
  const [[guardado]] = await conn.query(
    `SELECT id, rol, deporte, modalidad, nivel, grado, fecha_nacimiento, club_id, club_estado, pausa_entrenamiento,
            dias_disponibles, lesion, lesion_en, proximo_torneo, cuestionario_pendiente
     FROM usuarios WHERE id = ? FOR UPDATE`,
    [deportistaId]
  );
  if (!guardado) throw errorHttp(404, "El deportista no existe");
  const deportista = await conLesionVigente(conn, guardado);

  const delClub = await estadoDelClub(conn, deportista);
  const vigente = await estadoVigente(conn, deportista);
  if (vigente.estado === "bloqueado") {
    throw errorHttp(
      403,
      `No se pueden generar entrenamientos: el entrenador bloqueó a este deportista. Motivo: ${vigente.motivo}`
    );
  }
  // Al entrenador del club le basta el estado que él mismo pone.
  const exigeDatos = usuario.id === deportista.id ? necesitaCuestionario(deportista) : !enClub(deportista);
  const faltan = exigeDatos ? datosFaltantes(deportista) : [];
  if (faltan.length > 0) {
    throw errorHttp(
      400,
      usuario.id === deportista.id
        ? `Antes de generar completa en ${deportista.rol === "entrenador" ? "Mi entrenamiento" : "Mi perfil"}: ${faltan.join(", ")}.`
        : `Antes de crear su plan, el deportista debe completar en su perfil: ${faltan.join(", ")}.`
    );
  }
  // En un club manda el estado que haya puesto el entrenador.
  if (deportista.lesion === "lesion" && !delClub) throw errorHttp(403, MENSAJE_LESION);

  return {
    ...deportista,
    // Sin un entrenador que lo acompañe, el menor de edad va con más cuidado.
    sinClub: !enClub(deportista) && usuario.id === deportista.id,
    edad: calcularEdad(deportista.fecha_nacimiento),
    // El aviso del deportista solo puede hacer el plan más suave, nunca más exigente.
    conRestriccion:
      vigente.estado === "con_restriccion" || ["molestia", "lesion"].includes(deportista.lesion),
  };
}

module.exports = {
  enClub,
  estadoDelClub,
  estadoVigente,
  conLesionVigente,
  datosFaltantes,
  necesitaCuestionario,
  exigirPuedeGenerar,
};
