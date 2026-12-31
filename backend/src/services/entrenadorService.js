const { errorHttp } = require("./sesionEjerciciosService");
const grados = require("../../../shared/grados");
const { nombreGrado } = grados;
const { seminariosDe } = require("./seminariosService");
const { calcularEdad } = require("../../../shared/perfilDeportista");
const { CLUBES_ACTIVOS } = require("../config/funciones");

const REGLAS = CLUBES_ACTIVOS ? grados.REGLAS_ENTRENADOR : grados.REGLAS_SOLO_NEGRO;

/**
 * Autorización vigente del entrenador `u` en su club actual. Al salir del club o
 * retirarla se cierra, así que hay una como máximo.
 */
const JOIN_AUTORIZACION = `LEFT JOIN autorizaciones_entrenador aut
  ON aut.entrenador_id = u.id AND aut.club_id = u.club_id AND aut.retirada_en IS NULL`;

// Un club funciona solo si el administrador aprobó su solicitud.
const clubAprobado = (clubId) =>
  `EXISTS (SELECT 1 FROM solicitudes_club sc WHERE sc.club_id = ${clubId} AND sc.estado = 'aprobada')`;

// Lo que necesitan `habilitacion` y `esEntrenadorDeClub`, además de grado, nacimiento y club.
// Requiere el JOIN de arriba. Solo cuentan los seminarios con la foto de su certificado.
const CAMPOS_HABILITACION = `aut.id AS autorizacion_id, aut.grado AS autorizacion_grado,
  (SELECT COUNT(*) FROM seminarios_entrenador sem JOIN certificados_foto cf ON cf.seminario_id = sem.id
    WHERE sem.usuario_id = u.id) AS seminarios_con_foto,
  (SELECT re.estado FROM revisiones_entrenador re WHERE re.entrenador_id = u.id
    ORDER BY re.id DESC LIMIT 1) AS revision_estado,
  ${clubAprobado("u.club_id")} AS club_aprobado`;

const CAMBIOS_VISIBLES = 5;
const { edadMinima, seminariosMinimos } = REGLAS;

const NO_CUMPLE = {
  insuficiente: CLUBES_ACTIVOS
    ? "Para ser entrenador necesitas cinturón azul o superior."
    : "Para ser entrenador necesitas cinturón negro, desde 1.er dan. Si tienes poom, primero convierte tu grado a dan.",
  sin_edad: `Para ser entrenador necesitas ${edadMinima} años cumplidos.`,
};

// Sin fecha de nacimiento no se sabe qué cinturones le corresponden: falta completar.
const nivelDe = (e) =>
  e.fecha_nacimiento
    ? grados.nivelEntrenador(e.grado, calcularEdad(e.fecha_nacimiento), REGLAS)
    : "sin_grado";
const esNegro = (e) => grados.puedeAutorizar(e.grado, calcularEdad(e.fecha_nacimiento));

// También queda registrada la aprobación de quien no la necesitaba por su grado: esa no lo
// autoriza si después declara azul.
const autorizadoPorGrado = (e) =>
  Boolean(e.autorizacion_id) && grados.nivelEntrenador(e.autorizacion_grado) === "con_autorizacion";

/** Por qué no puede registrarse como entrenador, o null. */
function rechazoRegistro(datos) {
  const motivo = NO_CUMPLE[nivelDe(datos)];
  return motivo ? `${motivo} Puedes crear una cuenta de deportista.` : null;
}

const SEGUN_REVISION = {
  aprobada: { estado: "habilitado", mensaje: null },
  pendiente: {
    estado: "en_revision",
    mensaje: "Tu perfil de entrenador está en revisión. Cuando lo aprueben podrás usar los códigos de tus deportistas.",
  },
  rechazada: {
    estado: "rechazado",
    mensaje: "Tu perfil de entrenador no fue aprobado. Corrige lo que te indicaron en Mi perfil y se envía de nuevo.",
  },
};

/**
 * Única condición para usar códigos y ver a quien los compartió: cumplir los requisitos y tener
 * una revisión aprobada. Se comprueba en cada petición.
 */
