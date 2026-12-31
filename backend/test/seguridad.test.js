// Revisión de seguridad: límites, contraseñas, errores, privacidad, menores, borrar cuenta y correo.
// Mismas reglas que integracion.test.js: solo MySQL local y desechable.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");

const PUERTO = process.env.TEST_DB_PORT;
const BASE = "masciwondo_prueba_seguridad";
Object.assign(process.env, {
  DB_HOST: "127.0.0.1", DB_PORT: PUERTO || "1", DB_USER: "root", DB_PASSWORD: "", DB_NAME: BASE, DB_SSL: "false",
  CLUBES_ACTIVOS: "", MAIL_PROVIDER: "", RESEND_API_KEY: "re_prueba", BREVO_API_KEY: "", MAIL_FROM: "yo@dominio.test",
  ADMIN_NOTIFY_EMAIL: "", APP_URL: "https://programa.test/web/", RESEND_API_URL: "http://127.0.0.1:1/", BREVO_API_URL: "http://127.0.0.1:1/",
  RENDER: "", CONFIRMAR_CORREO: "", CONTACTO_PRIVACIDAD: "",
});
const leer = (ruta) => fs.readFileSync(path.resolve(__dirname, "../..", ruta), "utf8").replace(/\r\n/g, "\n");
const { hoyIso } = require("../../shared/perfilDeportista");
const HOY = hoyIso();
const sumarDias = (dia, n) => new Date(Date.parse(dia) + n * 86400000).toISOString().slice(0, 10);
const NINO = `${Number(HOY.slice(0, 4)) - 11}-01-01`;
const DATOS = {
  fecha_nacimiento: "2000-01-01", grado: "1dan", modalidad: "kyorugi", nivel: "competitivo",
  pausa_entrenamiento: "activo", dias_disponibles: 3, lesion: "no",
};
const PERMISO = { acudiente_nombre: "Mamá de Leo", acudiente_autoriza: true };
const CLAVE = "clave-de-prueba";
const PLAN = { titulo: "Plan", fecha_inicio: HOY, fecha_fin: sumarDias(HOY, 20), dias_entrenamiento: ["lunes", "miercoles", "viernes"], datos_confirmados: true };

const prueba = (nombre, fn) => test(nombre, { skip: !PUERTO && "requiere TEST_DB_PORT" }, fn);
let root, pool, servidor, url, proveedor;
let correos = [];
let red = 0;
let n = 0;

