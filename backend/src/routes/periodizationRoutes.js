const express = require("express");
const pool = require("../config/db");
const {
  generatePeriodizationPlan,
  normalizarDiasEntrenamiento,
} = require("../../../shared/periodizationEngine");
const { CONFIG_ENTRENAMIENTO } = require("../../../shared/configEntrenamiento");
const { hoyIso } = require("../../../shared/perfilDeportista");
const {
  obtenerIdsPorCodigo,
  insertarEjerciciosSesion,
} = require("../services/sesionEjerciciosService");
const {
  condicionAcceso,
  exigirDeportista,
} = require("../services/accesoService");
const { exigirPuedeGenerar } = require("../services/estadoDeportistaService");
const { ultimoTest } = require("../services/testService");
const { estimarDuracion } = require("../../../shared/duracionSesion");
const { TIPOS_PLAN, proponerPlan, tipoDePlan } = require("../../../shared/tiposPlan");
const { ajusteDelTest, explicarAjuste } = require("../../../shared/testInicial");
const { errorHttp } = require("../services/sesionEjerciciosService");
const { idRuta, entero, fecha, opcion, texto } = require("../services/validacion");
const { leerPlan } = require("../services/planService");
const { FORMATOS, prepararDescarga, nombreArchivo } = require("../services/descargaPlanService");
const { motivoNoModificable } = require("../controllers/sesionesController");
const { exigirHabilitado } = require("../services/entrenadorService");
const modelos = require("../services/modeloService");
const { guardarInforme, exigirPuedeInforme } = require("../services/informePlanService");

const router = express.Router();

const MS_POR_SEMANA = 7 * 86400000;
const SEMANAS_MAXIMAS = TIPOS_PLAN.macrociclo.semanas.maximo + 1; // la primera y la última pueden ir incompletas

const { duracion: DURACION, retorno: RETORNO } = CONFIG_ENTRENAMIENTO;

function avisosDuracion(perfil, elegida) {
  const avisos = [];
  const pausa = perfil.pausa_entrenamiento;
  if (DURACION.corta.pausas.includes(pausa)) {
    avisos.push(
      `Las primeras ${RETORNO.semanas[pausa].suaves} semanas duran unos ${DURACION.corta.minutos} a ${DURACION.corta.minutos + 5} minutos: ` +
        "después de más de un año sin entrenar, el cuerpo necesita volver poco a poco."
    );
  }
  if (elegida > DURACION.maximaSuave) {
    const siempre = perfil.conRestriccion || perfil.edad < CONFIG_ENTRENAMIENTO.mayoriaEdad;
    avisos.push(
      siempre
        ? `Las sesiones van de unos ${DURACION.maximaSuave} minutos, no de ${elegida}: con una molestia o antes de los 18 años no conviene alargarlas.`
        : `Las semanas de descarga o de vuelta van de unos ${DURACION.maximaSuave} minutos para que te recuperes.`
    );
  }
  return avisos;
}

function avisosDelPlan(perfil, torneo, inicio) {
  const avisos = [];
  if (perfil.sinClub && perfil.edad < CONFIG_ENTRENAMIENTO.mayoriaEdad) {
    avisos.push("Eres menor de edad: entrena con un adulto responsable presente.");
  }
  if (perfil.conRestriccion) {
    avisos.push("El plan va con la carga mínima y sin alto impacto por la molestia o restricción registrada.");
  }
  if (CONFIG_ENTRENAMIENTO.retorno.semanas[perfil.pausa_entrenamiento]) {
    avisos.push("Por el tiempo sin entrenar, las primeras semanas son suaves y la carga sube poco a poco.");
  }
  if (torneo) {
    const semanas = Math.floor((Date.parse(torneo) - Date.parse(inicio)) / MS_POR_SEMANA);
    if (semanas < CONFIG_ENTRENAMIENTO.semanasMinimasTorneo) {
      avisos.push("Falta poco para el torneo: el plan no comprime la carga, así que la preparación será parcial.");
    }
  }
  return avisos;
}

