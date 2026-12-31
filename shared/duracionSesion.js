// Cuánto dura una sesión, calculado con lo que está guardado: trabajo, pausas y cambios de ejercicio.
const { CONFIG_ENTRENAMIENTO } = require("./configEntrenamiento");

/** Parte de la sesión a la que pertenece un ejercicio. */
const bloqueDe = (codigo) =>
  ({ calentamiento_movilidad: "calentamiento", estiramiento_descarga: "vuelta_calma" })[codigo] ?? "principal";

/** Segundos de una serie, leídos del texto: "30 s por lado", "8 rep", "20 s trabajo x 20 s pausa"... */
function segundosDeSerie(texto, reglas) {
  const limpio = String(texto ?? "").toLowerCase();
  // Con un rango ("12-15 rep") cuenta el punto medio.
  const total = [...limpio.matchAll(/(\d+(?:[.,]\d+)?)(?:\s*-\s*(\d+))?\s*(min|seg|s|poomsae|saltos?|rep\w*|por)?(?=\W|$)/g)].reduce(
    (suma, [, desde, hasta, unidad]) => {
      const inicio = Number(desde.replace(",", "."));
      const cantidad = hasta ? (inicio + Number(hasta)) / 2 : inicio;
      if (unidad === "min") return suma + cantidad * 60;
      if (unidad === "s" || unidad === "seg") return suma + cantidad;
      if (unidad === "poomsae") return suma + cantidad * reglas.segundosPoomsae;
      if (unidad?.startsWith("salto")) return suma + cantidad * reglas.segundosSalto;
      return suma + cantidad * reglas.segundosRepeticion;
    },
    0
  );
  if (total === 0) return reglas.segundosSinDato;
  if (/por (lado|pierna|brazo)/.test(limpio)) return total * 2;
  if (/por variante/.test(limpio)) return total * reglas.variantes;
  return total;
}

/**
 * Minutos de una lista de ejercicios { codigo, series, repeticiones_o_tiempo, pausa_seg }.
 * Entre un ejercicio y otro cuenta la pausa o el tiempo de cambio, el que sea mayor.
 */
function estimarDuracion(ejercicios, config = CONFIG_ENTRENAMIENTO) {
  const reglas = config.duracion;
  const partes = { calentamiento: 0, trabajo: 0, pausas: 0, vuelta_calma: 0 };
  ejercicios.forEach((e, i) => {
    const series = Math.max(1, Number(e.series) || 1);
    const pausa = Number(e.pausa_seg) || 0;
    const bloque = bloqueDe(e.codigo);
    partes[bloque === "principal" ? "trabajo" : bloque] += series * segundosDeSerie(e.repeticiones_o_tiempo, reglas);
    partes.pausas += (series - 1) * pausa;
    if (i < ejercicios.length - 1) partes.pausas += Math.max(pausa, reglas.segundosCambio);
  });
  const segundos = Object.values(partes).reduce((a, b) => a + b, 0);
  return {
    minutos: Math.round(segundos / 60),
    partes: Object.fromEntries(Object.entries(partes).map(([nombre, s]) => [nombre, Math.round(s / 60)])),
  };
}

module.exports = { bloqueDe, segundosDeSerie, estimarDuracion };
