const pool = require("../config/db");
const { habilitacion } = require("../services/entrenadorService");
const {
  registrarFatiga,
  crearAlternativaLigeraEnBD,
} = require("../services/autorregulacionService");
const {
  errorHttp,
  agregarEjerciciosASesiones,
  cargarEjerciciosPorSesion,
} = require("../services/sesionEjerciciosService");
const {
  condicionAcceso,
  accesosDelEntrenador,
  filtrarSesiones,
  exigirSesionAccesible,
  exigirAjuste,
  JOIN_SESION,
  ES_MODELO,
} = require("../services/accesoService");
const {
  modificarSesion,
  cambiarSuspension,
  marcarNoAsistida,
  listarCambios,
} = require("../services/sesionesService");
const { estadoVigente } = require("../services/estadoDeportistaService");
const { entrenadorACargo, comentariosDeSesion } = require("../services/compartirService");
const { texto, entero, fecha, idRuta } = require("../services/validacion");
const { estimarDuracion } = require("../../../shared/duracionSesion");
const { tipoDeSesion } = require("../services/planService");
const { situacionSesion } = require("../../../shared/cargaSemanal");

const MAXIMO_EJERCICIOS = 30;

const SELECT_SESION_CONTEXTO = `
  SELECT
    s.*,
    mi.numero_semana,
    mi.fecha_lunes,
    mi.tipo_microciclo,
    mi.es_descarga,
    mi.volumen_carga,
    mi.intensidad_carga,
    me.numero_meso,
    me.nombre AS mesociclo_nombre,
    me.periodo AS mesociclo_periodo,
    me.enfoque_fuerza,
    me.enfoque_resistencia,
    me.enfoque_velocidad,
    me.enfoque_tecnico,
    me.volumen_objetivo,
    me.intensidad_objetivo,
    mc.creador_id,
    mc.id AS macrociclo_id,
    mc.titulo AS macrociclo_titulo,
    mc.modelo_periodizacion,
    mc.modalidad,
    dep.id AS deportista_id,
    dep.nombre AS deportista_nombre,
    ${ES_MODELO} AS es_modelo,
    modificador.nombre AS modificada_por_nombre,
    rutina.id AS rutina_reemplazo_id
  FROM sesiones s ${JOIN_SESION}
  LEFT JOIN usuarios modificador ON modificador.id = s.modificada_por
  LEFT JOIN rutinas_independientes rutina ON rutina.sesion_reemplazada_id = s.id
`;

// Lee la sesión con su contexto, o responde 404 si no existe o es ajena.
async function leerSesion(sesionId, usuario) {
  const acceso = condicionAcceso(usuario);
  const [filas] = await pool.query(`${SELECT_SESION_CONTEXTO} WHERE s.id = ? AND ${acceso.sql}`, [
    sesionId,
    ...acceso.params,
  ]);
  if (filas.length === 0) throw errorHttp(404, "La sesión no existe");
  const [sesion] = await filtrarSesiones(pool, filas, usuario);
  const situacion = situacionSesion(sesion);
  const pendiente = ["sin_reporte", "no_asistida", "suspendida"].includes(situacion);
  const esModelo = Boolean(sesion.es_modelo);
  const ajena = sesion.deportista_id !== null && sesion.deportista_id !== usuario.id;
  const permiso = ajena && (await accesosDelEntrenador(pool, usuario, [sesion.deportista_id])).get(sesion.deportista_id);
  return {
    ...sesion,
    es_modelo: esModelo,
    situacion,
    tipo_sesion: tipoDeSesion(sesion),
    puede_modificar: pendiente && !(await motivoNoModificable(sesion, usuario)),
    puede_reportar: !esModelo && !["suspendida", "reemplazada"].includes(situacion) && (!ajena || Boolean(permiso?.ajustar)),
    puede_comentar: Boolean(permiso?.acceso_id),
    puede_marcar_inasistencia: situacion === "sin_reporte" && sesion.deportista_id === usuario.id,
  };
}

