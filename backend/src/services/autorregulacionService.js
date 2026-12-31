const { EJERCICIOS_POR_CODIGO } = require("../../../shared/catalogoEjercicios");
const { estimarDuracion } = require("../../../shared/duracionSesion");
const { textoTrabajo } = require("../../../shared/plantillasSesion");
const { adjustSessionForFatigue } = require("../../../shared/periodizationEngine");
const { generarPlanAlternativoLigero } = require("../../../shared/planAlternativoLigero");
const {
  errorHttp,
  cargarEjerciciosPorSesion,
  insertarEjerciciosSesion,
} = require("./sesionEjerciciosService");
const { exigirPuedeGenerar } = require("./estadoDeportistaService");
const { exigirSinReemplazo } = require("./sesionesService");
const { enTransaccion } = require("./transaccion");

const LARGO_MOTIVO = 160;

// Bloquea la sesión para que dos reportes simultáneos no la recorten dos veces.
async function bloquearSesion(conn, sesionId, mensajeNoExiste) {
  const [filas] = await conn.query("SELECT * FROM sesiones WHERE id = ? FOR UPDATE", [sesionId]);
  if (filas.length === 0) throw errorHttp(404, mensajeNoExiste);
  return filas[0];
}

async function cargarSesionEstructurada(conn, sesion) {
  const guardados = (await cargarEjerciciosPorSesion(conn, [sesion.id])).get(sesion.id) || [];
  return {
    id: sesion.id,
    diaSemana: sesion.dia_semana,
    tipoPlan: sesion.tipo_plan,
    lugarTerreno: sesion.lugar_terreno,
    yaAligerada: Boolean(sesion.aligerada) || guardados.some((ej) => ej.es_alternativa_ligera),
    ejercicios: guardados.map((ej) => ({
      id: ej.id,
      codigo: ej.codigo,
      ejercicioId: ej.ejercicio_id,
      orden: ej.orden,
      series: ej.series,
      repeticionesOTiempo: ej.repeticiones_o_tiempo,
      porcentajeIntensidad: ej.porcentaje_intensidad,
      pausaSeg: ej.pausa_seg,
      notasTecnicas: ej.notas_tecnicas,
    })),
  };
}

async function cargarCatalogo(conn) {
  const [filas] = await conn.query(
    "SELECT id, codigo, nombre, categoria, impacto, ejercicio_alternativo_id FROM ejercicios_catalogo"
  );
  return filas.map((f) => {
    const biblioteca = EJERCICIOS_POR_CODIGO.get(f.codigo);
    return {
      id: f.id,
      nombre: f.nombre,
      categoria: f.categoria,
      impacto: f.impacto,
      alternativaId: f.ejercicio_alternativo_id,
      trabajo: biblioteca ? textoTrabajo(biblioteca.prescripcion.trabajo) : null,
    };
  });
}

const minutosDe = (ejercicios) =>
  estimarDuracion(
    ejercicios.map((e) => ({
      codigo: e.codigo, series: e.series, repeticiones_o_tiempo: e.repeticionesOTiempo, pausa_seg: e.pausaSeg,
    }))
  ).minutos;

const filaParaInsertar = (sesionId, ej, indice) => ({
  sesion_id: sesionId,
  ejercicio_id: ej.ejercicioId,
  orden: indice + 1,
  series: ej.series,
  repeticiones_o_tiempo: ej.repeticionesOTiempo,
  porcentaje_intensidad: ej.porcentajeIntensidad,
  pausa_seg: ej.pausaSeg,
  es_alternativa_ligera: 1,
  notas_tecnicas: ej.notasTecnicas,
});

/**
 * Registra el RPE. Si es alto, aligera los ejercicios guardados de la misma
 * sesión, una sola vez: los reportes siguientes solo actualizan el RPE.
 */
