const express = require("express");
const c = require("../controllers/clubController");
const { exigirRol } = require("../middleware/autenticacion");

const TAMANO_LOGO = 300 * 1024;

const router = express.Router();
const soloEntrenador = exigirRol("entrenador");

router.get("/", c.verClub);
router.post("/unirse", c.unirse);
router.post("/salir", c.salir);

router.post("/", soloEntrenador, c.crear);
router.delete("/solicitud", soloEntrenador, c.cancelarSolicitudClub);
router.post("/codigo", soloEntrenador, c.renovarCodigo);
router.post("/solicitudes/:id/aprobar", soloEntrenador, c.aprobarSolicitud);
router.delete("/solicitudes/:id", soloEntrenador, c.rechazarSolicitud);
router.delete("/autorizaciones/:id", soloEntrenador, c.retirarAutorizacion);
router.delete("/miembros/:id", soloEntrenador, c.retirarMiembro);

router.put("/ficha", soloEntrenador, c.guardarFicha);
router.get("/logo", soloEntrenador, c.logoPropio);
router.put("/logo", soloEntrenador, express.raw({ type: "image/*", limit: TAMANO_LOGO }), c.guardarLogo);
router.delete("/logo", soloEntrenador, c.borrarLogo);

// Sin cuenta: solo los clubes que decidieron publicar su ficha.
const publicas = express.Router();
publicas.get("/", c.buscarPublicos);
publicas.get("/:id", c.verPublico);
publicas.get("/:id/logo", c.logoPublico);

module.exports = { privadas: router, publicas };
