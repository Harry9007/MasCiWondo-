const pool = require("../config/db");
const servicio = require("../services/rutinasService");
const { condicionDeportista, accesosDelEntrenador, exigirAjuste } = require("../services/accesoService");
const { errorHttp } = require("../services/sesionEjerciciosService");
const { texto, entero, fecha, opcion, idRuta } = require("../services/validacion");
const { hoyIso } = require("../../../shared/perfilDeportista");

const MOTIVOS = ["fuera_dojang", "no_pude_asistir", "extra"];
const MAXIMO_EJERCICIOS = 30;

// Deportista: las suyas. Entrenador: las de los deportistas que tiene a la vista o, si las pide
// con su propio id, las suyas.
function condicionRutinas(usuario, deportistaId = null) {
  if (usuario.rol === "practicante" || deportistaId === usuario.id) return { sql: "r.practicante_id = ?", params: [usuario.id] };
  return condicionDeportista(usuario, "u", "r.fecha");
}

function leerRutina(body) {
  const dia = fecha(body.fecha, "Fecha", { requerido: true });
  if (dia > hoyIso()) throw errorHttp(400, "Fecha: no puede ser futura");
  if (!Array.isArray(body.ejercicios) || body.ejercicios.length === 0) {
    throw errorHttp(400, "Agrega al menos un ejercicio");
  }
  if (body.ejercicios.length > MAXIMO_EJERCICIOS) {
    throw errorHttp(400, `Máximo ${MAXIMO_EJERCICIOS} ejercicios por rutina`);
  }
  return {
    fecha: dia,
    motivo: opcion(body.motivo, "Motivo", MOTIVOS),
    sesion_reemplazada_id: entero(body.sesion_reemplazada_id, "Sesión que reemplaza", 1, 2147483647),
    duracion_min: entero(body.duracion_min, "Duración", 1, 600, { requerido: true }),
    rpe: entero(body.rpe, "Esfuerzo", 1, 10, { requerido: true }),
    notas: texto(body.notas, "Notas", 1000),
    ejercicios: body.ejercicios.map((e) => {
      const ejercicioId = entero(e?.ejercicio_id, "Ejercicio", 1, 2147483647);
      return {
        ejercicio_id: ejercicioId,
        nombre_libre: ejercicioId
          ? null
          : texto(e?.nombre_libre, "Nombre del ejercicio", 160, { requerido: true }),
        series: entero(e?.series, "Series", 1, 50),
        repeticiones_o_tiempo: texto(e?.repeticiones_o_tiempo, "Repeticiones o tiempo", 80),
      };
    }),
  };
}

async function listar(req, res, next) {
  try {
    const { query, usuario } = req;
    const deportistaId = entero(query.deportistaId, "Deportista", 1, 2147483647);
    const acceso = condicionRutinas(usuario, deportistaId);
    const filtros = [acceso.sql];
    const params = [...acceso.params];
    const agregar = (sql, valor) => {
      if (valor === null) return;
      filtros.push(sql);
      params.push(valor);
    };
    agregar("r.fecha >= ?", fecha(query.desde, "Desde"));
    agregar("r.fecha <= ?", fecha(query.hasta, "Hasta"));
    agregar("r.practicante_id = ?", deportistaId);
    if (query.pendientes === "1") filtros.push("r.revisada_en IS NULL");

    const [filas] = await pool.query(
      `${servicio.SELECT_RUTINA} WHERE ${filtros.join(" AND ")} ORDER BY r.fecha DESC, r.id DESC`,
      params
    );
    const accesos = await accesosDelEntrenador(pool, usuario, filas.map((r) => r.practicante_id));
    const rutinas = await servicio.agregarEjercicios(pool, filas);
    res.json({
      rutinas: rutinas.map((r) => ({ ...r, puede_revisar: Boolean(accesos.get(r.practicante_id)?.ajustar) })),
    });
  } catch (error) {
    next(error);
  }
}

async function crear(req, res, next) {
  try {
    const id = await servicio.crearRutina(req.usuario.id, leerRutina(req.body));
    res.status(201).json({ mensaje: "Rutina guardada", id });
  } catch (error) {
    next(error);
  }
}

async function editar(req, res, next) {
  try {
    await servicio.editarRutina(idRuta(req.params.id), req.usuario.id, leerRutina(req.body));
    res.json({ mensaje: "Rutina actualizada" });
  } catch (error) {
    next(error);
  }
}

async function borrar(req, res, next) {
  try {
    await servicio.borrarRutina(idRuta(req.params.id), req.usuario.id);
    res.json({ mensaje: "Rutina borrada" });
  } catch (error) {
    next(error);
  }
}

async function revisar(req, res, next) {
  try {
    const acceso = condicionRutinas(req.usuario);
    const [[rutina]] = await pool.query(
      `SELECT r.practicante_id FROM rutinas_independientes r JOIN usuarios u ON u.id = r.practicante_id
       WHERE r.id = ? AND ${acceso.sql}`,
      [idRuta(req.params.id), ...acceso.params]
    );
    if (!rutina) throw errorHttp(404, "La rutina no existe");
    await exigirAjuste(pool, rutina.practicante_id, req.usuario);
    const [resultado] = await pool.query(
      `UPDATE rutinas_independientes r JOIN usuarios u ON u.id = r.practicante_id
       SET r.revisada_en = CURRENT_TIMESTAMP, r.revisada_por = ?, r.comentario_entrenador = ?
       WHERE r.id = ? AND ${acceso.sql}`,
      [
        req.usuario.id,
        texto(req.body.comentario, "Comentario", 1000),
        idRuta(req.params.id),
        ...acceso.params,
      ]
    );
    if (resultado.affectedRows === 0) throw errorHttp(404, "La rutina no existe");
    res.json({ mensaje: "Rutina revisada" });
  } catch (error) {
    next(error);
  }
}

module.exports = { listar, crear, editar, borrar, revisar };