async function api(estado, metodo, ruta, quien, body, ip = `10.9.0.${++red % 250}`) {
  const r = await fetch(url + ruta, {
    method: metodo,
    headers: { "Content-Type": "application/json", "cf-connecting-ip": ip, ...(quien && { Authorization: `Bearer ${quien.token}` }) },
    body: typeof body === "string" ? body : body && JSON.stringify(body),
  });
  const d = await r.json();
  assert.equal(r.status, estado, `${metodo} ${ruta}: ${r.status} ${JSON.stringify(d).slice(0, 300)}`);
  return d;
}
const nueva = (extra) => ({ nombre: `Persona ${++n}`, email: `s${n}@prueba.test`, password: CLAVE, acepta_privacidad: true, rol: "practicante", ...extra });
async function cuenta(extra = {}) {
  const datos = nueva(extra);
  const d = await api(201, "POST", "/auth/registro", null, datos);
  return { token: d.token, id: d.usuario.id, email: datos.email, usuario: d.usuario };
}
async function deportista() {
  const d = await cuenta();
  await api(200, "PUT", "/auth/perfil", d, DATOS);
  return d;
}
const filas = async (sql, ...valores) => (await pool.query(sql, valores))[0];
const esperar = async (condicion) => {
  for (let i = 0; i < 200; i++) {
    const valor = condicion();
    if (valor) return valor;
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error("no llegó a tiempo");
};

test.before(async () => {
  if (!PUERTO) return;
  root = await require("mysql2/promise").createConnection({ host: "127.0.0.1", port: Number(PUERTO), user: "root", multipleStatements: true });
  await root.query(`DROP DATABASE IF EXISTS ${BASE}`);
  await root.query(leer("database/schema.sql").replaceAll("taekwondo_periodizacion", BASE));
  await root.query(leer("database/seed_taekwondo.sql"));
  proveedor = http.createServer((req, res) => {
    let cuerpo = "";
    req.on("data", (d) => (cuerpo += d));
    req.on("end", () => (correos.push(JSON.parse(cuerpo)), res.end("{}")));
  });
  await new Promise((r) => proveedor.listen(0, "127.0.0.1", r));
  process.env.RESEND_API_URL = `http://127.0.0.1:${proveedor.address().port}/`;
  pool = require("../src/config/db");
  assert.equal(pool.pool.config.connectionConfig.host, "127.0.0.1");
  assert.equal(pool.pool.config.connectionConfig.database, BASE);
  servidor = require("../src/server").listen(0, "127.0.0.1");
  await new Promise((r) => servidor.once("listening", r));
  url = `http://127.0.0.1:${servidor.address().port}/api`;
});
test.after(async () => {
  if (!PUERTO) return;
  servidor?.close();
  proveedor?.close();
  await pool?.end();
  await root.query(`DROP DATABASE IF EXISTS ${BASE}`);
  await root.end();
});

prueba("planes: una duración enorme se rechaza de una vez, y la normal funciona", async () => {
  const d = await deportista();
  for (const fin of ["2500-01-01", "9999-12-31", sumarDias(HOY, 372)]) {
    const inicio = Date.now();
    assert.match((await api(400, "POST", "/macrociclos/generar", d, { ...PLAN, fecha_fin: fin })).error, /máximo 52 semanas/);
    assert.ok(Date.now() - inicio < 1000);
  }
  await api(400, "POST", "/macrociclos/generar", d, { ...PLAN, titulo: "x".repeat(161) });
  await api(400, "POST", "/macrociclos/generar", d, { ...PLAN, fecha_fin: { a: 1 } });
  await api(201, "POST", "/macrociclos/generar", d, PLAN);
});

prueba("contraseñas: las fáciles no se aceptan, y las que ya existían siguen sirviendo", async () => {
  for (const password of ["corta12", "12345678", "aaaaaaaaaa", "Password123", "taekwondo2026", "x".repeat(201), 12345678]) {
    await api(400, "POST", "/auth/registro", null, nueva({ password }));
  }
  const d = await cuenta();
  await pool.query("UPDATE usuarios SET password_hash = ? WHERE id = ?", [require("../src/services/claveService").hashPassword("123456"), d.id]);
  await api(200, "POST", "/auth/login", null, { email: d.email, password: "123456" });
});

prueba("errores: no muestran detalles de la base ni de las librerías", async (t) => {
  assert.doesNotMatch((await api(400, "POST", "/auth/login", null, '{"email": malo')).error, /JSON|token|position/i);
  const d = await deportista();
  const original = pool.query;
  t.mock.method(console, "error", () => {});
  pool.query = function (sql, ...resto) {
    if (/FROM macrociclos/.test(sql.sql ?? sql)) throw Object.assign(new Error("Table 'secreta.tabla' SELECT"), { code: "ER_X", sqlMessage: "secreta" });
    return original.call(this, sql, ...resto);
  };
  try {
    const r = await api(500, "GET", "/macrociclos", d);
    assert.deepEqual(Object.keys(r), ["error"]);
    assert.match(r.error, /Algo falló en el servidor/);
  } finally {
    pool.query = original;
  }
});

prueba("registro: máximo 30 cuentas por hora desde una red, contando correos repetidos", async () => {
  const ip = "10.99.0.1";
  const repetida = nueva();
  await api(201, "POST", "/auth/registro", null, repetida, ip);
  for (let i = 0; i < 29; i++) await api(409, "POST", "/auth/registro", null, repetida, ip);
  await api(429, "POST", "/auth/registro", null, nueva(), ip);
  await cuenta(); // otra red
});

prueba("privacidad: hay que aceptar el aviso, también en las cuentas que ya existían", async () => {
  await api(400, "POST", "/auth/registro", null, nueva({ acepta_privacidad: "true" }));
  const d = await deportista();
  assert.equal(d.usuario.privacidad_pendiente, null);
  await pool.query("UPDATE usuarios SET privacidad_version = NULL, privacidad_en = NULL WHERE id = ?", [d.id]);
  const login = await api(200, "POST", "/auth/login", null, { email: d.email, password: CLAVE });
  assert.deepEqual(login.usuario.privacidad_pendiente, { aviso: true, acudiente: false });
  await api(403, "GET", "/macrociclos", d);
  await api(403, "PUT", "/auth/perfil", d, DATOS);
  await api(200, "GET", "/auth/perfil", d);
  await api(400, "POST", "/auth/privacidad", d, {});
  assert.equal((await api(200, "POST", "/auth/privacidad", d, { acepta_privacidad: true })).usuario.privacidad_pendiente, null);
  await api(200, "GET", "/macrociclos", d);
  assert.equal((await api(200, "GET", "/auth/privacidad")).contacto, null);
});

prueba("menores: sin el permiso de un adulto no se guarda la edad ni se usa el programa", async () => {
  const d = await cuenta();
  const menor = { ...DATOS, fecha_nacimiento: NINO, grado: "6gup" };
  for (const mal of [{}, { acudiente_nombre: "Mamá" }, { acudiente_autoriza: true }, { ...PERMISO, acudiente_autoriza: "true" }]) {
    assert.match((await api(400, "PUT", "/auth/perfil", d, { ...menor, ...mal })).error, /menor de 18/);
  }
  assert.equal((await api(200, "GET", "/auth/perfil", d)).usuario.fecha_nacimiento, null);
  await api(200, "PUT", "/auth/perfil", d, { ...menor, ...PERMISO });
  await api(200, "PUT", "/auth/perfil", d, { nivel: "intermedio" }); // ya no se vuelve a pedir

  // Un menor que ya tenía cuenta antes de esta regla.
  await pool.query("UPDATE usuarios SET privacidad_version = NULL, acudiente_en = NULL, acudiente_nombre = NULL WHERE id = ?", [d.id]);
  await api(403, "GET", "/macrociclos", d);
  await api(400, "POST", "/auth/privacidad", d, { acepta_privacidad: true });
  await api(200, "POST", "/auth/privacidad", d, { acepta_privacidad: true, ...PERMISO });
  await api(200, "GET", "/macrociclos", d);
  assert.equal((await filas("SELECT acudiente_nombre FROM usuarios WHERE id = ?", d.id))[0].acudiente_nombre, PERMISO.acudiente_nombre);
});

prueba("borrar cuenta: pide la contraseña y no deja datos; lo de los demás queda igual", async () => {
  const d = await deportista();
  const otro = await deportista();
  const e = await cuenta({ rol: "entrenador", ...DATOS });
  const plan = async (dueno, creador) => {
    const { macrociclo_id } = await api(201, "POST", "/macrociclos/generar", dueno, PLAN);
    if (creador) await pool.query("UPDATE macrociclos SET creador_id = ? WHERE id = ?", [creador.id, macrociclo_id]);
    return macrociclo_id;
  };
  const [propio, delEntrenador, ajeno] = [await plan(d), await plan(d, e), await plan(otro, e)];
  const sesiones = async (id) =>
    (await filas("SELECT COUNT(*) total FROM sesiones s JOIN microciclos mi ON mi.id = s.microciclo_id JOIN mesociclos me ON me.id = mi.mesociclo_id WHERE me.macrociclo_id = ?", id))[0].total;
  const antes = await sesiones(ajeno);
  assert.ok(antes > 0);

  await api(403, "POST", "/auth/borrar-cuenta", d, { password: "equivocada", confirmar: true });
  await api(400, "POST", "/auth/borrar-cuenta", d, { password: CLAVE });
  await api(401, "POST", "/auth/borrar-cuenta", null, { password: CLAVE, confirmar: true });
  await api(200, "POST", "/auth/borrar-cuenta", d, { password: CLAVE, confirmar: true });
  await api(401, "GET", "/auth/perfil", d);
  await api(401, "POST", "/auth/login", null, { email: d.email, password: CLAVE });
  // Ninguna tabla conserva a la persona, ni en columnas que quedarían vacías.
  const [columnas] = await root.query(
    "SELECT table_name t, column_name c FROM information_schema.key_column_usage WHERE table_schema = ? AND referenced_table_name = 'usuarios'", [BASE]);
  assert.ok(columnas.length > 20);
  for (const { t, c } of columnas) assert.equal((await filas("SELECT COUNT(*) total FROM ?? WHERE ?? = ?", t, c, d.id))[0].total, 0, `${t}.${c}`);
  for (const id of [propio, delEntrenador]) assert.equal((await filas("SELECT id FROM macrociclos WHERE id = ?", id)).length, 0);
  assert.equal((await filas("SELECT COUNT(*) total FROM sesiones WHERE practicante_id IS NULL"))[0].total, 0);

  // Se va el entrenador: el plan que hizo para otra persona se conserva y ella lo sigue viendo.
  await api(200, "POST", "/auth/borrar-cuenta", e, { password: CLAVE, confirmar: true });
  assert.equal(await sesiones(ajeno), antes);
  assert.equal((await filas("SELECT creador_id FROM macrociclos WHERE id = ?", ajeno))[0].creador_id, otro.id);
  await api(200, "GET", `/macrociclos/${ajeno}/detalle`, otro);
});

prueba("borrar cuenta: el único administrador no puede dejar el programa sin nadie", async () => {
  const [a, b] = [await cuenta(), await cuenta()];
  await pool.query("INSERT INTO administradores (usuario_id) VALUES (?)", [a.id]);
  await api(409, "POST", "/auth/borrar-cuenta", a, { password: CLAVE, confirmar: true });
  await pool.query("INSERT INTO administradores (usuario_id) VALUES (?)", [b.id]);
  await api(200, "POST", "/auth/borrar-cuenta", a, { password: CLAVE, confirmar: true });
});

prueba("confirmar correo: apagado no cambia nada; encendido se pide para compartir", async () => {
  const compartir = (estado, quien) => api(estado, "POST", "/compartir/codigo", quien, { permiso: "ver", historial: false });
  correos = [];
  const antes = await deportista();
  assert.equal(antes.usuario.correo_por_confirmar, false);
  await compartir(200, antes);
  assert.equal(correos.length, 0);

  process.env.CONFIRMAR_CORREO = "true";
  try {
    const d = await deportista();
    const token = async (cuantos) => /confirmar\.html#([0-9a-f]{64})/.exec((await esperar(() => correos[cuantos - 1])).text)[1];
    const viejo = await token(1);
    assert.equal(d.usuario.correo_por_confirmar, true);
    assert.equal((await filas("SELECT * FROM enlaces_correo WHERE token_hash = ?", viejo)).length, 0); // solo el hash
    await compartir(403, d);
    await api(201, "POST", "/macrociclos/generar", d, PLAN); // lo propio sigue funcionando
    await api(200, "POST", "/auth/correo/enlace", d, {});
    const bueno = await token(2);
    for (const malo of [viejo, "f".repeat(64), "", { a: 1 }]) await api(400, "POST", "/auth/correo/confirmar", null, { token: malo });
    await api(200, "POST", "/auth/correo/confirmar", null, { token: bueno });
    await api(400, "POST", "/auth/correo/confirmar", null, { token: bueno });
    await compartir(200, d);
  } finally {
    process.env.CONFIRMAR_CORREO = "";
  }
});

prueba("migración 008: agrega lo nuevo a una base con datos, dos veces, sin perder nada", async () => {
  const { aplicarMigraciones } = require("../scripts/aplicarMigracion");
  const d = await deportista();
  const esquema = async () => (await root.query(
    "SELECT table_name t, column_name c, column_type tipo, is_nullable nulo FROM information_schema.columns WHERE table_schema = ? ORDER BY t, c", [BASE]))[0];
  const completo = await esquema();
  const foto = async () => (await filas("SELECT nombre, email, password_hash, grado, fecha_nacimiento FROM usuarios ORDER BY id"));
  const antes = await foto();
  await root.query(`USE ${BASE}; DROP TABLE enlaces_correo; ALTER TABLE usuarios DROP COLUMN privacidad_version, DROP COLUMN privacidad_en,
    DROP COLUMN acudiente_nombre, DROP COLUMN acudiente_en, DROP COLUMN correo_confirmado_en`);
  const conexion = await require("mysql2/promise").createConnection({ host: "127.0.0.1", port: Number(PUERTO), user: "root", database: BASE });
  await aplicarMigraciones(conexion);
  await aplicarMigraciones(conexion);
  await conexion.end();
  assert.deepEqual(await esquema(), completo);
  assert.deepEqual(await foto(), antes);
  await api(403, "GET", "/macrociclos", d); // a las cuentas de antes se les pide aceptar
});
