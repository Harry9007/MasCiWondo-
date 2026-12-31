const pool = require("../config/db");
const servicio = require("../services/clubService");
const entrenadores = require("../services/entrenadorService");
const { errorHttp } = require("../services/sesionEjerciciosService");
const { ipCliente } = require("../services/limiteIntentos");
const { enTransaccion } = require("../services/transaccion");
const { avisar } = require("../services/avisosService");
const { tipoDeImagen } = require("../services/imagenService");
const solicitudes = require("../services/solicitudesClubService");
const { texto, idRuta } = require("../services/validacion");

async function clubDelResponsable(usuario) {
  const [filas] = await pool.query("SELECT id FROM clubes WHERE id = ? AND responsable_id = ?", [
    usuario.club_id,
    usuario.id,
  ]);
  if (filas.length === 0) throw errorHttp(403, "Solo el responsable del club puede hacer esto");
  entrenadores.exigirHabilitado(usuario);
  if (!usuario.club_aprobado) throw errorHttp(403, "Tu club está pendiente de revisión");
  return filas[0];
}

async function verClub(req, res, next) {
  try {
    const { usuario } = req;
    const [[club]] = await pool.query("SELECT id, nombre, ciudad, codigo, responsable_id FROM clubes WHERE id = ?", [usuario.club_id]);
    const solicitud = await solicitudes.solicitudPropia(pool, usuario.id);
    if (!club) return res.json({ club: null, solicitud });

    const esResponsable = club.responsable_id === usuario.id;
    const administra = esResponsable && entrenadores.esEntrenadorDeClub(usuario);
    const respuesta = {
      club: {
        nombre: club.nombre,
        ciudad: club.ciudad,
        estado: usuario.club_estado,
        es_responsable: esResponsable,
        administra,
        aprobado: Boolean(usuario.club_aprobado),
      },
      ...(esResponsable && !usuario.club_aprobado && { solicitud }),
    };
    const autoriza = entrenadores.esEntrenadorDeClub(usuario) && entrenadores.esNegro(usuario);
    if (administra || autoriza) {
      const lista = await entrenadores.entrenadoresDelClub(pool, usuario, esResponsable);
      respuesta.solicitudes = lista.filter((e) => e.por_resolver && e.puede_resolver);
      respuesta.autorizados = lista.filter((e) => e.autorizado_por_grado);
      if (administra) {
        const [deportistas] = await pool.query(
          "SELECT id, nombre, rol FROM usuarios WHERE club_id = ? AND rol = 'practicante' AND club_estado = 'aprobado' ORDER BY nombre",
          [club.id]
        );
        respuesta.miembros = [...lista.filter((e) => e.es_miembro), ...deportistas];
      }
    }
    if (administra) {
      respuesta.club.codigo = club.codigo;
      const [[ficha]] = await pool.query(
        `SELECT ${servicio.CAMPOS_PUBLICOS}, publicado FROM clubes WHERE id = ?`,
        [club.id]
      );
      respuesta.ficha = { ...servicio.conLogo(ficha), publicado: Boolean(ficha.publicado) };
    }
    res.json(respuesta);
  } catch (error) {
    next(error);
  }
}

async function buscarPublicos(req, res, next) {
  try {
    res.json({ clubes: await servicio.buscarClubes(pool, ipCliente(req), req.query.nombre) });
  } catch (error) {
    next(error);
  }
}

async function verPublico(req, res, next) {
  try {
    res.json({ club: await servicio.verClubPublicado(pool, idRuta(req.params.id)) });
  } catch (error) {
    next(error);
  }
}

function enviarLogo(res, fila) {
  if (!fila?.logo) throw errorHttp(404, "El club no tiene logo");
  res.set({
    "Content-Type": fila.logo_tipo,
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'",
    "Cross-Origin-Resource-Policy": "cross-origin",
    "Cache-Control": "no-cache",
  });
  res.send(fila.logo);
}

async function logoPublico(req, res, next) {
  try {
    const [filas] = await pool.query(
      "SELECT logo, logo_tipo FROM clubes WHERE id = ? AND publicado = 1 AND " + entrenadores.clubAprobado("clubes.id"),
      [idRuta(req.params.id)]
    );
    enviarLogo(res, filas[0]);
  } catch (error) {
    next(error);
  }
}

