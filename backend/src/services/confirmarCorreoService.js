// Confirmar que el correo es de quien abrió la cuenta. Apagado mientras CONFIRMAR_CORREO no sea true:
// sin un proveedor que le escriba a cualquier persona, nadie podría confirmar.
const crypto = require("node:crypto");
const { hashToken } = require("./accesoService");
const { enTransaccion } = require("./transaccion");
const { errorHttp } = require("./sesionEjerciciosService");
const { enviarCorreo, enlaceA } = require("./correoService");

const HORAS_ENLACE = 48;
const activo = () => (process.env.CONFIRMAR_CORREO ?? "").trim().toLowerCase() === "true";
const faltaConfirmar = (u) => activo() && !u.correo_confirmado_en;

async function enviarConfirmacion(db, { id, email }) {
  const pagina = enlaceA("confirmar.html");
  if (!pagina) throw errorHttp(503, "Por ahora no podemos enviar el correo. Inténtalo más tarde.");
  const token = crypto.randomBytes(32).toString("hex");
  await db.query(
    `REPLACE INTO enlaces_correo (usuario_id, token_hash, expira_en)
     VALUES (?, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL ? HOUR))`,
    [id, hashToken(token), HORAS_ENLACE]
  );
  await enviarCorreo(
    "MasCiWondo: confirma tu correo",
    `Alguien abrió una cuenta de MasCiWondo con este correo. Si fuiste tú, abre este enlace para confirmarlo:\n\n${pagina}#${token}\n\n` +
      `Vence en ${HORAS_ENLACE} horas. Si no fuiste tú, no hagas nada.`,
    email
  );
}

/** Se llama sin esperar: la cuenta ya existe aunque el correo falle, y se puede pedir otro. */
const confirmarAlRegistrar = (db, usuario) =>
  activo() &&
  enviarConfirmacion(db, usuario).catch((error) => console.error("No se envió la confirmación de correo:", error.code || error.message));

async function confirmar(token) {
  const valido = typeof token === "string" && /^[0-9a-f]{64}$/.test(token);
  await enTransaccion(async (conn) => {
    const [[enlace]] = valido
      ? await conn.query("SELECT usuario_id FROM enlaces_correo WHERE token_hash = ? AND expira_en > UTC_TIMESTAMP() FOR UPDATE", [hashToken(token)])
      : [[]];
    if (!enlace) throw errorHttp(400, "Este enlace ya no sirve: venció, ya se usó o pediste otro. Pide uno nuevo en tu perfil.");
    await conn.query("DELETE FROM enlaces_correo WHERE usuario_id = ?", [enlace.usuario_id]);
    await conn.query("UPDATE usuarios SET correo_confirmado_en = CURRENT_TIMESTAMP WHERE id = ?", [enlace.usuario_id]);
  });
}

// Solo para compartir datos entre personas; lo propio se puede usar sin confirmar.
function exigirCorreoConfirmado(req, res, next) {
  if (!faltaConfirmar(req.usuario)) return next();
  res.status(403).json({ error: "Primero confirma tu correo: en Perfil puedes pedir el enlace." });
}

module.exports = { faltaConfirmar, enviarConfirmacion, confirmarAlRegistrar, confirmar, exigirCorreoConfirmado };
