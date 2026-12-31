// Genera la semilla de la biblioteca a partir de shared/catalogoEjercicios.js.
// No se conecta a ninguna base de datos. Uso: npm run generar-sql
const fs = require("node:fs");
const path = require("node:path");
const { CATALOGO_EJERCICIOS } = require("../../shared/catalogoEjercicios");

const RAIZ = path.resolve(__dirname, "../../database");
const RUTA_SEMILLA = path.join(RAIZ, "seed_taekwondo.sql");

const texto = (valor) =>
  valor === null ? "NULL" : `'${String(valor).replace(/\\/g, "\\\\").replace(/'/g, "''")}'`;

function sqlEjercicios() {
  const altas = CATALOGO_EJERCICIOS.map((e) =>
    [
      `SET @existe := (SELECT COUNT(*) FROM ejercicios_catalogo WHERE codigo = ${texto(e.codigo)});`,
      `UPDATE ejercicios_catalogo SET codigo = ${texto(e.codigo)} WHERE @existe = 0 AND codigo IS NULL AND nombre = ${texto(e.nombre)} ORDER BY id LIMIT 1;`,
      "INSERT INTO ejercicios_catalogo (codigo, nombre, categoria, impacto, equipamiento, correccion_tecnica, transferencia, video_url)",
      `VALUES (${[e.codigo, e.nombre, e.categoria, e.impacto, e.equipamiento, e.correccionTecnica, e.transferencia, e.videoUrl].map(texto).join(", ")})`,
      "ON DUPLICATE KEY UPDATE correccion_tecnica = VALUES(correccion_tecnica), transferencia = VALUES(transferencia), video_url = VALUES(video_url);",
    ].join("\n")
  );
  const alternativas = CATALOGO_EJERCICIOS.filter((e) => e.alternativaCodigo).map(
    (e) =>
      `UPDATE ejercicios_catalogo e JOIN ejercicios_catalogo a ON a.codigo = ${texto(e.alternativaCodigo)} SET e.ejercicio_alternativo_id = a.id WHERE e.codigo = ${texto(e.codigo)} AND e.ejercicio_alternativo_id IS NULL;`
  );
  return [
    "-- Ejercicios: si ya existe una fila con el mismo nombre se reutiliza; nunca se borra ni se duplica.",
    altas.join("\n\n"),
    "",
    "-- Alternativas de menor impacto (respeta las que ya estén definidas).",
    alternativas.join("\n"),
  ].join("\n");
}

const AVISO = "-- Archivo generado desde shared/catalogoEjercicios.js (npm run generar-sql). No editar a mano.";

const generarSemilla = () =>
  `${AVISO}\n-- Datos de la biblioteca. Requiere schema.sql o las migraciones. Se puede repetir.\n\n${sqlEjercicios()}\n`;

if (require.main === module) {
  fs.writeFileSync(RUTA_SEMILLA, generarSemilla());
  console.log("Generado: database/seed_taekwondo.sql");
}

module.exports = { generarSemilla, RUTA_SEMILLA };
