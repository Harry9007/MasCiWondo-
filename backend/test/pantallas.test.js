// Ningún estado de cuenta puede volver a esconder los datos del perfil ni el campo del código.
// Pinta las pantallas reales con un documento mínimo, sin navegador.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const JS = path.resolve(__dirname, "../../frontend/web/js");

function pantalla(archivos, pagina) {
  const elementos = {};
  const elemento = () => ({
    innerHTML: "", hidden: false, dataset: {}, classList: { contains: () => false, add() {}, toggle() {} },
    addEventListener() {}, querySelector: () => elemento(), querySelectorAll: () => [],
  });
  const almacen = { getItem: () => null, setItem() {}, removeItem() {} };
  const document = {
    body: elemento(), getElementById: (id) => (elementos[id] ??= elemento()),
    querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, documentElement: elemento(),
  };
  const window = {
    location: { pathname: `/frontend/web/${pagina}`, search: "" }, matchMedia: () => ({ matches: true, addEventListener() {} }), addEventListener() {},
  };
  const contexto = vm.createContext({
    Intl, URL, URLSearchParams, console, document, window, localStorage: almacen, sessionStorage: almacen, setTimeout,
  });
  for (const archivo of archivos) {
    let codigo = fs.readFileSync(path.join(JS, archivo), "utf8");
    if (archivo === "navegacion.js") codigo += "\niniciarPagina = async () => {}; peticionAPI = async () => ({ deportistas: [] });";
    vm.runInContext(codigo, contexto, { filename: archivo });
  }
  return { elementos, correr: (codigo, datos) => ((contexto.datos = datos), vm.runInContext(codigo, contexto)) };
}

const REQUISITOS = (faltan = []) => ["edad", "grado", "seminario", "foto"].map((codigo) => ({ codigo, nombre: codigo, cumple: !faltan.includes(codigo) }));
const BASE = {
  rol: "entrenador", nombre: "Ana Prueba", email: "ana@prueba.test", edad: 30, fecha_nacimiento: "1996-01-01", grado: "2dan",
  grado_nombre: "Segundo dan", modalidad: "kyorugi", nivel: "competitivo", clubes_activos: false,
  seminarios: [], revision: null, puede_usar_codigos: false, puede_pasar_a_deportista: false,
};
const ESTADOS = {
  incompleto: { habilitacion: { estado: "sin_seminario", mensaje: "Falta un seminario." }, requisitos: REQUISITOS(["seminario", "foto"]) },
  "grado menor": { habilitacion: { estado: "insuficiente", mensaje: "Debes ser cinturón negro." }, requisitos: REQUISITOS(["grado"]) },
  "en revisión": { habilitacion: { estado: "en_revision", mensaje: "En revisión." }, revision: { estado: "pendiente" }, requisitos: REQUISITOS() },
  rechazado: { habilitacion: { estado: "rechazado", mensaje: "No aprobado." }, revision: { estado: "rechazada", motivo: "Foto borrosa" }, requisitos: REQUISITOS() },
  aprobado: { habilitacion: { estado: "habilitado", mensaje: null }, puede_usar_codigos: true, requisitos: REQUISITOS() },
};

test("Mis deportistas: el campo del código aparece en todos los estados", async () => {
  for (const [nombre, cambios] of Object.entries(ESTADOS)) {
    const p = pantalla(["api.js", "interfaz.js", "navegacion.js", "entrenador.js"], "entrenador.html");
    await p.correr("pintarLista(datos)", { ...BASE, ...cambios });
    const texto = String(p.elementos.app.innerHTML);
    assert.match(texto, /Agregar deportista con código[^]*name="codigo"/, nombre);
    const apagado = /<fieldset[^>]*disabled/.test(texto);
    assert.equal(apagado, nombre !== "aprobado", nombre);
    if (apagado) assert.ok(texto.includes(cambios.habilitacion.mensaje) && texto.includes("./perfil.html"), nombre);
  }
});

test("código pegado: se reconoce dentro del mensaje y con cualquier escritura", () => {
  const { correr } = pantalla(["api.js", "interfaz.js", "navegacion.js", "entrenador.js"], "entrenador.html");
  assert.equal(correr("soloCodigo(datos)", "Mi código es ABCDE-23456, dura 7 días"), "ABCDE-23456");
  assert.equal(correr("soloCodigo(datos)", " abcde 23456 "), "abcde 23456");
});

test("perfil: los datos, el estado y la contraseña aparecen en todos los estados", () => {
  const ARCHIVOS = ["api.js", "interfaz.js", "navegacion.js", "seminarios.js", "perfil.js"];
  for (const [nombre, cambios] of Object.entries(ESTADOS)) {
    const p = pantalla(ARCHIVOS, "perfil.html");
    const usuario = { ...BASE, ...cambios };
    const filas = Object.fromEntries(p.correr("filasDeDatos(datos)", usuario));
    assert.deepEqual([filas.Nombre, filas.Correo, filas.Edad, filas["Cinturón"], filas.Modalidad], ["Ana Prueba", "ana@prueba.test", "30 años", "Segundo dan", "Kyorugi"]);
    p.correr("pintarEstado(datos); pintarClave(datos)", usuario);
    const estado = String(p.elementos["panel-estado"].innerHTML);
    assert.equal(p.elementos["panel-estado"].hidden, false, nombre);
    for (const { codigo, cumple } of usuario.requisitos) {
      if (cumple || codigo === "foto") continue; // la foto se pide cuando ya hay seminario
      assert.ok(estado.includes(`data-resolver="${codigo}"`), `${nombre}: ${codigo}`);
    }
    assert.equal(estado.includes("Foto borrosa"), nombre === "rechazado");
    assert.match(String(p.elementos["panel-clave"].innerHTML), /Cambiar contraseña/);
  }
});

test("restablecer.html: no carga nada de otros sitios ni manda la dirección a nadie", () => {
  const pagina = fs.readFileSync(path.join(JS, "../restablecer.html"), "utf8");
  assert.ok(!/(src|href)="(https?:)?\/\//.test(pagina));
  assert.match(pagina, /name="referrer" content="no-referrer"/);
});
