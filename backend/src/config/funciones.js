// Interruptores de partes del programa. Se leen al arrancar el servidor.

// Apagado, el programa funciona solo con deportistas y entrenadores unidos por un código: ninguna
// ruta de clubes responde y pertenecer a uno no da acceso a nada. Sus datos se conservan.
// Encendido, vuelven los clubes con sus reglas (grado, aprobación del club) y no se revisan más
// entrenadores para usar códigos.
const CLUBES_ACTIVOS = (process.env.CLUBES_ACTIVOS ?? "").trim().toLowerCase() === "true";

module.exports = { CLUBES_ACTIVOS };
