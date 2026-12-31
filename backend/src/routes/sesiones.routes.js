const { Router } = require("express");
const pool = require("../config/db");
const { exigirHabilitadoSalvo } = require("../middleware/autenticacion");
const { exigirSesionAccesible } = require("../services/accesoService");
const { idRuta } = require("../services/validacion");
const {
  listarSesiones,
  obtenerSesionPorId,
  listarEjerciciosSesion,
  ajustarFatigaSesion,
  solicitarAlternativaLigera,
  reportarInasistencia,
  editarSesion,
  suspenderSesion,
  verCambios,
} = require("../controllers/sesionesController");

const router = Router();

// Sin la cuenta de entrenador aprobada, solo se cambian las sesiones propias y las de sus modelos.
router.use("/:sesionId", exigirHabilitadoSalvo(async (req) => {
  const { deportista_id, es_modelo } = await exigirSesionAccesible(pool, idRuta(req.params.sesionId), req.usuario);
  return deportista_id === req.usuario.id || Boolean(es_modelo);
}));

router.get("/", listarSesiones);
router.get("/:sesionId", obtenerSesionPorId);
router.put("/:sesionId", editarSesion);
router.get("/:sesionId/ejercicios", listarEjerciciosSesion);
router.get("/:sesionId/cambios", verCambios);
router.post("/:sesionId/suspension", suspenderSesion);
router.post("/:sesionId/no-asistida", reportarInasistencia);
router.post("/:sesionId/ajustar-fatiga", ajustarFatigaSesion);
router.post("/:sesionId/alternativa-ligera", solicitarAlternativaLigera);

module.exports = router;
