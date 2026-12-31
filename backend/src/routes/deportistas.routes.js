const { Router } = require("express");
const c = require("../controllers/deportistasController");
const { exigirRol, exigirEntrenadorHabilitado } = require("../middleware/autenticacion");

const router = Router();

router.use(exigirRol("entrenador"), exigirEntrenadorHabilitado);
router.get("/", c.listar);
router.get("/:id", c.ficha);
router.post("/:id/estado", c.cambiarEstado);
router.post("/:id/suspender-pendientes", c.suspenderPendientes);

module.exports = router;
