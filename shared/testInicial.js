// Test inicial: qué pruebas hay, cuáles puede hacer cada persona y cómo influyen en el plan.
// No diagnostica ni compara con otras personas. Los valores que se pueden cambiar están en
// configEntrenamiento.js, en `test`.
const { CONFIG_ENTRENAMIENTO } = require("./configEntrenamiento");
const { deporteDe } = require("./deportes");
const { reglasDeCarga } = require("./perfilDeportista");

const ZONAS = {
  brazos: "Brazos: hombro, codo o muñeca",
  espalda: "Espalda o abdomen",
  piernas: "Piernas: cadera, rodilla, tobillo o pie",
  otra: "Otra zona",
};

// Cambia cuando cambia la forma de medir. Los resultados de una versión anterior se conservan,
// pero no se comparan con los nuevos. La 1 tenía flexiones sin límite de tiempo y patadas solo por pierna.
const PROTOCOLO_TEST = 2;

/**
 * `campos`: columnas de evaluaciones_fisicas. `zonas`: con molestia ahí, no se hace.
 * `cronometro`: "regresivo" cuenta hacia atrás; "libre" mide cuánto aguanta.
 */
const PRUEBAS_GENERALES = [
  {
    codigo: "flexiones",
    nombre: "Flexiones en 1 minuto",
    capacidad: "la fuerza de brazos",
    instruccion:
      "Cuerpo recto y manos debajo de los hombros. Baja el pecho hacia el piso y sube. Puedes apoyar las " +
      "rodillas; hazlo igual cuando repitas el test. Cuenta las que hagas en un minuto y para si pierdes la postura.",
    cronometro: { tipo: "regresivo", segundos: 60 },
    campos: [{ campo: "flexiones", etiqueta: "¿Cuántas hiciste?", unidad: "repeticiones" }],
    zonas: ["brazos", "espalda"],
  },
  {
    codigo: "sentadillas",
    nombre: "Sentadillas en 1 minuto",
    capacidad: "la fuerza de piernas",
    instruccion:
      "Pies al ancho de los hombros. Baja hasta donde puedas con los talones en el piso y la espalda recta, y sube. " +
      "Cuenta las que hagas en un minuto.",
    cronometro: { tipo: "regresivo", segundos: 60 },
    campos: [{ campo: "sentadillas", etiqueta: "¿Cuántas hiciste?", unidad: "repeticiones" }],
    zonas: ["piernas", "espalda"],
  },
  {
    codigo: "plancha",
    nombre: "Plancha",
    capacidad: "la fuerza del centro del cuerpo",
    instruccion:
      "Apoya los antebrazos y las puntas de los pies, con el cuerpo recto. Respira normal. " +
      "Para el reloj cuando la cadera se caiga o suba.",
    cronometro: { tipo: "libre" },
    campos: [{ campo: "plancha_seg", etiqueta: "¿Cuánto aguantaste?", unidad: "segundos" }],
    zonas: ["brazos", "espalda"],
  },
  {
    codigo: "flexibilidad",
    nombre: "Flexibilidad sentado",
    capacidad: "la flexibilidad",
    instruccion:
      "En el piso, con las piernas estiradas y juntas, lleva las manos hacia los pies sin rebotar y mantén 2 segundos. " +
      "Mide con una regla desde la punta del pie: 0 si la tocas, con signo menos si te falta (por ejemplo -5) y en positivo si la pasas.",
    campos: [{ campo: "flexibilidad_cm", etiqueta: "¿A cuántos centímetros llegaste?", unidad: "cm" }],
    zonas: ["espalda", "piernas"],
  },
];

const PRUEBA_SALTO = {
  codigo: "salto",
  nombre: "Salto horizontal",
  capacidad: "la potencia de piernas",
  instruccion:
    "En un piso firme que no resbale, salta hacia adelante con los dos pies y cae con las rodillas dobladas. " +
    "Mide desde la línea de salida hasta el talón más cercano. Haz tres saltos y anota el mejor.",
  campos: [{ campo: "salto_cm", etiqueta: "¿Cuánto saltaste?", unidad: "cm" }],
  zonas: ["piernas", "espalda"],
  altoImpacto: true,
};

