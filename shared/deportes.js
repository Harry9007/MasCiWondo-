// Todo lo que es propio de un deporte, agrupado: grados, plantilla de cada día, pruebas específicas
// del test inicial y ejercicio que la refuerza. El motor, las reglas de carga, el test general y
// los permisos no dependen de él. Para agregar otro deporte se empieza por aquí.
const { GRADOS } = require("./grados");

// `series` reemplaza el rango del catálogo solo para ese día.
const RECORTADO = [2, 3];
const PLANTILLA_COMBATE = {
  1: [{ codigo: "pies_aro_ap_chagi" }, { codigo: "pateo_salto_reactivo" }],
  2: [
    { codigo: "movilidad_unilateral", series: RECORTADO },
    { codigo: "impulso_banco_unilateral", series: RECORTADO },
    { codigo: "saltos_balon_medicinal", series: RECORTADO },
    { codigo: "sentadilla_bulgara", series: RECORTADO },
    { codigo: "disco_apoyo_unilateral", series: RECORTADO },
    { codigo: "desplazamiento_lateral_reactivo", series: RECORTADO },
  ],
  3: [{ codigo: "pliometria_cajon" }, { codigo: "tactica_linea_escudo" }],
  4: [
    { codigo: "pliometria_discos", series: [1, 2], nota: "Microdosis de saltos" },
    { codigo: "pies_aro_ap_chagi", nota: "A intervalos" },
    { codigo: "movilidad_unilateral", series: RECORTADO },
  ],
};

const PLANTILLA_POOMSAE = {
  1: [{ codigo: "poomsae_control" }, { codigo: "movilidad_unilateral", series: RECORTADO }],
  2: [
    { codigo: "poomsae_control", series: RECORTADO },
    { codigo: "movilidad_unilateral", series: RECORTADO },
    { codigo: "sentadilla_bulgara", series: RECORTADO },
    { codigo: "disco_apoyo_unilateral", series: RECORTADO },
  ],
  3: [{ codigo: "poomsae_control" }, { codigo: "disco_apoyo_unilateral", series: RECORTADO }],
  4: [
    { codigo: "poomsae_control" },
    { codigo: "movilidad_unilateral", series: RECORTADO },
    { codigo: "sentadilla_bulgara", series: RECORTADO },
  ],
};

// Trabajo suave que completa la duración de la sesión, según el día y en orden de preferencia.
// Es técnica, movilidad, estabilidad y táctica sin saltos ni peso.
const COMPLEMENTOS_COMBATE = {
  1: ["tecnica_pateo_control", "desplazamientos_guardia", "movilidad_general", "defensa_contraataque", "estabilidad_tronco", "tactica_distancia"],
  2: ["movilidad_general", "desplazamientos_guardia", "estabilidad_tronco", "tecnica_pateo_control", "tactica_distancia", "defensa_contraataque"],
  3: ["tactica_distancia", "defensa_contraataque", "movilidad_general", "desplazamientos_guardia", "estabilidad_tronco", "tecnica_pateo_control"],
  4: ["desplazamientos_guardia", "estabilidad_tronco", "tactica_distancia", "movilidad_general", "tecnica_pateo_control", "defensa_contraataque"],
};
const COMPLEMENTOS_POOMSAE = {
  1: ["poomsae_por_partes", "posiciones_basicas", "movilidad_general", "patadas_lentas_equilibrio", "estabilidad_tronco", "poomsae_ritmo"],
  2: ["movilidad_general", "posiciones_basicas", "estabilidad_tronco", "poomsae_por_partes", "poomsae_ritmo", "patadas_lentas_equilibrio"],
  3: ["poomsae_ritmo", "patadas_lentas_equilibrio", "movilidad_general", "poomsae_por_partes", "estabilidad_tronco", "posiciones_basicas"],
  4: ["posiciones_basicas", "estabilidad_tronco", "poomsae_por_partes", "movilidad_general", "patadas_lentas_equilibrio", "poomsae_ritmo"],
};

const DEPORTES = {
  taekwondo: {
    nombre: "Taekwondo",
    grados: GRADOS,
    plantilla: (modalidad) => (modalidad === "poomsae" ? PLANTILLA_POOMSAE : PLANTILLA_COMBATE),
    complementos: (modalidad) => (modalidad === "poomsae" ? COMPLEMENTOS_POOMSAE : COMPLEMENTOS_COMBATE),
    refuerzoEspecifico: (modalidad) =>
      modalidad === "poomsae" ? "poomsae_control" : "pies_aro_ap_chagi",
    pruebaEspecifica: {
      nombre: "Patadas alternadas en 10 segundos",
      instruccion:
        "En guardia, haz bandal chagi a la altura del tronco, una con cada pierna, lo más rápido que puedas con buena " +
        "técnica. Usa un saco o escudo si tienes, o hazlo al aire; repítelo igual la próxima vez. Cuenta el total de las dos piernas.",
      capacidad: "la velocidad de pateo",
    },
    pruebaLados: {
      nombre: "Patadas por pierna en 10 segundos",
      instruccion:
        "Ahora con una sola pierna: primero la izquierda, descansa y luego la derecha. " +
        "Solo sirve para ver si una pierna va más atrás que la otra.",
      capacidad: "la pierna más débil",
    },
  },
};
const DEPORTE_INICIAL = "taekwondo";

const deporteDe = (codigo) => DEPORTES[codigo] ?? DEPORTES[DEPORTE_INICIAL];

module.exports = { DEPORTES, DEPORTE_INICIAL, deporteDe };
