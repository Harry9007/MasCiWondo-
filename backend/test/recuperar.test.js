// ¿Olvidaste tu contraseña? Con proveedores de correo simulados: nunca sale un correo real.
// Mismas reglas que integracion.test.js: solo MySQL local y desechable.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");

const PUERTO = process.env.TEST_DB_PORT;
const BASE = "masciwondo_prueba_clave";
const WEB = "https://programa.test/frontend/web";
Object.assign(process.env, {
  DB_HOST: "127.0.0.1", DB_PORT: PUERTO || "1", DB_USER: "root", DB_PASSWORD: "", DB_NAME: BASE, DB_SSL: "false",
  CLUBES_ACTIVOS: "", MAIL_PROVIDER: "", RESEND_API_KEY: "re_prueba", BREVO_API_KEY: "bv_prueba", MAIL_FROM: "yo@dominio.test",
  ADMIN_NOTIFY_EMAIL: "", APP_URL: `${WEB}/`, RESEND_API_URL: "http://127.0.0.1:1/", BREVO_API_URL: "http://127.0.0.1:1/", RENDER: "",
});
const leer = (ruta) => fs.readFileSync(path.resolve(__dirname, "../..", ruta), "utf8").replace(/\r\n/g, "\n");
const prueba = (nombre, fn) => test(nombre, { skip: !PUERTO && "requiere TEST_DB_PORT" }, fn);

let root, pool, servidor, url, proveedor;
let correos = [];
let responde = [200, {}];
const registros = [];

test.before(async () => {
  if (!PUERTO) return;
  root = await require("mysql2/promise").createConnection({ host: "127.0.0.1", port: Number(PUERTO), user: "root", multipleStatements: true });
  await root.query(`DROP DATABASE IF EXISTS ${BASE}`);
  await root.query(leer("database/schema.sql").replaceAll("taekwondo_periodizacion", BASE));
  proveedor = http.createServer((req, res) => {
    let cuerpo = "";
    req.on("data", (d) => (cuerpo += d));
    req.on("end", () => {
      const c = JSON.parse(cuerpo);
      correos.push({ para: c.to[0].email ?? c.to[0], asunto: c.subject, texto: c.textContent ?? c.text, brevo: "api-key" in req.headers });
      res.writeHead(responde[0]).end(JSON.stringify(responde[1]));
    });
  });
  await new Promise((r) => proveedor.listen(0, "127.0.0.1", r));
  process.env.RESEND_API_URL = process.env.BREVO_API_URL = `http://127.0.0.1:${proveedor.address().port}/`;
  pool = require("../src/config/db");
  assert.equal(pool.pool.config.connectionConfig.host, "127.0.0.1");
  assert.equal(pool.pool.config.connectionConfig.database, BASE);
  servidor = require("../src/server").listen(0, "127.0.0.1");
  await new Promise((r) => servidor.once("listening", r));
  url = `http://127.0.0.1:${servidor.address().port}/api`;
  for (const nivel of ["log", "warn", "error"]) {
    const original = console[nivel];
    console[nivel] = (...partes) => (registros.push(partes.join(" ")), original(...partes));
  }
});
test.after(async () => {
  if (!PUERTO) return;
  servidor?.close();
  proveedor?.close();
  await pool?.end();
  await root.query(`DROP DATABASE IF EXISTS ${BASE}`);
  await root.end();
});

