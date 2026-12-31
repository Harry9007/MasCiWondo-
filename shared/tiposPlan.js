// Los tres tipos de plan que puede crear una persona. Son formas sencillas de pedirle al motor
// lo que ya hace: cada tipo fija la granularidad, las fechas y cuántos mesociclos lleva.
const { esFechaIso } = require("./perfilDeportista");

const TIPOS_PLAN = {
  macrociclo: {
    nombre: "Macrociclo",
    duracion: "Varios meses",
    explicacion: "Para preparar una temporada o un torneo lejano. Se divide en etapas de varias semanas.",
    granularidad: "anio",
    semanas: { minimo: 7, maximo: 52, sugeridas: 12 },
  },
  mesociclo: {
    nombre: "Mesociclo",
    duracion: "De 3 a 6 semanas",
    explicacion: "Una sola etapa con una meta clara. La última semana es más suave para recuperarte.",
    granularidad: "mes",
    mesociclos: 1,
    semanas: { minimo: 3, maximo: 6, sugeridas: 4 },
  },
  microciclo: {
    nombre: "Microciclo",
    duracion: "Una semana",
    explicacion: "Los entrenamientos de una semana, de lunes a domingo.",
    granularidad: "semana",
    mesociclos: 1,
    semanas: { minimo: 1, maximo: 1, sugeridas: 1 },
  },
};
const SEMANAS_MODELO_LARGO = 16;

const DIA_MS = 86400000;
const sumarDias = (dia, n) => new Date(Date.parse(dia) + n * DIA_MS).toISOString().slice(0, 10);
const lunesDe = (dia) => sumarDias(dia, -((new Date(Date.parse(dia)).getUTCDay() + 6) % 7));
const semanasDeCalendario = (desde, hasta) =>
  Math.round((Date.parse(lunesDe(hasta)) - Date.parse(lunesDe(desde))) / (7 * DIA_MS)) + 1;

const problema = (mensaje) => Object.assign(new Error(mensaje), { status: 400 });

function tipoPara(semanas) {
  if (semanas === 1) return "un microciclo";
  if (semanas < TIPOS_PLAN.mesociclo.semanas.minimo) return "un microciclo para cada semana";
  return semanas <= TIPOS_PLAN.mesociclo.semanas.maximo ? "un mesociclo" : "un macrociclo";
}

/**
 * Completa lo que la persona no tiene que saber: fecha de fin, granularidad y modelo.
 * Con torneo, el plan termina ese día; sin torneo, el domingo de la última semana.
 */
function proponerPlan({ tipo, fecha_inicio, fecha_torneo = null, semanas = null }) {
  const reglas = TIPOS_PLAN[tipo];
  if (!reglas) throw problema("Elige qué quieres crear: macrociclo, mesociclo o microciclo.");
  if (!esFechaIso(fecha_inicio)) throw problema("Elige la fecha de inicio.");
  if (fecha_torneo && fecha_torneo <= fecha_inicio) {
    throw problema("La fecha del torneo debe ser después de la fecha de inicio.");
  }
  const { minimo, maximo, sugeridas } = reglas.semanas;
  const total = fecha_torneo ? semanasDeCalendario(fecha_inicio, fecha_torneo) : semanas ?? sugeridas;
  if (!Number.isInteger(total) || total < minimo || total > maximo) {
    throw problema(
      fecha_torneo
        ? total > TIPOS_PLAN.macrociclo.semanas.maximo
          ? "Falta más de un año para el torneo: crea el plan sin esa fecha, o empieza más adelante."
          : `Desde esa fecha hasta el torneo hay ${total} ${total === 1 ? "semana" : "semanas"}: te conviene crear ${tipoPara(total)}.`
        : `La duración debe estar entre ${minimo} y ${maximo} semanas.`
    );
  }
  return {
    fecha_inicio,
    fecha_fin: fecha_torneo ?? sumarDias(lunesDe(fecha_inicio), total * 7 - 1),
    semanas: total,
    granularidad_generacion: reglas.granularidad,
    total_mesociclos: reglas.mesociclos ?? null,
    modelo_periodizacion:
      fecha_torneo && total >= SEMANAS_MODELO_LARGO ? "preparatorio_competitivo" : "atr",
  };
}

/** Tipo de un plan guardado, también de los que se hicieron antes de que existieran los tipos. */
function tipoDePlan({ granularidad_generacion, fecha_inicio, fecha_fin }) {
  if (granularidad_generacion === "anio") return "macrociclo";
  if (granularidad_generacion === "semana" || granularidad_generacion === "dia") return "microciclo";
  return semanasDeCalendario(fecha_inicio, fecha_fin) > TIPOS_PLAN.mesociclo.semanas.maximo + 1
    ? "macrociclo"
    : "mesociclo";
}

module.exports = { TIPOS_PLAN, proponerPlan, tipoDePlan };
