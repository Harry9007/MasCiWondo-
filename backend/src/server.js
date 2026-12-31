require("dotenv").config();
const express = require("express");
const cors = require("cors");
const authRoutes = require("./routes/auth.routes");
const periodizationRoutes = require("./routes/periodizationRoutes");
const sesionesRoutes = require("./routes/sesiones.routes");
const clubRoutes = require("./routes/club.routes");
const deportistasRoutes = require("./routes/deportistas.routes");
const rutinasRoutes = require("./routes/rutinas.routes");
const { listarBiblioteca } = require("./controllers/sesionesController");
const { CLUBES_ACTIVOS } = require("./config/funciones");
const { exigirSesion } = require("./middleware/autenticacion");
const { exigirPrivacidad } = require("./services/privacidadService");

const app = express();

// Render pone un proxy delante: así req.ip es la dirección de quien llama.
app.set("trust proxy", 1);
app.use(cors());
app.use(express.json());

app.use("/api/auth", authRoutes);
if (CLUBES_ACTIVOS) app.use("/api/clubes", clubRoutes.publicas);

// De aquí en adelante todo exige haber iniciado sesión
app.use("/api", exigirSesion, exigirPrivacidad);
if (CLUBES_ACTIVOS) app.use("/api/club", clubRoutes.privadas);
app.use("/api/certificados", require("./routes/certificados.routes"));
app.use("/api/avisos", require("./routes/avisos.routes"));
app.use("/api/admin", require("./routes/admin.routes"));
app.use("/api/tests", require("./routes/tests.routes"));
app.use("/api/compartir", require("./routes/compartir.routes"));
app.use("/api", periodizationRoutes);
app.use("/api/sesiones", sesionesRoutes);
app.use("/api/deportistas", deportistasRoutes);
app.use("/api/rutinas", rutinasRoutes);
app.get("/api/ejercicios", listarBiblioteca);

// Ruta 404 en formato JSON para endpoints inexistentes
app.use((req, res) => {
  res.status(404).json({
    error: `Ruta no encontrada: ${req.method} ${req.originalUrl}`,
  });
});

// Manejador global de errores siempre en JSON
app.use((err, req, res, next) => {
  const status = err.status || err.statusCode || 500;
  // Sin el error completo: el de la base incluye los datos enviados, que pueden ser privados.
  if (status >= 500) {
    const origen = String(err.stack || "").split("\n").find((l) => l.includes("backend")) || "";
    console.error(`Error en ${req.method} ${req.path}:`, err.code || err.name, origen.trim());
  }
  if (err.type === "entity.too.large") {
    return res.status(413).json({ error: "El archivo es demasiado grande. El logo admite 300 KB y la foto del certificado, 1,5 MB." });
  }
  if (["ER_NO_SUCH_TABLE", "ER_BAD_FIELD_ERROR"].includes(err.code)) {
    return res.status(500).json({
      error: "La base de datos no está al día. Quien administra el programa debe ejecutar: npm run migrar",
    });
  }
  // Solo salen los textos escritos para las personas (errorHttp). Lo demás, de la base o de las
  // librerías, puede traer nombres de tablas o partes de lo enviado.
  if (err.type) return res.status(status).json({ error: "No se entendió lo que se envió. Vuelve a cargar la página e inténtalo de nuevo." });
  res.status(status).json({
    error: err.status ? err.message : "Algo falló en el servidor. Inténtalo de nuevo en un momento.",
  });
});

const PORT = process.env.PORT || 3000;
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Servidor corriendo en http://localhost:${PORT}`);
  });
}

module.exports = app;
