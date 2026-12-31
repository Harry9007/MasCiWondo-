// Planes modelo: los crea un entrenador para un perfil supuesto, sin datos de nadie. Solo los ve su autor.
const { errorHttp } = require("./sesionEjerciciosService");
const { enTransaccion } = require("./transaccion");
const { entero, opcion } = require("./validacion");
const { CONFIG_ENTRENAMIENTO } = require("../../../shared/configEntrenamiento");
const { GRADOS, gradoValido, nombreGrado } = require("../../../shared/grados");
const { hoyIso } = require("../../../shared/perfilDeportista");
const { pruebasDe, explicarAjuste } = require("../../../shared/testInicial");

// Los rangos siguen los topes de carga: todas las edades de un rango tienen los mismos.
// `edad` es la que se usa para calcular.
const EDADES = {
  menos_14: { nombre: "Menos de 14 años", edad: 12 },
  "14_17": { nombre: "De 14 a 17 años", edad: 16 },
  "18_35": { nombre: "De 18 a 35 años", edad: 30 },
  "36_50": { nombre: "De 36 a 50 años", edad: 40 },
  mas_50: { nombre: "Más de 50 años", edad: 55 },
};
const NIVELES = { iniciacion: "Iniciación", intermedio: "Intermedio", competitivo: "Competitivo" };
const MODALIDADES = { kyorugi: "Kyorugi (combate)", poomsae: "Poomsae (formas)", mixto: "Kyorugi y poomsae" };
const SUPUESTO = "Supone una persona que entrena con regularidad y sin lesiones ni molestias.";

/** Lo que necesita la pantalla para pedir el perfil supuesto. */
const opcionesModelo = (deporte) => ({
  edades: Object.entries(EDADES).map(([codigo, { nombre, edad }]) => ({
    codigo,
    nombre,
    grados: GRADOS.filter((g) => gradoValido(g.codigo, edad)).map(({ codigo: valor, nombre: texto }) => ({ codigo: valor, nombre: texto })),
  })),
  pruebas: pruebasDe(deporte).flatMap((p) =>
    p.campos.map(({ campo, etiqueta, unidad }) => ({
      campo, unidad, nombre: p.campos.length > 1 ? `${p.nombre}, ${etiqueta.toLowerCase()}` : p.nombre, limites: CONFIG_ENTRENAMIENTO.test.limites[campo],
    }))
  ),
});

/** Resultados supuestos: los que no se escriben quedan sin dato. Null si no hay ninguno. */
function leerTest(datos, deporte) {
  const { limites } = CONFIG_ENTRENAMIENTO.test;
  const campos = pruebasDe(deporte).flatMap((p) => p.campos.map(({ campo, etiqueta }) => [campo, `${p.nombre}: ${etiqueta}`]));
  const test = Object.fromEntries(campos.map(([campo, nombre]) => [campo, entero(datos?.[campo], nombre, ...limites[campo])]));
  return Object.values(test).some((v) => v !== null) ? test : null;
}

/** Perfil supuesto que llega de la pantalla: `guardar` queda en la base y `calculo` va al motor. */
function leerPerfil(datos, { deporte, fechaInicio, dias, duracion }) {
  if (!datos || typeof datos !== "object") throw errorHttp(400, "Falta el perfil supuesto del modelo.");
  const { edad } = EDADES[opcion(datos.edad, "Rango de edad", Object.keys(EDADES))];
  if (!gradoValido(datos.grado, edad)) throw errorHttp(400, "Elige un cinturón que corresponda a ese rango de edad.");
  const { grado } = datos;
  const nivel = opcion(datos.nivel, "Nivel", Object.keys(NIVELES));
  const modalidad = opcion(datos.modalidad, "Modalidad", Object.keys(MODALIDADES));
  const test = leerTest(datos.test, deporte);
  return {
    guardar: { edad: datos.edad, grado, nivel, modalidad, dias, duracion_min: duracion, test },
    calculo: {
      deporte, grado, nivel, modalidad, edad,
      // La edad supuesta se cumple el día en que empieza el plan.
      fecha_nacimiento: `${Number((fechaInicio || hoyIso()).slice(0, 4)) - edad}-01-01`,
      pausa_entrenamiento: "activo",
      sinClub: false,
      conRestriccion: false,
      proximo_torneo: null,
    },
    test: test && { ...test, fecha_evaluacion: hoyIso(), deporte, anterior: false },
  };
}

const explicarModelo = (ajuste) =>
  ajuste.hayTest
    ? explicarAjuste(ajuste).replace("Según tu test", "Según los resultados de test supuestos").replaceAll("tu ", "su ")
    : "Sin resultados de test supuestos, el modelo usa el extremo bajo de las cargas.";

