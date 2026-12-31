const express = require("express");
const pool = require("../config/db");
const { CLUBES_ACTIVOS } = require("../config/funciones");
const servicio = require("../services/solicitudesClubService");
const revisiones = require("../services/revisionService");
const { errorHttp } = require("../services/sesionEjerciciosService");
const { texto, idRuta } = require("../services/validacion");
const { problemaDeEnvio } = require("../services/claveService");

const router = express.Router();

const ruta = (trabajo) => async (req, res, next) => {
  try {
    res.json(await trabajo(req));
  } catch (error) {
    next(error);
  }
};

router.use(async (req, res, next) => {
  try {
    if (await servicio.esAdministrador(pool, req.usuario.id)) return next();
    throw errorHttp(403, "Solo el administrador puede hacer esto");
  } catch (error) {
    next(error);
  }
});

// Si los correos de recuperación no están llegando, por qué. Sin nombres ni direcciones.
router.get("/correo", ruta(async () => ({ problema: await problemaDeEnvio(pool) })));

router.get("/revisiones", ruta(() => revisiones.listarRevisiones(pool)));

router.post("/revisiones/:id/aprobar", ruta(async (req) => {
  await revisiones.aprobarRevision(idRuta(req.params.id), req.usuario.id);
  return { mensaje: "Entrenador aprobado." };
}));

router.post("/revisiones/:id/rechazar", ruta(async (req) => {
  const motivo = texto(req.body.motivo, "Motivo", 500, { requerido: true });
  await revisiones.rechazarRevision(idRuta(req.params.id), req.usuario.id, motivo);
  return { mensaje: "Perfil rechazado. La persona verá el motivo." };
}));

// Solicitudes para crear un club: solo con los clubes activos.
router.use("/solicitudes", (req, res, next) => next(CLUBES_ACTIVOS ? undefined : "router"));

router.get("/solicitudes", ruta(() => servicio.listarSolicitudes(pool)));

router.post("/solicitudes/:id/aprobar", ruta(async (req) => {
  await servicio.aprobarSolicitud(idRuta(req.params.id), req.usuario.id);
  return { mensaje: "Club aprobado." };
}));

router.post("/solicitudes/:id/rechazar", ruta(async (req) => {
  const motivo = texto(req.body.motivo, "Motivo", 500, { requerido: true });
  await servicio.rechazarSolicitud(idRuta(req.params.id), req.usuario.id, motivo);
  return { mensaje: "Solicitud rechazada. La persona verá el motivo." };
}));

module.exports = router;
