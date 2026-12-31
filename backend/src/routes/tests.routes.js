const express = require("express");
const pool = require("../config/db");
const s = require("../services/testService");
const { errorHttp } = require("../services/sesionEjerciciosService");
const { enTransaccion } = require("../services/transaccion");
const { idRuta } = require("../services/validacion");
const { CONFIG_ENTRENAMIENTO } = require("../../../shared/configEntrenamiento");
const { ZONAS, pruebasDe } = require("../../../shared/testInicial");
const { calcularEdad } = require("../../../shared/perfilDeportista");

const router = express.Router();

const ruta = (trabajo) => async (req, res, next) => {
  try {
    res.json(await trabajo(req));
  } catch (error) {
    next(error);
  }
};

router.get("/", ruta(async (req) => {
  const tests = await s.listarTests(pool, req.usuario.id);
  const { limites, referencias, semanasRepetir, calentamientoSegundos, descansoSegundos } = CONFIG_ENTRENAMIENTO.test;
  // Un menor de edad solo ve su propio progreso, sin valores con los cuales compararse.
  const esAdulto = calcularEdad(req.usuario.fecha_nacimiento) >= CONFIG_ENTRENAMIENTO.mayoriaEdad;
  return {
    pruebas: pruebasDe(req.usuario.deporte).map((p) => ({
      ...p,
      referencia: (esAdulto && referencias[p.codigo]?.referencia) ?? null,
    })),
    zonas: ZONAS,
    limites,
    calentamiento_segundos: calentamientoSegundos,
    descanso_segundos: descansoSegundos,
    semanas_repetir: semanasRepetir,
    sugerencia: s.sugerencia(tests),
    tests,
  };
}));

// Preguntas de seguridad: responde si puede hacerlo hoy y qué pruebas.
router.post("/previa", ruta((req) => enTransaccion((conn) => s.revisarAntes(conn, req.usuario.id, req.body))));

router.post("/", ruta(async (req) => {
  const { seguridad, resultados } = req.body;
  const revision = await enTransaccion((conn) => s.guardarTest(conn, req.usuario.id, { seguridad, resultados }));
  if (!revision.permitido) throw errorHttp(403, revision.mensajes[0]);
  return { mensaje: "Test guardado", id: revision.id };
}));

router.delete("/:id", ruta(async (req) => {
  const [{ affectedRows }] = await pool.query(
    "DELETE FROM evaluaciones_fisicas WHERE id = ? AND practicante_id = ?",
    [idRuta(req.params.id), req.usuario.id]
  );
  if (affectedRows === 0) throw errorHttp(404, "El test no existe");
  return { mensaje: "Test borrado" };
}));

module.exports = router;