let ip = 0;
async function api(metodo, ruta, { token, body, cabeceras = {} } = {}) {
  const r = await fetch(url + ruta, {
    method: metodo,
    headers: { "Content-Type": "application/json", "cf-connecting-ip": `10.0.0.${ip}`, ...(token && { Authorization: `Bearer ${token}` }), ...cabeceras },
    body: body && JSON.stringify(body),
  });
  return { s: r.status, d: await r.json() };
}
const post = (ruta, body, cabeceras) => api("POST", ruta, { body, cabeceras });
let n = 0;
async function cuenta(rol = "practicante") {
  const email = `p${++n}@prueba.test`;
  const { d } = await post("/auth/registro", {
    nombre: "Persona Secreta", email, password: "clave-vieja", acepta_privacidad: true, rol,
    ...(rol === "entrenador" && { fecha_nacimiento: "1990-01-01", grado: "2dan", modalidad: "kyorugi", nivel: "competitivo" }),
  });
  return { email, token: d.token, id: d.usuario.id };
}
const esperar = async (condicion) => {
  for (let i = 0; i < 200; i++) {
    const valor = await condicion();
    if (valor) return valor;
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error("no llegó a tiempo");
};
const olvide = (email, cabeceras) => post("/auth/clave/olvide", { email }, cabeceras);
async function pedir(email, cabeceras) {
  correos = [];
  assert.equal((await olvide(email, cabeceras)).s, 200);
  const correo = await esperar(() => correos.find((c) => /contraseña nueva/.test(c.asunto)));
  return { ...correo, token: /#([0-9a-f]{64})\b/.exec(correo.texto)[1] };
}
const restablecer = (token, nueva = "clave-nueva") => post("/auth/clave/restablecer", { token, nueva });
const entrar = (email, password) => post("/auth/login", { email, password });

prueba("recuperar: correo, un solo uso, cierra sesiones y no cambia nada más", async () => {
  for (const rol of ["practicante", "entrenador"]) {
    ip++;
    const c = await cuenta(rol);
    await pool.query("INSERT INTO administradores (usuario_id) VALUES (?)", [c.id]);
    const foto = async () => (await pool.query("SELECT u.*, a.usuario_id admin FROM usuarios u LEFT JOIN administradores a ON a.usuario_id = u.id WHERE u.id = ?", [c.id]))[0][0];
    const antes = await foto();
    // Un Host falso no cambia la dirección del enlace.
    const correo = await pedir(` ${c.email.toUpperCase()} `, { "X-Forwarded-Host": "malo.test", Origin: "https://malo.test", Referer: "https://malo.test/" });
    assert.equal(correo.para, c.email);
    assert.ok(correo.texto.includes(`${WEB}/restablecer.html#${correo.token}`));
    assert.ok(!/malo\.test|Persona Secreta/.test(correo.texto));
    const [[fila]] = await pool.query("SELECT *, TIMESTAMPDIFF(SECOND, UTC_TIMESTAMP(), expira_en) / 60 AS minutos FROM enlaces_clave WHERE usuario_id = ?", [c.id]);
    assert.ok(!JSON.stringify(fila).includes(correo.token)); // solo el hash
    assert.ok(fila.minutos > 28 && fila.minutos <= 30, String(fila.minutos));

    assert.equal((await restablecer(correo.token, "corta")).s, 400); // no gasta el enlace
    correos = [];
    const r = await restablecer(correo.token);
    assert.equal(r.s, 200);
    assert.deepEqual(Object.keys(r.d), ["mensaje"]); // no inicia sesión
    assert.equal((await api("GET", "/auth/perfil", { token: c.token })).s, 401);
    assert.equal((await entrar(c.email, "clave-vieja")).s, 401);
    assert.equal((await entrar(c.email, "clave-nueva")).s, 200);
    const aviso = await esperar(() => correos.find((x) => /cambió/.test(x.asunto)));
    assert.ok(!/Persona Secreta|clave-nueva|#/.test(aviso.texto));
    assert.equal((await restablecer(correo.token, "otra-clave")).s, 400); // usado
    const despues = await foto();
    assert.ok(despues.correo_confirmado_en); // el enlace llegó a su correo: queda confirmado
    assert.deepEqual({ ...despues, password_hash: "", correo_confirmado_en: null }, { ...antes, password_hash: "" });
  }
});

prueba("recuperar: vencido, reemplazado, inventado y anulado al cambiar la clave", async () => {
  ip++;
  const c = await cuenta();
  const uno = await pedir(c.email);
  const dos = await pedir(c.email);
  assert.equal((await restablecer(uno.token)).s, 400);
  await pool.query("UPDATE enlaces_clave SET expira_en = DATE_SUB(UTC_TIMESTAMP(), INTERVAL 1 SECOND) WHERE usuario_id = ?", [c.id]);
  assert.equal((await restablecer(dos.token)).s, 400);
  for (const malo of ["f".repeat(64), "", undefined, { a: 1 }, ["x"]]) assert.equal((await restablecer(malo)).s, 400);
  const tres = await pedir(c.email);
  await api("POST", "/auth/clave", { token: c.token, body: { actual: "clave-vieja", nueva: "clave-propia" } });
  assert.equal((await restablecer(tres.token)).s, 400);
  assert.equal((await entrar(c.email, "clave-propia")).s, 200);
  // Dos a la vez: solo uno.
  const d = await cuenta();
  const { token } = await pedir(d.email);
  const estados = await Promise.all([restablecer(token, "clave-larga-a"), restablecer(token, "clave-larga-b")]);
  assert.deepEqual(estados.map((e) => e.s).sort(), [200, 400]);
});

prueba("recuperar: no se sabe si el correo existe, y hay límite por correo y por IP", async () => {
  ip++;
  const c = await cuenta();
  correos = [];
  const [existe, no] = [await olvide(c.email), await olvide("nadie@prueba.test")];
  assert.deepEqual(existe, no);
  assert.equal(existe.d.mensaje, "Si hay una cuenta con ese correo, te enviamos un enlace.");
  await esperar(() => correos.length === 1);
  assert.equal((await olvide("sin-arroba")).s, 400);
  // El límite por correo no distingue si existe, ni depende de la IP.
  for (const email of [c.email, "nadie@prueba.test"]) {
    for (let i = 0; i < 2; i++) assert.equal((await olvide(email, { "cf-connecting-ip": `10.1.0.${i}` })).s, 200);
    assert.equal((await olvide(email, { "cf-connecting-ip": "10.1.0.9" })).s, 429);
  }
  for (let i = 0; i < 20; i++) assert.equal((await olvide(`ip${i}@prueba.test`, { "cf-connecting-ip": "10.2.0.1" })).s, 200);
  assert.equal((await olvide("otro@prueba.test", { "cf-connecting-ip": "10.2.0.1" })).s, 429);
  const malos = { "cf-connecting-ip": "10.3.0.1" };
  for (let i = 0; i < 20; i++) await post("/auth/clave/restablecer", { token: "a".repeat(64), nueva: "clave-nueva" }, malos);
  assert.equal((await post("/auth/clave/restablecer", { token: "a".repeat(64), nueva: "clave-nueva" }, malos)).s, 429);
});

prueba("recuperar: ambos proveedores, caídas, sin configurar y aviso al administrador", async (t) => {
  ip++;
  const admin = await cuenta();
  await pool.query("INSERT INTO administradores (usuario_id) VALUES (?)", [admin.id]);
  const problema = async () => (await api("GET", "/admin/correo", { token: admin.token })).d.problema;
  const inicial = { ...process.env };
  t.after(() => Object.assign(process.env, inicial));
  const falloDe = async (variables, [estado, cuerpo] = [200, {}]) => {
    Object.assign(process.env, inicial, variables);
    responde = [estado, cuerpo];
    const c = await cuenta();
    const r = await olvide(c.email);
    assert.deepEqual([r.s, r.d.mensaje], [200, "Si hay una cuenta con ese correo, te enviamos un enlace."]);
    const fila = await esperar(async () => (await pool.query("SELECT enviado_en, fallo FROM enlaces_clave WHERE usuario_id = ? AND (enviado_en IS NOT NULL OR fallo IS NOT NULL)", [c.id]))[0][0]);
    assert.ok(!/@|Persona/.test(fila.fallo ?? ""));
    return fila.fallo;
  };
  const brevo = { MAIL_PROVIDER: "brevo" };
  correos = [];
  assert.equal(await falloDe(brevo, [201, { messageId: "1" }]), null);
  assert.equal(correos.at(-1).brevo, true);
  assert.equal(await problema(), null);
  assert.equal(await falloDe({}), null);
  assert.equal(correos.at(-1).brevo, false);

  ip++;
  assert.match(await falloDe(brevo, [401, { code: "unauthorized", message: "Key not found" }]), /clave no es válida/);
  assert.match(await problema(), /clave no es válida/);
  assert.match(await falloDe({}, [403, { name: "validation_error", message: "The x@y.test domain is not verified" }]), /no está verificado/);
  assert.match(await falloDe({ RESEND_API_URL: "http://127.0.0.1:1/" }), /no se pudo conectar/);
  assert.match(await falloDe({ RESEND_API_KEY: "" }), /falta configurar RESEND_API_KEY/);
  assert.match(await problema(), /falta configurar RESEND_API_KEY/);
  assert.match(await falloDe({ APP_URL: "" }), /APP_URL/);
  assert.match(await problema(), /APP_URL/);
  Object.assign(process.env, inicial, { MAIL_FROM: "" });
  assert.match(await problema(), /solo te llegan a ti/);
  assert.equal((await api("GET", "/admin/correo", { token: (await cuenta()).token })).s, 403);
  // Nada de esto deja correos, claves ni enlaces en los registros.
  assert.ok(!/@prueba|[0-9a-f]{64}|re_prueba|bv_prueba|clave-/.test(registros.join("\n")), registros.join("\n"));
});

prueba("correo sin activar en Brevo: todo lo demás sigue funcionando", async (t) => {
  ip++;
  const inicial = { ...process.env };
  t.after(() => Object.assign(process.env, inicial));
  Object.assign(process.env, { MAIL_PROVIDER: "brevo", ADMIN_NOTIFY_EMAIL: "yo@dominio.test" });
  responde = [403, { code: "permission_denied", message: "Your SMTP account is not yet activated" }];
  correos = [];
  const admin = await cuenta();
  await pool.query("INSERT INTO administradores (usuario_id) VALUES (?)", [admin.id]);
  const delAdmin = async (ruta) => (await api("GET", ruta, { token: admin.token })).d;
  const antes = (await delAdmin("/avisos")).entrenadores_por_revisar;

  const e = await cuenta("entrenador");
  assert.equal((await entrar(e.email, "clave-vieja")).s, 200);
  const seminarios = [{ tipo: "entrenador", nivel: "nacional", entidad: "Liga", fecha: "2024-05-01", certificado: "" }];
  const { d } = await api("PUT", "/auth/perfil", { token: e.token, body: { seminarios } });
  const parte = (marca, texto) => Buffer.concat([Buffer.from([0xff, marca, 0, texto.length + 2]), Buffer.from(texto, "latin1")]);
  const foto = Buffer.concat([Buffer.from([0xff, 0xd8]), parte(0xe0, "JFIF\0datos"), parte(0xdb, "tabla"), parte(0xda, "inicio"), Buffer.from([1, 2, 0xff, 0xd9])]);
  const subida = await fetch(`${url}/certificados/${d.usuario.seminarios[0].id}`, {
    method: "PUT", headers: { Authorization: `Bearer ${e.token}`, "Content-Type": "image/jpeg" }, body: foto,
  });
  assert.equal(subida.status, 200);
  await esperar(() => correos.some((c) => /entrenador por revisar/.test(c.asunto))); // se intentó y Brevo lo rechazó
  assert.equal((await delAdmin("/avisos")).entrenadores_por_revisar, antes + 1);
  const { pendientes } = await delAdmin("/admin/revisiones");
  assert.equal(pendientes.length, antes + 1);
  const aprobar = await api("POST", `/admin/revisiones/${pendientes.at(-1).id}/aprobar`, { token: admin.token, body: {} });
  assert.equal(aprobar.s, 200);

  const r = await olvide(e.email);
  assert.deepEqual([r.s, r.d.mensaje], [200, "Si hay una cuenta con ese correo, te enviamos un enlace."]);
  await esperar(async () => /todavía no activa/.test((await delAdmin("/admin/correo")).problema));
  const { restablecer: comando } = require("../scripts/restablecerClave");
  const token = /#([0-9a-f]{64})/.exec(await comando(pool, e.email, async () => true))[1];
  assert.equal((await restablecer(token)).s, 200);
  assert.equal((await entrar(e.email, "clave-nueva")).s, 200);
});

prueba("restablecer-clave: crea el enlace solo con confirmación y nunca una contraseña", async (t) => {
  ip++;
  const { restablecer: comando } = require("../scripts/restablecerClave");
  const c = await cuenta();
  assert.match(await comando(pool, "nadie@prueba.test", async () => true), /No hay ninguna cuenta/);
  assert.match(await comando(pool, c.email, async () => false), /Cancelado/);
  assert.equal((await pool.query("SELECT COUNT(*) n FROM enlaces_clave WHERE usuario_id = ?", [c.id]))[0][0].n, 0);
  const salida = await comando(pool, c.email, async () => true);
  const token = /restablecer\.html#([0-9a-f]{64})/.exec(salida)[1];
  assert.equal((await entrar(c.email, "clave-vieja")).s, 200); // todavía no cambia nada
  assert.equal((await restablecer(token)).s, 200);
  assert.equal((await entrar(c.email, "clave-nueva")).s, 200);
  process.env.RENDER = "true";
  t.after(() => (process.env.RENDER = ""));
  assert.match(await comando(pool, c.email, async () => true), /solo se usa en tu equipo/);
});