/** Pares [nombre, valor] del perfil guardado, para la pantalla y el informe. */
function describirPerfil(perfil) {
  const { edad } = EDADES[perfil.edad];
  const hechas = pruebasDe().flatMap((p) => p.campos.map((c) => ({ ...c, prueba: p }))).filter(({ campo }) => (perfil.test?.[campo] ?? null) !== null);
  return [
    ["Edad", EDADES[perfil.edad].nombre],
    ["Cinturón", nombreGrado(perfil.grado, edad)],
    ["Nivel", NIVELES[perfil.nivel]],
    ["Modalidad", MODALIDADES[perfil.modalidad]],
    ["Días por semana", String(perfil.dias)],
    ["Tiempo por entrenamiento", `${perfil.duracion_min} minutos`],
    ["Test supuesto", hechas.length === 0
      ? "Sin resultados: usa el extremo bajo de las cargas"
      : hechas.map(({ campo, etiqueta, unidad, prueba }) => `${prueba.nombre}${prueba.campos.length > 1 ? ` (${etiqueta.toLowerCase()})` : ""}: ${perfil.test[campo]} ${unidad}`).join("; ")],
  ];
}

const DEL_AUTOR = "SELECT mc.* FROM macrociclos mc JOIN planes_modelo pm ON pm.macrociclo_id = mc.id WHERE mc.id = ? AND mc.creador_id = ?";
async function exigirModelo(db, id, usuario) {
  const [[modelo]] = await db.query(`${DEL_AUTOR} FOR UPDATE`, [id, usuario.id]);
  if (!modelo) throw errorHttp(404, "Ese modelo no existe");
  return modelo;
}

const cambiarNombre = (id, usuario, titulo) =>
  enTransaccion(async (conn) => {
    await exigirModelo(conn, id, usuario);
    await conn.query("UPDATE macrociclos SET titulo = ? WHERE id = ?", [titulo, id]);
  });

const borrarModelo = (id, usuario) =>
  enTransaccion(async (conn) => {
    await exigirModelo(conn, id, usuario);
    await conn.query("DELETE FROM macrociclos WHERE id = ?", [id]); // lo demás se borra en cascada
  });

const LARGO_TITULO = 150;
const MESO = "numero_meso, nombre, periodo, enfoque_fuerza, enfoque_resistencia, enfoque_velocidad, enfoque_tecnico, semanas_duracion, volumen_objetivo, intensidad_objetivo";
const MICRO = "numero_semana, fecha_lunes, tipo_microciclo, es_descarga, volumen_carga, intensidad_carga, observaciones";
const SESION = "fecha_sesion, dia_semana, tipo_plan, lugar_terreno, nota_entrenador, observaciones, aligerada";
const EJERCICIO = "ejercicio_id, orden, series, repeticiones_o_tiempo, porcentaje_intensidad, pausa_seg, es_alternativa_ligera, notas_tecnicas";

/** Copia el modelo como está ahora, con los cambios que le hayan hecho. Devuelve el id nuevo. */
const duplicarModelo = (id, usuario) =>
  enTransaccion(async (conn) => {
    const { id: viejo, creado_en, titulo, ...datos } = await exigirModelo(conn, id, usuario);
    const copiar = async (tabla, columnas, padre, padreNuevo, idViejo) =>
      (await conn.query(`INSERT INTO ${tabla} (${padre}, ${columnas}) SELECT ?, ${columnas} FROM ${tabla} WHERE id = ?`, [padreNuevo, idViejo]))[0].insertId;
    const hijos = async (tabla, padre, idPadre) => (await conn.query(`SELECT id FROM ${tabla} WHERE ${padre} = ? ORDER BY id`, [idPadre]))[0];

    const sufijo = " (copia)";
    const [{ insertId: nuevo }] = await conn.query("INSERT INTO macrociclos SET ?", [
      { ...datos, titulo: titulo.slice(0, LARGO_TITULO - sufijo.length) + sufijo },
    ]);
    for (const [tabla, columnas] of [["planes_modelo", "perfil"], ["informes_plan", "institucion, observaciones"], ["plan_evaluacion", "explicacion"]]) {
      await conn.query(`INSERT INTO ${tabla} (macrociclo_id, ${columnas}) SELECT ?, ${columnas} FROM ${tabla} WHERE macrociclo_id = ?`, [nuevo, viejo]);
    }
    for (const meso of await hijos("mesociclos", "macrociclo_id", viejo)) {
      const mesoId = await copiar("mesociclos", MESO, "macrociclo_id", nuevo, meso.id);
      for (const micro of await hijos("microciclos", "mesociclo_id", meso.id)) {
        const microId = await copiar("microciclos", MICRO, "mesociclo_id", mesoId, micro.id);
        for (const sesion of await hijos("sesiones", "microciclo_id", micro.id)) {
          const sesionId = await copiar("sesiones", SESION, "microciclo_id", microId, sesion.id);
          await conn.query(`INSERT INTO sesion_ejercicios (sesion_id, ${EJERCICIO}) SELECT ?, ${EJERCICIO} FROM sesion_ejercicios WHERE sesion_id = ? ORDER BY orden, id`, [sesionId, sesion.id]);
        }
      }
    }
    return nuevo;
  });

module.exports = {
  EDADES, NIVELES, MODALIDADES, SUPUESTO, LARGO_TITULO, opcionesModelo, leerPerfil, explicarModelo, describirPerfil,
  cambiarNombre, borrarModelo, duplicarModelo,
};