/**
 * Cada quien modifica sus modelos y sus propios planes. El entrenador, además, los planes suyos
 * sin deportista y los de quien le dio ese permiso; el deportista, los que creó, salvo lo que ya cambió un entrenador que sigue a cargo. Devuelve
 * null si puede, o el motivo para no hacerlo.
 */
async function motivoNoModificable(sesion, usuario) {
  // Con lo propio valen las reglas del deportista: quien también es entrenador puede tener el suyo.
  if (usuario.rol === "entrenador" && sesion.deportista_id !== usuario.id) {
    if (sesion.es_modelo) return null;
    const { mensaje } = habilitacion(usuario);
    if (mensaje) return mensaje;
    if (sesion.deportista_id === null) return null;
    const acceso = (await accesosDelEntrenador(pool, usuario, [sesion.deportista_id])).get(sesion.deportista_id);
    return acceso?.ajustar ? null : "Solo tienes permiso para ver esta sesión";
  }
  if (sesion.creador_id !== usuario.id && (await entrenadorACargo(pool, usuario, sesion.creador_id))) {
    return "Solo el entrenador puede modificar este plan";
  }
  if (sesion.modificada_por !== usuario.id && (await entrenadorACargo(pool, usuario, sesion.modificada_por))) {
    return "Tu entrenador ya cambió esta sesión: pídele a él los ajustes";
  }
  if ((await estadoVigente(pool, usuario)).estado === "bloqueado") {
    return "Tu entrenador te bloqueó: no puedes modificar entrenamientos por ahora";
  }
  return null;
}

async function exigirModificable(sesionId, usuario) {
  const sesion = await exigirSesionAccesible(pool, sesionId, usuario);
  const motivo = await motivoNoModificable(sesion, usuario);
  if (motivo) throw errorHttp(403, motivo);
  return sesion;
}

function ejerciciosFallbackPorModalidad(modalidad = "kyorugi") {
  const mod = String(modalidad || "kyorugi").toLowerCase();
  if (mod === "poomsae") {
    return [
      {
        orden: 1,
        ejercicio_nombre: "Taegeuk / Poomsae de ritmo y estabilidad",
        categoria: "poomsae",
        impacto: "bajo",
        equipamiento: "ninguno",
        series: 3,
        repeticiones_o_tiempo: "2 rep completas",
        pausa_seg: 60,
        porcentaje_intensidad: "70%",
        es_alternativa_ligera: false,
        notas_tecnicas: "Control postural, transiciones y respiración",
      },
      {
        orden: 2,
        ejercicio_nombre: "Ap Chagi y Dollyo Chagi lentos con control",
        categoria: "poomsae",
        impacto: "bajo",
        equipamiento: "ninguno",
        series: 3,
        repeticiones_o_tiempo: "8 por pierna",
        pausa_seg: 45,
        porcentaje_intensidad: "65%",
        es_alternativa_ligera: false,
        notas_tecnicas: "Altura constante y pivotaje limpio del pie base",
      },
    ];
  }

  return [
    {
      orden: 1,
      ejercicio_nombre: "Desplazamientos en guardia y fintas reactivas",
      categoria: "tecnica_kyorugi",
      impacto: "bajo",
      equipamiento: "ninguno",
      series: 3,
      repeticiones_o_tiempo: "1 min",
      pausa_seg: 45,
      porcentaje_intensidad: "65%",
      es_alternativa_ligera: false,
      notas_tecnicas: "Mantener centro de gravedad estable y guardia alta",
    },
    {
      orden: 2,
      ejercicio_nombre: "Bandal Chagui y Dollyo Chagi a paleta",
      categoria: "tecnica_kyorugi",
      impacto: "medio",
      equipamiento: "paletas",
      series: 4,
      repeticiones_o_tiempo: "10 por lado",
      pausa_seg: 60,
      porcentaje_intensidad: "75%",
      es_alternativa_ligera: false,
      notas_tecnicas: "Rotación de cadera y recuperación rápida del apoyo",
    },
  ];
}

