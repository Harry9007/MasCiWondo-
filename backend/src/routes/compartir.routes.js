const express = require("express");
const pool = require("../config/db");
const { exigirRol } = require("../middleware/autenticacion");
const s = require("../services/compartirService");
const { exigirSesionAccesible } = require("../services/accesoService");
const { errorHttp } = require("../services/sesionEjerciciosService");
const { exigirCorreoConfirmado } = require("../services/confirmarCorreoService");
const { texto, opcion, idRuta } = require("../services/validacion");

const router = express.Router();
const deportista = exigirRol("practicante");
const entrenador = exigirRol("entrenador");

const ruta = (trabajo) => async (req, res, next) => {
  try {
    res.json(await trabajo(req));
  } catch (error) {
    next(error);
  }
};

const leerPermiso = ({ permiso, historial = false } = {}) => {
  if (typeof historial !== "boolean") throw errorHttp(400, "Historial: valor inválido");
  return { permiso: opcion(permiso, "Permiso", ["ver", "ajustar"]), historial };
};

// --- El deportista: solo él genera el código y decide quién sigue viendo ---

router.get("/", deportista, ruta((req) => s.verCompartido(pool, req.usuario.id)));

router.post("/codigo", deportista, exigirCorreoConfirmado, ruta(async (req) => ({
  codigo: await s.crearCodigo(req.usuario.id, leerPermiso(req.body)),
})));

router.delete("/codigo", deportista, ruta(async (req) => {
  await s.anularCodigos(pool, req.usuario.id);
  return { mensaje: "Código anulado" };
}));

router.put("/entrenadores/:id", deportista, ruta(async (req) => {
  await s.cambiarPermiso(req.usuario.id, idRuta(req.params.id), leerPermiso(req.body));
  return { mensaje: "Permiso guardado" };
}));

router.delete("/entrenadores/:id", deportista, ruta(async (req) => {
  await s.dejarDeCompartir(req.usuario.id, idRuta(req.params.id));
  return { mensaje: "Ya no compartes con esa persona" };
}));

// --- El entrenador ---

router.post("/canjear", entrenador, exigirCorreoConfirmado, ruta(async (req) => {
  const codigo = texto(req.body.codigo, "Código", 60, { requerido: true });
  const { deportista: d, permiso } = await s.canjearCodigo(req.usuario, codigo);
  return { mensaje: `Ahora puedes ${permiso === "ajustar" ? "ver y ajustar" : "ver"} los entrenamientos de ${d.nombre}.`, deportista_id: d.id };
}));

router.post("/comentarios", entrenador, ruta(async (req) => {
  const { body, usuario } = req;
  const contenido = texto(body.texto, "Comentario", 1000, { requerido: true });
  let deportistaId = null;
  let sesionId = null;
  if (body.sesion_id) {
    sesionId = idRuta(body.sesion_id);
    deportistaId = (await exigirSesionAccesible(pool, sesionId, usuario)).deportista_id;
  } else {
    deportistaId = idRuta(body.deportista_id);
  }
  await s.comentar(usuario, deportistaId, { sesionId, texto: contenido });
  return { mensaje: "Comentario enviado" };
}));

module.exports = router;
