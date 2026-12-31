const pool = require("../config/db");
const {
  EDAD_ESTANDAR,
  opcionesGrado,
  buscarGrado,
  esPoom,
  nombreGrado,
  gradoValido,
  gradoEfectivo
} = require("../../../shared/grados");
const { calcularEdad, hoyIso } = require("../../../shared/perfilDeportista");
const { crearAcceso, cerrarAcceso, cerrarOtrosAccesos, usarPerfil } = require("../services/accesoService");
const { buscarClubPorCodigo, estadoInicial } = require("../services/clubService");
const { CLUBES_ACTIVOS } = require("../config/funciones");
const {
  anularRevision,
  sincronizarRevision,
  notificarRevision,
  ponerAlDia,
  reenviarRevision,
  revisionPropia
} = require("../services/revisionService");
const { cerrarAccesosDelEntrenador } = require("../services/compartirService");
const { listarTests, sugerencia } = require("../services/testService");
const {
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
  impedimentoCrearClub,
  registrarCambioGrado,
} = require("../services/entrenadorService");
const {
  leerSeminarios,
  seminariosDeUno,
  insertarSeminarios,
  guardarSeminarios
} = require("../services/seminariosService");
const { esAdministrador } = require("../services/solicitudesClubService");
const {
  hashPassword,
  verifyPassword,
  validarClave,
  anularEnlaces,
  enviarEnlace,
  restablecerClave,
  avisarCambioDeClave
} = require("../services/claveService");
const privacidad = require("../services/privacidadService");
const correo = require("../services/confirmarCorreoService");
const { enTransaccion } = require("../services/transaccion");
const {
  estadoVigente,
  conLesionVigente,
  datosFaltantes,
  necesitaCuestionario
} = require("../services/estadoDeportistaService");
const { crearLimite, ipCliente } = require("../services/limiteIntentos");
const { errorHttp } = require("../services/sesionEjerciciosService");
const { texto, entero, fecha, opcion } = require("../services/validacion");

const MODALIDADES = ["kyorugi", "poomsae", "mixto"];
const NIVELES = ["iniciacion", "intermedio", "competitivo"];
const PAUSAS = ["activo", "menos_3m", "3_12m", "mas_1a"];
const LESIONES = ["no", "molestia", "lesion"];
const OPCIONES_GRADO = opcionesGrado(REGLAS);
const EDAD_MINIMA = 3;
const EDAD_MAXIMA = 100;

// Fallos de login por correo e IP, y por IP sola para quien prueba muchos correos.
const limiteCuenta = crearLimite(5);
const limiteIp = crearLimite(100);
const limiteClave = crearLimite(5);
// Enlaces de recuperación: pedidos por correo y por IP en una hora, y enlaces errados por IP.
const UNA_HORA = { ventanaMs: 60 * 60 * 1000 };
const limitePedidosCuenta = crearLimite(3, UNA_HORA);
const limitePedidosIp = crearLimite(20, UNA_HORA);
const limiteEnlaces = crearLimite(20);
// Cuentas nuevas por IP: alcanza para un grupo que se registra junto desde la misma red.
const limiteRegistros = crearLimite(30, UNA_HORA);
const limiteConfirmaciones = crearLimite(3, UNA_HORA);

function validarNacimiento(valor) {
  const nacimiento = fecha(valor, "Fecha de nacimiento", { requerido: true });
  const edad = calcularEdad(nacimiento);
  if (edad < EDAD_MINIMA || edad > EDAD_MAXIMA) {
    throw errorHttp(400, "Fecha de nacimiento: revisa el año");
  }
  return nacimiento;
}

// El grado debe corresponder a la edad (ver shared/grados.js).
function validarGrado(valor, nacimiento) {
  const codigo = opcion(valor, "Grado", OPCIONES_GRADO.map((g) => g.codigo));
  const edad = calcularEdad(nacimiento);
  if (gradoValido(codigo, edad)) return codigo;
  const { nombre, desde } = buscarGrado(codigo);
  throw errorHttp(
    400,
    desde > edad
      ? `Grado: "${nombre}" se puede elegir desde los ${desde} años.`
      : `Grado: desde los ${EDAD_ESTANDAR} años se usan los cinturones estándar, sin puntas. Con poom elige tu dan, o el poom con conversión pendiente.`
  );
}

