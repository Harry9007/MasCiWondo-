// Compartir con un entrenador. Solo el deportista genera el código; el entrenador lo usa una vez.
// Quién ve qué se decide en accesoService.
const { errorHttp } = require("./sesionEjerciciosService");
const { enTransaccion } = require("./transaccion");
const { avisar } = require("./avisosService");
const { crearLimite } = require("./limiteIntentos");
const { generarCodigo, normalizarCodigo } = require("./clubService");
const { hashToken, accesosDelEntrenador } = require("./accesoService");
const { enClub } = require("./estadoDeportistaService");
const {
  JOIN_AUTORIZACION,
  CAMPOS_HABILITACION,
  habilitacion,
  puedeUsarCodigos,
} = require("./entrenadorService");
const { hoyIso } = require("../../../shared/perfilDeportista");

const DIAS_CODIGO = 7;
const LARGO_CODIGO = 10;
const COMENTARIOS_VISIBLES = 30;
const limiteCanjes = crearLimite(10);

// Lo que se le muestra al deportista antes de generar el código.
const QUE_COMPARTES = {
  siempre: [
    "Tu nombre y tu perfil deportivo: edad, grado, modalidad, nivel, tiempo sin entrenar, días disponibles, institución y próximo torneo.",
    "Tu respuesta actual sobre lesión o molestia, con la zona si la escribiste.",
    "Tus planes, sesiones, rutinas y tests con fecha desde el día en que use el código, con tu esfuerzo y tus notas.",
  ],
  ajustar: [
    "Podrá cambiar y suspender tus sesiones, crearte planes, revisar tus rutinas y ver por qué no asististe.",
    "Si te ve lesionado, podrá poner una restricción o bloquear tus entrenamientos. Verás quién lo hizo y por qué.",
  ],
  nunca: ["Nunca verá tu correo ni tu fecha de nacimiento."],
};

const bloquearDeportista = (conn, id) => conn.query("SELECT id FROM usuarios WHERE id = ? FOR UPDATE", [id]);

const CODIGO_VIGENTE = "usado_en IS NULL AND anulado_en IS NULL AND expira_en > UTC_TIMESTAMP()";

const anularCodigos = (conn, deportistaId) =>
  conn.query(
    "UPDATE codigos_compartir SET anulado_en = CURRENT_TIMESTAMP WHERE deportista_id = ? AND usado_en IS NULL AND anulado_en IS NULL",
    [deportistaId]
  );

/** El código se entrega una sola vez. Uno nuevo anula el anterior que no se haya usado. */
async function crearCodigo(deportistaId, { permiso, historial }) {
  const codigo = generarCodigo() + generarCodigo().slice(0, 2);
  await enTransaccion(async (conn) => {
    await bloquearDeportista(conn, deportistaId);
    await anularCodigos(conn, deportistaId);
    await conn.query(
      `INSERT INTO codigos_compartir (deportista_id, codigo_hash, permiso, historial, expira_en)
       VALUES (?, ?, ?, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL ? DAY))`,
      [deportistaId, hashToken(codigo), permiso, historial ? 1 : 0, DIAS_CODIGO]
    );
  });
  return `${codigo.slice(0, 5)}-${codigo.slice(5)}`;
}

/**
 * Termina un acceso. Si ese entrenador tenía al deportista bloqueado o con restricción, deja de
 * aplicarse, pero el deportista debe responder de nuevo si tiene una lesión antes de generar.
 */
async function cerrarAccesoEntrenador(conn, { id, deportista_id }) {
  const [[estado]] = await conn.query(
    "SELECT estado FROM estados_entrenador WHERE acceso_id = ? ORDER BY id DESC LIMIT 1",
    [id]
  );
  await conn.query("UPDATE accesos_entrenador SET retirado_en = CURRENT_TIMESTAMP WHERE id = ?", [id]);
  if (!estado || estado.estado === "disponible") return;
  await conn.query(
    "UPDATE usuarios SET lesion = NULL, lesion_zona = NULL, cuestionario_pendiente = 1 WHERE id = ?",
    [deportista_id]
  );
}

async function cerrarAccesosDelEntrenador(conn, entrenadorId) {
  const [accesos] = await conn.query(
    "SELECT id, deportista_id FROM accesos_entrenador WHERE entrenador_id = ? AND retirado_en IS NULL FOR UPDATE",
    [entrenadorId]
  );
  for (const acceso of accesos) await cerrarAccesoEntrenador(conn, acceso);
}

const accesoVigente = async (conn, deportistaId, entrenadorId) =>
  (
    await conn.query(
      "SELECT * FROM accesos_entrenador WHERE deportista_id = ? AND entrenador_id = ? AND retirado_en IS NULL ORDER BY id DESC LIMIT 1",
      [deportistaId, entrenadorId]
    )
  )[0][0];