async function registrarFatiga(sesionId, { rpeReportado, motivoAjuste, duracionMin = null }) {
  return enTransaccion(async (conn) => {
    const sesion = await bloquearSesion(conn, sesionId, "La sesión no existe");
    if (sesion.suspendida) throw errorHttp(409, "La sesión está suspendida por el entrenador");
    await exigirSinReemplazo(conn, sesionId);
    const ajuste = adjustSessionForFatigue({
      rpe_reportado: rpeReportado,
      motivo_ajuste: motivoAjuste,
    });
    const estructurada = await cargarSesionEstructurada(conn, sesion);

    // Un RPE normal posterior no convierte en "base" una sesión ya aligerada.
    if (!ajuste.es_alternativa_ligera) ajuste.tipo_plan = sesion.tipo_plan;

    const aligerar =
      ajuste.es_alternativa_ligera &&
      !estructurada.yaAligerada &&
      estructurada.ejercicios.length > 0;

    await conn.query(
      `UPDATE sesiones
       SET rpe_reportado = ?, tipo_plan = ?, estado = ?, motivo_ajuste = ?,
           duracion_min = COALESCE(?, duracion_min), aligerada = ?,
           motivo_inasistencia = NULL, version = version + 1
       WHERE id = ?`,
      [
        ajuste.rpe_reportado,
        ajuste.tipo_plan,
        ajuste.estado,
        String(ajuste.motivo_ajuste).slice(0, LARGO_MOTIVO),
        duracionMin,
        aligerar || estructurada.yaAligerada ? 1 : 0,
        sesionId,
      ]
    );

    let minutos = null;
    if (aligerar) {
      const plan = generarPlanAlternativoLigero(estructurada, {
        rpeReportado: ajuste.rpe_reportado,
        motivoAjuste: ajuste.motivo_ajuste,
        catalogo: await cargarCatalogo(conn),
        factorVolumen: ajuste.factor_volumen,
        factorPausa: ajuste.factor_pausa,
      });
      minutos = { antes: minutosDe(estructurada.ejercicios), despues: minutosDe(plan.ejercicios) };
      await conn.query("DELETE FROM sesion_ejercicios WHERE sesion_id = ?", [sesionId]);
      await insertarEjerciciosSesion(
        conn,
        plan.ejercicios.map((ej, i) => filaParaInsertar(sesionId, ej, i))
      );
    }

    return { ajuste, aligerada: aligerar, yaEstabaAligerada: estructurada.yaAligerada, minutos };
  });
}

/** Crea una sesión nueva y más ligera a partir de otra, que queda intacta. */
async function crearAlternativaLigeraEnBD(sesionOrigenId, opciones = {}) {
  return enTransaccion(async (conn) => {
    const original = await bloquearSesion(conn, sesionOrigenId, "La sesión original no existe");
    if (original.practicante_id) {
      await exigirPuedeGenerar(conn, original.practicante_id, opciones.usuario);
    }
    if (original.suspendida) throw errorHttp(409, "La sesión está suspendida por el entrenador");
    const estructurada = await cargarSesionEstructurada(conn, original);

    if (original.tipo_plan === "alternativa_ligera" || estructurada.yaAligerada) {
      throw errorHttp(409, "La sesión ya es una alternativa ligera");
    }
    const [previas] = await conn.query(
      "SELECT id FROM sesiones WHERE sesion_origen_id = ? AND tipo_plan = 'alternativa_ligera' LIMIT 1",
      [original.id]
    );
    if (previas.length > 0) {
      throw errorHttp(409, `Ya existe una alternativa ligera de esta sesión (#${previas[0].id})`);
    }

    const plan = generarPlanAlternativoLigero(estructurada, {
      nivelAjuste: opciones.nivelAjuste,
      motivoAjuste: opciones.motivoAjuste,
      rpeReportado: opciones.rpeReportado,
      catalogo: await cargarCatalogo(conn),
    });

    const [insertSesion] = await conn.query(
      `INSERT INTO sesiones (
        microciclo_id, practicante_id, fecha_sesion, dia_semana, tipo_plan,
        sesion_origen_id, lugar_terreno, rpe_reportado, motivo_ajuste, observaciones
      ) VALUES (?, ?, ?, ?, 'alternativa_ligera', ?, ?, ?, ?, ?)`,
      [
        original.microciclo_id,
        original.practicante_id,
        original.fecha_sesion,
        original.dia_semana,
        original.id,
        original.lugar_terreno,
        opciones.rpeReportado ?? null,
        String(plan.motivoAjuste).slice(0, LARGO_MOTIVO),
        `Generada desde sesión #${original.id} (${opciones.nivelAjuste || "ligero"})`,
      ]
    );
    const nuevaSesionId = insertSesion.insertId;

    await insertarEjerciciosSesion(
      conn,
      plan.ejercicios.map((ej, i) => filaParaInsertar(nuevaSesionId, ej, i))
    );

    return {
      sesionId: nuevaSesionId,
      sesionOrigenId: original.id,
      tipoPlan: "alternativa_ligera",
      motivoAjuste: plan.motivoAjuste,
      rpeReportado: opciones.rpeReportado ?? null,
      ejercicios: plan.ejercicios.map(({ id, ...ej }, i) => ({ ...ej, orden: i + 1 })),
    };
  });
}

module.exports = { registrarFatiga, crearAlternativaLigeraEnBD };