const puedeUsarCodigos = (usuario) =>
  usuario.rol === "entrenador" && usuario.revision_estado === "aprobada" && cumpleRequisitos(usuario);

/**
 * Qué puede hacer un entrenador según su edad, grado, seminarios y la autorización de su club.
 * Usa `grado`, `fecha_nacimiento`, `club_id`, `club_estado` y CAMPOS_HABILITACION.
 */
function habilitacion(entrenador) {
  const nivel = nivelDe(entrenador);
  if (NO_CUMPLE[nivel]) {
    return {
      estado: nivel,
      mensaje: CLUBES_ACTIVOS
        ? `${NO_CUMPLE[nivel]} Conservas tu cuenta y los planes que creaste. Si hay un error, corrígelo en Perfil y club. Para entrenar puedes crear aparte una cuenta de deportista, con otro correo.`
        : `${NO_CUMPLE[nivel]} Conservas tu cuenta y los planes que creaste. Si hay un error, corrígelo en tu perfil. Si quieres entrenar, ahí mismo puedes pasar tu cuenta a deportista.`,
    };
  }
  const faltan = [
    !entrenador.fecha_nacimiento && "tu fecha de nacimiento",
    !entrenador.grado && "tu grado",
    entrenador.seminarios_con_foto < seminariosMinimos &&
      "un seminario de entrenador o juez, con la foto de su certificado",
  ].filter(Boolean);
  if (faltan.length > 0) {
    return {
      estado: "incompleto",
      mensaje: `Para usar las funciones de entrenador completa en ${CLUBES_ACTIVOS ? "Perfil y club" : "Mi perfil"}: ${faltan.join(", ")}.`,
    };
  }
  if (!CLUBES_ACTIVOS) return SEGUN_REVISION[entrenador.revision_estado] ?? SEGUN_REVISION.pendiente;
  if (nivel === "directo") return { estado: "habilitado", mensaje: null };
  if (autorizadoPorGrado(entrenador) && entrenador.club_estado === "aprobado") {
    return { estado: "habilitado", mensaje: null };
  }
  return {
    estado: "pendiente",
    mensaje: entrenador.club_id
      ? "Tu cuenta espera la autorización del entrenador principal o de un entrenador cinturón negro del club."
      : "Tu grado necesita la autorización de un club: escribe su código en Perfil y club.",
  };
}

/** Lo que se pide para ser entrenador y si `e` ya lo cumple, para mostrarlo punto por punto. */
function requisitosDe(e, seminarios) {
  const edad = calcularEdad(e.fecha_nacimiento);
  const nivel = grados.nivelEntrenador(e.grado, edad === null ? null : Math.max(edad, edadMinima), REGLAS);
  return [
    { codigo: "edad", nombre: `Tener ${edadMinima} años cumplidos`, cumple: edad !== null && edad >= edadMinima },
    {
      codigo: "grado",
      nombre: CLUBES_ACTIVOS ? "Cinturón azul o superior" : "Cinturón negro, desde 1.er dan",
      cumple: !["insuficiente", "sin_grado"].includes(nivel),
    },
    { codigo: "seminario", nombre: "Un seminario de entrenador o juez", cumple: seminarios.length >= seminariosMinimos },
    { codigo: "foto", nombre: "La foto de su certificado", cumple: e.seminarios_con_foto >= seminariosMinimos },
  ];
}

const cumpleRequisitos = (e) => !["insuficiente", "sin_edad", "incompleto"].includes(habilitacion(e).estado);

// Pedir la entrada a un club solo exige los requisitos; la autorización viene después.
function exigirRequisitos(usuario) {
  if (!cumpleRequisitos(usuario)) throw errorHttp(403, habilitacion(usuario).mensaje);
}

function exigirHabilitado(usuario) {
  const { estado, mensaje } = habilitacion(usuario);
  if (estado !== "habilitado") throw errorHttp(403, mensaje);
}