function obtenerCategoriasPrioritarias(ctx) {
  const mod = String(ctx.modalidad || "kyorugi").toLowerCase();
  const modelo = String(ctx.modelo_periodizacion || "").toLowerCase();
  const periodo = String(ctx.mesociclo_periodo || "").toLowerCase();
  const tipoMicro = String(ctx.tipo_microciclo || "").toLowerCase();
  const esDescarga = Boolean(ctx.es_descarga) || periodo === "descarga" || tipoMicro === "recuperacion";
  const textoEnfoques = [
    ctx.enfoque_fuerza,
    ctx.enfoque_resistencia,
    ctx.enfoque_velocidad,
    ctx.enfoque_tecnico,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  if (ctx.esLigera || esDescarga) {
    return ["movilidad_recuperacion", "tecnica_kyorugi", "capacidad_aerobica"];
  }

  if (mod === "poomsae" || textoEnfoques.includes("poomsae")) {
    return [
      "poomsae",
      "movilidad_recuperacion",
      "fuerza_adaptacion",
      "velocidad_agilidad",
    ];
  }

  // Escala / momento de carga desde microciclo y mesociclo
  if (tipoMicro === "competitivo" || periodo === "competitivo" || periodo === "realizacion") {
    return [
      "tecnica_kyorugi",
      "velocidad_agilidad",
      "potencia_aerobica",
      "fuerza_potencia",
    ];
  }

  if (
    tipoMicro === "choque" ||
    periodo === "preparacion_especial" ||
    periodo === "transformacion" ||
    modelo === "preparatorio_competitivo"
  ) {
    return [
      "fuerza_potencia",
      "velocidad_agilidad",
      "tecnica_kyorugi",
      "fuerza_resistencia",
    ];
  }

  if (
    tipoMicro === "ajuste" ||
    tipoMicro === "corriente" ||
    periodo === "preparacion_general" ||
    periodo === "acumulacion" ||
    modelo === "atr"
  ) {
    return [
      "fuerza_adaptacion",
      "capacidad_aerobica",
      "tecnica_kyorugi",
      "movilidad_recuperacion",
    ];
  }

  if (textoEnfoques.includes("potencia") || textoEnfoques.includes("velocidad")) {
    return ["velocidad_agilidad", "fuerza_potencia", "tecnica_kyorugi"];
  }
  if (textoEnfoques.includes("resistencia") || textoEnfoques.includes("aerob")) {
    return ["capacidad_aerobica", "fuerza_resistencia", "tecnica_kyorugi"];
  }

  return ["tecnica_kyorugi", "velocidad_agilidad", "fuerza_potencia", "capacidad_aerobica"];
}

function prescripcionPorCategoria(categoria) {
  switch (categoria) {
    case "movilidad_recuperacion":
      return { series: 2, repeticiones_o_tiempo: "45 seg", pausa_seg: 30, notas: "Movilidad articular y respiración controlada" };
    case "fuerza_adaptacion":
      return { series: 3, repeticiones_o_tiempo: "12-15 rep", pausa_seg: 60, notas: "Control excéntrico y estabilidad postural" };
    case "fuerza_maxima":
      return { series: 4, repeticiones_o_tiempo: "4-6 rep", pausa_seg: 120, notas: "Máxima intención de fuerza con técnica limpia" };
    case "fuerza_potencia":
      return { series: 4, repeticiones_o_tiempo: "6-8 rep", pausa_seg: 90, notas: "Ejecución explosiva manteniendo velocidad" };
    case "fuerza_resistencia":
      return { series: 3, repeticiones_o_tiempo: "15-20 rep", pausa_seg: 45, notas: "Ritmo constante sin pérdida técnica" };
    case "capacidad_aerobica":
      return { series: 3, repeticiones_o_tiempo: "3 min", pausa_seg: 60, notas: "Ritmo aeróbico continuo y estable" };
    case "potencia_aerobica":
      return { series: 4, repeticiones_o_tiempo: "1 min 30 seg", pausa_seg: 60, notas: "Alta demanda metabólica con recuperación activa" };
    case "velocidad_agilidad":
      return { series: 4, repeticiones_o_tiempo: "8-10 rep", pausa_seg: 60, notas: "Reacción rápida, cambios de dirección y guardia" };
    case "poomsae":
      return { series: 3, repeticiones_o_tiempo: "2 rep completas", pausa_seg: 60, notas: "Precisión técnica, postura y fluidez" };
    case "tecnica_kyorugi":
    default:
      return { series: 4, repeticiones_o_tiempo: "10 por lado", pausa_seg: 60, notas: "Distancia, guardia alta y rotación de cadera" };
  }
}

function mapearEjercicioCatalogo(row, index, ctx) {
  const base = prescripcionPorCategoria(row.categoria);
  const periodo = String(ctx.mesociclo_periodo || "").toLowerCase();
  const tipoMicro = String(ctx.tipo_microciclo || "").toLowerCase();
  const esDescarga =
    Boolean(ctx.es_descarga) ||
    periodo === "descarga" ||
    tipoMicro === "recuperacion";
  const aplicarLigera = Boolean(ctx.esLigera) || esDescarga;

  const intensidadNumerica =
    Number(ctx.intensidad_carga || ctx.intensidad_objetivo || 70) || 70;

  let series = base.series;
  let pausaSeg = base.pausa_seg;
  let intensidad = `${intensidadNumerica}%`;
  const etiquetas = [base.notas];

  if (tipoMicro === "choque" || periodo === "preparacion_especial" || periodo === "transformacion") {
    series = Math.max(series, 4);
    etiquetas.push(`Fase/Micro: ${periodo || tipoMicro}`);
  } else if (tipoMicro === "competitivo" || periodo === "competitivo" || periodo === "realizacion") {
    series = Math.max(series, 4);
    pausaSeg = Math.min(pausaSeg, 45);
    etiquetas.push("Enfoque competitivo");
  } else if (periodo === "preparacion_general" || periodo === "acumulacion") {
    etiquetas.push("Base / Acumulación");
  }

  if (aplicarLigera) {
    series = Math.max(1, series - 1);
    pausaSeg = pausaSeg + 30;
    intensidad = `${Math.min(intensidadNumerica, 55)}% (descarga)`;
    etiquetas.push("Ajustado por descarga/RPE");
  }

  return {
    orden: index + 1,
    ejercicio_id: row.id,
    ejercicio_nombre: row.nombre,
    categoria: row.categoria,
    impacto: row.impacto,
    equipamiento: row.equipamiento,
    ejercicio_alternativo_id: row.ejercicio_alternativo_id ?? null,
    series,
    repeticiones_o_tiempo: base.repeticiones_o_tiempo,
    pausa_seg: pausaSeg,
    porcentaje_intensidad: intensidad,
    es_alternativa_ligera: aplicarLigera,
    notas_tecnicas: etiquetas.filter(Boolean).join(" · "),
  };
}

async function listarSesiones(req, res, next) {
  try {
    const { microcicloId, diaSemana, estado, desde, hasta, deportistaId } = req.query;
    const acceso = condicionAcceso(req.usuario);
    // Los modelos no son entrenamientos de nadie: solo se ven en su propio plan.
    let sql = `${SELECT_SESION_CONTEXTO} WHERE NOT ${ES_MODELO} AND ${acceso.sql}`;
    const params = [...acceso.params];

    const filtros = [
      ["s.microciclo_id = ?", entero(microcicloId, "Microciclo", 1, 2147483647)],
      ["s.fecha_sesion >= ?", fecha(desde, "Desde")],
      ["s.fecha_sesion <= ?", fecha(hasta, "Hasta")],
      ["dep.id = ?", entero(deportistaId, "Deportista", 1, 2147483647)],
    ];
    for (const [condicion, valor] of filtros) {
      if (valor === null) continue;
      sql += ` AND ${condicion}`;
      params.push(valor);
    }
    if (diaSemana) {
      sql += " AND s.dia_semana = ?";
      params.push(String(diaSemana).toLowerCase());
    }
    if (estado) {
      sql += " AND s.estado = ?";
      params.push(String(estado).toLowerCase());
    }

    sql += " ORDER BY s.fecha_sesion ASC, s.id ASC";
    const [rows] = await pool.query(sql, params);
    const sesiones = (await filtrarSesiones(pool, rows, req.usuario)).map((s) => ({
      ...s, situacion: situacionSesion(s), tipo_sesion: tipoDeSesion(s),
    }));
    res.json({ sesiones: await agregarEjerciciosASesiones(pool, sesiones) });
  } catch (error) {
    next(error);
  }
}

async function obtenerSesionPorId(req, res, next) {
  try {
    res.json({ sesion: await leerSesion(idRuta(req.params.sesionId), req.usuario) });
  } catch (error) {
    next(error);
  }
}

async function listarEjerciciosSesion(req, res, next) {
  try {
    const sesionId = idRuta(req.params.sesionId);
    const sesion = await leerSesion(sesionId, req.usuario);

    const guardados = (await cargarEjerciciosPorSesion(pool, [sesionId])).get(sesionId);
    if (guardados) {
      return res.json({ ejercicios: guardados, duracion: estimarDuracion(guardados) });
    }

    // Sesiones antiguas, sin ejercicios guardados: se eligen al momento, solo entre
    // los ejercicios que ya usaban (los de la biblioteca de videos llevan video_url).
    const esLigera =
      sesion.tipo_plan === "alternativa_ligera" ||
      sesion.estado === "ajustada_fatiga";
    const esDescarga =
      Boolean(sesion.es_descarga) ||
      String(sesion.mesociclo_periodo || "").toLowerCase() === "descarga" ||
      String(sesion.tipo_microciclo || "").toLowerCase() === "recuperacion";

    const ctx = {
      ...sesion,
      esLigera,
    };

    let ejercicios = [];

    try {
      const [catalogoRows] = await pool.query(
        "SELECT id, nombre, categoria, impacto, equipamiento, ejercicio_alternativo_id FROM ejercicios_catalogo WHERE video_url IS NULL ORDER BY id ASC"
      );

      if (Array.isArray(catalogoRows) && catalogoRows.length > 0) {
        const categoriasPrioritarias = obtenerCategoriasPrioritarias(ctx);

        const candidatosOrdenados = [...catalogoRows].sort((a, b) => {
          const idxA = categoriasPrioritarias.indexOf(a.categoria);
          const idxB = categoriasPrioritarias.indexOf(b.categoria);
          const rankA = idxA === -1 ? 99 : idxA;
          const rankB = idxB === -1 ? 99 : idxB;
          if (rankA !== rankB) return rankA - rankB;

          if (esLigera || esDescarga) {
            const pesoImpacto = { bajo: 1, medio: 2, alto: 3 };
            return (pesoImpacto[a.impacto] || 2) - (pesoImpacto[b.impacto] || 2);
          }

          return Number(a.id) - Number(b.id);
        });

        const tamanoVentana = Math.min(8, candidatosOrdenados.length);
        const ventana = candidatosOrdenados.slice(0, tamanoVentana);
        const cantidad = Math.min(4, ventana.length);
        const semilla =
          sesionId +
          Number(sesion.numero_semana || 0) * 3 +
          Number(sesion.numero_meso || 0) * 5;
        const offset = semilla % ventana.length;

        const seleccionados = [];
        const idsUsados = new Set();

        for (let i = 0; i < ventana.length && seleccionados.length < cantidad; i++) {
          const candidato = ventana[(offset + i) % ventana.length];
          if (!idsUsados.has(candidato.id)) {
            idsUsados.add(candidato.id);
            seleccionados.push(candidato);
          }
        }

        ejercicios = seleccionados.map((row, idx) =>
          mapearEjercicioCatalogo(row, idx, ctx)
        );
      }
    } catch (errCatalogo) {
      console.warn(
        "Error consultando ejercicios_catalogo:",
        errCatalogo.message
      );
    }

    if (ejercicios.length === 0) {
      ejercicios = ejerciciosFallbackPorModalidad(sesion.modalidad).map((ej) =>
        esLigera || esDescarga
          ? {
              ...ej,
              es_alternativa_ligera: true,
              series: Math.max(1, ej.series - 1),
              pausa_seg: ej.pausa_seg + 30,
              porcentaje_intensidad: "55% (descarga)",
              notas_tecnicas: `${ej.notas_tecnicas} · Ajustado por descarga/RPE`,
            }
          : ej
      );
    }

    res.json({ ejercicios });
  } catch (error) {
    next(error);
  }
}

// Reportar el esfuerzo o pedir una sesión más ligera: el deportista, o quien puede ajustar.
async function exigirPuedeReportar(sesionId, usuario) {
  const { deportista_id, es_modelo } = await exigirSesionAccesible(pool, sesionId, usuario);
  if (es_modelo) throw errorHttp(409, "Es un modelo: no lleva reportes ni versiones ligeras.");
  if (deportista_id !== null && deportista_id !== usuario.id) await exigirAjuste(pool, deportista_id, usuario);
}

async function ajustarFatigaSesion(req, res, next) {
  try {
    const { body } = req;
    const sesionId = idRuta(req.params.sesionId);
    const rpeReportado = entero(body.rpe_reportado ?? body.rpeReportado, "Esfuerzo", 1, 10, {
      requerido: true,
    });
    const duracionMin = entero(body.duracion_min, "Duración", 1, 600);
    const motivoAjuste = texto(body.motivo_ajuste ?? body.motivoAjuste, "Motivo", 160);

    await exigirPuedeReportar(sesionId, req.usuario);
    const { ajuste, aligerada, yaEstabaAligerada, minutos } = await registrarFatiga(sesionId, {
      rpeReportado,
      motivoAjuste,
      duracionMin,
    });

    let detalle = "";
    if (aligerada) {
      detalle = ` Como el esfuerzo fue muy alto, se redujo la carga para que te recuperes: la sesión pasa de unos ${minutos.antes} a ${minutos.despues} minutos.`;
    }
    else if (yaEstabaAligerada) detalle = " La sesión ya estaba aligerada; no se recortó de nuevo.";
    else if (ajuste.es_alternativa_ligera) detalle = " Se activó la alternativa ligera.";

    const sesion = await leerSesion(sesionId, req.usuario);
    if (!sesion.duracion_min) detalle += " Falta la duración para calcular la carga.";
    res.json({ mensaje: `Esfuerzo ${rpeReportado}/10 registrado.${detalle}`, ajuste, sesion });
  } catch (error) {
    next(error);
  }
}

async function solicitarAlternativaLigera(req, res, next) {
  try {
    const { body } = req;
    const sesionId = idRuta(req.params.sesionId);
    await exigirPuedeReportar(sesionId, req.usuario);
    const resultado = await crearAlternativaLigeraEnBD(sesionId, {
      usuario: req.usuario,
      nivelAjuste: texto(body.nivelAjuste, "Nivel de ajuste", 30) ?? undefined,
      motivoAjuste: texto(body.motivoAjuste, "Motivo", 160) ?? undefined,
      rpeReportado: entero(body.rpeReportado, "Esfuerzo", 1, 10) ?? undefined,
    });
    res.status(201).json({ mensaje: "Plan alternativo ligero generado", data: resultado });
  } catch (error) {
    next(error);
  }
}

async function reportarInasistencia(req, res, next) {
  try {
    const sesionId = idRuta(req.params.sesionId);
    const motivo = texto(req.body.motivo, "Motivo", 255, { requerido: true });
    const { deportista_id } = await exigirSesionAccesible(pool, sesionId, req.usuario);
    if (deportista_id !== req.usuario.id) {
      throw errorHttp(403, "Solo el deportista puede marcar su inasistencia");
    }
    await marcarNoAsistida(sesionId, motivo);
    res.json({
      mensaje: "Sesión marcada como no asistida",
      sesion: await leerSesion(sesionId, req.usuario),
    });
  } catch (error) {
    next(error);
  }
}

function leerEjercicios(lista) {
  if (!Array.isArray(lista) || lista.length === 0) {
    throw errorHttp(400, "La sesión necesita al menos un ejercicio");
  }
  if (lista.length > MAXIMO_EJERCICIOS) {
    throw errorHttp(400, `Máximo ${MAXIMO_EJERCICIOS} ejercicios por sesión`);
  }
  return lista.map((e) => ({
    id: entero(e?.id, "ID", 1, 2147483647),
    ejercicio_id: entero(e?.ejercicio_id, "Ejercicio", 1, 2147483647, { requerido: true }),
    series: entero(e?.series, "Series", 1, 20, { requerido: true }),
    repeticiones_o_tiempo: texto(e?.repeticiones_o_tiempo, "Repeticiones o tiempo", 80, {
      requerido: true,
    }),
    pausa_seg: entero(e?.pausa_seg, "Pausa", 0, 900, { requerido: true }),
    porcentaje_intensidad: texto(e?.porcentaje_intensidad, "Intensidad", 60),
  }));
}

const leerVersion = (body) => entero(body.version, "Versión", 1, 2147483647, { requerido: true });

async function editarSesion(req, res, next) {
  try {
    const { body, usuario } = req;
    const sesionId = idRuta(req.params.sesionId);
    const actual = await exigirModificable(sesionId, usuario);
    const dia = fecha(body.fecha_sesion, "Fecha", { requerido: true });
    const ajena = actual.deportista_id !== null && actual.deportista_id !== usuario.id;
    const desde = ajena && (await exigirAjuste(pool, actual.deportista_id, usuario)).desde;
    if (desde && dia < desde) {
      throw errorHttp(400, "Fecha: no puede ser anterior al día desde el que ves a este deportista");
    }
    await modificarSesion(sesionId, usuario, {
      version: leerVersion(body),
      fecha: dia,
      lugar: texto(body.lugar_terreno, "Lugar", 100, { requerido: true }),
      nota: texto(body.nota, "Nota", 500),
      ejercicios: leerEjercicios(body.ejercicios),
    });
    res.json({ mensaje: "Sesión modificada", sesion: await leerSesion(sesionId, usuario) });
  } catch (error) {
    next(error);
  }
}

async function suspenderSesion(req, res, next) {
  try {
    const { body, usuario } = req;
    const sesionId = idRuta(req.params.sesionId);
    if (typeof body.suspendida !== "boolean") throw errorHttp(400, "Falta indicar la acción");
    const { es_modelo } = await exigirModificable(sesionId, usuario);
    if (es_modelo) throw errorHttp(409, "Es un modelo: no tiene sesiones pendientes que suspender.");
    await cambiarSuspension(sesionId, usuario, {
      version: leerVersion(body),
      suspendida: body.suspendida,
      nota: texto(body.nota, "Nota", 500),
    });
    res.json({
      mensaje: body.suspendida ? "Sesión suspendida" : "Sesión reactivada",
      sesion: await leerSesion(sesionId, usuario),
    });
  } catch (error) {
    next(error);
  }
}

async function verCambios(req, res, next) {
  try {
    const sesionId = idRuta(req.params.sesionId);
    const sesion = await exigirSesionAccesible(pool, sesionId, req.usuario);
    res.json({
      cambios: await listarCambios(pool, sesionId),
      comentarios: await comentariosDeSesion(pool, sesion, req.usuario),
    });
  } catch (error) {
    next(error);
  }
}

async function listarBiblioteca(req, res, next) {
  try {
    const [ejercicios] = await pool.query(
      "SELECT id, nombre, categoria, impacto, equipamiento FROM ejercicios_catalogo ORDER BY nombre"
    );
    res.json({ ejercicios });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  motivoNoModificable,
  listarSesiones,
  obtenerSesionPorId,
  listarEjerciciosSesion,
  ajustarFatigaSesion,
  solicitarAlternativaLigera,
  reportarInasistencia,
  editarSesion,
  suspenderSesion,
  verCambios,
  listarBiblioteca,
};