// El grado guardado ya no corresponde a la edad: se le pide elegir, sin cambiarlo por su cuenta.
function pedirGrado({ grado }, edad) {
  if (!grado || edad === null || gradoValido(grado, edad)) return null;
  if (esPoom(grado)) {
    return `Ya tienes ${EDAD_ESTANDAR} años o más: ¿ya convertiste tu ${nombreGrado(grado)} a dan? Si es así, elige tu dan. Si no, elige "${nombreGrado(grado, edad)}".`;
  }
  const cuentaComo = nombreGrado(gradoEfectivo(grado, edad)).toLowerCase();
  return `Elige tu cinturón: el que tienes guardado (${nombreGrado(grado).toLowerCase()}) no corresponde a tu edad. Mientras tanto cuenta como ${cuentaComo}.`;
}

// Cuestionario del deportista. Lo que no llega, o llega vacío, conserva su respuesta
// anterior; los datos opcionales sí se pueden dejar vacíos.
function leerCuestionario(body, actual) {
  const respuesta = (campo, leer) => (body[campo] ? leer(body[campo]) : actual[campo]);
  const opcional = (campo, leer) => (body[campo] === undefined ? actual[campo] : leer(body[campo]));
  const datos = {
    pausa_entrenamiento: respuesta("pausa_entrenamiento", (v) => opcion(v, "Tiempo sin entrenar", PAUSAS)),
    dias_disponibles: respuesta("dias_disponibles", (v) => entero(v, "Días disponibles", 1, 7)),
    lesion: respuesta("lesion", (v) => opcion(v, "Lesión o molestia", LESIONES)),
    lesion_zona: opcional("lesion_zona", (v) => texto(v, "Zona de la molestia", 120)),
    institucion: opcional("institucion", (v) => texto(v, "Universidad o institución", 120)),
    proximo_torneo: opcional("proximo_torneo", (v) => fecha(v, "Próximo torneo"))
  };
  if (body.lesion) datos.lesion_en = new Date();
  if (datos.lesion === "no") datos.lesion_zona = null;
  if (body.proximo_torneo && datos.proximo_torneo < hoyIso()) {
    throw errorHttp(400, "Próximo torneo: la fecha ya pasó. Cámbiala o déjala vacía.");
  }
  const respondido = datos.pausa_entrenamiento && datos.dias_disponibles && datos.lesion;
  datos.cuestionario_pendiente = actual.cuestionario_pendiente && !respondido ? 1 : 0;
  return datos;
}

// Quien no cumple para ser entrenador puede quitarse ese perfil y seguir solo como deportista.
const puedePasarADeportista = (u) =>
  !CLUBES_ACTIVOS && u.rol === "entrenador" && !cumpleRequisitos(u);

// El recorrido para entrenar, también del entrenador: datos, test y plan. `test` dice si toca hacerlo o repetirlo.
async function pasosDe(u) {
  const [[{ planes }]] = await pool.query(
    "SELECT COUNT(*) AS planes FROM macrociclos WHERE practicante_id = ? AND fecha_fin >= ?",
    [u.id, hoyIso()]
  );
  return {
    datos: datosFaltantes(u).length === 0,
    test: sugerencia(await listarTests(pool, u.id)),
    plan: Number(planes) > 0
  };
}

