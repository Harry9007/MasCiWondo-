const { bloqueDe, estimarDuracion } = require("../../../shared/duracionSesion");

const COLUMNAS_INSERT = [
  "sesion_id",
  "ejercicio_id",
  "orden",
  "series",
  "repeticiones_o_tiempo",
  "porcentaje_intensidad",
  "pausa_seg",
  "es_alternativa_ligera",
  "notas_tecnicas",
];
const FILAS_POR_INSERT = 500;

function errorHttp(status, mensaje) {
  const error = new Error(mensaje);
  error.status = status;
  return error;
}

// Mapa codigo -> id de la base. Falla con un mensaje claro si falta la migración o algún ejercicio.
async function obtenerIdsPorCodigo(conn, codigos) {
  const unicos = [...new Set(codigos)];
  if (unicos.length === 0) return new Map();

  let filas;
  try {
    [filas] = await conn.query(
      "SELECT id, codigo FROM ejercicios_catalogo WHERE codigo IN (?)",
      [unicos]
    );
  } catch (error) {
    if (error.code === "ER_BAD_FIELD_ERROR") {
      throw errorHttp(
        500,
        "La biblioteca de ejercicios no está instalada: ejecuta npm run migrar en la carpeta backend"
      );
    }
    throw error;
  }

  const ids = new Map(filas.map((f) => [f.codigo, f.id]));
  const faltantes = unicos.filter((c) => !ids.has(c));
  if (faltantes.length > 0) {
    throw errorHttp(
      500,
      `Faltan ejercicios en la biblioteca (${faltantes.join(", ")}). Ejecuta npm run migrar en la carpeta backend`
    );
  }
  return ids;
}

// `filas`: objetos con las claves de COLUMNAS_INSERT.
async function insertarEjerciciosSesion(conn, filas) {
  for (let i = 0; i < filas.length; i += FILAS_POR_INSERT) {
    const valores = filas
      .slice(i, i + FILAS_POR_INSERT)
      .map((fila) => COLUMNAS_INSERT.map((c) => fila[c] ?? null));
    await conn.query(
      `INSERT INTO sesion_ejercicios (${COLUMNAS_INSERT.join(", ")}) VALUES ?`,
      [valores]
    );
  }
}

// Mapa sesion_id -> ejercicios guardados, en orden.
async function cargarEjerciciosPorSesion(db, sesionIds) {
  const porSesion = new Map();
  if (sesionIds.length === 0) return porSesion;

  const [filas] = await db.query(
    `SELECT se.id, se.sesion_id, se.ejercicio_id, se.orden, se.series,
            se.repeticiones_o_tiempo, se.porcentaje_intensidad, se.pausa_seg,
            se.es_alternativa_ligera, se.notas_tecnicas,
            c.codigo, c.nombre AS ejercicio_nombre, c.categoria, c.impacto, c.equipamiento,
            c.ejercicio_alternativo_id, c.correccion_tecnica, c.transferencia, c.video_url
     FROM sesion_ejercicios se
     JOIN ejercicios_catalogo c ON c.id = se.ejercicio_id
     WHERE se.sesion_id IN (?)
     ORDER BY se.sesion_id ASC, se.orden ASC, se.id ASC`,
    [sesionIds]
  );

  for (const fila of filas) {
    const lista = porSesion.get(fila.sesion_id) || [];
    lista.push({ ...fila, bloque: bloqueDe(fila.codigo), es_alternativa_ligera: Boolean(fila.es_alternativa_ligera) });
    porSesion.set(fila.sesion_id, lista);
  }
  return porSesion;
}

async function agregarEjerciciosASesiones(db, sesiones) {
  const porSesion = await cargarEjerciciosPorSesion(db, sesiones.map((s) => s.id));
  return sesiones.map((s) => {
    const ejercicios = porSesion.get(s.id) || [];
    return { ...s, ejercicios, duracion_estimada: ejercicios.length > 0 ? estimarDuracion(ejercicios).minutos : null };
  });
}

module.exports = {
  errorHttp,
  obtenerIdsPorCodigo,
  insertarEjerciciosSesion,
  cargarEjerciciosPorSesion,
  agregarEjerciciosASesiones,
};