/** Cambia el permiso. Quitar el de ajustar termina el acceso anterior y abre uno de solo ver. */
async function aplicarPermiso(conn, acceso, { permiso, historial }) {
  if (acceso.permiso === "ajustar" && permiso === "ver") {
    await cerrarAccesoEntrenador(conn, acceso);
    const { deportista_id, entrenador_id, desde } = acceso;
    await conn.query("INSERT INTO accesos_entrenador SET ?", [
      { deportista_id, entrenador_id, desde, permiso, historial: historial ? 1 : 0 },
    ]);
    return;
  }
  await conn.query("UPDATE accesos_entrenador SET permiso = ?, historial = ? WHERE id = ?", [
    permiso, historial ? 1 : 0, acceso.id,
  ]);
}

// Quien tiene el código completo puede saber por qué no sirve, pero nunca de quién es.
const porQueNoSirve = ({ usado_en, anulado_en, vencido }) => {
  if (usado_en) return "Ese código ya se usó: cada uno sirve una sola vez. Si lo usaste tú, ya tienes a esa persona en tu lista. Si no, pide otro.";
  if (anulado_en) return "Ese código fue anulado, o se creó otro más nuevo. Pide el código actual.";
  return vencido ? `Ese código ya venció: dura ${DIAS_CODIGO} días. Pide otro.` : null;
};

/** Si el entrenador no puede usarlo, el código no se gasta ni se dice si existe. */
async function canjearCodigo(entrenador, valor) {
  if (!puedeUsarCodigos(entrenador)) {
    throw errorHttp(403, habilitacion(entrenador).mensaje ?? "Tu perfil de entrenador debe estar aprobado para usar códigos.");
  }
  if (limiteCanjes.bloqueado(entrenador.id)) {
    throw errorHttp(429, "Demasiados códigos incorrectos. Espera 15 minutos.");
  }
  const escrito = normalizarCodigo(valor);
  if (escrito.length !== LARGO_CODIGO) {
    throw errorHttp(400, `Revisa el código: son ${LARGO_CODIGO} letras y números, y escribiste ${escrito.length}.`);
  }
  const resultado = await enTransaccion(async (conn) => {
    const [[codigo]] = await conn.query(
      "SELECT *, expira_en <= UTC_TIMESTAMP() AS vencido FROM codigos_compartir WHERE codigo_hash = ? FOR UPDATE",
      [hashToken(escrito)]
    );
    if (!codigo) return { error: "Ese código no existe. Revísalo letra por letra: no lleva I, L, O, 0 ni 1." };
    if (codigo.deportista_id === entrenador.id) return { error: "Ese código es tuyo. Dáselo a tu entrenador." };
    const error = porQueNoSirve(codigo);
    if (error) return { error };
    const [[deportista]] = await conn.query(
      "SELECT id, nombre FROM usuarios WHERE id = ? FOR UPDATE",
      [codigo.deportista_id]
    );
    if (!deportista) return { error: "Ese código ya no sirve. Pide otro." };
    await conn.query("UPDATE codigos_compartir SET usado_en = CURRENT_TIMESTAMP WHERE id = ?", [codigo.id]);
    const previo = await accesoVigente(conn, deportista.id, entrenador.id);
    if (previo) await aplicarPermiso(conn, previo, codigo);
    else {
      await conn.query("INSERT INTO accesos_entrenador SET ?", [
        {
          deportista_id: deportista.id,
          entrenador_id: entrenador.id,
          permiso: codigo.permiso,
          historial: codigo.historial,
          desde: hoyIso(),
        },
      ]);
    }
    await avisar(
      conn,
      deportista.id,
      `${entrenador.nombre} usó tu código para ${codigo.permiso === "ajustar" ? "ver y ajustar" : "ver"} tus entrenamientos. Si no esperabas esto, quítale el acceso en Compartir.`
    );
    return { deportista, permiso: codigo.permiso };
  });
  if (resultado.error) {
    limiteCanjes.fallar(entrenador.id);
    throw errorHttp(400, resultado.error);
  }
  return resultado;
}