/**
 * Única condición para pedir un club: la usan el servidor y las pantallas. Sin club no hay
 * autorización que valga, así que solo pasa quien puede por su propio grado.
 */
const impedimentoCrearClub = (usuario) =>
  habilitacion({ ...usuario, club_id: null, club_estado: null, autorizacion_id: null }).mensaje;

function exigirPuedeCrearClub(usuario) {
  const impedimento = impedimentoCrearClub(usuario);
  if (impedimento) throw errorHttp(403, impedimento);
}

const estaHabilitado = (usuario) => habilitacion(usuario).estado === "habilitado";

// Miembro aprobado de un club ya revisado y, además, habilitado.
const esEntrenadorDeClub = (usuario) =>
  CLUBES_ACTIVOS &&
  usuario.rol === "entrenador" &&
  usuario.club_id !== null &&
  usuario.club_estado === "aprobado" &&
  Boolean(usuario.club_aprobado) &&
  estaHabilitado(usuario);

const faltaAutorizacion = (e) =>
  nivelDe(e) === "con_autorizacion" && !autorizadoPorGrado(e);

const porResolver = (e) => e.club_estado === "pendiente" || faltaAutorizacion(e);

/**
 * El responsable resuelve cualquier solicitud. Un entrenador cinturón negro del club, solo
 * las de quienes necesitan autorización por su grado.
 */
const puedeResolver = (actor, esResponsable, e) =>
  actor.id !== e.id &&
  esEntrenadorDeClub(actor) &&
  (esResponsable ||
    (esNegro(actor) && nivelDe(e) === "con_autorizacion"));

// El responsable, y quien puede autorizar a un azul mientras está pendiente.
const puedeVerFotos = (actor, esResponsable, e) =>
  puedeResolver(actor, esResponsable, e) && (esResponsable || porResolver(e));

// Bloquea a quien decide y al entrenador, para comprobar los datos del momento.
async function cargarDecision(conn, actorId, entrenadorId) {
  if (actorId === entrenadorId) {
    throw errorHttp(403, "Nadie puede autorizarse a sí mismo");
  }
  const [filas] = await conn.query(
    "SELECT id FROM usuarios WHERE id IN (?) ORDER BY id FOR UPDATE",
    [[actorId, entrenadorId]]
  );
  const leer = async (id) => {
    const [[fila]] = await conn.query(
      `SELECT u.id, u.rol, u.grado, u.fecha_nacimiento, u.club_id, u.club_estado, ${CAMPOS_HABILITACION}
       FROM usuarios u ${JOIN_AUTORIZACION} WHERE u.id = ?`,
      [id]
    );
    return fila;
  };
  const actor = await leer(actorId);
  if (!esEntrenadorDeClub(actor)) {
    throw errorHttp(403, "Solo un entrenador aprobado del club puede hacer esto");
  }
  const entrenador = filas.length === 2 ? await leer(entrenadorId) : null;
  if (!entrenador || entrenador.rol !== "entrenador" || entrenador.club_id !== actor.club_id) {
    throw errorHttp(404, "Ese entrenador no está en tu club");
  }
  const [responsable] = await conn.query("SELECT id FROM clubes WHERE id = ? AND responsable_id = ?", [
    actor.club_id,
    actor.id,
  ]);
  return { actor, entrenador, esResponsable: responsable.length > 0 };
}

function exigirPuedeResolver({ actor, entrenador, esResponsable }) {
  if (puedeResolver(actor, esResponsable, entrenador)) return;
  throw errorHttp(
    403,
    nivelDe(entrenador) === "con_autorizacion"
      ? "Solo puede autorizarlo el responsable o un entrenador cinturón negro del club"
      : "Solo el responsable del club puede hacer esto"
  );
}

