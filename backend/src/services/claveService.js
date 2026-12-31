// Contraseñas: cómo se guardan y cómo se recuperan con un enlace de un solo uso.
const crypto = require("node:crypto");
const { hashToken } = require("./accesoService");
const { enTransaccion } = require("./transaccion");
const { errorHttp } = require("./sesionEjerciciosService");
const { avisar } = require("./avisosService");
const { estadoCorreo, enviarCorreo, enlaceA } = require("./correoService");

const LARGO_CLAVE = 8;
const LARGO_MAXIMO = 200;
// Las que se prueban primero para entrar a cuentas ajenas, sin números ni signos al final.
const PALABRAS_COMUNES = [
  "", "abc", "abcd", "admin", "administrador", "amor", "clave", "colombia", "contrasena", "contraseña", "entrenador", "hola",
  "iloveyou", "masciwondo", "micontraseña", "micontrasena", "passw", "password", "qwerty", "qwertyuiop", "taekwondo", "tequiero", "teamo", "asdfghjkl",
];
const MINUTOS_ENLACE = 30;
const ENLACE_NO_SIRVE = "Este enlace ya no sirve: venció, ya se usó o pediste otro más nuevo. Pide uno nuevo.";

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(":")) return false;
  const [salt, keyHex] = storedHash.split(":");
  const keyBuffer = Buffer.from(keyHex, "hex");
  const derivedBuffer = crypto.scryptSync(password, salt, 64);
  if (keyBuffer.length !== derivedBuffer.length) return false;
  return crypto.timingSafeEqual(keyBuffer, derivedBuffer);
}