const pruebasDe = (deporte) => [
  ...PRUEBAS_GENERALES,
  {
    codigo: "especifica",
    cronometro: { tipo: "regresivo", segundos: 10 },
    campos: [{ campo: "patadas", etiqueta: "Total con las dos piernas", unidad: "patadas" }],
    zonas: ["piernas", "espalda"],
    ...deporteDe(deporte).pruebaEspecifica,
  },
  // Solo para ver si una pierna va más atrás que la otra: no entra en la comparación.
  {
    codigo: "lados",
    cronometro: { tipo: "regresivo", segundos: 10, porLado: true },
    campos: [
      { campo: "patadas_izq", etiqueta: "Pierna izquierda", unidad: "patadas" },
      { campo: "patadas_der", etiqueta: "Pierna derecha", unidad: "patadas" },
    ],
    zonas: ["piernas", "espalda"],
    ...deporteDe(deporte).pruebaLados,
  },
  PRUEBA_SALTO,
];

const CAMPOS_TEST = pruebasDe().flatMap((p) => p.campos.map((c) => c.campo));

const MENSAJES = {
  alarma:
    "Hoy no hagas el test. Con dolor en el pecho, mareo o falta de aire lo recomendable es consultar a un " +
    "profesional de salud antes de entrenar. Si es fuerte o no se te pasa, busca atención de urgencias.",
  lesion:
    "Con una lesión no hagas el test. Lo recomendable es consultar a un profesional de salud y volver cuando te dé el visto bueno.",
  bloqueado: "Tu entrenador bloqueó tus entrenamientos por ahora, así que el test también espera. Habla con él.",
  molestia: "Por tu molestia no vas a hacer las pruebas que cargan esa zona. Si algo duele, para.",
  sinPruebas: "Con esa molestia es mejor esperar para hacer el test. Puedes crear tu plan sin él.",
  menor: "Eres menor de 18 años: haz el test con un adulto a tu lado.",
  pausa: "Llevas tiempo sin entrenar: para antes de llegar a tu límite, con buena técnica.",
};

/**
 * Qué pruebas puede hacer hoy. `respuestas`: { alarma, lesion, zonas }. `persona`: su perfil,
 * con `edad`, `sinClub` y `conRestriccion`.
 */
function revisarSeguridad(persona, { alarma, lesion, zonas = [] }, config = CONFIG_ENTRENAMIENTO) {
  const no = (mensaje) => ({ permitido: false, mensajes: [mensaje], pruebas: [] });
  if (persona.bloqueado) return no(MENSAJES.bloqueado);
  if (alarma) return no(MENSAJES.alarma);
  if (lesion === "lesion") return no(MENSAJES.lesion);

  const enPausa = Boolean(config.retorno.semanas[persona.pausa_entrenamiento]);
  const sinAltoImpacto =
    lesion === "molestia" || persona.conRestriccion || enPausa || reglasDeCarga(persona, config).restringido;
  const afectada = (prueba) =>
    lesion === "molestia" && (zonas.includes("otra") || prueba.zonas.some((z) => zonas.includes(z)));
  const pruebas = pruebasDe(persona.deporte)
    .filter((p) => !afectada(p) && !(p.altoImpacto && sinAltoImpacto))
    .map((p) => p.codigo);
  if (pruebas.length === 0) return no(MENSAJES.sinPruebas);
  return {
    permitido: true,
    pruebas,
    mensajes: [
      persona.edad !== null && persona.edad < config.mayoriaEdad && MENSAJES.menor,
      lesion === "molestia" && MENSAJES.molestia,
      enPausa && MENSAJES.pausa,
    ].filter(Boolean),
  };
}

const valorDe = {
  flexiones: (t) => t.flexiones,
  sentadillas: (t) => t.sentadillas,
  plancha: (t) => t.plancha_seg,
  flexibilidad: (t) => t.flexibilidad_cm,
  especifica: (t) => t.patadas,
};

// Ejercicio que trabaja cada capacidad. `agregar`: se suma en los días de gimnasio y mixto si no estaba.
const REFUERZOS = {
  flexiones: { codigo: "flexiones_tecnica", agregar: true },
  plancha: { codigo: "plancha_frontal", agregar: true },
  sentadillas: { codigo: "sentadilla_bulgara" },
  flexibilidad: { codigo: "movilidad_unilateral" },
};

// Lado con menos patadas, si la diferencia es clara.
function ladoDebil({ patadas_izq: izq, patadas_der: der }, config) {
  if (izq === null || der === null) return null;
  const diferencia = Math.abs(izq - der);
  const { minima, proporcion } = config.test.diferenciaLados;
  if (diferencia < minima || diferencia / Math.max(izq, der) < proporcion) return null;
  return izq < der ? "izquierda" : "derecha";
}

const semanasEntre = (desde, hasta) => (Date.parse(hasta) - Date.parse(desde)) / (7 * 86400000);

