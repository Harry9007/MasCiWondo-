// Grados de Taekwondo, de menor a mayor. Este es el único lugar que hay que editar.
// No cambiar los `codigo`: quedan guardados en la base de datos.

// Desde esta edad cumplida se usan los cinturones estándar y el negro con su dan.
// Antes: los colores hasta rojo, con puntas opcionales, y poom en lugar de dan.
const EDAD_ESTANDAR = 15;

// Requisitos de todo entrenador. El programa no los verifica: los revisa quien aprueba en el club.
const REGLAS_ENTRENADOR = {
  // Desde rojo (también con poom) la cuenta funciona de una vez y puede crear un club.
  directoDesde: "2gup",
  // Desde azul, sin llegar a rojo, necesita la autorización de un club.
  autorizadoDesde: "4gup",
  // Para autorizar a otro entrenador sin ser el responsable del club. El poom no alcanza.
  autorizaDesde: "1dan",
  // Años cumplidos. null = sin edad mínima.
  edadMinima: 18,
  // Seminarios de entrenador o juez, departamentales o nacionales. Los declara cada persona.
  seminariosMinimos: 1,
};

// Sin clubes: solo cinturón negro (desde 1.er dan; el poom debe convertirse antes), sin que un
// grado menor pueda pedir autorización.
const REGLAS_SOLO_NEGRO = { ...REGLAS_ENTRENADOR, directoDesde: "1dan", autorizadoDesde: "1dan" };

const ORDINALES = ["1.er", "2.º", "3.er", "4.º", "5.º", "6.º", "7.º", "8.º", "9.º"];
const EDAD_CUARTO_DAN = 18;
// Edad habitual de cada dan (del 1.º al 9.º). Con menos solo se pide verificarlo: quien
// viene de poom puede tener 2.º o 3.er dan desde los 15.
const EDAD_HABITUAL_DAN = [15, 16, 18, 21, 25, 30, 36, 36, 36];

// `desde` y `hasta`: edad cumplida en que se puede elegir (`hasta` no se incluye).
// `base`: grado que cuenta para cargas y permisos, si no es el mismo.
const punta = (codigo, nombre, base) => ({ codigo, nombre, base, hasta: EDAD_ESTANDAR });
const GRADOS = [
  { codigo: "10gup", nombre: "Blanco" },
  punta("9gup", "Blanco punta amarilla", "10gup"),
  { codigo: "8gup", nombre: "Amarillo" },
  punta("7gup", "Amarillo punta verde", "8gup"),
  { codigo: "6gup", nombre: "Verde" },
  punta("5gup", "Verde punta azul", "6gup"),
  { codigo: "4gup", nombre: "Azul" },
  punta("3gup", "Azul punta roja", "4gup"),
  { codigo: "2gup", nombre: "Rojo" },
  punta("1gup", "Rojo punta negra", "2gup"),
  // El poom tiene códigos propios para no confundirlo nunca con un dan.
  ...[1, 2, 3].flatMap((n) => {
    const nombre = `${ORDINALES[n - 1]} poom`;
    return [
      { codigo: `${n}poom`, nombre, base: "2gup", hasta: EDAD_ESTANDAR },
      {
        codigo: `${n}poom_pend`,
        nombre: `${nombre}, conversión pendiente`,
        base: "2gup",
        desde: EDAD_ESTANDAR,
      },
    ];
  }),
  ...ORDINALES.map((ordinal, i) => ({
    codigo: `${i + 1}dan`,
    nombre: `Negro, ${ordinal} dan`,
    desde: i + 1 >= 4 ? EDAD_CUARTO_DAN : EDAD_ESTANDAR,
    edad_habitual: EDAD_HABITUAL_DAN[i],
  })),
];

const buscarGrado = (codigo) => GRADOS.find((g) => g.codigo === codigo);
const esPoom = (codigo) => /^\dpoom$/.test(codigo ?? "");

// Posición en la lista (0 = principiante) o -1 si no existe.
const ordenGrado = (codigo) => GRADOS.findIndex((g) => g.codigo === codigo);

// Un poom que llegó a los 15 sigue siendo poom hasta que la persona confirme la conversión.
const nombreGrado = (codigo, edad = null) =>
  buscarGrado(esPoom(codigo) && edad >= EDAD_ESTANDAR ? `${codigo}_pend` : codigo)?.nombre ?? null;

function gradoValido(codigo, edad) {
  const grado = buscarGrado(codigo);
  if (!grado || edad === null) return false;
  return edad >= (grado.desde ?? 0) && edad < (grado.hasta ?? Infinity);
}

// Se permite, pero conviene verificarlo.
const gradoPocoHabitual = (codigo, edad) =>
  gradoValido(codigo, edad) && edad < (buscarGrado(codigo).edad_habitual ?? 0);

/**
 * Grado que cuenta para cargas y permisos. Un dan guardado sin la edad para tenerlo vale
 * como rojo antes de los 15 y como 1.er dan después.
 */
function gradoEfectivo(codigo, edad = null) {
  const grado = buscarGrado(codigo);
  if (!grado) return null;
  if (grado.base) return grado.base;
  if (edad !== null && edad < (grado.desde ?? 0)) return edad < EDAD_ESTANDAR ? "2gup" : "1dan";
  return grado.codigo;
}

// "directo", "con_autorizacion", "insuficiente", "sin_grado" o "sin_edad".
function nivelEntrenador(codigo, edad = null, reglas = REGLAS_ENTRENADOR) {
  const orden = ordenGrado(gradoEfectivo(codigo, edad));
  if (orden < 0) return "sin_grado";
  if (reglas.edadMinima !== null && edad !== null && edad < reglas.edadMinima) return "sin_edad";
  if (orden >= ordenGrado(reglas.directoDesde)) return "directo";
  if (orden >= ordenGrado(reglas.autorizadoDesde)) return "con_autorizacion";
  return "insuficiente";
}

const puedeAutorizar = (codigo, edad = null) =>
  ordenGrado(gradoEfectivo(codigo, edad)) >= ordenGrado(REGLAS_ENTRENADOR.autorizaDesde);

// Lista para las pantallas, que muestran las opciones según la edad.
const opcionesGrado = (reglas) =>
  GRADOS.map(({ base, ...g }) => ({ ...g, entrenador: nivelEntrenador(g.codigo, null, reglas) }));
const OPCIONES_GRADO = opcionesGrado(REGLAS_ENTRENADOR);

module.exports = {
  GRADOS,
  EDAD_ESTANDAR,
  REGLAS_ENTRENADOR,
  REGLAS_SOLO_NEGRO,
  OPCIONES_GRADO,
  opcionesGrado,
  buscarGrado,
  esPoom,
  ordenGrado,
  nombreGrado,
  gradoValido,
  gradoPocoHabitual,
  gradoEfectivo,
  nivelEntrenador,
  puedeAutorizar,
};