// `perfil`: el que se está usando. Al entrar, el último que usó. Una cuenta de deportista solo tiene uno.
async function usuarioPublico(id, perfil) {
  const [[fila]] = await pool.query(
    `SELECT u.id, u.nombre, u.email, u.rol, u.ultimo_perfil, u.deporte, u.modalidad, u.nivel, u.fecha_nacimiento, u.grado,
            u.club_id, u.club_estado, u.club_desde, u.comparte_historial, u.pausa_entrenamiento,
            u.dias_disponibles, u.lesion, u.lesion_en, u.lesion_zona, u.institucion, u.proximo_torneo,
            u.cuestionario_pendiente, u.privacidad_version, u.acudiente_en, u.correo_confirmado_en, c.nombre AS club_nombre, ${CAMPOS_HABILITACION},
            aut.creado_en AS autorizado_en, quien.nombre AS autorizado_por
     FROM usuarios u LEFT JOIN clubes c ON c.id = u.club_id ${JOIN_AUTORIZACION}
     LEFT JOIN usuarios quien ON quien.id = aut.autorizado_por WHERE u.id = ?`,
    [id]
  );
  const { privacidad_version, acudiente_en, correo_confirmado_en, ultimo_perfil, ...visibles } = fila;
  const esEntrenador = fila.rol === "entrenador";
  if (esEntrenador) visibles.rol = perfil ?? ultimo_perfil ?? fila.rol;
  const u = await conLesionVigente(pool, visibles);
  const esDeportista = u.rol === "practicante";
  const club = CLUBES_ACTIVOS ? {} : { club_id: null, club_estado: null, club_desde: null, club_nombre: null };
  const edad = calcularEdad(u.fecha_nacimiento);
  const seminarios = esDeportista ? [] : await seminariosDeUno(pool, u.id);
  return {
    ...u,
    ...club,
    es_entrenador: esEntrenador, // la cuenta tiene los dos perfiles
    clubes_activos: CLUBES_ACTIVOS,
    privacidad_pendiente: privacidad.pendiente(fila),
    con_acudiente: Boolean(acudiente_en),
    correo_por_confirmar: correo.faltaConfirmar(fila),
    edad,
    grado_por_corregir: pedirGrado(u, edad),
    grado_nombre: nombreGrado(u.grado, edad),
    perfil_completo: Boolean(u.grado && u.fecha_nacimiento),
    habilitacion: esDeportista ? null : habilitacion(u),
    puede_usar_codigos: puedeUsarCodigos(u),
    revision: esDeportista ? null : await revisionPropia(pool, u.id),
    puede_pasar_a_deportista: puedePasarADeportista(u),
    pasos: await pasosDe(u),
    puede_crear_club: CLUBES_ACTIVOS && !esDeportista && !impedimentoCrearClub(u),
    seminarios,
    requisitos: esDeportista ? [] : requisitosDe(u, seminarios),
    // Al administrador no se le revisa: él mismo queda aprobado.
    cambios_piden_revision:
      esEntrenador && !CLUBES_ACTIVOS && habilitacion(u).estado === "habilitado" && !(await esAdministrador(pool, u.id)),
    necesita_cuestionario: necesitaCuestionario(u),
    datos_faltantes: datosFaltantes(u),
    disponibilidad: esDeportista ? await estadoVigente(pool, u) : null,
  };
}