/** `gradoVisto` es el grado que se mostró al decidir: si cambió, hay que revisarlo de nuevo. */
async function aprobarEntrenador(conn, actorId, entrenadorId, gradoVisto) {
  const decision = await cargarDecision(conn, actorId, entrenadorId);
  const { entrenador } = decision;
  exigirPuedeResolver(decision);
  if (!porResolver(entrenador)) throw errorHttp(404, "Esa solicitud ya no está pendiente");
  if (!cumpleRequisitos(entrenador)) {
    throw errorHttp(409, "Todavía no cumple los requisitos: revisa su edad, su grado y sus seminarios");
  }
  if (gradoVisto !== undefined && gradoVisto !== entrenador.grado) {
    throw errorHttp(409, "Esta persona cambió su grado. Vuelve a cargar la página y revísalo.");
  }
  await cerrarAutorizaciones(conn, entrenador.id, actorId);
  await conn.query(
    "INSERT INTO autorizaciones_entrenador (entrenador_id, club_id, grado, autorizado_por) VALUES (?, ?, ?, ?)",
    [entrenador.id, entrenador.club_id, entrenador.grado, actorId]
  );
  await conn.query("UPDATE usuarios SET club_estado = 'aprobado' WHERE id = ?", [entrenador.id]);
}

const cerrarAutorizaciones = (conn, entrenadorId, actorId) =>
  conn.query(
    `UPDATE autorizaciones_entrenador SET retirada_en = CURRENT_TIMESTAMP, retirada_por = ?
     WHERE entrenador_id = ? AND retirada_en IS NULL`,
    [actorId, entrenadorId]
  );

/** Sigue en el club, pero vuelve a quedar pendiente. */
async function retirarAutorizacion(conn, actorId, entrenadorId) {
  const decision = await cargarDecision(conn, actorId, entrenadorId);
  const { entrenador } = decision;
  exigirPuedeResolver(decision);
  if (!entrenador.autorizacion_id) throw errorHttp(404, "No tiene una autorización vigente");
  await cerrarAutorizaciones(conn, entrenador.id, actorId);
  await dejarPendiente(conn, entrenador.id);
}

// El responsable no sale de su club: con la autorización cerrada ya queda sin funciones.
const dejarPendiente = (conn, entrenadorId) =>
  conn.query(
    `UPDATE usuarios u LEFT JOIN clubes c ON c.id = u.club_id AND c.responsable_id = u.id
     SET u.club_estado = 'pendiente' WHERE u.id = ? AND u.club_id IS NOT NULL AND c.id IS NULL`,
    [entrenadorId]
  );

/**
 * Deja registro del cambio de grado de un entrenador. Si el nuevo necesita autorización y no
 * la tiene, queda pendiente en su club: volver a subir el grado por su cuenta no lo aprueba.
 */
// Devuelve si cambió algo de lo que se revisa: el grado o la fecha de nacimiento.
async function registrarCambioGrado(conn, usuarioId, { grado: nuevo, fecha_nacimiento }) {
  await conn.query("SELECT id FROM usuarios WHERE id = ? FOR UPDATE", [usuarioId]);
  const [[{ grado, nacimiento, ...autorizacion }]] = await conn.query(
    `SELECT u.grado, u.fecha_nacimiento AS nacimiento, aut.id AS autorizacion_id, aut.grado AS autorizacion_grado FROM usuarios u ${JOIN_AUTORIZACION} WHERE u.id = ?`,
    [usuarioId]
  );
  if (CLUBES_ACTIVOS && faltaAutorizacion({ grado: nuevo, fecha_nacimiento, ...autorizacion })) await dejarPendiente(conn, usuarioId);
  if (grado === nuevo) return nacimiento !== fecha_nacimiento;
  await conn.query(
    "INSERT INTO cambios_grado (usuario_id, grado_anterior, grado_nuevo) VALUES (?, ?, ?)",
    [usuarioId, grado, nuevo]
  );
  return true;
}

