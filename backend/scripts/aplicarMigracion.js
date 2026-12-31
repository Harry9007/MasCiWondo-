// Aplica database/migraciones/*.sql, en orden, y luego la biblioteca de ejercicios
// (database/seed_taekwondo.sql) a la base configurada en backend/.env.
// Todo se puede repetir: no borra ni duplica datos.
// Uso, desde backend/: npm run migrar
const fs = require("node:fs");
const path = require("node:path");

const CARPETA = path.resolve(__dirname, "../../database/migraciones");
const SEMILLA = path.resolve(__dirname, "../../database/seed_taekwondo.sql");

// Los SQL terminan cada sentencia con ";" al final de una línea.
function separarSentencias(sql) {
  return sql
    .replace(/\r\n/g, "\n")
    .split("\n")
    .filter((linea) => !linea.startsWith("--"))
    .join("\n")
    .split(/;\n/)
    .map((s) => s.trim())
    .filter(Boolean);
}

async function aplicarArchivo(conexion, ruta) {
  for (const sentencia of separarSentencias(fs.readFileSync(ruta, "utf8"))) {
    await conexion.query(sentencia);
  }
  console.log(`Aplicado: ${path.basename(ruta)}`);
}

async function aplicarMigraciones(conexion) {
  const archivos = fs.readdirSync(CARPETA).filter((f) => f.endsWith(".sql")).sort();
  for (const archivo of archivos) await aplicarArchivo(conexion, path.join(CARPETA, archivo));
  await aplicarArchivo(conexion, SEMILLA);
}

async function main() {
  const pool = require("../src/config/db");
  try {
    // Una sola conexión: los SQL usan variables de sesión.
    const conexion = await pool.getConnection();
    try {
      await aplicarMigraciones(conexion);
      const [[{ total }]] = await conexion.query(
        "SELECT COUNT(*) AS total FROM ejercicios_catalogo WHERE codigo IS NOT NULL"
      );
      console.log(`Listo: ${total} ejercicios con código en la biblioteca.`);
    } finally {
      conexion.release();
    }
  } finally {
    await pool.end();
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error("No se pudo aplicar la migración:", error.message);
    process.exitCode = 1;
  });
}

module.exports = { separarSentencias, aplicarArchivo, aplicarMigraciones, CARPETA };
