// Crea un enlace de un solo uso para que una persona ponga su contraseña nueva, sin correo de por
// medio. Nunca muestra ni cambia la contraseña. Usa la base configurada en backend/.env.
// Uso, solo en tu equipo y desde backend/: npm run restablecer-clave -- correo
const readline = require("node:readline/promises");

async function restablecer(pool, correo, confirmar) {
  const { crearEnlace, MINUTOS_ENLACE } = require("../src/services/claveService");
  const { enlaceA } = require("../src/services/correoService");
  if (process.env.RENDER) return "Este comando solo se usa en tu equipo.";
  if (!enlaceA("restablecer.html")) return "Falta APP_URL en backend/.env: la dirección de la carpeta web del programa.";
  const [[usuario]] = await pool.query("SELECT id, nombre, email FROM usuarios WHERE email = ?", [
    String(correo ?? "").trim().toLowerCase(),
  ]);
  if (!usuario) return "No hay ninguna cuenta con ese correo.";
  if (!(await confirmar(usuario))) return "Cancelado: no se creó ningún enlace.";
  const { enlace } = await crearEnlace(usuario.id);
  return `Entrégale este enlace solo a esa persona. Sirve una vez y vence en ${MINUTOS_ENLACE} minutos:\n\n${enlace}\n`;
}

async function preguntar({ nombre, email }) {
  const consola = readline.createInterface({ input: process.stdin, output: process.stdout });
  const respuesta = await consola.question(`¿Crear un enlace para que ${nombre} (${email}) cambie su contraseña? Escribe si: `);
  consola.close();
  return /^s[ií]$/i.test(respuesta.trim());
}

async function main() {
  const correo = process.argv[2];
  if (!correo) return console.log("Uso: npm run restablecer-clave -- correo");
  const pool = require("../src/config/db");
  try {
    console.log(await restablecer(pool, correo, preguntar));
  } finally {
    await pool.end();
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error.code === "ER_NO_SUCH_TABLE" ? "Primero ejecuta: npm run migrar" : `No se pudo: ${error.message}`);
    process.exitCode = 1;
  });
}

module.exports = { restablecer };
