const test = require("node:test");
const assert = require("node:assert/strict");
const g = require("../../shared/grados");
const { calcularEdad, reglasDeCarga } = require("../../shared/perfilDeportista");

const validos = (edad) => g.GRADOS.filter((x) => g.gradoValido(x.codigo, edad)).map((x) => x.codigo);
const COLORES = ["10gup", "8gup", "6gup", "4gup", "2gup"];
const PUNTAS = ["9gup", "7gup", "5gup", "3gup", "1gup"];
const dan = (n) => `${n}dan`;

test("grados: opciones según la edad, justo hasta el día en que cumple 15", () => {
  const vispera = calcularEdad("2012-03-10", "2027-03-09");
  const cumple = calcularEdad("2012-03-10", "2027-03-10");
  assert.deepEqual(validos(vispera).sort(), [...COLORES, ...PUNTAS, "1poom", "2poom", "3poom"].sort());
  const estandar = [...COLORES, "1poom_pend", "2poom_pend", "3poom_pend", dan(1), dan(2), dan(3)];
  assert.deepEqual(validos(cumple).sort(), estandar.sort());
  assert.deepEqual(validos(17).sort(), estandar.sort());
  assert.ok(g.gradoValido("4dan", 18) && g.gradoValido("9dan", 18));
  assert.deepEqual(validos(null), []);
});

test("grados: el dan poco habitual se avisa sin bloquear", () => {
  assert.ok(g.gradoPocoHabitual("3dan", 15) && g.gradoPocoHabitual("7dan", 35));
  assert.ok(!g.gradoPocoHabitual("3dan", 18) && !g.gradoPocoHabitual("1dan", 15) && !g.gradoPocoHabitual("7dan", 36));
});

test("grados: permisos de entrenador de cada grado", () => {
  const esperado = {
    insuficiente: ["10gup", "9gup", "8gup", "7gup", "6gup", "5gup"],
    con_autorizacion: ["4gup", "3gup"],
    directo: ["2gup", "1gup", "1poom", "3poom_pend", "1dan", "9dan"],
  };
  for (const [nivel, codigos] of Object.entries(esperado)) {
    for (const c of codigos) assert.equal(g.nivelEntrenador(c, 40), nivel, c);
  }
  for (const c of ["2gup", "1gup", "3poom", "3poom_pend"]) assert.ok(!g.puedeAutorizar(c, 40), c);
  assert.ok(g.puedeAutorizar("1dan", 40) && !g.puedeAutorizar("1dan", 14));
  assert.equal(g.nivelEntrenador(null, 40), "sin_grado");
  const cumple = (hoy) => calcularEdad("2008-12-30", hoy);
  assert.equal(g.nivelEntrenador("2gup", cumple("2026-12-29")), "sin_edad");
  assert.equal(g.nivelEntrenador("2gup", cumple("2026-12-30")), "directo");
  const sinMinimo = { ...g.REGLAS_ENTRENADOR, edadMinima: null };
  assert.equal(g.nivelEntrenador("2gup", 10, sinMinimo), "directo");
});

test("grados: carga de cada color, punta, poom y dan", () => {
  const regla = (grado, edad = 22) => reglasDeCarga({ edad, grado, nivel: "competitivo" });
  for (const c of ["10gup", "9gup", "8gup", "7gup"]) assert.deepEqual(regla(c), { restringido: true, extremo: "bajo" }, c);
  for (const c of ["6gup", "5gup", "4gup", "3gup"]) assert.deepEqual(regla(c), { restringido: false, extremo: "bajo" }, c);
  for (const c of ["2gup", "1gup", "1poom", "2poom_pend", "1dan", "9dan"]) {
    assert.deepEqual(regla(c), { restringido: false, extremo: "alto" }, c);
    assert.equal(regla(c, 17).extremo, "bajo");
    assert.equal(regla(c, 36).extremo, "bajo");
  }
  for (const c of ["2gup", "3poom", "1dan"]) assert.deepEqual(regla(c, 13), { restringido: true, extremo: "bajo" }, c);
  assert.equal(regla("3poom", 14).extremo, "bajo");
});

test("grados: el poom no se confunde con el dan y conserva su nombre al cumplir 15", () => {
  assert.equal(g.nombreGrado("1poom", 14), "1.er poom");
  assert.equal(g.nombreGrado("1poom", 15), "1.er poom, conversión pendiente");
  assert.equal(g.nombreGrado("1dan", 15), "Negro, 1.er dan");
  assert.ok(g.GRADOS.every((x) => x.codigo.length <= 10));
  assert.equal(new Set(g.GRADOS.map((x) => x.nombre)).size, g.GRADOS.length);
});
