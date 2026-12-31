// Plan completo, tal como lo puede ver quien lo pide. Lo usan la página del plan y las descargas.
const pool = require("../config/db");
const { condicionAcceso, filtrarSesiones, JOIN_SESION, ES_MODELO } = require("./accesoService");
const { errorHttp, agregarEjerciciosASesiones } = require("./sesionEjerciciosService");
const { situacionSesion, unirCopiasLigeras } = require("../../../shared/cargaSemanal");
const { describirPerfil } = require("./modeloService");
const { tipoDePlan } = require("../../../shared/tiposPlan");

const FASES = {
  preparacion_general: "Preparación general",
  preparacion_especial: "Preparación especial",
  competitivo: "Competencia",
  descarga: "Descarga y afinación",
  acumulacion: "Acumulación",
  transformacion: "Transformación",
  realizacion: "Realización",
};

const TIPOS_SESION = {
  1: "Técnica en el dojang",
  2: "Gimnasio",
  3: "Táctica y potencia en el dojang",
  4: "Mixta",
};
// Las observaciones terminan en "Día 2: Gimnasio". Si no lo dicen, sirve el lugar.
const tipoDeSesion = (s) => TIPOS_SESION[/Día (\d): /.exec(s.observaciones ?? "")?.[1]] ?? s.lugar_terreno;

async function leerPlan(usuario, macroId) {
  const acceso = condicionAcceso(usuario, "mc.fecha_fin");
  const [[fila]] = await pool.query(
    `SELECT mc.*, dep.nombre AS deportista_nombre, pe.explicacion AS explicacion_test,
            pm.perfil AS modelo, inf.institucion AS informe_institucion, inf.observaciones AS informe_observaciones
     FROM macrociclos mc LEFT JOIN usuarios dep ON dep.id = mc.practicante_id
     LEFT JOIN plan_evaluacion pe ON pe.macrociclo_id = mc.id
     LEFT JOIN planes_modelo pm ON pm.macrociclo_id = mc.id
     LEFT JOIN informes_plan inf ON inf.macrociclo_id = mc.id
     WHERE mc.id = ? AND ${acceso.sql}`,
    [macroId, ...acceso.params]
  );
  if (!fila) throw errorHttp(404, "Ese plan no existe o ya no puedes verlo");
  const { modelo, informe_institucion: institucion, informe_observaciones: observaciones, ...macrociclo } = fila;
  const esModelo = modelo !== null;
  const esPropio = macrociclo.practicante_id === usuario.id;
  // El formato de informe es para los modelos y para el plan propio de un entrenador.
  const puedeInforme = esModelo || (esPropio && usuario.rol === "entrenador");

  const [mesociclos] = await pool.query("SELECT * FROM mesociclos WHERE macrociclo_id = ? ORDER BY numero_meso", [macroId]);
  const [microciclos] = await pool.query(
    `SELECT mi.* FROM microciclos mi JOIN mesociclos me ON me.id = mi.mesociclo_id
     WHERE me.macrociclo_id = ? ORDER BY mi.numero_semana`,
    [macroId]
  );
  const visible = condicionAcceso(usuario);
  const [filas] = await pool.query(
    `SELECT s.*, dep.id AS deportista_id, mc.creador_id, ${ES_MODELO} AS es_modelo, modificador.nombre AS modificada_por_nombre,
            rutina.id AS rutina_reemplazo_id
     FROM sesiones s ${JOIN_SESION}
     LEFT JOIN usuarios modificador ON modificador.id = s.modificada_por
     LEFT JOIN rutinas_independientes rutina ON rutina.sesion_reemplazada_id = s.id
     WHERE mc.id = ? AND ${visible.sql} ORDER BY s.fecha_sesion, s.id`,
    [macroId, ...visible.params]
  );
  const sesiones = await agregarEjerciciosASesiones(pool, await filtrarSesiones(pool, filas, usuario));
  return {
    macrociclo: {
      ...macrociclo,
      tipo: tipoDePlan(macrociclo),
      es_propio: esPropio,
      es_modelo: esModelo,
      perfil_modelo: esModelo ? describirPerfil(JSON.parse(modelo)) : null,
      puede_informe: puedeInforme,
      informe: puedeInforme ? { institucion, observaciones } : null,
    },
    mesociclos: mesociclos.map((m) => ({ ...m, fase: FASES[m.periodo] ?? m.nombre })),
    microciclos,
    sesiones: sesiones.map((s) => ({ ...s, situacion: situacionSesion(s), tipo_sesion: tipoDeSesion(s) })),
  };
}

/** Sesiones que cuentan una sola vez: si hay copia ligera, queda la que tenga reporte. */
const sesionesUnicas = (plan) => unirCopiasLigeras(plan.sesiones);

module.exports = { leerPlan, sesionesUnicas, tipoDeSesion };