/** Lo que ve el deportista en "Compartir". */
async function verCompartido(db, deportistaId) {
  const [[codigo]] = await db.query(
    `SELECT permiso, historial, DATE_FORMAT(expira_en, '%Y-%m-%dT%H:%i:%sZ') AS expira_en
     FROM codigos_compartir WHERE deportista_id = ? AND ${CODIGO_VIGENTE} ORDER BY id DESC LIMIT 1`,
    [deportistaId]
  );
  const [entrenadores] = await db.query(
    `SELECT a.id, a.permiso, a.historial, a.desde, u.nombre, u.rol, u.grado, u.fecha_nacimiento, u.club_id,
            u.club_estado, ${CAMPOS_HABILITACION}
     FROM accesos_entrenador a JOIN usuarios u ON u.id = a.entrenador_id ${JOIN_AUTORIZACION}
     WHERE a.deportista_id = ? AND a.retirado_en IS NULL ORDER BY u.nombre`,
    [deportistaId]
  );
  return {
    codigo: codigo ? { ...codigo, historial: Boolean(codigo.historial) } : null,
    // Del entrenador, solo su nombre y si el acceso está en pausa; no por qué.
    entrenadores: entrenadores.map((e) => ({
      id: e.id,
      nombre: e.nombre,
      permiso: e.permiso,
      historial: Boolean(e.historial),
      desde: e.desde,
      en_pausa: !puedeUsarCodigos(e),
    })),
    comentarios: await comentariosPara(db, deportistaId),
    que_compartes: QUE_COMPARTES,
  };
}

const conAccesoPropio = (deportistaId, accesoId, trabajo) =>
  enTransaccion(async (conn) => {
    await bloquearDeportista(conn, deportistaId);
    const [[acceso]] = await conn.query(
      "SELECT * FROM accesos_entrenador WHERE id = ? AND deportista_id = ? AND retirado_en IS NULL FOR UPDATE",
      [accesoId, deportistaId]
    );
    if (!acceso) throw errorHttp(404, "Ese acceso ya no existe");
    return trabajo(conn, acceso);
  });

const cambiarPermiso = (deportistaId, accesoId, cambios) =>
  conAccesoPropio(deportistaId, accesoId, (conn, acceso) => aplicarPermiso(conn, acceso, cambios));

const dejarDeCompartir = (deportistaId, accesoId) =>
  conAccesoPropio(deportistaId, accesoId, cerrarAccesoEntrenador);

/** ¿`entrenadorId` puede ajustar hoy los entrenamientos de este deportista? */
async function entrenadorACargo(db, deportista, entrenadorId) {
  if (!entrenadorId || entrenadorId === deportista.id) return false;
  if (enClub(deportista)) {
    const [delClub] = await db.query("SELECT id FROM usuarios WHERE id = ? AND rol = 'entrenador' AND club_id = ?", [
      entrenadorId, deportista.club_id,
    ]);
    if (delClub.length > 0) return true;
  }
  return (await accesoVigente(db, deportista.id, entrenadorId))?.permiso === "ajustar";
}

// --- Comentarios: los ven el deportista y quien los escribió ---

async function comentariosPara(db, deportistaId, autorId = null, sesionId = null) {
  const filtros = ["c.deportista_id = ?"];
  const params = [deportistaId];
  if (autorId) { filtros.push("c.entrenador_id = ?"); params.push(autorId); }
  if (sesionId) { filtros.push("c.sesion_id = ?"); params.push(sesionId); }
  const [filas] = await db.query(
    `SELECT c.id, c.texto, c.sesion_id, c.creado_en, u.nombre AS entrenador_nombre, s.fecha_sesion
     FROM comentarios_entrenador c JOIN usuarios u ON u.id = c.entrenador_id
     LEFT JOIN sesiones s ON s.id = c.sesion_id
     WHERE ${filtros.join(" AND ")} ORDER BY c.id DESC LIMIT ?`,
    [...params, COMENTARIOS_VISIBLES]
  );
  return filas;
}

const comentariosDeSesion = (db, { id, deportista_id }, usuario) =>
  deportista_id === null
    ? []
    : comentariosPara(db, deportista_id, usuario.id === deportista_id ? null : usuario.id, id);

async function comentar(entrenador, deportistaId, { sesionId, texto }) {
  await enTransaccion(async (conn) => {
    await bloquearDeportista(conn, deportistaId);
    const acceso = (await accesosDelEntrenador(conn, entrenador, [deportistaId])).get(deportistaId);
    if (!acceso?.acceso_id) throw errorHttp(404, "Ese deportista no comparte contigo");
    await conn.query("INSERT INTO comentarios_entrenador SET ?", [
      { deportista_id: deportistaId, entrenador_id: entrenador.id, sesion_id: sesionId, texto },
    ]);
    await avisar(conn, deportistaId, `${entrenador.nombre} te dejó un comentario. Léelo en Compartir.`);
  });
}

module.exports = {
  crearCodigo,
  anularCodigos,
  canjearCodigo,
  verCompartido,
  cambiarPermiso,
  dejarDeCompartir,
  cerrarAccesosDelEntrenador,
  entrenadorACargo,
  comentariosPara,
  comentariosDeSesion,
  comentar,
};
