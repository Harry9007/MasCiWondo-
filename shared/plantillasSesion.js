// Qué ejercicios lleva cada tipo de día y con qué dosis.
const { EJERCICIOS_POR_CODIGO } = require("./catalogoEjercicios");
const { CONFIG_ENTRENAMIENTO } = require("./configEntrenamiento");
const { estimarDuracion } = require("./duracionSesion");
const { deporteDe } = require("./deportes");
const { reglasDeCarga } = require("./perfilDeportista");

const TIPOS_DIA = {
  1: { nombre: "Dojang técnica", lugar: "Dojang" },
  2: { nombre: "Gimnasio", lugar: "Gimnasio" },
  3: { nombre: "Dojang táctica y potencia", lugar: "Dojang" },
  4: { nombre: "Mixto", lugar: "Mixto (Dojang y gimnasio)" },
};
const TOTAL_TIPOS_DIA = Object.keys(TIPOS_DIA).length;

const CALENTAMIENTO = { codigo: "calentamiento_movilidad" };
const VUELTA_CALMA = { codigo: "estiramiento_descarga" };
const DIAS_DE_FUERZA = [2, 4];

function valorDeRango([minimo, maximo], extremo) {
  return extremo === "alto" ? maximo : minimo;
}

function textoTrabajo(trabajo, extremo = "bajo") {
  if (typeof trabajo === "string") return trabajo;
  return `${valorDeRango(trabajo.rango, extremo)} ${trabajo.unidad}`;
}

// Con un máximo conocido usa una parte de él, sin pasar de lo que ya le tocaba.
function textoConMaximo(trabajo, extremo, maximo, config) {
  if (typeof trabajo === "string" || maximo === null || maximo === undefined) {
    return textoTrabajo(trabajo, extremo);
  }
  const propio = Math.max(1, Math.round(maximo * config.test.porcentajeMaximo[extremo]));
  return `${Math.min(propio, valorDeRango(trabajo.rango, extremo))} ${trabajo.unidad}`;
}

function calcularSeries(rango, { volumen, esDescarga, restringido, cargaMinima, extremo }, config) {
  if (cargaMinima) return Math.max(1, rango[0] - 1);
  const base = valorDeRango(rango, extremo);
  if (esDescarga) return Math.max(1, Math.round(base * config.factorSeriesDescarga));
  if (volumen <= config.volumenBajo) return Math.max(1, base - 1);
  if (volumen >= config.volumenAlto && !restringido) return Math.min(rango[1], base + 1);
  return base;
}

function calcularPausa(rango, { intensidad, esDescarga, restringido }, config) {
  const larga = esDescarga || restringido || intensidad >= config.intensidadPausaLarga;
  return larga ? rango[1] : rango[0];
}

// Minutos que se buscan en la sesión. Lo suave manda sobre lo que eligió la persona.
function duracionBuscada({ duracionMin, sesionCorta, suave }, config) {
  const { normal, maximaSuave, corta } = config.duracion;
  if (sesionCorta) return corta.minutos;
  const elegida = duracionMin ?? normal;
  return suave ? Math.min(elegida, maximaSuave) : elegida;
}

/**
 * Completa el tiempo con técnica, movilidad, estabilidad y táctica suaves. Lo principal no se
 * toca: ni sus series ni sus saltos. Primero agrega los ejercicios que hagan falta y luego
 * reparte las series entre ellos, una por una.
 */
function completarTiempo(principales, candidatos, buscada, { intensidad, suave }, config) {
  const [calma, ...resto] = [principales.at(-1), ...principales.slice(0, -1)];
  const agregados = [];
  const armar = () => [...resto, ...agregados.map((a) => a.fila), calma];
  const minutos = () => estimarDuracion(armar(), config).minutos;
  const alMaximo = () =>
    estimarDuracion([...resto, ...agregados.map((a) => ({ ...a.fila, series: a.maximo })), calma], config).minutos;

  for (const { codigo, categoria, prescripcion } of candidatos) {
    if (minutos() >= buscada || alMaximo() >= buscada) break;
    agregados.push({
      maximo: prescripcion.series[1],
      fila: {
        codigo,
        series: prescripcion.series[0],
        repeticiones_o_tiempo: textoTrabajo(prescripcion.trabajo),
        porcentaje_intensidad:
          categoria === "movilidad_recuperacion"
            ? "Suave"
            : `${Math.min(intensidad, config.duracion.intensidadComplemento)}%`,
        pausa_seg: prescripcion.pausa[suave ? 1 : 0],
        es_alternativa_ligera: false,
        notas_tecnicas: "Completa el tiempo de la sesión, a ritmo cómodo",
        complemento: true,
      },
    });
  }
  for (let i = 0, sinCambio = 0; minutos() < buscada && sinCambio < agregados.length; i++) {
    const actual = agregados[i % agregados.length];
    if (actual.fila.series < actual.maximo) {
      actual.fila.series++;
      sinCambio = 0;
    } else sinCambio++;
  }
  return armar().map((fila, i) => ({ ...fila, orden: i + 1 }));
}

/**
 * Lista de ejercicios lista para guardar en sesion_ejercicios (salvo el id, que
 * se resuelve por `codigo` contra la base de datos).
 * `sinSaltos` quita el alto impacto aunque la semana no sea de descarga.
 * `duracionMin`: minutos elegidos. `sesionCorta`: vuelta de una pausa muy larga.
 * `ajusteTest`: ver ajusteDelTest en testInicial.js. Sin él no se ajusta nada (planes sin deportista).
 */