// Solo números, un mismo carácter repetido, o una palabra muy usada con números o signos al final.
function esClaveComun(valor) {
  const clave = valor.toLowerCase();
  return new Set(clave).size < 4 || PALABRAS_COMUNES.includes(clave.replace(/[\d\s.,*!?#@$_-]+$/, ""));
}

/** Se aplica al poner una contraseña, no al entrar: las que ya existen siguen sirviendo. */
function validarClave(valor) {
  if (typeof valor !== "string" || valor.length < LARGO_CLAVE) {
    throw errorHttp(400, `La contraseña debe tener al menos ${LARGO_CLAVE} caracteres`);
  }
  if (valor.length > LARGO_MAXIMO) throw errorHttp(400, `La contraseña puede tener máximo ${LARGO_MAXIMO} caracteres`);
  if (esClaveComun(valor)) {
    throw errorHttp(400, "Esa contraseña es muy fácil de adivinar. Prueba con varias palabras juntas que solo tú relaciones.");
  }
  return valor;
}

/**
 * Crea el enlace y anula los anteriores de esa cuenta. El token va después de "#": el navegador no
 * lo manda a ningún servidor al abrir la página. En la base solo queda su hash.
 */
async function crearEnlace(usuarioId) {
  const pagina = enlaceA("restablecer.html");
  const token = crypto.randomBytes(32).toString("hex");
  const id = await enTransaccion(async (conn) => {
    await conn.query("SELECT id FROM usuarios WHERE id = ? FOR UPDATE", [usuarioId]);
    await anularEnlaces(conn, usuarioId);
    const [{ insertId }] = await conn.query(
      "INSERT INTO enlaces_clave (usuario_id, token_hash, expira_en) VALUES (?, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL ? MINUTE))",
      [usuarioId, hashToken(token), MINUTOS_ENLACE]
    );
    return insertId;
  });
  return { id, enlace: pagina && `${pagina}#${token}` };
}

const anularEnlaces = (conn, usuarioId) =>
  conn.query(
    "UPDATE enlaces_clave SET anulado_en = CURRENT_TIMESTAMP WHERE usuario_id = ? AND usado_en IS NULL AND anulado_en IS NULL",
    [usuarioId]
  );

/**
 * Envía el enlace si hay una cuenta con ese correo. Se llama sin esperar, después de responder: así
 * ni el mensaje ni la demora dicen si la cuenta existe. El resultado queda para el administrador.
 */
async function enviarEnlace(db, correo) {
  const [[usuario]] = await db.query("SELECT id, email FROM usuarios WHERE email = ?", [correo]);
  if (!usuario) return;
  const { id, enlace } = await crearEnlace(usuario.id);
  try {
    if (!enlace) throw new Error("falta configurar APP_URL");
    await enviarCorreo(
      "MasCiWondo: pon una contraseña nueva",
      `Pediste cambiar tu contraseña de MasCiWondo. Abre este enlace y escribe la nueva:\n\n${enlace}\n\n` +
        `Sirve una sola vez y vence en ${MINUTOS_ENLACE} minutos. No se lo pases a nadie.\n` +
        "Si no lo pediste, no hagas nada: tu contraseña sigue igual.",
      usuario.email
    );
    await db.query("UPDATE enlaces_clave SET enviado_en = CURRENT_TIMESTAMP WHERE id = ?", [id]);
  } catch (error) {
    console.error("No se envió el correo de recuperación:", error.code || error.message);
    await db.query("UPDATE enlaces_clave SET fallo = ? WHERE id = ?", [error.message.slice(0, 255), id]);
  }
}

/** Cambia la contraseña con el enlace y cierra todas las sesiones. Devuelve el correo de la cuenta. */
async function restablecerClave(token, nueva) {
  const clave = validarClave(nueva);
  if (!/^[0-9a-f]{64}$/.test(token ?? "")) throw errorHttp(400, ENLACE_NO_SIRVE);
  return enTransaccion(async (conn) => {
    const [[enlace]] = await conn.query(
      `SELECT e.id, e.usuario_id, e.enviado_en, u.email FROM enlaces_clave e JOIN usuarios u ON u.id = e.usuario_id
       WHERE e.token_hash = ? AND e.usado_en IS NULL AND e.anulado_en IS NULL AND e.expira_en > UTC_TIMESTAMP() FOR UPDATE`,
      [hashToken(token)]
    );
    if (!enlace) throw errorHttp(400, ENLACE_NO_SIRVE);
    await conn.query("UPDATE enlaces_clave SET usado_en = CURRENT_TIMESTAMP WHERE id = ?", [enlace.id]);
    await conn.query("UPDATE usuarios SET password_hash = ?, correo_confirmado_en = COALESCE(correo_confirmado_en, ?) WHERE id = ?", [
      hashPassword(clave), enlace.enviado_en, enlace.usuario_id,
    ]);
    await conn.query("DELETE FROM accesos WHERE usuario_id = ?", [enlace.usuario_id]);
    await avisar(conn, enlace.usuario_id, "Tu contraseña se cambió con un enlace de recuperación. Si no fuiste tú, cámbiala en Perfil.");
    return enlace.email;
  });
}

/** Se llama sin esperar: la contraseña ya cambió aunque este correo falle. */
async function avisarCambioDeClave(correo) {
  try {
    await enviarCorreo(
      "MasCiWondo: tu contraseña cambió",
      "La contraseña de tu cuenta de MasCiWondo se acaba de cambiar y se cerraron todas las sesiones.\n\n" +
        "Si no fuiste tú, entra al programa y usa «¿Olvidaste tu contraseña?» para poner otra.",
      correo
    );
  } catch (error) {
    console.error("No se envió el aviso de contraseña cambiada:", error.code || error.message);
  }
}

/** Para el administrador: por qué los correos de recuperación no están llegando, o null. */
async function problemaDeEnvio(db) {
  const { faltan, soloAlPropio } = estadoCorreo();
  if (!enlaceA("restablecer.html")) faltan.push("APP_URL");
  if (faltan.length > 0) return `falta configurar ${faltan.join(" y ")}`;
  if (soloAlPropio) return "con el remitente de prueba de Resend solo te llegan a ti. Para que les lleguen a las demás personas necesitas un dominio verificado, o usar Brevo";
  const [[ultimo]] = await db.query(
    "SELECT fallo FROM enlaces_clave WHERE enviado_en IS NOT NULL OR fallo IS NOT NULL ORDER BY id DESC LIMIT 1"
  );
  return ultimo?.fallo ?? null;
}

module.exports = {
  hashPassword, verifyPassword, validarClave, crearEnlace, anularEnlaces, enviarEnlace, restablecerClave,
  avisarCambioDeClave, problemaDeEnvio, MINUTOS_ENLACE,
};