// Otros planes de la persona que coinciden con estas fechas. Se avisa; no se borra ni se impide nada.
async function planesQueCoinciden(db, deportistaId, { fecha_inicio, fecha_fin }) {
  const [filas] = await db.query(
    `SELECT titulo, fecha_inicio, fecha_fin FROM macrociclos
     WHERE practicante_id = ? AND fecha_inicio <= ? AND fecha_fin >= ? ORDER BY fecha_inicio LIMIT 5`,
    [deportistaId, fecha_fin, fecha_inicio]
  );
  return filas;
}

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const diaYMes = (dia) => `${Number(dia.slice(8))} ${MESES[Number(dia.slice(5, 7)) - 1]}`;
const avisoCoincidencia = ({ titulo, fecha_inicio, fecha_fin }) =>
  `Coincide con otro plan: "${titulo}", del ${diaYMes(fecha_inicio)} al ${diaYMes(fecha_fin)}. Tendrás sesiones de los dos.`;

/**
 * Valida y calcula el plan, sin guardarlo. Con `tipo` (macrociclo, mesociclo o microciclo) se
 * proponen las fechas, la duración y el modelo; sin él, llegan todos en el cuerpo.
 * Usar dentro de una transacción.
 */
async function prepararPlan(connection, usuario, body) {
  const {
    practicante_id = null,
    modelo_periodizacion = "atr",
    granularidad_generacion = "mes",
    dias_entrenamiento = ["lunes", "miercoles", "viernes"],
  } = body;
  const titulo = texto(body.titulo, "Título", 160);
  const objetivo_principal = texto(body.objetivo_principal, "Objetivo", 160) ?? "Desarrollo integral de Taekwondo";
  const fecha_inicio = fecha(body.fecha_inicio, "Fecha de inicio") ?? undefined;
  const fecha_fin = fecha(body.fecha_fin, "Fecha final") ?? undefined;
  // Un plan de muchos años ocuparía el servidor y dejaría a los demás esperando.
  if (!body.tipo && fecha_fin && Date.parse(fecha_fin) - Date.parse(fecha_inicio ?? hoyIso()) > SEMANAS_MAXIMAS * MS_POR_SEMANA) {
    throw errorHttp(400, `Un plan puede durar máximo ${TIPOS_PLAN.macrociclo.semanas.maximo} semanas. Elige una fecha final más cercana.`);
  }

  // El deportista solo genera para sí mismo. El entrenador, para sí mismo (con su propio id) o un
  // modelo, aunque su cuenta no esté aprobada; y aprobado, para quien le dio permiso.
  const esEntrenador = usuario.rol === "entrenador";
  const conModelo = Boolean(body.modelo);
  if (conModelo && !esEntrenador) throw errorHttp(403, "Los planes modelo son para cuentas de entrenador.");
  let deportistaId = null;
  if (!esEntrenador) deportistaId = usuario.id;
  else if (practicante_id && !conModelo) deportistaId = idRuta(practicante_id);
  const esPropio = deportistaId === usuario.id;
  if (!esPropio && !conModelo) exigirHabilitado(usuario);

  let perfil = null;
  if (deportistaId) {
    if (!esPropio) {
      await exigirDeportista(connection, deportistaId, usuario, { bloquear: true, ajustar: true });
    }
    perfil = await exigirPuedeGenerar(connection, deportistaId, usuario);
  }
  const dias = normalizarDiasEntrenamiento(dias_entrenamiento);
  const duracionMin = entero(body.duracion_min, "Duración", 1, 600) ?? DURACION.normal;
  if (!DURACION.opciones.includes(duracionMin)) {
    throw errorHttp(400, `Elige una duración de ${DURACION.opciones.join(", ")} minutos.`);
  }
  const modelo = conModelo
    ? modelos.leerPerfil(body.modelo, { deporte: usuario.deporte, fechaInicio: fecha(fecha_inicio, "Fecha de inicio"), dias: dias.length, duracion: duracionMin })
    : null;
  if (modelo) perfil = modelo.calculo;
  const modalidad = modelo?.calculo.modalidad ?? body.modalidad ?? (body.tipo ? perfil?.modalidad : null) ?? "mixto";
  if (perfil?.dias_disponibles) {
    if (esPropio && body.datos_confirmados !== true) {
      throw errorHttp(400, "Confirma que tus datos siguen vigentes, sobre todo la pausa y la lesión.");
    }
    if (dias.length > perfil.dias_disponibles) {
      throw errorHttp(400, `Elige máximo ${perfil.dias_disponibles} días: son los que ${esPropio ? "tienes" : "tiene"} disponibles.`);
    }
  }

  let fechas = { fecha_inicio, fecha_fin, modelo_periodizacion, granularidad_generacion };
  let torneo = perfil?.proximo_torneo >= hoyIso() ? perfil.proximo_torneo : null;
  if (body.tipo) {
    if (!Array.isArray(dias_entrenamiento) || dias_entrenamiento.length === 0) {
      throw errorHttp(400, "Elige al menos un día de entrenamiento.");
    }
    if (fecha_inicio < hoyIso()) throw errorHttp(400, "La fecha de inicio ya pasó. Elige hoy u otro día.");
    const fechaTorneo = fecha(body.fecha_torneo, "Fecha del torneo");
    fechas = proponerPlan({
      tipo: body.tipo,
      fecha_inicio,
      fecha_torneo: fechaTorneo,
      semanas: entero(body.semanas, "Semanas", 1, TIPOS_PLAN.macrociclo.semanas.maximo),
    });
    torneo = fechaTorneo ?? torneo;
  }

  const test = deportistaId ? await ultimoTest(connection, deportistaId) : modelo?.test ?? null;
  const ajuste = perfil ? ajusteDelTest(test, { modalidad, fecha: hoyIso() }) : null;
  const plan = generatePeriodizationPlan({
    titulo: titulo || (body.tipo && `${modelo ? "Modelo de " + TIPOS_PLAN[body.tipo].nombre.toLowerCase() : TIPOS_PLAN[body.tipo].nombre} desde el ${diaYMes(fecha_inicio)}`),
    ...fechas,
    modalidad,
    objetivo_principal,
    dias_entrenamiento,
    practicante_id: deportistaId,
    nivel: perfil?.nivel,
    grado: perfil?.grado,
    fecha_nacimiento: perfil?.fecha_nacimiento,
    con_restriccion: perfil?.conRestriccion,
    sin_club: perfil?.sinClub,
    pausa: perfil?.pausa_entrenamiento,
    fecha_torneo: torneo,
    deporte: perfil?.deporte,
    ajuste_test: ajuste,
    duracion_min: duracionMin,
  });
  if (body.tipo && !plan.mesociclos.some((me) => me.microciclos.some((mi) => mi.sesiones.length > 0))) {
    throw errorHttp(400, "En esas fechas no queda ninguno de tus días. Empieza el próximo lunes o elige otros días.");
  }

  const coinciden = deportistaId ? await planesQueCoinciden(connection, deportistaId, plan.macrociclo) : [];
  const suave = Boolean(
    perfil?.conRestriccion || CONFIG_ENTRENAMIENTO.retorno.semanas[perfil?.pausa_entrenamiento]
  );
  return {
    plan,
    deportistaId,
    modelo: modelo?.guardar ?? null,
    testId: deportistaId && ajuste.hayTest ? test.id : null,
    torneoNuevo: body.tipo && esPropio && body.fecha_torneo ? torneo : null,
    explicacion: ajuste && (modelo ? modelos.explicarModelo(ajuste) : explicarAjuste(ajuste, { suave })),
    avisos: [
      ...(perfil ? avisosDelPlan(perfil, torneo, plan.macrociclo.fecha_inicio) : []),
      ...(perfil ? avisosDuracion(perfil, duracionMin) : []),
      ...coinciden.map(avisoCoincidencia),
    ],
  };
}

