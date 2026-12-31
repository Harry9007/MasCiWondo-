const pool = require("../config/db");
const {
  condicionDeportista,
  accesosDelEntrenador,
  exigirDeportista,
} = require("../services/accesoService");
const { comentariosPara } = require("../services/compartirService");
const { listarTests } = require("../services/testService");
const { estadoVigente, conLesionVigente, datosFaltantes } = require("../services/estadoDeportistaService");
const { errorHttp } = require("../services/sesionEjerciciosService");
const { cambiarSuspensionPendientes } = require("../services/sesionesService");
const { enTransaccion } = require("../services/transaccion");
const { texto, fecha, opcion, idRuta } = require("../services/validacion");
const { calcularCargaSemanal, lunesDe, situacionSesion } = require("../../../shared/cargaSemanal");
const { CONFIG_ENTRENAMIENTO } = require("../../../shared/configEntrenamiento");
const { nombreGrado } = require("../../../shared/grados");
const { calcularEdad, hoyIso } = require("../../../shared/perfilDeportista");

const ESTADOS = ["disponible", "con_restriccion", "bloqueado"];
const DIAS_RECIENTES = 14;
const DIAS_PROXIMOS = 60;
const SEMANAS_FICHA = 8;

function sumarDias(fechaIso, dias) {
  const dia = new Date(`${fechaIso}T00:00:00Z`);
  dia.setUTCDate(dia.getUTCDate() + dias);
  return dia.toISOString().slice(0, 10);
}

const datosPublicos = (d) => ({
  id: d.id,
  nombre: d.nombre,
  modalidad: d.modalidad,
  nivel: d.nivel,
  edad: calcularEdad(d.fecha_nacimiento),
  grado: d.grado,
  grado_nombre: nombreGrado(d.grado, calcularEdad(d.fecha_nacimiento)),
});

// Mapa id -> próxima sesión pendiente { sesion_id, fecha, macrociclo_id } de cada deportista.
async function proximasSesiones(ids, hoy) {
  if (ids.length === 0) return new Map();
  const [filas] = await pool.query(
    `SELECT s.practicante_id, s.id AS sesion_id, s.fecha_sesion AS fecha, me.macrociclo_id
     FROM sesiones s JOIN microciclos mi ON mi.id = s.microciclo_id JOIN mesociclos me ON me.id = mi.mesociclo_id
     WHERE s.practicante_id IN (?) AND s.fecha_sesion BETWEEN ? AND ? AND s.suspendida = 0
       AND s.rpe_reportado IS NULL AND s.estado IN ('planificada', 'ajustada_fatiga')
     ORDER BY s.fecha_sesion DESC, s.id DESC`,
    [ids, hoy, sumarDias(hoy, DIAS_PROXIMOS)]
  );
  return new Map(filas.map(({ practicante_id: id, ...proxima }) => [id, proxima])); // queda la más cercana
}

/** Por qué este entrenador no puede crearle un plan ahora, o null. El servidor lo exige otra vez al crear. */
function impedimentoPlan(deportista, acceso, disponibilidad) {
  if (!acceso.ajustar) return "Solo puedes ver sus entrenamientos. Pídele un código nuevo con permiso de ver y ajustar.";
  if (disponibilidad.estado === "bloqueado") return "Está con estado bloqueado. Cámbialo en su ficha cuando pueda entrenar.";
  if (acceso.origen === "club") return null;
  const faltan = datosFaltantes(deportista);
  if (faltan.length > 0) return `Debe completar en su perfil: ${faltan.join(", ")}.`;
  return deportista.lesion === "lesion" ? "Reportó una lesión. Cuando cambie, debe actualizar su respuesta en su perfil." : null;
}

