const express = require("express");
const pool = require("../config/db");
const { exigirRol } = require("../middleware/autenticacion");
const { JOIN_AUTORIZACION, CAMPOS_HABILITACION, puedeVerFotos } = require("../services/entrenadorService");
const { limpiarImagen } = require("../services/imagenService");
const { crearLimite } = require("../services/limiteIntentos");
const { errorHttp } = require("../services/sesionEjerciciosService");
const { guardarFoto, borrarFoto } = require("../services/seminariosService");
const { esAdministrador } = require("../services/solicitudesClubService");
const { anularRevision, sincronizarRevision, notificarRevision } = require("../services/revisionService");
const { CLUBES_ACTIVOS } = require("../config/funciones");
const { enTransaccion } = require("../services/transaccion");
const { idRuta } = require("../services/validacion");

const TAMANO_FOTO = 1.5 * 1024 * 1024;
const limiteEnvios = crearLimite(20);

const router = express.Router();
const soloEntrenador = exigirRol("entrenador");

function limitarEnvios(req, res, next) {
  if (limiteEnvios.bloqueado(req.usuario.id)) {
    return res.status(429).json({ error: "Enviaste muchas fotos. Espera 15 minutos." });
  }
  limiteEnvios.fallar(req.usuario.id);
  next();
}

/**
 * La ven su dueño y el administrador, solo mientras lo revisa. Con los clubes activos, también
 * quien puede aprobarlo en el club donde está o pidió entrar. Para los demás no existe.
 */
async function puedeVer(usuario, seminarioId) {
  const [[dueno]] = await pool.query(
    `SELECT u.id, u.rol, u.grado, u.fecha_nacimiento, u.club_id, u.club_estado, ${CAMPOS_HABILITACION},
            c.responsable_id,
            EXISTS (SELECT 1 FROM solicitudes_club p WHERE p.solicitante_id = u.id AND p.estado = 'pendiente') AS en_revision
     FROM seminarios_entrenador s JOIN usuarios u ON u.id = s.usuario_id ${JOIN_AUTORIZACION}
     LEFT JOIN clubes c ON c.id = u.club_id WHERE s.id = ?`,
    [seminarioId]
  );
  if (!dueno) return false;
  if (dueno.id === usuario.id) return true;
  if (CLUBES_ACTIVOS && dueno.club_id !== null && dueno.club_id === usuario.club_id) {
    if (puedeVerFotos(usuario, dueno.responsable_id === usuario.id, dueno)) return true;
  }
  const enRevision =
    (dueno.rol === "entrenador" && dueno.revision_estado === "pendiente") || (CLUBES_ACTIVOS && Boolean(dueno.en_revision));
  return enRevision && esAdministrador(pool, usuario.id);
}

// Cambiar o borrar una foto que ya estaba pide otra revisión; poner la primera, no.
async function cambiarFoto(usuarioId, trabajo) {
  const revisionId = await enTransaccion(async (conn) => {
    const yaTenia = await trabajo(conn);
    await anularRevision(conn, usuarioId, { soloAgregado: !yaTenia });
    return sincronizarRevision(conn, usuarioId);
  });
  notificarRevision(pool, revisionId);
}

router.get("/:id", async (req, res, next) => {
  try {
    const id = idRuta(req.params.id);
    const [[foto]] = (await puedeVer(req.usuario, id))
      ? await pool.query("SELECT imagen, tipo FROM certificados_foto WHERE seminario_id = ?", [id])
      : [[]];
    if (!foto) throw errorHttp(404, "La foto no existe");
    res.set({
      "Content-Type": foto.tipo,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'",
    });
    res.send(foto.imagen);
  } catch (error) {
    next(error);
  }
});

router.put(
  "/:id",
  soloEntrenador,
  limitarEnvios,
  express.raw({ type: "image/*", limit: TAMANO_FOTO }),
  async (req, res, next) => {
    try {
      const id = idRuta(req.params.id);
      const foto = limpiarImagen(req.body);
      await cambiarFoto(req.usuario.id, (conn) => guardarFoto(conn, req.usuario.id, id, foto));
      res.json({ mensaje: "Foto guardada" });
    } catch (error) {
      next(error);
    }
  }
);

router.delete("/:id", soloEntrenador, async (req, res, next) => {
  try {
    const id = idRuta(req.params.id);
    await cambiarFoto(req.usuario.id, (conn) => borrarFoto(conn, req.usuario.id, id));
    res.json({ mensaje: "Foto borrada" });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