// POST /api/macrociclos/vista-previa: lo mismo que generar, sin guardar nada.
router.post("/macrociclos/vista-previa", async (req, res, next) => {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const { plan, avisos, explicacion } = await prepararPlan(connection, req.usuario, req.body);
    const { macrociclo, mesociclos } = plan;
    const semanas = mesociclos.flatMap((me) => me.microciclos);
    res.json({
      tipo: tipoDePlan(macrociclo),
      titulo: macrociclo.titulo,
      fecha_inicio: macrociclo.fecha_inicio,
      fecha_fin: macrociclo.fecha_fin,
      sesiones: semanas.reduce((total, mi) => total + mi.sesiones.length, 0),
      etapas: mesociclos.map((me) => ({ nombre: me.nombre, semanas: me.microciclos.length })),
      primera_semana: (semanas.find((mi) => mi.sesiones.length > 0)?.sesiones ?? []).map((s) => ({
        fecha_sesion: s.fecha_sesion,
        duracion_estimada: estimarDuracion(s.ejercicios).minutos,
        ejercicios: s.ejercicios.map(({ nombre, series, repeticiones_o_tiempo }) => ({ nombre, series, repeticiones_o_tiempo })),
      })),
      explicacion,
      avisos,
    });
  } catch (error) {
    next(error);
  } finally {
    await connection.rollback();
    connection.release();
  }
});

