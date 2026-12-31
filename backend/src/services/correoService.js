// Única salida de correo del programa, por la API HTTPS del proveedor elegido en MAIL_PROVIDER
// (Render gratuito bloquea los puertos SMTP). Variables en .env.example.
const TIEMPO_LIMITE_MS = 8000;
const REMITENTE_DE_PRUEBA = "onboarding@resend.dev";

// Al copiar los valores en Render es fácil que queden espacios o comillas alrededor.
const variable = (nombre) => (process.env[nombre] ?? "").trim().replace(/^(["'])(.*)\1$/, "$2").trim();

// "Nombre <correo>" o solo el correo.
function leerRemitente(valor) {
  const [, name, email] = /^(.*?)\s*<([^<>]+)>$/.exec(valor) ?? [null, "", valor];
  return { name: name.replace(/^"(.*)"$/, "$1") || "MasCiWondo", email: email.trim() };
}

const PEDIR_ACTIVACION = "En Brevo, pulsa el icono de ayuda (?), entra a Support and Tickets y pide que activen los correos transaccionales";

/**
 * Cada proveedor: su clave, su dirección (la variable `prueba` solo la usan las pruebas) y cómo se
 * arma el pedido. `motivos` traduce sus errores: el mensaje original puede traer direcciones, así
 * que nunca se copia, solo sirve para elegir una explicación.
 */
const PROVEEDORES = {
  // https://resend.com/docs/api-reference/emails/send-email y /errors
  resend: {
    nombre: "Resend",
    clave: "RESEND_API_KEY",
    url: "https://api.resend.com/emails",
    prueba: "RESEND_API_URL",
    necesita: [],
    cabeceras: (clave) => ({ Authorization: `Bearer ${clave}` }),
    cuerpo: ({ para, asunto, texto }) => ({ from: variable("MAIL_FROM") || REMITENTE_DE_PRUEBA, to: [para], subject: asunto, text: texto }),
    codigo: ({ name }) => name,
    motivos: [
      [/only send testing emails/i, "con el remitente de prueba solo se puede escribir al correo con el que abriste tu cuenta de Resend. Para escribirles a otras personas necesitas un dominio verificado, o usar otro proveedor"],
      [/domain is not verified/i, "el dominio del remitente no está verificado en Resend. Deja MAIL_FROM vacía para usar el remitente de prueba, o verifica tu dominio en resend.com/domains"],
      [/api key/i, "la clave no es válida o no está activa. Crea otra en resend.com/api-keys y cámbiala en RESEND_API_KEY"],
    ],
  },
  // https://developers.brevo.com/reference/sendtransacemail
  brevo: {
    nombre: "Brevo",
    clave: "BREVO_API_KEY",
    url: "https://api.brevo.com/v3/smtp/email",
    prueba: "BREVO_API_URL",
    necesita: ["MAIL_FROM"],
    cabeceras: (clave) => ({ "api-key": clave }),
    cuerpo: ({ para, asunto, texto }) => ({ sender: leerRemitente(variable("MAIL_FROM")), to: [{ email: para }], subject: asunto, textContent: texto }),
    codigo: ({ code }) => code,
    motivos: [
      [/\bip\b/i, "Brevo bloqueó la dirección IP desde la que se envía. En Brevo, pulsa tu nombre, entra a Seguridad (Security) y luego a IP autorizadas (Authorized IPs) para permitirla. Tu equipo y Render tienen direcciones distintas"],
      [/not (yet )?activated/i, `Brevo todavía no activa el envío de correos transaccionales en tu cuenta. ${PEDIR_ACTIVACION}`],
      [/permission_denied/i, `Brevo respondió permission_denied. Lo más probable es que todavía no haya activado el envío de correos transaccionales en tu cuenta. ${PEDIR_ACTIVACION}`],
      [/not_enough_credits|credits/i, "se acabaron los envíos disponibles de tu cuenta de Brevo"],
      [/sender|domain|dkim|dmarc|dns/i, "el remitente no está verificado en Brevo. Verifica en Brevo el correo que pusiste en MAIL_FROM"],
      [/api-key|key not found|unauthorized|authentication failed/i, "la clave no es válida o no está activa. Crea otra en Brevo y cámbiala en BREVO_API_KEY"],
    ],
  },
};

const nombreProveedor = () => variable("MAIL_PROVIDER").toLowerCase() || "resend";
const proveedorActual = () => PROVEEDORES[nombreProveedor()] ?? null;

/** Qué hay configurado, sin mostrar ningún valor. `soloAlPropio`: no puede escribirles a otras personas. */
function estadoCorreo() {
  const proveedor = proveedorActual();
  const remitentePropio = ![REMITENTE_DE_PRUEBA, ""].includes(variable("MAIL_FROM"));
  return {
    proveedor: proveedor?.nombre ?? null,
    faltan: proveedor ? [proveedor.clave, ...proveedor.necesita].filter((nombre) => !variable(nombre)) : ["MAIL_PROVIDER (resend o brevo)"],
    remitentePropio,
    soloAlPropio: proveedor === PROVEEDORES.resend && !remitentePropio,
  };
}

// `code` lleva solo el nombre del error: es lo único que va al registro del servidor.
async function errorDelProveedor(proveedor, respuesta) {
  const datos = (await respuesta.json().catch(() => null)) ?? {};
  const codigo = String(proveedor.codigo(datos) ?? "");
  const nombre = /^[a-z_]{1,60}$/.test(codigo) ? codigo : `http_${respuesta.status}`;
  const motivo =
    proveedor.motivos.find(([patron]) => patron.test(`${codigo} ${datos.message}`))?.[1] ?? `${proveedor.nombre} respondió ${nombre}`;
  return Object.assign(new Error(motivo), { code: nombre });
}

/** Sin `para`, va al administrador. Lanza un error con un texto sin claves ni direcciones. */
async function enviarCorreo(asunto, texto, para = variable("ADMIN_NOTIFY_EMAIL")) {
  const { faltan } = estadoCorreo();
  if (!para) faltan.push("ADMIN_NOTIFY_EMAIL");
  if (faltan.length > 0) throw new Error(`falta configurar ${faltan.join(" y ")}`);
  const proveedor = proveedorActual();
  let respuesta;
  try {
    respuesta = await fetch(process.env[proveedor.prueba] || proveedor.url, {
      method: "POST",
      headers: {
        ...proveedor.cabeceras(variable(proveedor.clave)),
        "User-Agent": "MasCiWondo/1.0", // Resend rechaza con 403 lo que llegue sin él
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(proveedor.cuerpo({ para, asunto, texto })),
      signal: AbortSignal.timeout(TIEMPO_LIMITE_MS),
    });
  } catch (error) {
    throw new Error(error.name === "TimeoutError" ? `${proveedor.nombre} no respondió a tiempo` : `no se pudo conectar con ${proveedor.nombre}`);
  }
  if (!respuesta.ok) throw await errorDelProveedor(proveedor, respuesta);
}

/** Dirección de una pantalla del programa, solo desde APP_URL: nunca de lo que diga la petición. */
function enlaceA(pagina) {
  const base = variable("APP_URL").replace(/\/+$/, "");
  return /^https?:\/\/[^\s?#]+$/.test(base) ? `${base}/${pagina}` : null;
}

function avisarAlAdministrador(asunto, texto) {
  const enlace = enlaceA("solicitudes.html");
  return enviarCorreo(`MasCiWondo: ${asunto}`, `${texto}${enlace ? `\n\n${enlace}` : ""}`);
}

// Estos textos no llevan nombres, fotos ni otros datos personales.
const avisarSolicitudClub = () =>
  avisarAlAdministrador("solicitud de club", "Hay una solicitud de club por revisar.");
const avisarRevisionEntrenador = () =>
  avisarAlAdministrador("entrenador por revisar", "Hay un perfil de entrenador por revisar.");

module.exports = { estadoCorreo, enviarCorreo, enlaceA, avisarSolicitudClub, avisarRevisionEntrenador };
