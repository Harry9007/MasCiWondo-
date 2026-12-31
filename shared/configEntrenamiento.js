// Ajustes generales de carga: el único lugar que hay que tocar para cambiarla.
const CONFIG_ENTRENAMIENTO = {
  // Zona horaria del dojang: define qué día es "hoy" para edades y rutinas.
  zonaHoraria: "America/Bogota",

  // PROVISIONAL: el entrenador debe validar estas reglas de edad, grado y nivel.
  // Los cinturones usan los códigos de shared/grados.js; una punta cuenta como su color.
  perfil: {
    // Basta con cumplir una para no hacer alto impacto ni usar peso externo.
    restriccion: {
      edadMinima: 14, // menores de esta edad
      edadMaxima: 50, // mayores de esta edad
      gradoInicialHasta: "8gup", // de blanco a amarillo, con sus puntas
      niveles: ["iniciacion"],
    },
    // Hay que cumplir todas para usar el extremo alto de series y trabajo. Si falta
    // un dato, o el plan no tiene deportista, se usa el extremo bajo.
    extremoAlto: {
      edadMinima: 18,
      edadMaxima: 35,
      gradoDesde: "2gup", // rojo y negro
      niveles: ["competitivo"],
    },
  },

  // PROVISIONAL: vuelta después de una pausa. Primero semanas suaves (carga mínima, sin
  // alto impacto) y luego semanas de subida, en las que el tope llega poco a poco al 100 %.
  retorno: {
    volumenInicial: 50,
    intensidadInicial: 60,
    semanas: {
      "3_12m": { suaves: 3, subida: 3 },
      mas_1a: { suaves: 6, subida: 6 },
    },
  },

  // PROVISIONAL: menor de esta edad y sin club, entrena sin alto impacto ni peso externo.
  mayoriaEdad: 18,

  // PROVISIONAL: con menos semanas que estas hasta el torneo se avisa. La carga no se comprime.
  semanasMinimasTorneo: 6,
  diasDescargaTorneo: 7,

  // PROVISIONAL: test inicial. El usuario debe validar todos estos valores. No son tablas
  // oficiales ni normales por edad: solo sirven para comparar a una persona consigo misma.
  test: {
    // Parte del propio máximo que se usa en los ejercicios comparables, sin pasar nunca del
    // rango del ejercicio que le toca por edad, grado y nivel.
    porcentajeMaximo: { bajo: 0.5, alto: 0.7 },
    // Punto de comparación entre pruebas distintas: `referencia` vale 1 y cada `escala` suma
    // o resta 1. La capacidad con el valor más bajo recibe algo más de trabajo. Las que no
    // tienen `escala` solo sirven para comparar con el propio historial.
    referencias: {
      flexiones: { referencia: 30, escala: 30 }, // en 1 minuto
      sentadillas: { referencia: 60, escala: 60 }, // en 1 minuto
      plancha: { referencia: 90, escala: 90 },
      flexibilidad: { referencia: 0, escala: 20 },
      // Patadas en 10 s alternando piernas. Desde 18 es "regular" en hombres (17 en mujeres) en
      // Santos y otros, Kinesiology 51(2019)2:213-218, con competidores y golpeando un muñeco.
      // La escala es corta porque entre poco y mucho hay pocas patadas de diferencia.
      especifica: { referencia: 18, escala: 9 },
      salto: { referencia: 150 },
    },
    // Buen resultado: llegar en promedio a esta parte de las referencias. Permite el extremo
    // alto solo a quien ya lo tiene permitido por edad, grado y nivel.
    parteParaAlto: 0.7,
    // Con menos pruebas no se comparan capacidades ni se permite el extremo alto.
    pruebasMinimas: 3,
    // Diferencia clara entre piernas: al menos estas patadas y esta proporción.
    diferenciaLados: { minima: 2, proporcion: 0.15 },
    // Lo que no puede ser un resultado real.
    limites: {
      flexiones: [0, 120],
      sentadillas: [0, 120],
      plancha_seg: [0, 900],
      flexibilidad_cm: [-50, 40],
      patadas: [0, 60],
      patadas_izq: [0, 40],
      patadas_der: [0, 40],
      salto_cm: [10, 350],
    },
    semanasRepetir: [6, 8], // cuándo se sugiere repetirlo
    semanasVigencia: 16, // más viejo que esto ya no cuenta
    calentamientoSegundos: 300,
    descansoSegundos: 90,
  },

  // PROVISIONAL: duración de las sesiones, en minutos.
  duracion: {
    opciones: [60, 75, 90],
    normal: 60,
    // En descarga, con molestia o restricción, en menores de edad y al volver de una pausa no pasa de esto.
    maximaSuave: 60,
    // En las semanas suaves después de estas pausas se busca una sesión más corta.
    corta: { minutos: 40, pausas: ["mas_1a"] },
    // Los ejercicios que completan el tiempo nunca pasan de esta intensidad.
    intensidadComplemento: 60,
    // Para calcular cuánto dura lo que no está escrito en tiempo.
    segundosRepeticion: 4,
    segundosSalto: 3,
    segundosPoomsae: 75,
    variantes: 3,
    segundosCambio: 60, // pasar de un ejercicio a otro
    segundosSinDato: 45,
  },

  // Series según el volumen de la semana (microciclo).
  volumenBajo: 55, // con este volumen o menos: una serie menos
  volumenAlto: 84, // con este volumen o más: una serie más, sin pasar del máximo
  factorSeriesDescarga: 0.65,

  // Con esta intensidad o más se usa la pausa larga del rango.
  intensidadPausaLarga: 85,

  // Días calendario mínimos entre el Día 2 y el Día 3 (2 = un día libre en medio).
  diferenciaMinimaDias2y3: 2,

  // Ajuste único cuando se reporta fatiga.
  rpeFatigaAlta: 8,
  factorVolumenFatiga: 0.6,
  factorPausaFatiga: 1.35,
};

module.exports = { CONFIG_ENTRENAMIENTO };