// --- Ficha que edita el responsable ---

function leerEnlace(valor) {
  const enlace = texto(valor, "Red social", 255);
  if (!enlace) return null;
  let url = null;
  try {
    url = new URL(enlace);
  } catch {
    // Se rechaza abajo
  }
  if (url?.protocol !== "https:" || url.href.length > 255) {
    throw errorHttp(400, "Red social: escribe la dirección completa, que empiece por https://");
  }
  return url.href;
}

function conFormato(valor, campo, maximo, formato, ayuda) {
  const limpio = texto(valor, campo, maximo);
  if (limpio && !formato.test(limpio)) throw errorHttp(400, `${campo}: ${ayuda}`);
  return limpio;
}

async function guardarFicha(req, res, next) {
  try {
    const { body } = req;
    const club = await clubDelResponsable(req.usuario);
    if (typeof body.publicado !== "boolean") throw errorHttp(400, "Falta indicar si se publica");
    const nombre = texto(body.nombre, "Nombre del club", 120, { requerido: true });
    const datos = {
      nombre,
      nombre_busqueda: servicio.paraBuscar(nombre),
      ciudad: texto(body.ciudad, "Ciudad", 80),
      descripcion: texto(body.descripcion, "Descripción", 1500),
      modalidades: texto(body.modalidades, "Modalidades", 200),
      horarios: texto(body.horarios, "Horarios", 500),
      direccion: texto(body.direccion, "Dirección", 200),
      telefono: conFormato(
        body.telefono, "Teléfono", 30, /^\+?[\d\s()-]{6,}$/, "usa solo números, espacios y +"
      ),
      correo_contacto: conFormato(
        body.correo_contacto, "Correo de contacto", 150, /^[^\s@?&]+@[^\s@?&]+\.[^\s@?&]+$/, "revisa el formato"
      ),
      enlace: leerEnlace(body.enlace),
      publicado: body.publicado ? 1 : 0,
    };
    await pool.query("UPDATE clubes SET ? WHERE id = ?", [datos, club.id]);
    res.json({
      mensaje: body.publicado
        ? "Ficha guardada. Es visible para cualquier persona."
        : "Ficha guardada sin publicar. Nadie más la ve.",
    });
  } catch (error) {
    next(error);
  }
}

async function guardarLogo(req, res, next) {
  try {
    const club = await clubDelResponsable(req.usuario);
    const tipo = tipoDeImagen(req.body);
    if (!tipo) throw errorHttp(400, "El logo debe ser una imagen PNG, JPG o WebP");
    await pool.query("UPDATE clubes SET logo = ?, logo_tipo = ? WHERE id = ?", [
      req.body,
      tipo,
      club.id,
    ]);
    res.json({ mensaje: "Logo guardado" });
  } catch (error) {
    next(error);
  }
}

async function borrarLogo(req, res, next) {
  try {
    const club = await clubDelResponsable(req.usuario);
    await pool.query("UPDATE clubes SET logo = NULL, logo_tipo = NULL WHERE id = ?", [club.id]);
    res.json({ mensaje: "Logo quitado" });
  } catch (error) {
    next(error);
  }
}

// Vista previa del logo mientras la ficha no está publicada.
async function logoPropio(req, res, next) {
  try {
    const club = await clubDelResponsable(req.usuario);
    const [filas] = await pool.query("SELECT logo, logo_tipo FROM clubes WHERE id = ?", [club.id]);
    enviarLogo(res, filas[0]);
  } catch (error) {
    next(error);
  }
}

async function crear(req, res, next) {
  try {
    const { id, aprobada } = await solicitudes.solicitarClub(req.usuario.id, {
      nombre: texto(req.body.nombre, "Nombre del club", 120, { requerido: true }),
      ciudad: texto(req.body.ciudad, "Ciudad", 80),
    });
    if (!aprobada) solicitudes.notificarSolicitud(pool, id); // sin esperar: no debe bloquear
    res.status(201).json({
      aprobada,
      mensaje: aprobada
        ? "Club creado. Comparte el código con tus deportistas."
        : "Solicitud enviada. El administrador la revisará y verás aquí la respuesta.",
    });
  } catch (error) {
    next(error);
  }
}

