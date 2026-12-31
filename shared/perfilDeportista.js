const { CONFIG_ENTRENAMIENTO } = require("./configEntrenamiento");
const { ordenGrado, gradoEfectivo } = require("./grados");

function esFechaIso(valor) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(valor ?? ""))) return false;
  const fecha = new Date(`${valor}T00:00:00Z`);
  return !Number.isNaN(fecha.getTime()) && fecha.toISOString().slice(0, 10) === valor;
}

// Fecha de hoy (AAAA-MM-DD) en la zona horaria del dojang, no en la del servidor.
function hoyIso(ahora = new Date(), config = CONFIG_ENTRENAMIENTO) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: config.zonaHoraria,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(ahora);
}

// Años cumplidos en una fecha. El día del cumpleaños ya cuenta.
function calcularEdad(fechaNacimiento, enFecha = hoyIso()) {
  if (!esFechaIso(fechaNacimiento) || !esFechaIso(enFecha)) return null;
  const anios = Number(enFecha.slice(0, 4)) - Number(fechaNacimiento.slice(0, 4));
  return enFecha.slice(5) >= fechaNacimiento.slice(5) ? anios : anios - 1;
}

/**
 * Reglas de carga según edad, cinturón y nivel (valores en configEntrenamiento.js).
 * - `restringido`: sin alto impacto ni peso externo.
 * - `extremo`: "alto" solo si edad, grado y nivel lo permiten a la vez.
 */
function reglasDeCarga(
  { edad = null, grado = null, nivel = null, sinClub = false } = {},
  config = CONFIG_ENTRENAMIENTO
) {
  const { restriccion, extremoAlto } = config.perfil;
  const orden = ordenGrado(gradoEfectivo(grado, edad));

  const restringido =
    (edad !== null && (edad < restriccion.edadMinima || edad > restriccion.edadMaxima)) ||
    (sinClub && edad !== null && edad < config.mayoriaEdad) ||
    (orden >= 0 && orden <= ordenGrado(restriccion.gradoInicialHasta)) ||
    restriccion.niveles.includes(nivel);

  const permiteAlto =
    !restringido &&
    edad !== null &&
    edad >= extremoAlto.edadMinima &&
    edad <= extremoAlto.edadMaxima &&
    orden >= ordenGrado(extremoAlto.gradoDesde) &&
    extremoAlto.niveles.includes(nivel);

  return { restringido, extremo: permiteAlto ? "alto" : "bajo" };
}

/**
 * Topes de la semana `semana` (1 = primera) después de una pausa, o null si no aplican.
 * `suave`: carga mínima y sin alto impacto.
 */
function topeRetorno(pausa, semana, config = CONFIG_ENTRENAMIENTO) {
  const { semanas, volumenInicial, intensidadInicial } = config.retorno;
  const etapa = semanas[pausa];
  if (!etapa || semana > etapa.suaves + etapa.subida) return null;
  const avance = Math.max(0, semana - etapa.suaves) / (etapa.subida + 1);
  const subir = (inicial) => Math.round(inicial + (100 - inicial) * avance);
  return {
    suave: semana <= etapa.suaves,
    volumen: subir(volumenInicial),
    intensidad: subir(intensidadInicial),
  };
}

module.exports = { esFechaIso, hoyIso, calcularEdad, reglasDeCarga, topeRetorno };
