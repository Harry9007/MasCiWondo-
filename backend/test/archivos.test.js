const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const sql = require("../scripts/generarSqlBiblioteca");

const RAIZ = path.resolve(__dirname, "../..");
const leer = (ruta) => fs.readFileSync(ruta, "utf8").replace(/\r\n/g, "\n");

function archivosJs(carpeta) {
  return fs.readdirSync(carpeta, { withFileTypes: true }).flatMap((e) => {
    const ruta = path.join(carpeta, e.name);
    if (e.isDirectory()) return e.name === "node_modules" ? [] : archivosJs(ruta);
    return e.name.endsWith(".js") ? [ruta] : [];
  });
}

test("sintaxis: compilan los JS del servidor, compartidos y pantallas", () => {
  // periodizationService.js es un módulo ES antiguo que nadie carga.
  const omitidos = ["periodizationService.js"];
  for (const carpeta of ["backend/src", "backend/scripts", "shared", "frontend"]) {
    for (const ruta of archivosJs(path.join(RAIZ, carpeta))) {
      if (omitidos.includes(path.basename(ruta))) continue;
      assert.doesNotThrow(
        () => new vm.Script(`(function(){${leer(ruta)}\n})`, { filename: ruta }),
        ruta
      );
    }
  }
});

test("SQL: la semilla está al día con la biblioteca", () => {
  assert.equal(leer(sql.RUTA_SEMILLA), sql.generarSemilla());
});

test("pantallas: las plantillas escapan y el CSV no deja fórmulas", () => {
  const contexto = vm.createContext({ Intl, URL });
  vm.runInContext(leer(path.join(RAIZ, "frontend/web/js/interfaz.js")), contexto);
  vm.runInContext(leer(path.join(RAIZ, "frontend/web/js/csv.js")), contexto);
  vm.runInContext(leer(path.join(RAIZ, "frontend/web/js/fichaClub.js")), contexto);
  const evaluar = (codigo) => String(vm.runInContext(codigo, contexto));
  assert.equal(
    evaluar('html`<p title="${\'"><b>\'}">${[html`<i>${"<"}</i>`, null, false, 0]}</p>`'),
    '<p title="&quot;&gt;&lt;b&gt;"><i>&lt;</i>0</p>'
  );
  for (const celda of ["=1+1", "+1", "-1", "@A1", "  =1", "\t=1"]) {
    assert.ok(evaluar(`celdaCSV(${JSON.stringify(celda)})`).startsWith("\"'"), celda);
  }
  assert.equal(evaluar("celdaCSV('di \"hola\"')"), '"di ""hola"""');
  const ficha = evaluar(
    "htmlFichaClub({ nombre: '<img src=x>', enlace: 'javascript:alert(1)', descripcion: '<script>', telefono: '+57 300' })"
  );
  assert.ok(!/<img|<script|javascript:/.test(ficha));
});

test("pantallas: cada página carga archivos que existen", () => {
  for (const vista of ["web", "mobile"]) {
    const carpeta = path.join(RAIZ, "frontend", vista);
    for (const pagina of fs.readdirSync(carpeta).filter((f) => f.endsWith(".html"))) {
      const rutas = [...leer(path.join(carpeta, pagina)).matchAll(/(?:src|href)="(\.[^"?#]+)"/g)];
      for (const [, ruta] of rutas) {
        assert.ok(fs.existsSync(path.join(carpeta, ruta)), `${vista}/${pagina}: ${ruta}`);
      }
    }
  }
});

test("pantallas: se escapa el texto y solo se enlazan videos https", () => {
  const contexto = vm.createContext({ URL });
  vm.runInContext(leer(path.join(RAIZ, "frontend/web/js/ejercicioDetalle.js")), contexto);
  const html = contexto.htmlGuiaEjercicio({
    correccion_tecnica: "<img src=x onerror=alert(1)>",
    video_url: "javascript:alert(1)",
  });
  assert.ok(html.includes("&lt;img"));
  assert.ok(!html.includes("<img") && !html.includes("<a "));
  assert.equal(contexto.urlVideoSegura("http://ejemplo.com/v"), "");
  assert.equal(contexto.urlVideoSegura("https://ejemplo.com/v"), "https://ejemplo.com/v");
});