// POST /api/macrociclos/generar
router.post("/macrociclos/generar", async (req, res, next) => {
  const connection = await pool.getConnection();
  try {
    const { usuario } = req;
    await connection.beginTransaction();
    const { plan, deportistaId, modelo, testId, torneoNuevo, explicacion, avisos } = await prepararPlan(
      connection,
      usuario,
      req.body
    );

    const idsPorCodigo = await obtenerIdsPorCodigo(
      connection,
      plan.mesociclos.flatMap((me) =>
        me.microciclos.flatMap((mi) =>
          mi.sesiones.flatMap((s) => s.ejercicios.map((ej) => ej.codigo))
        )
      )
    );
    const filasEjercicios = [];

    const [macroResult] = await connection.query(
      `INSERT INTO macrociclos (
        creador_id,
        practicante_id,
        titulo,
        modelo_periodizacion,
        granularidad_generacion,
        modalidad,
        fecha_inicio,
        fecha_fin,
        objetivo_principal
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        usuario.id,
        deportistaId,
        plan.macrociclo.titulo,
        plan.macrociclo.modelo_periodizacion,
        plan.macrociclo.granularidad_generacion,
        plan.macrociclo.modalidad,
        plan.macrociclo.fecha_inicio,
        plan.macrociclo.fecha_fin,
        plan.macrociclo.objetivo_principal,
      ]
    );

    const macrocicloId = macroResult.insertId;
    if (modelo) {
      await connection.query("INSERT INTO planes_modelo (macrociclo_id, perfil) VALUES (?, ?)", [macrocicloId, JSON.stringify(modelo)]);
    }
    if (explicacion) {
      await connection.query("INSERT INTO plan_evaluacion (macrociclo_id, evaluacion_id, explicacion) VALUES (?, ?, ?)", [
        macrocicloId, testId, explicacion,
      ]);
    }
    if (torneoNuevo) {
      await connection.query("UPDATE usuarios SET proximo_torneo = ? WHERE id = ?", [torneoNuevo, deportistaId]);
    }
    let totalMesociclos = 0;
    let totalMicrociclos = 0;
    let totalSesiones = 0;

    for (const meso of plan.mesociclos) {
      const [mesoResult] = await connection.query(
        `INSERT INTO mesociclos (
          macrociclo_id,
          numero_meso,
          nombre,
          periodo,
          enfoque_fuerza,
          enfoque_resistencia,
          enfoque_velocidad,
          enfoque_tecnico,
          semanas_duracion,
          volumen_objetivo,
          intensidad_objetivo
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          macrocicloId,
          meso.numero_meso,
          meso.nombre,
          meso.periodo,
          meso.enfoque_fuerza,
          meso.enfoque_resistencia,
          meso.enfoque_velocidad,
          meso.enfoque_tecnico,
          meso.semanas_duracion,
          meso.volumen_objetivo,
          meso.intensidad_objetivo,
        ]
      );

      const mesocicloId = mesoResult.insertId;
      totalMesociclos++;

      for (const micro of meso.microciclos) {
        const [microResult] = await connection.query(
          `INSERT INTO microciclos (
            mesociclo_id,
            numero_semana,
            fecha_lunes,
            tipo_microciclo,
            es_descarga,
            volumen_carga,
            intensidad_carga,
            observaciones
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            mesocicloId,
            micro.numero_semana,
            micro.fecha_lunes,
            micro.tipo_microciclo,
            micro.es_descarga ? 1 : 0,
            micro.volumen_carga,
            micro.intensidad_carga,
            micro.observaciones,
          ]
        );

        const microcicloId = microResult.insertId;
        totalMicrociclos++;

        for (const sesion of micro.sesiones) {
          const [sesionResult] = await connection.query(
            `INSERT INTO sesiones (
              microciclo_id,
              practicante_id,
              fecha_sesion,
              dia_semana,
              tipo_plan,
              estado,
              sesion_origen_id,
              lugar_terreno,
              rpe_reportado,
              motivo_ajuste,
              observaciones
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              microcicloId,
              sesion.practicante_id,
              sesion.fecha_sesion,
              sesion.dia_semana,
              sesion.tipo_plan,
              sesion.estado,
              sesion.sesion_origen_id,
              sesion.lugar_terreno,
              sesion.rpe_reportado,
              sesion.motivo_ajuste,
              sesion.observaciones,
            ]
          );
          for (const { codigo, ...ejercicio } of sesion.ejercicios) {
            filasEjercicios.push({
              ...ejercicio,
              sesion_id: sesionResult.insertId,
              ejercicio_id: idsPorCodigo.get(codigo),
            });
          }
          totalSesiones++;
        }
      }
    }

    await insertarEjerciciosSesion(connection, filasEjercicios);

    await connection.commit();

    res.status(201).json({
      mensaje: "Macrociclo generado correctamente",
      macrociclo_id: macrocicloId,
      tipo: tipoDePlan(plan.macrociclo),
      explicacion_test: explicacion,
      avisos,
      resumen: {
        modelo_periodizacion: plan.macrociclo.modelo_periodizacion,
        granularidad_generacion: plan.macrociclo.granularidad_generacion,
        fecha_inicio: plan.macrociclo.fecha_inicio,
        fecha_fin: plan.macrociclo.fecha_fin,
        mesociclos: totalMesociclos,
        microciclos: totalMicrociclos,
        sesiones: totalSesiones,
        ejercicios: filasEjercicios.length,
      },
    });
  } catch (error) {
    await connection.rollback();
    next(error);
  } finally {
    connection.release();
  }
});

