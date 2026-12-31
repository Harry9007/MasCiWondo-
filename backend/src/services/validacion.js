const { errorHttp } = require("./sesionEjerciciosService");
const { esFechaIso } = require("../../../shared/perfilDeportista");

// Validadores de lo que llega del navegador. Lanzan un error 400 con texto claro.
const vacio = (valor) => valor === undefined || valor === null || valor === "";

function texto(valor, campo, maximo, { requerido = false } = {}) {
  if (!vacio(valor) && typeof valor !== "string") throw errorHttp(400, `${campo}: valor inválido`);
  const limpio = (valor ?? "").trim();
  if (requerido && !limpio) throw errorHttp(400, `${campo}: es obligatorio`);
  if (limpio.length > maximo) throw errorHttp(400, `${campo}: máximo ${maximo} caracteres`);
  return limpio || null;
}

function entero(valor, campo, minimo, maximo, { requerido = false } = {}) {
  if (vacio(valor)) {
    if (requerido) throw errorHttp(400, `${campo}: es obligatorio`);
    return null;
  }
  const numero = typeof valor === "object" ? NaN : Number(valor);
  if (!Number.isInteger(numero) || numero < minimo || numero > maximo) {
    throw errorHttp(400, `${campo}: debe ser un número entero entre ${minimo} y ${maximo}`);
  }
  return numero;
}

function fecha(valor, campo, { requerido = false } = {}) {
  if (vacio(valor)) {
    if (requerido) throw errorHttp(400, `${campo}: es obligatoria`);
    return null;
  }
  if (!esFechaIso(valor)) throw errorHttp(400, `${campo}: usa el formato AAAA-MM-DD`);
  return valor;
}

function opcion(valor, campo, permitidas) {
  if (!permitidas.includes(valor)) throw errorHttp(400, `${campo}: opción inválida`);
  return valor;
}

const idRuta = (valor) => entero(valor, "ID", 1, 2147483647, { requerido: true });

module.exports = { texto, entero, fecha, opcion, idRuta };
