// Da a una cuenta que ya existe la marca de administrador: revisa a los entrenadores.
// Usa la base configurada en backend/.env. Uso, desde backend/: npm run hacer-admin -- correo
const readline = require("node:readline/promises");

// Sirve para cualquier cuenta. No da por cumplidos los requisitos de entrenador.
async function hacerAdmin(pool, correo, confirmar) {
  await pool.query("SELECT 1 FROM administradores LIMIT 1"); // avisa si falta la migración
  const [[usuario]] = await pool.query("SELECT id, nombre, email FROM usuarios WHERE email = ?", [
    String(correo ?? "").trim().toLowerCase(),
  ]);
  if (!usuario) return "No hay ninguna cuenta con ese correo. Primero regístrala en el programa.";
  if (!(await confirmar(usuario))) return "Cancelado: no se cambió nada.";
  await pool.query("INSERT IGNORE INTO administradores (usuario_id) VALUES (?)", [usuario.id]);
  return `Listo: ${usuario.nombre} ya es administrador.`;
}

async function preguntar({ nombre, email }) {
  const consola = readline.createInterface({ input: process.stdin, output: process.stdout });
  const respuesta = await consola.question(`¿Hacer administrador a ${nombre} (${email})? Escribe si: `);
  consola.close();
  return /^s[ií]$/i.test(respuesta.trim());
}

async function main() {
  const correo = process.argv[2];
  if (!correo) return console.log("Uso: npm run hacer-admin -- correo");
  const pool = require("../src/config/db");
  try {
    console.log(await hacerAdmin(pool, correo, preguntar));
  } finally {
    await pool.end();
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error(
      error.code === "ER_NO_SUCH_TABLE" ? "Primero ejecuta: npm run migrar" : `No se pudo: ${error.message}`
    );
    process.exitCode = 1;
  });
}

module.exports = { hacerAdmin };