async function cancelarSolicitudClub(req, res, next) {
  try {
    await solicitudes.cancelarSolicitud(pool, req.usuario.id);
    res.json({ mensaje: "Solicitud cancelada." });
  } catch (error) {
    next(error);
  }
}

const MENSAJES_INGRESO = {
  aprobado: "Ya estás en el club.",
  por_confirmar: "Revisa qué verá el entrenador y confirma.",
  pendiente: "Solicitud enviada. El club debe aprobarla.",
};

async function unirse(req, res, next) {
  try {
    const resultado = await servicio.unirseConCodigo(req.usuario, {
      codigo: req.body.codigo,
      confirmar: req.body.confirmar === true,
      compartirHistorial: req.body.compartir_historial === true,
    });
    res.json({ mensaje: MENSAJES_INGRESO[resultado.estado], ...resultado });
  } catch (error) {
    next(error);
  }
}

async function salir(req, res, next) {
  try {
    await servicio.salir(req.usuario);
    res.json({
      mensaje:
        req.usuario.club_estado === "pendiente"
          ? "Solicitud cancelada."
          : "Saliste del club. Ya no puede ver tus datos.",
    });
  } catch (error) {
    next(error);
  }
}

async function renovarCodigo(req, res, next) {
  try {
    const club = await clubDelResponsable(req.usuario);
    const codigo = servicio.generarCodigo();
    await pool.query("UPDATE clubes SET codigo = ? WHERE id = ?", [codigo, club.id]);
    res.json({ mensaje: "Código renovado. El anterior ya no sirve.", codigo });
  } catch (error) {
    next(error);
  }
}

async function aprobarSolicitud(req, res, next) {
  try {
    const id = idRuta(req.params.id);
    await enTransaccion(async (conn) => {
      await entrenadores.aprobarEntrenador(conn, req.usuario.id, id, req.body.grado);
      await avisar(conn, id, "Tu entrada como entrenador fue aprobada. Ya puedes ver a los deportistas del club.");
    });
    res.json({ mensaje: "Entrenador aprobado." });
  } catch (error) {
    next(error);
  }
}

async function rechazarSolicitud(req, res, next) {
  try {
    const id = idRuta(req.params.id);
    await enTransaccion(async (conn) => {
      const decision = await entrenadores.cargarDecision(conn, req.usuario.id, id);
      entrenadores.exigirPuedeResolver(decision);
      if (decision.entrenador.club_estado !== "pendiente") {
        throw errorHttp(404, "Esa solicitud ya no está pendiente");
      }
      await servicio.desvincular(conn, id, req.usuario.id);
      await avisar(conn, id, "El club no aprobó tu solicitud para entrar como entrenador.");
    });
    res.json({ mensaje: "Solicitud rechazada." });
  } catch (error) {
    next(error);
  }
}

async function retirarAutorizacion(req, res, next) {
  try {
    const id = idRuta(req.params.id);
    await enTransaccion(async (conn) => {
      await entrenadores.retirarAutorizacion(conn, req.usuario.id, id);
      await avisar(conn, id, "Tu club retiró tu autorización como entrenador. Quedas pendiente hasta que te autoricen de nuevo.");
    });
    res.json({ mensaje: "Autorización retirada. Queda pendiente hasta que lo autoricen de nuevo." });
  } catch (error) {
    next(error);
  }
}

async function retirarMiembro(req, res, next) {
  try {
    const club = await clubDelResponsable(req.usuario);
    const miembroId = idRuta(req.params.id);
    await enTransaccion(async (conn) => {
      const [filas] = await conn.query(
        "SELECT id FROM usuarios WHERE id = ? AND club_id = ? AND club_estado = 'aprobado' AND id <> ? FOR UPDATE",
        [miembroId, club.id, req.usuario.id]
      );
      if (filas.length === 0) throw errorHttp(404, "No es miembro de tu club");
      await servicio.desvincular(conn, miembroId, req.usuario.id);
    });
    res.json({ mensaje: "Miembro retirado del club." });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  verClub,
  buscarPublicos,
  verPublico,
  logoPublico,
  guardarFicha,
  guardarLogo,
  borrarLogo,
  logoPropio,
  crear,
  cancelarSolicitudClub,
  unirse,
  salir,
  renovarCodigo,
  aprobarSolicitud,
  rechazarSolicitud,
  retirarAutorizacion,
  retirarMiembro,
};
