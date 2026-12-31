// Aviso de privacidad, permiso del adulto responsable y borrado de la cuenta.
const { errorHttp } = require("./sesionEjerciciosService");
const { texto } = require("./validacion");
const { cerrarAccesosDelEntrenador } = require("./compartirService");
const { calcularEdad } = require("../../../shared/perfilDeportista");
const { CONFIG_ENTRENAMIENTO } = require("../../../shared/configEntrenamiento");

// Cambiarla cuando cambie frontend/web/privacidad.html: a todos se les pide aceptar de nuevo.
const VERSION_AVISO = "2026-12";

const esMenor = (nacimiento) => {
  const edad = calcularEdad(nacimiento);
  return edad !== null && edad < CONFIG_ENTRENAMIENTO.mayoriaEdad;
};

/** Qué le falta aceptar a esta persona, o null. */
function pendiente(u) {
  const aviso = u.privacidad_version !== VERSION_AVISO;
  const acudiente = esMenor(u.fecha_nacimiento) && !u.acudiente_en;
  return aviso || acudiente ? { aviso, acudiente } : null;
}

function leerAceptacion(body) {
  if (body.acepta_privacidad !== true) {
    throw errorHttp(400, "Para usar el programa debes aceptar el aviso de privacidad. Si no ves la casilla, vuelve a cargar la página.");
  }
  return { privacidad_version: VERSION_AVISO, privacidad_en: new Date() };
}

/** Con una fecha de menor de edad hace falta el permiso, salvo que ya esté dado. */
function leerAcudiente(body, nacimiento, yaDado = false) {
  if (!esMenor(nacimiento) || yaDado) return {};
  const nombre = texto(body.acudiente_nombre, "Nombre del adulto responsable", 120);
  if (!nombre || body.acudiente_autoriza !== true) {
    throw errorHttp(400, "Eres menor de 18 años: tu mamá, tu papá o tu acudiente debe escribir su nombre y dar su permiso.");
  }
  return { acudiente_nombre: nombre, acudiente_en: new Date() };
}

// Sin esto no se usa el programa. Quedan libres ver el perfil, aceptar, salir y borrar la cuenta.
function exigirPrivacidad(req, res, next) {
  if (!pendiente(req.usuario)) return next();
  res.status(403).json({ error: "Antes de seguir, vuelve a cargar la página y acepta el aviso de privacidad." });
}

/**
 * Borra a la persona y todo lo suyo. Los planes que un entrenador hizo para otra persona son de esa
 * persona: se conservan a su nombre. Usar dentro de una transacción.
 */
async function borrarCuenta(conn, id) {
  const [admins] = await conn.query("SELECT usuario_id FROM administradores FOR UPDATE");
  if (admins.length === 1 && admins[0].usuario_id === id) {
    throw errorHttp(409, "Eres el único administrador. Primero haz administradora a otra cuenta.");
  }
  await cerrarAccesosDelEntrenador(conn, id);
  await conn.query(
    "UPDATE macrociclos SET creador_id = practicante_id WHERE creador_id = ? AND practicante_id IS NOT NULL AND practicante_id <> ?",
    [id, id]
  );
  // Antes que la cuenta: al borrarla estas filas quedarían sin dueño, a la vista de quien hizo el plan.
  await conn.query("DELETE FROM sesiones WHERE practicante_id = ?", [id]);
  await conn.query("DELETE FROM macrociclos WHERE practicante_id = ? OR creador_id = ?", [id, id]);
  await conn.query("DELETE FROM usuarios WHERE id = ?", [id]); // lo demás se borra en cascada
}

module.exports = { VERSION_AVISO, pendiente, leerAceptacion, leerAcudiente, exigirPrivacidad, borrarCuenta };