function construirEjerciciosSesion(
  {
    modalidad,
    tipoDia,
    volumen,
    intensidad,
    esDescarga = false,
    sinSaltos = false,
    edad = null,
    grado = null,
    nivel = null,
    conRestriccion = false,
    sinClub = false,
    extremoBajo = false,
    deporte = undefined,
    ajusteTest = null,
    duracionMin = null,
    sesionCorta = false,
  },
  config = CONFIG_ENTRENAMIENTO
) {
  const plantilla = deporteDe(deporte).plantilla(modalidad)[tipoDia];
  const reglas = reglasDeCarga({ edad, grado, nivel, sinClub }, config);
  // "Con restricción" (entrenador, molestia o vuelta de una pausa): sin alto impacto y carga mínima.
  const restringido = reglas.restringido || conRestriccion;
  const sinPermisoDelTest = ajusteTest !== null && !ajusteTest.permiteAlto;
  const extremo = conRestriccion || extremoBajo || sinPermisoDelTest ? "bajo" : reglas.extremo;
  const evitarAltoImpacto = esDescarga || restringido || sinSaltos;
  const contexto = { volumen, intensidad, esDescarga, restringido, extremo, cargaMinima: conRestriccion };

  // El trabajo extra que sugiere el test no entra en semanas de descarga, de vuelta ni con restricción.
  const permiteExtra = ajusteTest !== null && !esDescarga && !conRestriccion && !extremoBajo;
  const refuerzo = permiteExtra ? ajusteTest.refuerzo : null;
  const agregado =
    refuerzo?.agregar && DIAS_DE_FUERZA.includes(tipoDia) ? [{ codigo: refuerzo.codigo, nota: "Por tu test" }] : [];
  let ladoPendiente = permiteExtra ? ajusteTest.ladoDebil : null;

  const usados = new Set();
  const resultado = [];

  for (const item of [CALENTAMIENTO, ...plantilla, ...agregado, VUELTA_CALMA]) {
    const original = EJERCICIOS_POR_CODIGO.get(item.codigo);
    let elegido = original;
    const notas = [];

    if (evitarAltoImpacto && original.impacto === "alto") {
      elegido = EJERCICIOS_POR_CODIGO.get(original.alternativaCodigo);
      notas.push(`Reemplaza a "${original.nombre}" para reducir el impacto`);
    } else if (item.nota) {
      notas.push(item.nota);
    }
    if (restringido && elegido.versionSinPeso) {
      elegido = EJERCICIOS_POR_CODIGO.get(elegido.versionSinPeso);
      notas.push("Versión sin peso externo");
    }
    if (usados.has(elegido.codigo)) continue;
    usados.add(elegido.codigo);

    const esRecuperacion = item === CALENTAMIENTO || item === VUELTA_CALMA;
    if (esDescarga && !esRecuperacion) notas.push("Semana de descarga");

    const rangoSeries = item.series || original.prescripcion.series;
    let series = calcularSeries(rangoSeries, contexto, config);
    const { trabajo } = elegido.prescripcion;
    if (item.codigo === refuerzo?.codigo && !refuerzo.agregar && series < rangoSeries[1]) {
      series++;
      notas.push("Una serie más por tu test");
    } else if (ladoPendiente && elegido.categoria.startsWith("fuerza") && /por lado/.test(trabajo.unidad)) {
      notas.push(
        series < rangoSeries[1]
          ? `Empieza por la pierna ${ladoPendiente} y hazle una serie más`
          : `Empieza por la pierna ${ladoPendiente}`
      );
      ladoPendiente = null;
    }

    resultado.push({
      codigo: elegido.codigo,
      orden: resultado.length + 1,
      series,
      repeticiones_o_tiempo: textoConMaximo(trabajo, extremo, ajusteTest?.maximos[elegido.codigo], config),
      porcentaje_intensidad:
        elegido.categoria === "movilidad_recuperacion" ? "Suave" : `${intensidad}%`,
      pausa_seg: calcularPausa(elegido.prescripcion.pausa, contexto, config),
      es_alternativa_ligera: false,
      notas_tecnicas: notas.length > 0 ? notas.join(" · ").slice(0, 255) : null,
    });
  }

  const suave = esDescarga || conRestriccion || extremoBajo || (edad !== null && edad < config.mayoriaEdad);
  const candidatos = deporteDe(deporte)
    .complementos(modalidad)[tipoDia].filter((codigo) => !usados.has(codigo))
    .map((codigo) => EJERCICIOS_POR_CODIGO.get(codigo));
  // Con molestia o carga mínima, primero la movilidad y la estabilidad.
  const PRIMERO = ["movilidad_recuperacion", "fuerza_resistencia"];
  const lugar = (e) => (PRIMERO.includes(e.categoria) ? PRIMERO.indexOf(e.categoria) : PRIMERO.length);
  if (conRestriccion) candidatos.sort((a, b) => lugar(a) - lugar(b));
  return completarTiempo(
    resultado,
    candidatos,
    duracionBuscada({ duracionMin, sesionCorta, suave }, config),
    { intensidad, suave: suave || restringido },
    config
  );
}

module.exports = { TIPOS_DIA, TOTAL_TIPOS_DIA, construirEjerciciosSesion, textoTrabajo };
