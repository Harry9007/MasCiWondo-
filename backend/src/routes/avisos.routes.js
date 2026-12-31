const express = require("express");
const pool = require("../config/db");
const avisos = require("../services/avisosService");
const { esAdministrador, contarPendientes } = require("../services/solicitudesClubService");
const { contarRevisiones } = require("../services/revisionService");
const { CLUBES_ACTIVOS } = require("../config/funciones");
const { idRuta } = require("../services/validacion");

const router = express.Router();

// `entrenadores_por_revisar` y `clubes_por_revisar` solo existen para el administrador.
router.get("/", async (req, res, next) => {
  try {
    const { usuario } = req;
    const respuesta = {
      personales: await avisos.avisosSinLeer(pool, usuario.id),
      entrenadores_por_aprobar: await avisos.porAprobarEnClub(pool, usuario),
    };
    if (await esAdministrador(pool, usuario.id)) {
      respuesta.entrenadores_por_revisar = await contarRevisiones(pool);
      if (CLUBES_ACTIVOS) respuesta.clubes_por_revisar = await contarPendientes(pool);
    }
    res.json(respuesta);
  } catch (error) {
    next(error);
  }
});

router.post("/leidos", async (req, res, next) => {
  try {
    await avisos.marcarLeidos(pool, req.usuario.id, idRuta(req.body.hasta));
    res.json({ mensaje: "Listo" });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