async function listar(req, res, next) {
  try {
    const desde = sumarDias(hoyIso(), -DIAS_RECIENTES);
    const alto = CONFIG_ENTRENAMIENTO.rpeFatigaAlta;
    const visible = condicionDeportista(req.usuario, "u");
    const { sql: sesionVisible, params: ps } = condicionDeportista(req.usuario, "u", "s.fecha_sesion");
    const { sql: rutinaVisible, params: pr } = condicionDeportista(req.usuario, "u", "r.fecha");
    const [filas] = await pool.query(
      `SELECT u.id, u.nombre, u.modalidad, u.nivel, u.fecha_nacimiento, u.grado, u.club_id, u.club_estado, u.lesion, u.lesion_en,
         u.pausa_entrenamiento, u.dias_disponibles,
         (SELECT MAX(s.fecha_sesion) FROM sesiones s
           WHERE s.practicante_id = u.id AND s.rpe_reportado IS NOT NULL AND ${sesionVisible}) AS ultima_sesion,
         (SELECT MAX(r.fecha) FROM rutinas_independientes r WHERE r.practicante_id = u.id
           AND ${rutinaVisible}) AS ultima_rutina,
         (SELECT COUNT(*) FROM sesiones s
           WHERE s.practicante_id = u.id AND s.rpe_reportado >= ? AND s.fecha_sesion >= ? AND ${sesionVisible}) +
         (SELECT COUNT(*) FROM rutinas_independientes r
           WHERE r.practicante_id = u.id AND r.rpe >= ? AND r.fecha >= ? AND ${rutinaVisible}) AS esfuerzos_altos,
         (SELECT AVG(s.rpe_reportado) FROM sesiones s
           WHERE s.practicante_id = u.id AND s.fecha_sesion >= ? AND ${sesionVisible}) AS esfuerzo_promedio,
         (SELECT COUNT(*) FROM rutinas_independientes r
           WHERE r.practicante_id = u.id AND r.revisada_en IS NULL AND ${rutinaVisible}) AS rutinas_por_revisar
       FROM usuarios u
       WHERE ${visible.sql} ORDER BY u.nombre`,
      [...ps, ...pr, alto, desde, ...ps, alto, desde, ...pr, desde, ...ps, ...pr, ...visible.params]
    );
    const accesos = await accesosDelEntrenador(pool, req.usuario, filas.map((f) => f.id));
    const hoy = hoyIso();
    const proximas = await proximasSesiones(filas.map((f) => f.id), hoy);
    const deportistas = await Promise.all(
      filas.map(async (fila) => {
        const f = await conLesionVigente(pool, fila);
        const disponibilidad = await estadoVigente(pool, f);
        return {
          ...datosPublicos(f),
          puede_ajustar: accesos.get(f.id).ajustar,
          impedimento_plan: impedimentoPlan(f, accesos.get(f.id), disponibilidad),
          dias_disponibles: f.dias_disponibles,
          ultima_actividad: [f.ultima_sesion, f.ultima_rutina].filter(Boolean).sort().pop() ?? null,
          esfuerzos_altos: Number(f.esfuerzos_altos),
          esfuerzo_promedio: f.esfuerzo_promedio === null ? null : Number(f.esfuerzo_promedio),
          proxima_sesion: proximas.get(f.id) ?? null,
          rutinas_por_revisar: Number(f.rutinas_por_revisar),
          disponibilidad,
          aviso_lesion: f.lesion,
          revision_pendiente:
            disponibilidad.estado !== "disponible" &&
            Boolean(disponibilidad.fecha_revision) &&
            disponibilidad.fecha_revision <= hoy,
        };
      })
    );
    res.json({ deportistas });
  } catch (error) {
    next(error);
  }
}

