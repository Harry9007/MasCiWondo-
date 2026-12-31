// Carga = duración (min) x esfuerzo (RPE). Nunca se inventa una duración que falta.

function lunesDe(fechaIso) {
  const fecha = new Date(`${fechaIso}T00:00:00Z`);
  fecha.setUTCDate(fecha.getUTCDate() - ((fecha.getUTCDay() + 6) % 7));
  return fecha.toISOString().slice(0, 10);
}

/**
 * Estado de una sesión del plan para el seguimiento.
 * `rutina_reemplazo_id`: rutina independiente que la reemplaza, si existe.
 */
function situacionSesion(sesion) {
  if (sesion.rutina_reemplazo_id) return "reemplazada";
  if (sesion.estado === "omitida") return "no_asistida";
  if (sesion.rpe_reportado !== null && sesion.rpe_reportado !== undefined) return "cumplida";
  if (sesion.estado === "completada") return "cumplida";
  if (sesion.suspendida) return "suspendida";
  return "sin_reporte";
}

// Una sesión y su copia ligera son el mismo entrenamiento: se deja la que tenga reporte.
function unirCopiasLigeras(sesiones) {
  const porOrigen = new Map();
  for (const sesion of sesiones) {
    const clave = sesion.sesion_origen_id || sesion.id;
    const previa = porOrigen.get(clave);
    if (!previa || (situacionSesion(previa) === "sin_reporte" && situacionSesion(sesion) !== "sin_reporte")) {
      porOrigen.set(clave, sesion);
    }
  }
  return [...porOrigen.values()];
}

const semanaVacia = (lunes) => ({
  lunes,
  planificadas: 0,
  cumplidas: 0,
  no_asistidas: 0,
  reemplazadas: 0,
  suspendidas: 0,
  sin_reporte: 0,
  rutinas: 0,
  carga_plan: 0,
  carga_independiente: 0,
  carga_total: 0,
  reportes_sin_duracion: 0,
});

const CONTADOR = {
  cumplida: "cumplidas",
  no_asistida: "no_asistidas",
  reemplazada: "reemplazadas",
  suspendida: "suspendidas",
  sin_reporte: "sin_reporte",
};

function calcularCargaSemanal(sesiones, rutinas) {
  const semanas = new Map();
  const semanaDe = (fecha) => {
    const lunes = lunesDe(fecha);
    if (!semanas.has(lunes)) semanas.set(lunes, semanaVacia(lunes));
    return semanas.get(lunes);
  };
  const sumar = (semana, campo, { duracion, rpe }) => {
    if (!duracion || !rpe) semana.reportes_sin_duracion++;
    else {
      semana[campo] += duracion * rpe;
      semana.carga_total += duracion * rpe;
    }
  };

  for (const sesion of unirCopiasLigeras(sesiones)) {
    const semana = semanaDe(sesion.fecha_sesion);
    const situacion = situacionSesion(sesion);
    semana.planificadas++;
    semana[CONTADOR[situacion]]++;
    // La reemplazada no suma: su carga ya viene en la rutina independiente.
    if (situacion === "cumplida") {
      sumar(semana, "carga_plan", { duracion: sesion.duracion_min, rpe: sesion.rpe_reportado });
    }
  }
  for (const rutina of rutinas) {
    const semana = semanaDe(rutina.fecha);
    semana.rutinas++;
    sumar(semana, "carga_independiente", { duracion: rutina.duracion_min, rpe: rutina.rpe });
  }

  return [...semanas.values()].sort((a, b) => a.lunes.localeCompare(b.lunes));
}

module.exports = { lunesDe, situacionSesion, unirCopiasLigeras, calcularCargaSemanal };
