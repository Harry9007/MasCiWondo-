// Envía un correo de prueba con lo configurado en backend/.env.
// Uso, desde backend/: npm run probar-correo              (al administrador)
//                      npm run probar-correo -- correo    (a otra persona, para ver si le llega)
require("dotenv").config();
const { estadoCorreo, enviarCorreo } = require("../src/services/correoService");

const destinatario = process.argv[2]?.trim();
const { proveedor, remitentePropio } = estadoCorreo();
console.log(`Proveedor: ${proveedor ?? "ninguno"}.`);
console.log(remitentePropio ? "Remitente: uno propio, el de MAIL_FROM." : "Remitente: el de prueba de Resend.");
console.log(destinatario ? "Destinatario: el que escribiste." : "Destinatario: el administrador.");

enviarCorreo("MasCiWondo: prueba", "Este es un correo de prueba de MasCiWondo. Si lo lees, los avisos llegan bien.", destinatario || undefined)
  .then(() => {
    console.log("Correo enviado. Revisa la bandeja y la carpeta de spam.");
    if (proveedor === "Brevo") {
      console.log("Si no llega, mira en Brevo los registros de correos transaccionales: ahí dice si lo bloqueó, por ejemplo por un remitente sin verificar.");
    }
  })
  .catch((error) => {
    console.error(`No se envió: ${error.message}.`);
    process.exitCode = 1;
  });