async function registrarUsuario(req, res, next) {
  try {
    const { body } = req;
    const ip = ipCliente(req);
    if (limiteRegistros.bloqueado(ip)) throw errorHttp(429, "Se crearon muchas cuentas desde esta red. Espera una hora y vuelve a intentar.");
    const nombre = texto(body.nombre, "Nombre", 120, { requerido: true });
    const email = texto(body.email, "Correo electrónico", 150, { requerido: true }).toLowerCase();
    const clave = validarClave(body.password);
    const rol = opcion(body.rol ?? "practicante", "Rol", ["entrenador", "practicante"]);
    const modalidad = opcion(body.modalidad ?? "kyorugi", "Modalidad", MODALIDADES);
    const esDeportista = rol === "practicante";
    const nivel = opcion(body.nivel ?? (esDeportista ? "iniciacion" : "intermedio"), "Nivel", NIVELES);
    // Al deportista los demás datos se le piden después, en el recorrido.
    const nacimiento = esDeportista && !body.fecha_nacimiento && !body.grado ? null : validarNacimiento(body.fecha_nacimiento);
    const grado = esDeportista && !body.grado ? null : validarGrado(body.grado, nacimiento);
    const seminarios = esDeportista ? [] : leerSeminarios(body.seminarios ?? [], nacimiento);
    // Sin seminario ni foto la cuenta se crea igual: `habilitacion` dice qué le falta.
    const rechazo = !esDeportista && rechazoRegistro({ grado, fecha_nacimiento: nacimiento });
    if (rechazo) throw errorHttp(403, rechazo);
    const aceptado = { ...privacidad.leerAceptacion(body), ...privacidad.leerAcudiente(body, nacimiento) };
    const club = CLUBES_ACTIVOS && body.codigo_club
      ? await buscarClubPorCodigo(pool, body.codigo_club, `ip:${ipCliente(req)}`)
      : null;

    limiteRegistros.fallar(ip); // también cuando el correo ya existe: así no se prueban listas de correos
    let usuarioId;
    try {
      usuarioId = await enTransaccion(async (conn) => {
        const [resultado] = await conn.query(
          `INSERT INTO usuarios
             (nombre, email, password_hash, rol, modalidad, nivel, fecha_nacimiento, grado,
              club_id, club_estado, club_desde)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            nombre,
            email,
            hashPassword(clave),
            rol,
            modalidad,
            nivel,
            nacimiento,
            grado,
            club?.id ?? null,
            club ? estadoInicial(rol) : null,
            club ? hoyIso() : null
          ]
        );
        await conn.query("UPDATE usuarios SET ? WHERE id = ?", [aceptado, resultado.insertId]);
        await insertarSeminarios(conn, resultado.insertId, seminarios);
        return resultado.insertId;
      });
    } catch (error) {
      if (error.code === "ER_DUP_ENTRY") {
        throw errorHttp(409, "Ya hay una cuenta con ese correo. Inicia sesión: lo que falte se completa en tu perfil.");
      }
      throw error;
    }

    correo.confirmarAlRegistrar(pool, { id: usuarioId, email });
    res.status(201).json({
      mensaje: "Usuario registrado correctamente",
      token: await crearAcceso(usuarioId),
      usuario: await usuarioPublico(usuarioId)
    });
  } catch (error) {
    next(error);
  }
}

// Un entrenador que ya cumplía todo antes de que existiera la revisión entra en la lista.
async function alEntrar(id) {
  const [[u]] = await pool.query(
    `SELECT u.id, u.rol, u.grado, u.fecha_nacimiento, u.club_id, u.club_estado, ${CAMPOS_HABILITACION}
     FROM usuarios u ${JOIN_AUTORIZACION} WHERE u.id = ?`,
    [id]
  );
  await ponerAlDia(pool, u);
}

async function iniciarSesion(req, res, next) {
  try {
    const { email, password } = req.body;
    if (typeof email !== "string" || typeof password !== "string" || !email || !password) {
      return res.status(400).json({ error: "Ingresa tu correo y contraseña" });
    }

    const emailNormalizado = email.trim().toLowerCase();
    const ip = ipCliente(req);
    const claveCuenta = `${emailNormalizado}|${ip}`;
    if (limiteCuenta.bloqueado(claveCuenta) || limiteIp.bloqueado(ip)) {
      return res
        .status(429)
        .json({ error: "Demasiados intentos fallidos. Espera 15 minutos y vuelve a intentar." });
    }

    const [[user]] = await pool.query(
      "SELECT id, password_hash FROM usuarios WHERE email = ? LIMIT 1",
      [emailNormalizado]
    );
    if (!user || !verifyPassword(password, user.password_hash)) {
      limiteCuenta.fallar(claveCuenta);
      limiteIp.fallar(ip);
      return res.status(401).json({ error: "Credenciales inválidas" });
    }
    limiteCuenta.limpiar(claveCuenta);
    await alEntrar(user.id);

    res.json({
      mensaje: "Sesión iniciada correctamente",
      token: await crearAcceso(user.id),
      usuario: await usuarioPublico(user.id)
    });
  } catch (error) {
    next(error);
  }
}

async function cerrarSesion(req, res, next) {
  try {
    await cerrarAcceso(req.token);
    res.json({ mensaje: "Sesión cerrada" });
  } catch (error) {
    next(error);
  }
}

async function verPerfil(req, res, next) {
  try {
    res.json({ usuario: await usuarioPublico(req.usuario.id, req.usuario.rol) });
  } catch (error) {
    next(error);
  }
}

// Lo que mira el administrador al aprobar a un entrenador. Cambiarlo pide otra revisión.
const SE_REVISA = ["nombre", "fecha_nacimiento", "grado", "seminarios"];

// El rol, el correo y el club no se cambian desde aquí. Se puede enviar solo una parte: lo que no llega
// conserva su valor, para poder guardar el recorrido pregunta por pregunta. Las respuestas del
// entrenador sobre su propio entrenamiento no tocan su revisión.
async function actualizarPerfil(req, res, next) {
  try {
    const { body, usuario } = req;
    const actual = await usuarioPublico(usuario.id, usuario.rol);
    const valor = (campo, leer) => (body[campo] === undefined ? actual[campo] : leer(body[campo]));
    const nacimiento = valor("fecha_nacimiento", validarNacimiento);
    const datos = {
      nombre: valor("nombre", (v) => texto(v, "Nombre", 120, { requerido: true })),
      modalidad: valor("modalidad", (v) => opcion(v, "Modalidad", MODALIDADES)),
      nivel: valor("nivel", (v) => opcion(v, "Nivel", NIVELES)),
      fecha_nacimiento: nacimiento,
      grado: valor("grado", (v) => validarGrado(v, nacimiento)),
      ...leerCuestionario(body, actual),
      ...privacidad.leerAcudiente(body, nacimiento, actual.con_acudiente)
    };
    // Cuenta la cuenta, no el perfil en uso: cambiar de perfil no sirve para saltarse la revisión.
    const sinRevisar = !usuario.es_entrenador || !SE_REVISA.some((campo) => body[campo] !== undefined);
    const revisionId = await enTransaccion(async (conn) => {
      if (sinRevisar) {
        await conn.query("UPDATE usuarios SET ? WHERE id = ?", [datos, usuario.id]);
        return null;
      }
      const otroGrado = await registrarCambioGrado(conn, usuario.id, datos);
      const enviados = body.seminarios ?? (await seminariosDeUno(conn, usuario.id));
      const { cambio, agrego } = await guardarSeminarios(conn, usuario.id, leerSeminarios(enviados, nacimiento));
      await conn.query("UPDATE usuarios SET ? WHERE id = ?", [datos, usuario.id]);
      if (otroGrado || cambio || datos.nombre !== actual.nombre) await anularRevision(conn, usuario.id);
      else if (agrego) await anularRevision(conn, usuario.id, { soloAgregado: true });
      return sincronizarRevision(conn, usuario.id);
    });
    notificarRevision(pool, revisionId);
    res.json({ mensaje: "Perfil guardado", usuario: await usuarioPublico(usuario.id, usuario.rol) });
  } catch (error) {
    next(error);
  }
}

// Pide la contraseña actual y cierra las sesiones abiertas en otros equipos.
async function cambiarClave(req, res, next) {
  try {
    const { id } = req.usuario;
    const { actual, nueva } = req.body;
    if (limiteClave.bloqueado(id)) throw errorHttp(429, "Demasiados intentos. Espera 15 minutos y vuelve a intentar.");
    if (typeof actual !== "string" || !actual) throw errorHttp(400, "Escribe tu contraseña actual.");
    const clave = validarClave(nueva);
    await enTransaccion(async (conn) => {
      const [[guardada]] = await conn.query("SELECT password_hash FROM usuarios WHERE id = ? FOR UPDATE", [id]);
      if (!verifyPassword(actual, guardada.password_hash)) {
        limiteClave.fallar(id);
        throw errorHttp(403, "La contraseña actual no es correcta.");
      }
      if (clave === actual) throw errorHttp(400, "La contraseña nueva debe ser distinta de la actual.");
      await conn.query("UPDATE usuarios SET password_hash = ? WHERE id = ?", [hashPassword(clave), id]);
      await cerrarOtrosAccesos(conn, id, req.token);
      await anularEnlaces(conn, id);
    });
    limiteClave.limpiar(id);
    res.json({ mensaje: "Contraseña cambiada. Se cerró la sesión en tus otros equipos." });
  } catch (error) {
    next(error);
  }
}

// Responde lo mismo, y antes de buscar la cuenta, exista o no. El límite cuenta igual para cualquier correo.
function olvideMiClave(req, res, next) {
  try {
    const correo = texto(req.body.email, "Correo electrónico", 150, { requerido: true }).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+$/.test(correo)) throw errorHttp(400, "Escribe un correo válido.");
    const ip = ipCliente(req);
    if (limitePedidosCuenta.bloqueado(correo) || limitePedidosIp.bloqueado(ip)) {
      throw errorHttp(429, "Ya se pidieron varios enlaces. Revisa tu correo y la carpeta de spam, o espera una hora.");
    }
    limitePedidosCuenta.fallar(correo);
    limitePedidosIp.fallar(ip);
    res.json({ mensaje: "Si hay una cuenta con ese correo, te enviamos un enlace." });
    enviarEnlace(pool, correo).catch((error) => console.error("No se creó el enlace de recuperación:", error.code || error.name));
  } catch (error) {
    next(error);
  }
}

// No inicia sesión: la persona entra después con su contraseña nueva.
async function restablecer(req, res, next) {
  const ip = ipCliente(req);
  try {
    if (limiteEnlaces.bloqueado(ip)) throw errorHttp(429, "Demasiados intentos. Espera 15 minutos y vuelve a intentar.");
    const correo = await restablecerClave(req.body.token, req.body.nueva);
    limiteCuenta.limpiar(`${correo}|${ip}`); // si venía de fallar varias veces, ya puede entrar
    res.json({ mensaje: "Listo: ya tienes contraseña nueva. Entra con ella." });
    avisarCambioDeClave(correo);
  } catch (error) {
    if (error.status === 400) limiteEnlaces.fallar(ip);
    next(error);
  }
}

async function aceptarPrivacidad(req, res, next) {
  try {
    const { body, usuario } = req;
    const datos = {
      ...privacidad.leerAceptacion(body),
      ...privacidad.leerAcudiente(body, usuario.fecha_nacimiento, Boolean(usuario.acudiente_en))
    };
    await pool.query("UPDATE usuarios SET ? WHERE id = ?", [datos, usuario.id]);
    res.json({ mensaje: "Guardado", usuario: await usuarioPublico(usuario.id, usuario.rol) });
  } catch (error) {
    next(error);
  }
}

// A quién escribirle sobre los datos personales. Es público.
const verPrivacidad = (req, res) =>
  res.json({ version: privacidad.VERSION_AVISO, contacto: (process.env.CONTACTO_PRIVACIDAD ?? "").trim() || null });

async function borrarMiCuenta(req, res, next) {
  try {
    const { id } = req.usuario;
    const { password, confirmar } = req.body;
    if (limiteClave.bloqueado(id)) throw errorHttp(429, "Demasiados intentos. Espera 15 minutos y vuelve a intentar.");
    if (confirmar !== true) throw errorHttp(400, "Confirma que quieres borrar tu cuenta.");
    if (typeof password !== "string" || !password) throw errorHttp(400, "Escribe tu contraseña.");
    await enTransaccion(async (conn) => {
      const [[guardada]] = await conn.query("SELECT password_hash FROM usuarios WHERE id = ? FOR UPDATE", [id]);
      if (!guardada || !verifyPassword(password, guardada.password_hash)) {
        limiteClave.fallar(id);
        throw errorHttp(403, "La contraseña no es correcta.");
      }
      await privacidad.borrarCuenta(conn, id);
    });
    res.json({ mensaje: "Tu cuenta y tus datos se borraron." });
  } catch (error) {
    next(error);
  }
}

async function pedirConfirmacion(req, res, next) {
  try {
    const { usuario } = req;
    if (!correo.faltaConfirmar(usuario)) throw errorHttp(409, "Tu correo no necesita confirmación.");
    if (limiteConfirmaciones.bloqueado(usuario.id)) throw errorHttp(429, "Ya pediste varios enlaces. Revisa tu correo y la carpeta de spam, o espera una hora.");
    limiteConfirmaciones.fallar(usuario.id);
    await correo.enviarConfirmacion(pool, usuario).catch((error) => {
      console.error("No se envió la confirmación de correo:", error.code || error.message);
      throw errorHttp(503, "Por ahora no podemos enviar el correo. Inténtalo más tarde.");
    });
    res.json({ mensaje: "Te enviamos el enlace. Revisa también la carpeta de spam." });
  } catch (error) {
    next(error);
  }
}

async function confirmarCorreo(req, res, next) {
  const ip = ipCliente(req);
  try {
    if (limiteEnlaces.bloqueado(ip)) throw errorHttp(429, "Demasiados intentos. Espera 15 minutos y vuelve a intentar.");
    await correo.confirmar(req.body.token);
    res.json({ mensaje: "Listo: tu correo quedó confirmado." });
  } catch (error) {
    if (error.status === 400) limiteEnlaces.fallar(ip);
    next(error);
  }
}

async function pedirOtraRevision(req, res, next) {
  try {
    await reenviarRevision(pool, req.usuario.id);
    res.json({ mensaje: "Enviado. Te avisaremos cuando lo revisen.", usuario: await usuarioPublico(req.usuario.id, req.usuario.rol) });
  } catch (error) {
    next(error);
  }
}

// Conserva la cuenta, sus datos y sus planes; deja las funciones de entrenador.
async function pasarADeportista(req, res, next) {
  try {
    const { id } = req.usuario;
    if (!puedePasarADeportista(req.usuario)) throw errorHttp(403, "Tu cuenta no puede cambiar a deportista");
    if (req.body.confirmar !== true) throw errorHttp(400, "Confirma que quieres pasar tu cuenta a deportista.");
    await enTransaccion(async (conn) => {
      await cerrarAccesosDelEntrenador(conn, id);
      await anularRevision(conn, id);
      await conn.query("UPDATE usuarios SET rol = 'practicante', cuestionario_pendiente = 1 WHERE id = ?", [id]);
    });
    res.json({ mensaje: "Tu cuenta ahora es de deportista.", usuario: await usuarioPublico(id) });
  } catch (error) {
    next(error);
  }
}

/**
 * El deportista pide además el perfil de entrenador. No aprueba nada: después sube su seminario y pasa
 * por la misma revisión del administrador que cualquier otro. Lo suyo como deportista no cambia.
 */
async function agregarPerfilEntrenador(req, res, next) {
  try {
    const { id } = req.usuario;
    const revisionId = await enTransaccion(async (conn) => {
      const [[u]] = await conn.query("SELECT * FROM usuarios WHERE id = ? FOR UPDATE", [id]);
      if (u.rol === "entrenador") throw errorHttp(409, "Tu cuenta ya tiene perfil de entrenador.");
      if (!u.fecha_nacimiento || !u.grado) {
        throw errorHttp(400, "Primero completa en Mi perfil tu fecha de nacimiento y tu cinturón.");
      }
      const impedimento = NO_CUMPLE[nivelDe(u)];
      if (impedimento) throw errorHttp(403, impedimento);
      // Ser miembro de un club como deportista no lo aprueba como entrenador de ese club.
      const { lesion, lesion_zona } = await conLesionVigente(conn, u);
      await conn.query("UPDATE usuarios SET ? WHERE id = ?", [
        { rol: "entrenador", ultimo_perfil: "practicante", lesion, lesion_zona, club_estado: u.club_id ? "pendiente" : null },
        id
      ]);
      await usarPerfil(conn, req.usuario, req.token, "entrenador");
      // En sus otros equipos sigue como deportista hasta que cambie.
      await conn.query("UPDATE accesos SET perfil = 'practicante' WHERE usuario_id = ? AND perfil IS NULL", [id]);
      await anularRevision(conn, id);
      return sincronizarRevision(conn, id); // si ya tenía seminario y foto, entra en la lista
    });
    notificarRevision(pool, revisionId);
    res.json({ mensaje: "Ya puedes completar tu perfil de entrenador.", usuario: await usuarioPublico(id, "entrenador") });
  } catch (error) {
    next(error);
  }
}

// Solo cambia lo que se ve y se usa en esta sesión. Los permisos de entrenador se revisan aparte.
async function cambiarPerfil(req, res, next) {
  try {
    const { usuario } = req;
    const perfil = opcion(req.body.perfil, "Perfil", ["entrenador", "practicante"]);
    if (!usuario.es_entrenador && perfil === "entrenador") throw errorHttp(403, "Tu cuenta no tiene perfil de entrenador.");
    if (usuario.es_entrenador) {
      await usarPerfil(pool, usuario, req.token, perfil);
      await pool.query("UPDATE usuarios SET ultimo_perfil = ? WHERE id = ?", [perfil, usuario.id]);
    }
    res.json({ mensaje: "Listo", usuario: await usuarioPublico(usuario.id, perfil) });
  } catch (error) {
    next(error);
  }
}

// Las pantallas filtran por edad y avisan si con ese grado se puede ser entrenador.
const listarGrados = (req, res) =>
  res.json({ grados: OPCIONES_GRADO, edad_entrenador: REGLAS.edadMinima, clubes_activos: CLUBES_ACTIVOS });

module.exports = {
  registrarUsuario,
  iniciarSesion,
  cerrarSesion,
  verPerfil,
  actualizarPerfil,
  cambiarClave,
  olvideMiClave,
  restablecer,
  aceptarPrivacidad,
  verPrivacidad,
  borrarMiCuenta,
  pedirConfirmacion,
  confirmarCorreo,
  pedirOtraRevision,
  pasarADeportista,
  agregarPerfilEntrenador,
  cambiarPerfil,
  listarGrados
};
