const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const path = require("node:path");
const { promisify } = require("node:util");
const ejecutar = promisify(require("node:child_process").execFile);

// Ejecuta `npm run probar-correo` contra un Resend simulado; las variables van siempre
// puestas para que backend/.env no las llene.
test("probar-correo: explica el motivo sin mostrar claves ni correos", async (t) => {
  let respuesta;
  let recibido;
  const falso = http.createServer((req, res) => {
    let cuerpo = "";
    req.on("data", (d) => (cuerpo += d));
    req.on("end", () => {
      recibido = { ...req.headers, ...JSON.parse(cuerpo) };
      res.writeHead(respuesta[0]).end(typeof respuesta[1] === "string" ? respuesta[1] : JSON.stringify(respuesta[1]));
    });
  });
  await new Promise((r) => falso.listen(0, "127.0.0.1", r));
  t.after(() => falso.close());

  const probar = async (estado, cuerpo, variables = {}, ...argumentos) => {
    respuesta = [estado, cuerpo];
    recibido = null;
    const env = {
      ...process.env, MAIL_PROVIDER: "", BREVO_API_KEY: "", RESEND_API_KEY: "re_secreta", ADMIN_NOTIFY_EMAIL: "yo@privado.test", MAIL_FROM: "", APP_URL: "",
      RESEND_API_URL: `http://127.0.0.1:${falso.address().port}/`, BREVO_API_URL: `http://127.0.0.1:${falso.address().port}/`, ...variables,
    };
    const guion = path.join(__dirname, "../scripts/probarCorreo.js");
    const r = await ejecutar(process.execPath, [guion, ...argumentos], { env }).catch((error) => error);
    const salida = r.stdout + r.stderr;
    assert.ok(!/re_secreta|bv_secreta|privado|dominio\.test/.test(salida), salida);
    return salida;
  };
  const error = (name, message) => ({ statusCode: 403, name, message });

  assert.match(
    await probar(403, error("validation_error", "You can only send testing emails to your own email address (otro@privado.test).")),
    /Remitente: el de prueba[^]*No se envió: con el remitente de prueba solo se puede escribir al correo con el que abriste/
  );
  assert.match(
    await probar(403, error("validation_error", "The dominio.test domain is not verified."), { MAIL_FROM: "a@dominio.test" }),
    /Remitente: uno propio[^]*dominio del remitente no está verificado/
  );
  for (const [estado, nombre, mensaje] of [
    [401, "validation_error", "API key is invalid"], [403, "restricted_api_key", "API key is not active"],
    [403, "suspended_api_key", "This API key is suspended"],
  ]) assert.match(await probar(estado, error(nombre, mensaje)), /la clave no es válida o no está activa/);
  assert.match(await probar(429, error("rate_limit_exceeded", "yo@privado.test")), /Resend respondió rate_limit_exceeded\./);
  assert.match(await probar(403, "error code: 1010"), /Resend respondió http_403\./);
  assert.match(await probar(500, error("yo@privado.test", "x")), /Resend respondió http_500\./);

  // Espacios y comillas sobrantes; MAIL_FROM en blanco usa el remitente de prueba.
  assert.match(
    await probar(200, {}, { RESEND_API_KEY: ' "re_secreta" ', ADMIN_NOTIFY_EMAIL: "' yo@privado.test '", MAIL_FROM: '" "' }),
    /Remitente: el de prueba[^]*Correo enviado/
  );
  assert.deepEqual(
    [recibido.authorization, recibido.to, recibido.from, recibido["user-agent"]],
    ["Bearer re_secreta", ["yo@privado.test"], "onboarding@resend.dev", "MasCiWondo/1.0"]
  );

  // A otra persona
  assert.match(await probar(200, {}, {}, "otra@privado.test"), /Destinatario: el que escribiste[^]*Correo enviado/);
  assert.deepEqual(recibido.to, ["otra@privado.test"]);

  // Brevo
  const brevo = { MAIL_PROVIDER: "Brevo", BREVO_API_KEY: "bv_secreta", MAIL_FROM: "Mi Dojang <yo@privado.test>" };
  assert.match(await probar(201, { messageId: "1" }, brevo), /Proveedor: Brevo[^]*Correo enviado/);
  assert.deepEqual(
    [recibido["api-key"], recibido.authorization, recibido.sender, recibido.to, typeof recibido.textContent],
    ["bv_secreta", undefined, { name: "Mi Dojang", email: "yo@privado.test" }, [{ email: "yo@privado.test" }], "string"]
  );
  for (const [estado, code, message, motivo] of [
    [401, "unauthorized", "Key not found", /la clave no es válida/],
    [401, "unauthorized", "We have detected you are using an unrecognised IP address 1.2.3.4", /bloqueó la dirección IP/],
    [400, "invalid_parameter", "sender yo@privado.test is not valid", /remitente no está verificado en Brevo/],
    [403, "permission_denied", "Unable to send email. Your SMTP account is not yet activated. Contact us at yo@privado.test", /^[^]*No se envió: Brevo todavía no activa/],
    [403, "permission_denied", "otra cosa yo@privado.test", /permission_denied\. Lo más probable/],
    [402, "not_enough_credits", "x", /se acabaron los envíos/], [500, "x@privado.test", "yo@privado.test", /Brevo respondió http_500\./],
  ]) assert.match(await probar(estado, { code, message }, brevo), motivo);
  assert.match(await probar(200, {}, { ...brevo, MAIL_FROM: "" }), /falta configurar MAIL_FROM\./);
  assert.match(await probar(200, {}, { MAIL_PROVIDER: "otro" }), /falta configurar MAIL_PROVIDER/);

  assert.match(await probar(200, {}, { ADMIN_NOTIFY_EMAIL: '""' }), /falta configurar ADMIN_NOTIFY_EMAIL\./);
  assert.equal(recibido, null);
});
