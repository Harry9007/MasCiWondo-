const { Router } = require("express");
const {
  registrarUsuario,
  iniciarSesion,
  cerrarSesion,
  verPerfil,
  actualizarPerfil,
  pedirOtraRevision,
  pasarADeportista,
  agregarPerfilEntrenador,
  cambiarPerfil,
  cambiarClave,
  olvideMiClave,
  restablecer,
  listarGrados,
  aceptarPrivacidad,
  verPrivacidad,
  borrarMiCuenta,
  pedirConfirmacion,
  confirmarCorreo
} = require("../controllers/authController");
const { exigirSesion, exigirRol } = require("../middleware/autenticacion");

const { exigirPrivacidad } = require("../services/privacidadService");

const router = Router();

// Públicas: registro, login, recuperar la contraseña y la lista fija de grados para el formulario.
router.post("/registro", registrarUsuario);
router.post("/login", iniciarSesion);
router.post("/clave/olvide", olvideMiClave);
router.post("/clave/restablecer", restablecer);
router.get("/grados", listarGrados);
router.get("/privacidad", verPrivacidad);
router.post("/correo/confirmar", confirmarCorreo);

router.post("/logout", exigirSesion, cerrarSesion);
router.get("/perfil", exigirSesion, verPerfil);
router.post("/privacidad", exigirSesion, aceptarPrivacidad);
router.post("/borrar-cuenta", exigirSesion, borrarMiCuenta);
router.post("/correo/enlace", exigirSesion, pedirConfirmacion);
router.put("/perfil", exigirSesion, exigirPrivacidad, actualizarPerfil);
router.post("/clave", exigirSesion, cambiarClave);
router.post("/revision", exigirSesion, exigirRol("entrenador"), pedirOtraRevision);
router.post("/pasar-a-deportista", exigirSesion, exigirRol("entrenador"), pasarADeportista);
router.post("/perfil-entrenador", exigirSesion, exigirPrivacidad, agregarPerfilEntrenador);
router.post("/cambiar-perfil", exigirSesion, cambiarPerfil);

module.exports = router;
