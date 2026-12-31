// Límite sencillo de intentos fallidos, en memoria del servidor.
const VENTANA_MS = 15 * 60 * 1000;
const MAXIMO_CLAVES = 10000;

function crearLimite(maximo, { ventanaMs = VENTANA_MS, ahora = Date.now } = {}) {
  const fallos = new Map();

  function vigente(clave) {
    const registro = fallos.get(clave);
    if (registro && registro.hasta <= ahora()) {
      fallos.delete(clave);
      return null;
    }
    return registro || null;
  }

  return {
    bloqueado: (clave) => (vigente(clave)?.cantidad ?? 0) >= maximo,
    fallar(clave) {
      if (fallos.size >= MAXIMO_CLAVES) {
        for (const k of [...fallos.keys()]) vigente(k);
        if (fallos.size >= MAXIMO_CLAVES) fallos.delete(fallos.keys().next().value);
      }
      const registro = vigente(clave) || { cantidad: 0, hasta: ahora() + ventanaMs };
      registro.cantidad++;
      fallos.set(clave, registro);
    },
    limpiar: (clave) => fallos.delete(clave),
  };
}

// Render recibe las visitas a través de Cloudflare, que informa aquí la dirección real.
const ipCliente = (req) => req.get("cf-connecting-ip") || req.ip;

module.exports = { crearLimite, ipCliente };