/** Los demás entrenadores del club, con lo que necesita ver quien los aprueba. */
async function entrenadoresDelClub(db, actor, esResponsable) {
  const [filas] = await db.query(
    `SELECT u.id, u.nombre, u.rol, u.grado, u.fecha_nacimiento, u.club_id, u.club_estado, ${CAMPOS_HABILITACION},
            aut.creado_en AS autorizado_en, quien.nombre AS autorizado_por
     FROM usuarios u ${JOIN_AUTORIZACION} LEFT JOIN usuarios quien ON quien.id = aut.autorizado_por
     WHERE u.club_id = ? AND u.rol = 'entrenador' AND u.id <> ? ORDER BY u.nombre`,
    [actor.club_id, actor.id]
  );
  const ids = filas.map((f) => f.id);
  const seminarios = await seminariosDe(db, ids);
  const cambios = new Map(ids.map((id) => [id, []]));
  const cambiosSeminarios = new Map(ids.map((id) => [id, []]));
  if (filas.length > 0) {
    const [registros] = await db.query(
      `SELECT usuario_id, grado_anterior, grado_nuevo, creado_en FROM cambios_grado
       WHERE usuario_id IN (?) ORDER BY id DESC`,
      [ids]
    );
    const [seminariosAntes] = await db.query(
      `SELECT usuario_id, anteriores, nuevos, creado_en FROM cambios_seminarios
       WHERE usuario_id IN (?) ORDER BY id DESC`,
      [ids]
    );
    for (const c of seminariosAntes) {
      const lista = cambiosSeminarios.get(c.usuario_id);
      if (lista.length === CAMBIOS_VISIBLES) continue;
      lista.push({
        anteriores: JSON.parse(c.anteriores),
        nuevos: JSON.parse(c.nuevos),
        fecha: c.creado_en,
      });
    }
    for (const { usuario_id, ...c } of registros) {
      const lista = cambios.get(usuario_id);
      if (lista.length === CAMBIOS_VISIBLES) continue;
      lista.push({
        anterior: nombreGrado(c.grado_anterior),
        nuevo: nombreGrado(c.grado_nuevo),
        fecha: c.creado_en,
      });
    }
  }
  return filas.map((f) => ({
    id: f.id,
    nombre: f.nombre,
    rol: f.rol,
    // La edad, no la fecha de nacimiento.
    edad: calcularEdad(f.fecha_nacimiento),
    grado: f.grado,
    grado_nombre: nombreGrado(f.grado, calcularEdad(f.fecha_nacimiento)),
    grado_poco_habitual: grados.gradoPocoHabitual(f.grado, calcularEdad(f.fecha_nacimiento)),
    cambios_grado: cambios.get(f.id),
    seminarios: seminarios.get(f.id),
    cambios_seminarios: cambiosSeminarios.get(f.id),
    puede_ver_fotos: puedeVerFotos(actor, esResponsable, f),
    // Cambió algo después de que lo aprobaran: hay que volver a mirarlo.
    cambio_tras_aprobacion:
      f.autorizado_en !== null &&
      [...cambios.get(f.id), ...cambiosSeminarios.get(f.id)].some((c) => c.fecha > f.autorizado_en),
    autorizado_por_grado: autorizadoPorGrado(f),
    autorizacion: f.autorizacion_id ? { por: f.autorizado_por, fecha: f.autorizado_en } : null,
    por_resolver: porResolver(f),
    es_miembro: f.club_estado === "aprobado",
    habilitado: esEntrenadorDeClub(f),
    puede_resolver: puedeResolver(actor, esResponsable, f),
    puede_aprobarse: cumpleRequisitos(f),
  }));
}

module.exports = {
  REGLAS,
  NO_CUMPLE,
  nivelDe,
  cumpleRequisitos,
  puedeUsarCodigos,
  JOIN_AUTORIZACION,
  CAMPOS_HABILITACION,
  rechazoRegistro,
  habilitacion,
  requisitosDe,
  exigirHabilitado,
  exigirRequisitos,
  impedimentoCrearClub,
  exigirPuedeCrearClub,
  clubAprobado,
  puedeVerFotos,
  esNegro,
  esEntrenadorDeClub,
  cargarDecision,
  exigirPuedeResolver,
  aprobarEntrenador,
  retirarAutorizacion,
  cerrarAutorizaciones,
  registrarCambioGrado,
  entrenadoresDelClub,
};
