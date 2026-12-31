const { buscarUsuarioPorToken } = require("../services/accesoService");
const { habilitacion } = require("../services/entrenadorService");

// La identidad y el rol salen siempre de aquí (req.usuario), nunca del cuerpo ni la URL.
async function exigirSesion(req, res, next) {
  try {
    const token = /^Bearer ([0-9a-f]{64})$/.exec(req.get("authorization") || "")?.[1];
    const usuario = token ? await buscarUsuarioPorToken(token) : null;
    if (!usuario) {
      return res.status(401).json({ error: "Inicia sesión para continuar" });
    }
    req.usuario = usuario;
    req.token = token;
    next();
  } catch (error) {
    next(error);
  }
}

const exigirRol = (rol) => (req, res, next) => {
  if (req.usuario.rol === rol) return next();
  const error = req.usuario.es_entrenador
    ? `Estás en otro perfil. Cambia a ${rol === "entrenador" ? "Entrenador" : "Deportista"} para hacer esto.`
    : "Tu tipo de cuenta no puede hacer esto";
  res.status(403).json({ error });
};

/**
 * Un entrenador sin habilitar puede consultar, y crear o cambiar solo lo que no es de nadie más:
 * sus propios entrenamientos y sus modelos. `esSuyo(req)` lo decide en cada ruta.
 */
const exigirHabilitadoSalvo = (esSuyo) => async (req, res, next) => {
  try {
    if (req.usuario.rol !== "entrenador" || req.method === "GET") return next();
    const { estado, mensaje } = habilitacion(req.usuario);
    if (estado === "habilitado" || (await esSuyo(req))) return next();
    res.status(403).json({ error: mensaje });
  } catch (error) {
    next(error);
  }
};
const exigirEntrenadorHabilitado = exigirHabilitadoSalvo(() => false);

module.exports = { exigirSesion, exigirRol, exigirHabilitadoSalvo, exigirEntrenadorHabilitado };