async function ficha(req, res, next) {
  try {
    const visto = await exigirDeportista(pool, idRuta(req.params.id), req.usuario);
    const deportista = await conLesionVigente(pool, visto);
    const { acceso } = deportista;
    const hoy = hoyIso();
    const pedido =
      fecha(req.query.desde, "Desde") || sumarDias(lunesDe(hoy), -7 * (SEMANAS_FICHA - 1));
    // Lo anterior solo se ve si el deportista decidió compartirlo.
    const limite = acceso.desde;
    const desde = limite && pedido < limite ? limite : pedido;
    const hasta = fecha(req.query.hasta, "Hasta") || sumarDias(lunesDe(hoy), 13);

    const [sesiones] = await pool.query(
      `SELECT s.id, s.fecha_sesion, s.dia_semana, s.estado, s.suspendida, s.sesion_origen_id,
              s.lugar_terreno, s.rpe_reportado, s.duracion_min, s.motivo_inasistencia, s.modificada_en,
              s.modificada_por, s.practicante_id AS deportista_id, s.aligerada, s.tipo_plan,
              r.id AS rutina_reemplazo_id
       FROM sesiones s LEFT JOIN rutinas_independientes r ON r.sesion_reemplazada_id = s.id
       WHERE s.practicante_id = ? AND s.fecha_sesion BETWEEN ? AND ?
       ORDER BY s.fecha_sesion, s.id`,
      [deportista.id, desde, hasta]
    );
    const [rutinas] = await pool.query(
      `SELECT id, fecha, duracion_min, rpe FROM rutinas_independientes
       WHERE practicante_id = ? AND fecha BETWEEN ? AND ?`,
      [deportista.id, desde, hasta]
    );
    const [historial] =
      acceso.origen === "club"
        ? await pool.query(
            `SELECT e.estado, e.motivo, e.fecha_inicio, e.fecha_revision, e.creado_en, u.nombre AS entrenador_nombre
             FROM estados_deportista e LEFT JOIN usuarios u ON u.id = e.entrenador_id
             WHERE e.practicante_id = ? AND e.club_id = ? ORDER BY e.id DESC`,
            [deportista.id, req.usuario.club_id]
          )
        : await pool.query(
            `SELECT e.estado, e.motivo, e.fecha_inicio, e.fecha_revision, e.creado_en, ? AS entrenador_nombre
             FROM estados_entrenador e WHERE e.acceso_id = ? ORDER BY e.id DESC`,
            [req.usuario.nombre, acceso.acceso_id]
          );

    res.json({
      deportista: {
        ...datosPublicos(deportista),
        pausa_entrenamiento: deportista.pausa_entrenamiento,
        dias_disponibles: deportista.dias_disponibles,
        lesion: deportista.lesion,
        lesion_zona: deportista.lesion_zona,
        institucion: deportista.institucion,
        proximo_torneo: deportista.proximo_torneo,
        visible_desde: limite,
        puede_ajustar: acceso.ajustar,
        puede_comentar: acceso.acceso_id !== null,
      },
      proxima_sesion: (await proximasSesiones([deportista.id], hoy)).get(deportista.id) ?? null,
      tests: await listarTests(pool, deportista.id, limite),
      comentarios: await comentariosPara(pool, deportista.id, req.usuario.id),
      disponibilidad: await estadoVigente(pool, deportista),
      historial_disponibilidad: historial,
      desde,
      hasta,
      semanas: calcularCargaSemanal(sesiones, rutinas),
      sesiones: sesiones.map((s) => ({
        ...s,
        motivo_inasistencia: acceso.ajustar ? s.motivo_inasistencia : null,
        situacion: situacionSesion(s),
      })),
    });
  } catch (error) {
    next(error);
  }
}

async function cambiarEstado(req, res, next) {
  try {
    const { body, usuario } = req;
    const estado = opcion(body.estado, "Estado", ESTADOS);
    const motivo = texto(body.motivo, "Motivo", 500, { requerido: estado !== "disponible" });
    const inicio = fecha(body.fecha_inicio, "Fecha de inicio") || hoyIso();
    const revision =
      estado === "disponible" ? null : fecha(body.fecha_revision, "Fecha de revisión");
    if (revision && revision < inicio) {
      throw errorHttp(400, "Fecha de revisión: no puede ser anterior al inicio");
    }
    await enTransaccion(async (conn) => {
      const { id, acceso } = await exigirDeportista(conn, idRuta(req.params.id), usuario, {
        bloquear: true,
        ajustar: true,
      });
      const datos = { estado, motivo, fecha_inicio: inicio, fecha_revision: revision };
      if (acceso.origen === "club") {
        await conn.query("INSERT INTO estados_deportista SET ?", [
          { practicante_id: id, club_id: usuario.club_id, entrenador_id: usuario.id, ...datos },
        ]);
      } else {
        await conn.query("INSERT INTO estados_entrenador SET ?", [{ acceso_id: acceso.acceso_id, ...datos }]);
      }
    });
    res.json({ mensaje: "Estado guardado" });
  } catch (error) {
    next(error);
  }
}

// Cambiar el estado no toca las sesiones: esto es aparte y el entrenador lo confirma.
async function suspenderPendientes(req, res, next) {
  try {
    if (typeof req.body.suspender !== "boolean") throw errorHttp(400, "Falta indicar la acción");
    const { suspender } = req.body;
    const cantidad = await enTransaccion(async (conn) => {
      const deportista = await exigirDeportista(conn, idRuta(req.params.id), req.usuario, {
        bloquear: true,
        ajustar: true,
      });
      return cambiarSuspensionPendientes(conn, deportista.id, req.usuario, {
        suspender,
        desde: hoyIso(),
      });
    });
    res.json({
      mensaje: `Sesiones ${suspender ? "suspendidas" : "reactivadas"}: ${cantidad}`,
      cantidad,
    });
  } catch (error) {
    next(error);
  }
}

module.exports = { listar, ficha, cambiarEstado, suspenderPendientes };