// Una sesión y su copia ligera cuentan una sola vez.
const AVANCE_PLAN = `
  (SELECT COUNT(DISTINCT COALESCE(s.sesion_origen_id, s.id)) FROM sesiones s
     JOIN microciclos mi ON mi.id = s.microciclo_id JOIN mesociclos me ON me.id = mi.mesociclo_id
     WHERE me.macrociclo_id = mc.id) AS sesiones_total,
  (SELECT COUNT(DISTINCT COALESCE(s.sesion_origen_id, s.id)) FROM sesiones s
     JOIN microciclos mi ON mi.id = s.microciclo_id JOIN mesociclos me ON me.id = mi.mesociclo_id
     WHERE me.macrociclo_id = mc.id AND (s.estado = 'completada' OR s.rpe_reportado IS NOT NULL
       OR EXISTS (SELECT 1 FROM rutinas_independientes r WHERE r.sesion_reemplazada_id = s.id))) AS sesiones_hechas`;

// GET /api/macrociclos
router.get("/macrociclos", async (req, res, next) => {
  try {
    const acceso = condicionAcceso(req.usuario, "mc.fecha_fin");
    const [rows] = await pool.query(
      `SELECT mc.*, dep.nombre AS deportista_nombre, pe.explicacion AS explicacion_test,
              pm.perfil AS modelo, ${AVANCE_PLAN}
       FROM macrociclos mc LEFT JOIN usuarios dep ON dep.id = mc.practicante_id
       LEFT JOIN plan_evaluacion pe ON pe.macrociclo_id = mc.id
       LEFT JOIN planes_modelo pm ON pm.macrociclo_id = mc.id
       WHERE ${acceso.sql} ORDER BY mc.creado_en DESC, mc.id DESC`,
      acceso.params
    );
    const { usuario } = req;
    res.json({
      macrociclos: rows.map(({ modelo, sesiones_total, sesiones_hechas, ...plan }) => {
        const esPropio = plan.practicante_id === usuario.id;
        return {
          ...plan,
          tipo: tipoDePlan(plan),
          es_propio: esPropio,
          es_modelo: modelo !== null,
          perfil_modelo: modelo && modelos.describirPerfil(JSON.parse(modelo)),
          // El avance es de quien entrena: en los demás planes no se cuenta.
          sesiones_total: esPropio ? sesiones_total : null,
          sesiones_hechas: esPropio ? sesiones_hechas : null,
        };
      }),
      tipos: TIPOS_PLAN,
      duraciones: DURACION.opciones,
      opciones_modelo: usuario.rol === "entrenador" ? modelos.opcionesModelo(usuario.deporte) : null,
    });
  } catch (error) {
    next(error);
  }
});

