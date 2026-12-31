const { Router } = require("express");
const c = require("../controllers/rutinasController");
const { exigirRol, exigirEntrenadorHabilitado } = require("../middleware/autenticacion");

const router = Router();

router.get("/", c.listar);
// Cada quien registra y cambia solo las suyas.
router.post("/", c.crear);
router.put("/:id", c.editar);
router.delete("/:id", c.borrar);
router.post("/:id/revision", exigirRol("entrenador"), exigirEntrenadorHabilitado, c.revisar);

module.exports = router;