/**
 * Lo que el plan toma del test, o de no tenerlo. Nunca sube ningún límite: `permiteAlto` solo
 * deja usar el extremo alto a quien ya lo tiene permitido por edad, grado y nivel.
 */
function ajusteDelTest(test, { modalidad, fecha }, config = CONFIG_ENTRENAMIENTO) {
  const reglas = config.test;
  const vencido = Boolean(test) && semanasEntre(test.fecha_evaluacion, fecha) > reglas.semanasVigencia;
  if (!test || vencido) {
    return { hayTest: false, vencido, permiteAlto: false, maximos: {}, refuerzo: null, ladoDebil: null };
  }
  const deporte = deporteDe(test.deporte);
  const refuerzos = {
    ...REFUERZOS,
    especifica: { codigo: deporte.refuerzoEspecifico(modalidad) },
  };
  const plantilla = Object.values(deporte.plantilla(modalidad)).flat().map((e) => e.codigo);
  const puntajes = pruebasDe(test.deporte)
    .filter((p) => reglas.referencias[p.codigo]?.escala && valorDe[p.codigo](test) !== null)
    .map((p) => {
      const { referencia, escala } = reglas.referencias[p.codigo];
      return { ...p, puntaje: 1 + (valorDe[p.codigo](test) - referencia) / escala };
    });
  // Un test hecho con otra forma de medir no se compara: solo cuentan sus máximos, para no pasarse.
  const comparables = !test.anterior && puntajes.length >= reglas.pruebasMinimas;
  // Cada prueba suma hasta 1: un resultado sobresaliente no tapa a los demás.
  const promedio =
    puntajes.reduce((suma, p) => suma + Math.min(1, Math.max(0, p.puntaje)), 0) / puntajes.length;
  const [menor] = comparables
    ? puntajes
        .filter((p) => refuerzos[p.codigo].agregar || plantilla.includes(refuerzos[p.codigo].codigo))
        .sort((a, b) => a.puntaje - b.puntaje)
    : [];
  return {
    hayTest: true,
    vencido: false,
    anterior: Boolean(test.anterior),
    permiteAlto: comparables && Math.round(promedio * 1000) / 1000 >= reglas.parteParaAlto,
    maximos: {
      flexiones_tecnica: test.flexiones,
      plancha_frontal: test.plancha_seg,
      // La búlgara trabaja una pierna a la vez: cuenta la mitad de las hechas con las dos.
      sentadilla_bulgara: test.sentadillas === null ? null : test.sentadillas / 2,
      sentadilla_bulgara_sin_peso: test.sentadillas === null ? null : test.sentadillas / 2,
    },
    refuerzo: menor ? { ...refuerzos[menor.codigo], capacidad: menor.capacidad } : null,
    ladoDebil: ladoDebil(test, config),
  };
}

/** Una frase para la persona. `suave`: una molestia, restricción o pausa manda sobre el test. */
function explicarAjuste(ajuste, { suave = false } = {}, config = CONFIG_ENTRENAMIENTO) {
  if (ajuste.vencido) {
    return "Tu test ya tiene varios meses, así que el plan usa las cargas más bajas. Repítelo para ajustarlo mejor.";
  }
  if (!ajuste.hayTest) {
    return "Sin test inicial, el plan usa las cargas más bajas. Haz el test para ajustarlo mejor.";
  }
  if (suave) {
    return "Tu test se tuvo en cuenta, pero la molestia, la restricción o la pausa manda: las semanas suaves van con carga mínima.";
  }
  if (ajuste.anterior) {
    return "Tu último test se midió de otra forma, así que el plan usa las cargas más bajas. Repítelo para ajustarlo mejor.";
  }
  const partes = [
    `algunos ejercicios usan cerca del ${Math.round(config.test.porcentajeMaximo.bajo * 100)} % de tu máximo`,
    ajuste.permiteAlto &&
      `si tu edad, grado y nivel lo permiten, hasta el ${Math.round(config.test.porcentajeMaximo.alto * 100)} %`,
    ajuste.refuerzo && `hay algo más de trabajo para ${ajuste.refuerzo.capacidad}`,
    ajuste.ladoDebil && `tu pierna ${ajuste.ladoDebil} recibe un poco más de atención`,
  ].filter(Boolean);
  return `Según tu test: ${partes.join("; ")}.`;
}

module.exports = {
  ZONAS,
  CAMPOS_TEST,
  PROTOCOLO_TEST,
  pruebasDe,
  revisarSeguridad,
  ajusteDelTest,
  explicarAjuste,
  semanasEntre,
};