const ruta = (trabajo) => async (req, res, next) => {
  try {
    res.json(await trabajo(req));
  } catch (error) {
    next(error);
  }
};

// Modelos: solo su autor los cambia, los copia o los borra.
router.put("/macrociclos/:id/titulo", ruta(async ({ params, usuario, body }) => {
  await modelos.cambiarNombre(idRuta(params.id), usuario, texto(body.titulo, "Nombre", modelos.LARGO_TITULO, { requerido: true }));
  return { mensaje: "Nombre guardado" };
}));
router.post("/macrociclos/:id/duplicar", ruta(async ({ params, usuario }) => ({
  mensaje: "Modelo duplicado", macrociclo_id: await modelos.duplicarModelo(idRuta(params.id), usuario),
})));
router.delete("/macrociclos/:id", ruta(async ({ params, usuario }) => {
  await modelos.borrarModelo(idRuta(params.id), usuario);
  return { mensaje: "Modelo borrado" };
}));

// Lo que el entrenador escribe para el informe de un modelo o de su propio plan.
router.put("/macrociclos/:id/informe", ruta(async ({ params, usuario, body }) => {
  const { macrociclo } = await leerPlan(usuario, idRuta(params.id));
  await guardarInforme(pool, macrociclo, body);
  return { mensaje: "Datos del informe guardados" };
}));

// GET /api/macrociclos/:id/detalle
router.get("/macrociclos/:id/detalle", async (req, res, next) => {
  try {
    const plan = await leerPlan(req.usuario, idRuta(req.params.id));
    const permisos = new Map(); // dentro de un plan solo cambia según quién modificó la sesión
    for (const s of plan.sesiones) {
      if (!permisos.has(s.modificada_por)) permisos.set(s.modificada_por, !(await motivoNoModificable(s, req.usuario)));
      s.puede_modificar =
        permisos.get(s.modificada_por) && ["sin_reporte", "no_asistida", "suspendida"].includes(s.situacion);
    }
    res.json(plan);
  } catch (error) {
    next(error);
  }
});

// Crear un archivo ocupa el servidor un momento: se atienden pocos a la vez.
const DESCARGAS_A_LA_VEZ = 2;
let descargasEnCurso = 0;

// GET /api/macrociclos/:id/descarga?formato=pdf|excel&semana=3 (sin semana: todo el plan)
// Con informe=1 sale el formato de informe, y con anexo=1 lleva además el plan semanal completo.
router.get("/macrociclos/:id/descarga", async (req, res, next) => {
  if (descargasEnCurso >= DESCARGAS_A_LA_VEZ) {
    return next(errorHttp(503, "Hay varias descargas en curso. Espera unos segundos e inténtalo de nuevo."));
  }
  descargasEnCurso++;
  try {
    const { crear, extension, mime } = FORMATOS[opcion(req.query.formato, "Formato", Object.keys(FORMATOS))];
    const semana = entero(req.query.semana, "Semana", 1, 520);
    const plan = await leerPlan(req.usuario, idRuta(req.params.id));
    const conInforme = req.query.informe === "1";
    if (conInforme) exigirPuedeInforme(plan.macrociclo);
    const datos = prepararDescarga(plan, conInforme ? null : semana, conInforme && { anexo: req.query.anexo === "1", autor: req.usuario });
    const archivo = await crear(datos);
    res.set({
      "Content-Type": mime,
      "Content-Disposition": `attachment; filename="${nombreArchivo(datos, extension)}"`,
      "Access-Control-Expose-Headers": "Content-Disposition",
      "Cache-Control": "no-store",
    });
    res.send(archivo);
  } catch (error) {
    next(error);
  } finally {
    descargasEnCurso--;
  }
});

module.exports = router;