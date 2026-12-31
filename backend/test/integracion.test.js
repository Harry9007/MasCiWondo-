// Pruebas contra un MySQL local y desechable. Borra y crea sus propias bases, así que
// solo corre si se pide: TEST_DB_PORT=33099 npm test. Nunca usa la base de backend/.env:
// el servidor queda fijo en 127.0.0.1 y todas las variables DB_* se definen aquí.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const PUERTO = process.env.TEST_DB_PORT;
const BASE = "masciwondo_prueba";
Object.assign(process.env, {
  DB_HOST: "127.0.0.1",
  DB_PORT: PUERTO || "1",
  DB_USER: "root",
  DB_PASSWORD: "",
  DB_NAME: BASE,
  DB_SSL: "false",
  // Estas pruebas cubren los clubes, así que se encienden. Lo que funciona sin ellos, que es como
  // arranca el programa, está en deportista.test.js.
  CLUBES_ACTIVOS: "true",
  // Vacías aquí para que backend/.env no las llene: las pruebas nunca envían correos reales.
  MAIL_PROVIDER: "", BREVO_API_KEY: "", BREVO_API_URL: "",
  RESEND_API_KEY: "",
  ADMIN_NOTIFY_EMAIL: "",
  RESEND_API_URL: "",
  MAIL_FROM: "",
  APP_URL: "",
});

const { calcularEdad, hoyIso } = require("../../shared/perfilDeportista");
const RAIZ = path.resolve(__dirname, "../..");
const leer = (ruta) => fs.readFileSync(path.join(RAIZ, ruta), "utf8").replace(/\r\n/g, "\n");
const sumarDias = (dia, n) => new Date(Date.parse(dia) + n * 86400000).toISOString().slice(0, 10);
const HOY = hoyIso();

let mysql;
let root;
let pool;
let app;
let servidor;
let url;

async function api(metodo, ruta, { token, body, crudo, tipo = "application/json", ip = "10.0.0.1" } = {}) {
  const respuesta = await fetch(url + ruta, {
    method: metodo,
    headers: {
      "cf-connecting-ip": ip,
      ...(token && { Authorization: `Bearer ${token}` }),
      ...((body || crudo) && { "Content-Type": tipo }),
    },
    body: crudo ?? (body && JSON.stringify(body)),
  });
  const esJson = (respuesta.headers.get("content-type") || "").includes("json");
  return { s: respuesta.status, h: respuesta.headers, d: esJson ? await respuesta.json() : null };
}

async function ok(metodo, ruta, opciones) {
  const r = await api(metodo, ruta, opciones);
  assert.ok(r.s < 300, `${metodo} ${ruta}: ${r.s} ${JSON.stringify(r.d)}`);
  return r.d;
}

async function falla(estado, metodo, ruta, opciones) {
  const r = await api(metodo, ruta, opciones);
  assert.equal(r.s, estado, `${metodo} ${ruta}: ${r.s} ${JSON.stringify(r.d)}`);
  return r.d?.error ?? "";
}

const PERFIL = { modalidad: "kyorugi", nivel: "competitivo", fecha_nacimiento: "2000-01-01", grado: "1dan" };
const CUESTIONARIO = { pausa_entrenamiento: "activo", dias_disponibles: 4, lesion: "no" };
const PERMISO = { acudiente_nombre: "Mamá", acudiente_autoriza: true }; // solo cuenta si es menor
const DIAS = ["lunes", "martes", "jueves", "viernes"];
const PLAN = {
  titulo: "Plan",
  modalidad: "kyorugi",
  fecha_inicio: HOY,
  fecha_fin: sumarDias(HOY, 41),
  dias_entrenamiento: DIAS,
  datos_confirmados: true,
};

const SEMINARIO = { tipo: "entrenador", nivel: "nacional", entidad: "Liga de Bogotá", fecha: "2024-05-01", certificado: "C-1" };
const parteJpeg = (marca, texto) => {
  const cabecera = Buffer.from([0xff, marca, 0, 0]);
  cabecera.writeUInt16BE(texto.length + 2, 2);
  return Buffer.concat([cabecera, Buffer.from(texto, "latin1")]);
};
const FOTO = Buffer.concat([
  Buffer.from([0xff, 0xd8]), parteJpeg(0xe0, "JFIF\0datos"), parteJpeg(0xe1, "Exif\0\0GPS-SECRETO"),
  parteJpeg(0xfe, "COMENTARIO-SECRETO"), parteJpeg(0xdb, "tabla"), parteJpeg(0xda, "inicio"),
  Buffer.from([1, 2, 0xff, 0, 0xff, 0xd0, 3, 0xff, 0xd9]), Buffer.from("COLA-SECRETA"),
]);
const subirFoto = (quien, seminarioId, foto = FOTO) =>
  ["PUT", `/certificados/${seminarioId}`, { token: quien.token, crudo: foto, tipo: "image/jpeg" }];

let contador = 0;
async function registrar(rol, { sinFoto, ...extra } = {}) {
  contador++;
  const d = await ok("POST", "/auth/registro", {
    ip: `10.1.0.${contador}`,
    body: {
      nombre: `${rol} ${contador}`,
      email: `u${contador}@prueba.test`,
      password: "clave-de-prueba",
      acepta_privacidad: true,
      ...PERMISO,
      rol,
      ...PERFIL,
      ...(rol === "entrenador" && { seminarios: [SEMINARIO] }),
      ...extra,
    },
  });
  const quien = { token: d.token, id: d.usuario.id, email: d.usuario.email, usuario: d.usuario };
  if (rol === "entrenador" && !sinFoto) {
    for (const s of d.usuario.seminarios) await ok(...subirFoto(quien, s.id));
    quien.usuario = (await ok("GET", "/auth/perfil", quien)).usuario;
  }
  return quien;
}

let admin;
async function elAdmin() {
  if (!admin) {
    admin = await registrar("practicante");
    const { hacerAdmin } = require("../scripts/hacerAdmin");
    await hacerAdmin(pool, admin.email, async () => true);
  }
  return admin;
}
const solicitudDe = async (nombre) =>
  (await ok("GET", "/admin/solicitudes", await elAdmin())).pendientes.find((s) => s.nombre === nombre);
const decidirClub = async (nombre, accion, body = {}) =>
  ["POST", `/admin/solicitudes/${(await solicitudDe(nombre)).id}/${accion}`, { token: admin.token, body }];

async function crearClub(nombre) {
  const entrenador = await registrar("entrenador");
  await ok("POST", "/club", { token: entrenador.token, body: { nombre, ciudad: "Bogotá" } });
  await ok(...(await decidirClub(nombre, "aprobar")));
  const { club } = await ok("GET", "/club", { token: entrenador.token });
  return { ...entrenador, codigo: club.codigo };
}

const deportistaEn = (club) => registrar("practicante", { codigo_club: club.codigo });

async function generar(quien, extra = {}) {
  const d = await ok("POST", "/macrociclos/generar", { token: quien.token, body: { ...PLAN, ...extra } });
  const detalle = await ok("GET", `/macrociclos/${d.macrociclo_id}/detalle`, { token: quien.token });
  return { id: d.macrociclo_id, avisos: d.avisos, sesiones: detalle.sesiones, detalle };
}

const responderCuestionario = (quien, cambios = {}) =>
  ok("PUT", "/auth/perfil", { token: quien.token, body: { ...PERFIL, ...CUESTIONARIO, ...cambios } });

const cambiosDe = (sesion, extra = {}) => ({
  version: sesion.version,
  fecha_sesion: sesion.fecha_sesion,
  lugar_terreno: "Dojang",
  nota: "Ajuste",
  ejercicios: sesion.ejercicios.map((e) => ({
    id: e.id,
    ejercicio_id: e.ejercicio_id,
    series: e.series,
    repeticiones_o_tiempo: e.repeticiones_o_tiempo,
    pausa_seg: e.pausa_seg,
    porcentaje_intensidad: e.porcentaje_intensidad,
  })),
  ...extra,
});

const rutina = (extra = {}) => ({
  fecha: HOY,
  motivo: "extra",
  duracion_min: 30,
  rpe: 5,
  ejercicios: [{ nombre_libre: "Trote", series: 1, repeticiones_o_tiempo: "20 min" }],
  ...extra,
});

const prueba = (nombre, fn) => test(nombre, { skip: !PUERTO && "requiere TEST_DB_PORT" }, fn);

test.before(async () => {
  if (!PUERTO) return;
  mysql = require("mysql2/promise");
  root = await mysql.createConnection({
    host: "127.0.0.1",
    port: Number(PUERTO),
    user: "root",
    multipleStatements: true,
    dateStrings: ["DATE"],
  });
  await root.query(`DROP DATABASE IF EXISTS ${BASE}`);
  await root.query(leer("database/schema.sql").replaceAll("taekwondo_periodizacion", BASE));
  await root.query(leer("database/seed_taekwondo.sql"));

  pool = require("../src/config/db");
  assert.equal(pool.pool.config.connectionConfig.host, "127.0.0.1");
  assert.equal(pool.pool.config.connectionConfig.database, BASE);
  app = require("../src/server");
  servidor = app.listen(0, "127.0.0.1");
  await new Promise((r) => servidor.once("listening", r));
  url = `http://127.0.0.1:${servidor.address().port}/api`;
});

test.after(async () => {
  if (!PUERTO) return;
  servidor?.close();
  await pool?.end();
  await root?.end();
});

prueba("migraciones: base antigua, con la 001 o con 001 y 002, dos veces y sin perder datos", async () => {
  const { aplicarArchivo, aplicarMigraciones, CARPETA } = require("../scripts/aplicarMigracion");
  const esquema = async (base) => {
    const [filas] = await root.query(
      `SELECT table_name AS t, column_name AS c, column_type AS tipo, is_nullable AS nulo
       FROM information_schema.columns WHERE table_schema = ? ORDER BY t, c`,
      [base]
    );
    return filas;
  };
  // Esquema anterior a estos cambios: el actual sin lo que agregan las migraciones.
  const viejo = process.env.TEST_ESQUEMA_VIEJO;
  if (!viejo) return;
  const anteriores = ["001_biblioteca_ejercicios.sql", "002_acceso_club_y_rutinas.sql", "003_autorizacion_entrenadores.sql", "004_deportista_primero.sql", "005_protocolo_test.sql"];
  for (const previas of anteriores.map((_, i) => anteriores.slice(0, i)).concat([anteriores])) {
    const base = `${BASE}_mig`;
    await root.query(`DROP DATABASE IF EXISTS ${base}`);
    await root.query(fs.readFileSync(viejo, "utf8").replaceAll("taekwondo_periodizacion", base));
    await root.query(
      "INSERT INTO usuarios (nombre, email, password_hash, rol) VALUES ('Ana', 'ana@x', 'x', 'practicante')"
    );
    const conexion = await mysql.createConnection({
      host: "127.0.0.1", port: Number(PUERTO), user: "root", database: base,
    });
    for (const archivo of previas) await aplicarArchivo(conexion, path.join(CARPETA, archivo));
    // Ya con la 002: perfiles guardados que no cumplen las reglas nuevas de grado.
    const conDatos = previas.length >= 2;
    if (conDatos) {
      await conexion.query(
        "INSERT INTO usuarios (nombre, email, password_hash, rol, fecha_nacimiento, grado) VALUES ('Leo', 'leo@x', 'x', 'practicante', '2000-01-01', '3gup')"
      );
      await conexion.query("INSERT INTO usuarios (nombre, email, password_hash, rol) VALUES ('Eva', 'eva@x', 'x', 'entrenador')");
      await conexion.query("INSERT INTO clubes (nombre, nombre_busqueda, codigo, responsable_id, publicado) SELECT 'Viejo', 'viejo', 'ABCDEFGH', id, 1 FROM usuarios WHERE email = 'eva@x'");
      await conexion.query("UPDATE usuarios SET club_id = (SELECT id FROM clubes), club_estado = 'aprobado' WHERE email = 'eva@x'");
    }
    await aplicarMigraciones(conexion);
    const primera = [await esquema(base), (await conexion.query("SELECT * FROM ejercicios_catalogo"))[0]];
    await aplicarMigraciones(conexion);
    assert.deepEqual([await esquema(base), (await conexion.query("SELECT * FROM ejercicios_catalogo"))[0]], primera);
    assert.deepEqual(primera[0], await esquema(BASE));
    const [[ana]] = await conexion.query("SELECT * FROM usuarios WHERE email = 'ana@x'");
    assert.equal(ana.nombre, "Ana");
    assert.equal(ana.grado, null);
    if (conDatos) {
      const [[leo]] = await conexion.query("SELECT grado FROM usuarios WHERE email = 'leo@x'");
      assert.equal(leo.grado, "3gup");
      const [solicitudes] = await conexion.query("SELECT nombre, estado, club_id FROM solicitudes_club");
      const [[club]] = await conexion.query("SELECT * FROM clubes");
      assert.deepEqual(solicitudes.map((s) => ({ ...s })), [{ nombre: "Viejo", estado: "pendiente", club_id: club.id }]);
      assert.deepEqual([club.codigo, club.publicado], ["ABCDEFGH", 1]);
    }
    await conexion.end();
    await root.query(`DROP DATABASE ${base}`);
  }
});

prueba("acceso: token obligatorio, cerrado, vencido y rol falso", async () => {
  const a = await registrar("practicante");
  for (const [metodo, ruta] of [
    ["GET", "/sesiones"], ["GET", "/macrociclos"], ["GET", "/club"], ["GET", "/rutinas"],
    ["GET", "/deportistas"], ["GET", "/ejercicios"], ["GET", "/auth/perfil"],
    ["POST", "/macrociclos/generar"], ["POST", "/auth/logout"],
  ]) {
    await falla(401, metodo, ruta);
    await falla(401, metodo, ruta, { token: "f".repeat(64) });
  }
  // Rol e id enviados por el navegador no cuentan.
  await falla(403, "GET", "/deportistas?rol=entrenador", { token: a.token });
  await falla(403, "POST", "/club", { token: a.token, body: { nombre: "X", rol: "entrenador" } });
  await ok("PUT", "/auth/perfil", { token: a.token, body: { ...PERFIL, rol: "entrenador", club_id: 1 } });
  const { usuario } = await ok("GET", "/auth/perfil", { token: a.token });
  assert.equal(usuario.rol, "practicante");
  assert.equal(usuario.club_id, null);
  assert.equal(usuario.password_hash, undefined);

  const [[guardado]] = await pool.query("SELECT token_hash FROM accesos WHERE usuario_id = ?", [a.id]);
  assert.notEqual(guardado.token_hash, a.token);
  await pool.query("UPDATE accesos SET expira_en = '2020-01-01' WHERE usuario_id = ?", [a.id]);
  await falla(401, "GET", "/auth/perfil", { token: a.token });

  const login = await ok("POST", "/auth/login", { body: { email: a.email, password: "clave-de-prueba" } });
  await ok("POST", "/auth/logout", { token: login.token });
  await falla(401, "GET", "/auth/perfil", { token: login.token });
});

prueba("acceso: registro validado y límite de intentos", async () => {
  const base = { nombre: "N", email: "n@prueba.test", password: "clave-de-prueba", acepta_privacidad: true, ...PERMISO, rol: "practicante" };
  await falla(400, "POST", "/auth/registro", { body: { ...base, rol: "entrenador" } });
  await falla(400, "POST", "/auth/registro", { body: { ...base, grado: "2gup" } });
  await falla(400, "POST", "/auth/registro", { body: { ...base, ...PERFIL, grado: "11gup" } });
  await falla(400, "POST", "/auth/registro", { body: { ...base, ...PERFIL, fecha_nacimiento: "2001-02-30" } });
  await falla(400, "POST", "/auth/registro", { body: { ...base, ...PERFIL, fecha_nacimiento: sumarDias(HOY, 1) } });
  await falla(400, "POST", "/auth/registro", { body: { ...base, ...PERFIL, rol: "admin" } });
  const mala = { ip: "10.9.0.1", body: { email: "nadie@prueba.test", password: "mala" } };
  for (let i = 0; i < 5; i++) await falla(401, "POST", "/auth/login", mala);
  await falla(429, "POST", "/auth/login", mala);
  const codigo = { ...base, ...PERFIL, codigo_club: "AAAAAAAA" };
  for (let i = 0; i < 10; i++) await falla(400, "POST", "/auth/registro", { ip: "10.9.0.2", body: codigo });
  await falla(429, "POST", "/auth/registro", { ip: "10.9.0.2", body: codigo });
});

prueba("clubes: aislamiento completo entre dos clubes", async () => {
  const [clubA, clubB] = [await crearClub("Club Tigre"), await crearClub("Club Dragón")];
  const [a, b] = [await deportistaEn(clubA), await deportistaEn(clubB)];
  const planA = await generar(clubA, { practicante_id: a.id });
  const s = planA.sesiones[0];
  const { id: rutinaId } = await ok("POST", "/rutinas", { token: a.token, body: rutina() });

  for (const ajeno of [clubB, b]) {
    const t = { token: ajeno.token };
    await falla(404, "GET", `/macrociclos/${planA.id}/detalle`, t);
    await falla(404, "GET", `/sesiones/${s.id}`, t);
    await falla(404, "GET", `/sesiones/${s.id}/ejercicios`, t);
    await falla(404, "GET", `/sesiones/${s.id}/cambios`, t);
    await falla(404, "PUT", `/sesiones/${s.id}`, { ...t, body: cambiosDe(s) });
    await falla(404, "POST", `/sesiones/${s.id}/suspension`, { ...t, body: { version: 1, suspendida: true } });
    await falla(404, "POST", `/sesiones/${s.id}/no-asistida`, { ...t, body: { motivo: "x" } });
    await falla(404, "POST", `/sesiones/${s.id}/ajustar-fatiga`, { ...t, body: { rpe_reportado: 5 } });
    await falla(404, "POST", `/sesiones/${s.id}/alternativa-ligera`, { ...t, body: {} });
    assert.equal((await ok("GET", "/macrociclos", t)).macrociclos.length, 0);
    assert.equal((await ok("GET", `/sesiones?deportistaId=${a.id}`, t)).sesiones.length, 0);
    assert.equal((await ok("GET", `/rutinas?deportistaId=${a.id}`, t)).rutinas.length, 0);
  }
  const tB = { token: clubB.token };
  await falla(404, "GET", `/deportistas/${a.id}`, tB);
  await falla(404, "POST", `/deportistas/${a.id}/estado`, { ...tB, body: { estado: "bloqueado", motivo: "x" } });
  await falla(404, "POST", `/deportistas/${a.id}/suspender-pendientes`, { ...tB, body: { suspender: true } });
  await falla(404, "POST", `/rutinas/${rutinaId}/revision`, { ...tB, body: {} });
  await falla(404, "DELETE", `/club/miembros/${a.id}`, tB);
  await falla(404, "POST", "/macrociclos/generar", { ...tB, body: { ...PLAN, practicante_id: a.id } });
  await falla(404, "PUT", `/rutinas/${rutinaId}`, { token: b.token, body: rutina() });
  await falla(404, "DELETE", `/rutinas/${rutinaId}`, { token: b.token });
  await falla(404, "POST", "/rutinas", { token: b.token, body: rutina({ sesion_reemplazada_id: s.id }) });
  assert.deepEqual((await ok("GET", "/deportistas", tB)).deportistas.map((d) => d.id), [b.id]);

  // El suyo sí lo ve, y el deportista no ve la ficha de otros.
  assert.equal((await ok("GET", `/deportistas/${a.id}`, { token: clubA.token })).deportista.id, a.id);
  await falla(403, "GET", `/deportistas/${a.id}`, { token: a.token });
  // Un deportista que manda otro practicante_id genera para sí mismo.
  await responderCuestionario(b);
  const propio = await generar(b, { practicante_id: a.id });
  assert.ok(propio.sesiones.every((x) => x.practicante_id === b.id));
});

prueba("clubes: entrenador pendiente, aprobado y retirado; código renovado", async () => {
  const club = await crearClub("Club Fénix");
  const a = await deportistaEn(club);
  const otro = await registrar("entrenador", { codigo_club: club.codigo });
  const t = { token: otro.token };
  const sinAcceso = async () => {
    await falla(404, "GET", `/deportistas/${a.id}`, t);
    assert.equal((await ok("GET", "/deportistas", t)).deportistas.length, 0);
    await falla(404, "POST", "/macrociclos/generar", { ...t, body: { ...PLAN, practicante_id: a.id } });
  };
  await sinAcceso();
  const visto = await ok("GET", "/club", t);
  assert.equal(visto.club.codigo, undefined);
  assert.equal(visto.miembros, undefined);
  await falla(403, "POST", `/club/solicitudes/${otro.id}/aprobar`, t);
  await ok("POST", `/club/solicitudes/${otro.id}/aprobar`, { token: club.token });
  await ok("GET", `/deportistas/${a.id}`, t);
  await falla(403, "POST", "/club/codigo", t);
  await falla(403, "DELETE", `/club/miembros/${a.id}`, t);
  await falla(403, "PUT", "/club/ficha", { ...t, body: { nombre: "X", publicado: true } });
  await ok("DELETE", `/club/miembros/${otro.id}`, { token: club.token });
  await sinAcceso();

  const { codigo } = await ok("POST", "/club/codigo", { token: club.token });
  const nuevo = await registrar("practicante");
  await falla(400, "POST", "/club/unirse", { token: nuevo.token, body: { codigo: club.codigo, confirmar: true } });
  await ok("POST", "/club/unirse", { token: nuevo.token, body: { codigo, confirmar: true } });
  await falla(409, "POST", "/club/salir", { token: club.token });
});

prueba("ficha pública: sin publicar no aparece y solo muestra los campos permitidos", async () => {
  const club = await crearClub("Águilas del Taekwondo");
  const a = await deportistaEn(club);
  const buscar = async (n) => (await ok("GET", `/clubes?nombre=${encodeURIComponent(n)}`)).clubes;
  const t = { token: club.token };
  assert.equal((await buscar("aguilas")).length, 0);
  const { ficha } = await ok("GET", "/club", t);
  assert.equal(ficha.publicado, false);
  assert.equal(ficha.correo_contacto, null);
  await falla(404, "GET", `/clubes/${ficha.id}`);
  await falla(400, "GET", "/clubes?nombre=ag");
  await falla(400, "GET", "/clubes?nombre=%25%25%25");

  const datos = { nombre: "Águilas del Taekwondo", ciudad: "Cali", descripcion: "<script>x</script>", telefono: "+57 300 123 4567", correo_contacto: "hola@club.test", enlace: "https://club.test/a", publicado: true };
  for (const malo of [{ enlace: "javascript:alert(1)" }, { enlace: "http://club.test" }, { telefono: "javascript:1" }, { correo_contacto: "a@b.c?bcc=x" }, { publicado: "si" }]) {
    await falla(400, "PUT", "/club/ficha", { ...t, body: { ...datos, ...malo } });
  }
  await falla(403, "PUT", "/club/ficha", { token: a.token, body: datos });
  await ok("PUT", "/club/ficha", { ...t, body: datos });
  assert.equal((await buscar("AGUILAS"))[0].id, ficha.id);
  const { club: publico } = await ok("GET", `/clubes/${ficha.id}`);
  assert.deepEqual(Object.keys(publico).sort(), ["ciudad", "correo_contacto", "descripcion", "direccion", "enlace", "horarios", "id", "modalidades", "nombre", "telefono", "tiene_logo"]);
  assert.deepEqual(Object.keys((await buscar("aguilas"))[0]).sort(), ["ciudad", "id", "nombre", "tiene_logo"]);
  const texto = JSON.stringify(publico);
  assert.ok(!texto.includes(club.codigo) && !texto.includes(club.email));

  // Encontrar el club no da acceso.
  const visitante = await registrar("practicante");
  await falla(400, "POST", "/club/unirse", { token: visitante.token, body: { codigo: String(ficha.id), confirmar: true } });
  assert.equal((await ok("GET", "/club", { token: visitante.token })).club, null);

  const png = Buffer.concat([Buffer.from("89504e470d0a1a0a0000000d49484452", "hex"), Buffer.alloc(50)]);
  const subir = (crudo, tipo = "image/png") => ({ ...t, crudo, tipo });
  await falla(400, "PUT", "/club/logo", subir(Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'></svg>"), "image/svg+xml"));
  await falla(400, "PUT", "/club/logo", subir(Buffer.from("esto no es una imagen, es texto")));
  await falla(413, "PUT", "/club/logo", subir(Buffer.concat([png, Buffer.alloc(300 * 1024)])));
  await falla(403, "PUT", "/club/logo", { token: a.token, crudo: png, tipo: "image/png" });
  await falla(404, "GET", `/clubes/${ficha.id}/logo`);
  await ok("PUT", "/club/logo", subir(png, "image/jpeg"));
  const logo = await api("GET", `/clubes/${ficha.id}/logo`);
  assert.equal(logo.h.get("content-type"), "image/png");
  assert.equal(logo.h.get("x-content-type-options"), "nosniff");

  await ok("PUT", "/club/ficha", { ...t, body: { ...datos, publicado: false } });
  assert.equal((await buscar("aguilas")).length, 0);
  await falla(404, "GET", `/clubes/${ficha.id}`);
  await falla(404, "GET", `/clubes/${ficha.id}/logo`);
});

prueba("cambios del entrenador: edición simultánea, historial, suspensión y fatiga una sola vez", async () => {
  const club = await crearClub("Club Cobra");
  const a = await deportistaEn(club);
  const t = { token: club.token };
  const { sesiones, id } = await generar(club, { practicante_id: a.id });
  const [s, s2, s3] = sesiones;

  await falla(403, "PUT", `/sesiones/${s.id}`, { token: a.token, body: cambiosDe(s) });
  const body = cambiosDe(s, { nota: "Bajar carga", ejercicios: cambiosDe(s).ejercicios.slice(1).reverse() });
  const simultaneas = await Promise.all([1, 2].map(() => api("PUT", `/sesiones/${s.id}`, { ...t, body })));
  assert.deepEqual(simultaneas.map((r) => r.s).sort(), [200, 409]);
  await falla(400, "PUT", `/sesiones/${s2.id}`, { ...t, body: cambiosDe(s2, { ejercicios: [] }) });
  await falla(400, "PUT", `/sesiones/${s2.id}`, {
    ...t, body: cambiosDe(s2, { ejercicios: [{ ...cambiosDe(s2).ejercicios[0], ejercicio_id: 999999 }] }),
  });

  const visto = (await ok("GET", `/sesiones/${s.id}`, { token: a.token })).sesion;
  assert.equal(visto.nota_entrenador, "Bajar carga");
  assert.equal(visto.modificada_por_nombre, club.usuario.nombre);
  assert.equal(visto.puede_modificar, false);
  const { cambios } = await ok("GET", `/sesiones/${s.id}/cambios`, { token: a.token });
  assert.equal(cambios.length, 1);
  assert.equal(cambios[0].valores_anteriores.ejercicios.length, s.ejercicios.length);

  const series = async () =>
    (await ok("GET", `/sesiones/${s.id}/ejercicios`, t)).ejercicios.map((e) => [e.ejercicio_id, e.series, e.pausa_seg]);
  await Promise.all([9, 9].map((rpe_reportado) =>
    ok("POST", `/sesiones/${s.id}/ajustar-fatiga`, { token: a.token, body: { rpe_reportado, duracion_min: 60 } })
  ));
  const recortada = await series();
  await ok("POST", `/sesiones/${s.id}/ajustar-fatiga`, { token: a.token, body: { rpe_reportado: 10 } });
  assert.deepEqual(await series(), recortada);
  await falla(409, "PUT", `/sesiones/${s.id}`, { ...t, body: cambiosDe(s, { version: 5 }) });
  const hecha = (await ok("GET", `/sesiones/${s.id}`, t)).sesion;
  await falla(409, "PUT", `/sesiones/${s.id}`, { ...t, body: cambiosDe(s, { version: hecha.version }) });

  await ok("POST", `/sesiones/${s2.id}/suspension`, { ...t, body: { version: s2.version, suspendida: true } });
  await falla(409, "POST", `/sesiones/${s2.id}/ajustar-fatiga`, { token: a.token, body: { rpe_reportado: 5 } });
  await falla(409, "POST", `/sesiones/${s2.id}/no-asistida`, { token: a.token, body: { motivo: "x" } });
  await ok("POST", `/sesiones/${s2.id}/suspension`, { ...t, body: { version: s2.version + 1, suspendida: false } });

  // Mover de semana cambia el microciclo.
  await ok("PUT", `/sesiones/${s3.id}`, { ...t, body: cambiosDe(s3, { fecha_sesion: sumarDias(s3.fecha_sesion, 7) }) });
  const movida = (await ok("GET", `/macrociclos/${id}/detalle`, t)).sesiones.find((x) => x.id === s3.id);
  assert.notEqual(movida.microciclo_id, s3.microciclo_id);
});

prueba("rutinas: reemplazo sin doble conteo, revisión y permisos de edición", async () => {
  const club = await crearClub("Club Halcón");
  const a = await deportistaEn(club);
  const { sesiones } = await generar(club, { practicante_id: a.id });
  const s = sesiones[0];
  const t = { token: a.token };
  await falla(400, "POST", "/rutinas", { ...t, body: rutina({ fecha: sumarDias(HOY, 2) }) });
  await falla(400, "POST", "/rutinas", { ...t, body: rutina({ duracion_min: null }) });
  // La del entrenador es suya: ni reemplaza sesiones de su deportista ni aparece entre las que revisa.
  await falla(404, "POST", "/rutinas", { token: club.token, body: rutina({ sesion_reemplazada_id: s.id }) });
  const { id } = await ok("POST", "/rutinas", { ...t, body: rutina({ sesion_reemplazada_id: s.id }) });
  await falla(409, "POST", "/rutinas", { ...t, body: rutina({ sesion_reemplazada_id: s.id }) });
  await falla(409, "POST", `/sesiones/${s.id}/ajustar-fatiga`, { ...t, body: { rpe_reportado: 5 } });
  await ok("PUT", `/rutinas/${id}`, { ...t, body: rutina({ sesion_reemplazada_id: s.id, duracion_min: 40 }) });

  const { semanas } = await ok("GET", `/deportistas/${a.id}`, { token: club.token });
  const total = (campo) => semanas.reduce((n, x) => n + x[campo], 0);
  assert.equal(total("carga_total"), 200);
  assert.equal(total("carga_independiente"), 200);
  assert.equal(total("reemplazadas"), 1);

  await ok("POST", `/rutinas/${id}/revision`, { token: club.token, body: { comentario: "Bien" } });
  await falla(409, "PUT", `/rutinas/${id}`, { ...t, body: rutina() });
  await falla(409, "DELETE", `/rutinas/${id}`, t);
  const [vista] = (await ok("GET", "/rutinas", t)).rutinas;
  assert.equal(vista.comentario_entrenador, "Bien");
});

prueba("bloqueo: no se esquiva por la API, la restricción suaviza y el motivo es privado", async () => {
  const club = await crearClub("Club Lobo");
  const a = await deportistaEn(club);
  const companero = await deportistaEn(club);
  const t = { token: club.token };
  const estado = (body) => ok("POST", `/deportistas/${a.id}/estado`, { ...t, body });
  const { sesiones } = await generar(club, { practicante_id: a.id });

  await falla(400, "POST", `/deportistas/${a.id}/estado`, { ...t, body: { estado: "bloqueado" } });
  await estado({ estado: "bloqueado", motivo: "Esguince", fecha_inicio: HOY, fecha_revision: HOY });
  for (const quien of [a, club]) {
    const error = await falla(403, "POST", "/macrociclos/generar", { token: quien.token, body: { ...PLAN, practicante_id: a.id } });
    assert.ok(error.includes("Esguince"));
    await falla(403, "POST", `/sesiones/${sesiones[0].id}/alternativa-ligera`, { token: quien.token, body: {} });
  }
  assert.ok(!JSON.stringify(await ok("GET", "/club", { token: companero.token })).includes("Esguince"));
  const lista = (await ok("GET", "/deportistas", t)).deportistas.find((d) => d.id === a.id);
  assert.equal(lista.revision_pendiente, true);
  assert.equal(lista.disponibilidad.estado, "bloqueado");

  const { cantidad } = await ok("POST", `/deportistas/${a.id}/suspender-pendientes`, { ...t, body: { suspender: true } });
  assert.equal(cantidad, sesiones.length);

  await estado({ estado: "con_restriccion", motivo: "Volviendo" });
  const suave = await generar(club, { practicante_id: a.id });
  assert.ok(suave.sesiones.every((x) => x.ejercicios.every((e) => e.impacto !== "alto")));

  // Pasa a otro club o sale: el bloqueo deja de aplicarse, pero debe responder de nuevo.
  await responderCuestionario(a);
  await estado({ estado: "bloqueado", motivo: "Esguince" });
  await ok("POST", "/club/salir", { token: a.token });
  const pide = await falla(400, "POST", "/macrociclos/generar", { token: a.token, body: PLAN });
  assert.ok(pide.includes("lesión"));
  const nuevoClub = await crearClub("Club Puma");
  await ok("POST", "/club/unirse", { token: a.token, body: { codigo: nuevoClub.codigo, confirmar: true } });
  await falla(400, "POST", "/macrociclos/generar", { token: a.token, body: PLAN });
  await responderCuestionario(a);
  await generar(a);
  await falla(404, "GET", `/deportistas/${a.id}`, t);
});

prueba("sin club: exige el cuestionario y aplica pausa, lesión, edad y torneo", async () => {
  const a = await registrar("practicante");
  const t = { token: a.token };
  const intentar = (estado, body = {}) => falla(estado, "POST", "/macrociclos/generar", { ...t, body: { ...PLAN, ...body } });
  assert.match(await intentar(400), /tiempo sin entrenar.*días disponibles.*lesión/);
  for (const campo of Object.keys(CUESTIONARIO)) {
    await pool.query("UPDATE usuarios SET pausa_entrenamiento = NULL, dias_disponibles = NULL, lesion = NULL WHERE id = ?", [a.id]);
    const { [campo]: _, ...incompleto } = CUESTIONARIO;
    await ok("PUT", "/auth/perfil", { ...t, body: { ...PERFIL, ...incompleto } });
    await intentar(400);
  }
  await pool.query("UPDATE usuarios SET grado = NULL WHERE id = ?", [a.id]);
  assert.match(await intentar(400), /grado/);
  await falla(400, "PUT", "/auth/perfil", { ...t, body: { ...PERFIL, ...CUESTIONARIO, pausa_entrenamiento: "x" } });
  await falla(400, "PUT", "/auth/perfil", { ...t, body: { ...PERFIL, ...CUESTIONARIO, proximo_torneo: sumarDias(HOY, -1) } });

  await responderCuestionario(a);
  await intentar(400, { datos_confirmados: false });
  await intentar(400, { dias_entrenamiento: [...DIAS, "sabado"] });
  const normal = await generar(a);
  const alto = (plan, desde = 0, hasta) =>
    plan.detalle.microciclos.slice(desde, hasta).some((m) =>
      plan.sesiones.some((s) => s.microciclo_id === m.id && s.ejercicios.some((e) => e.impacto === "alto")));
  assert.ok(alto(normal));

  for (const [pausa, suaves] of [["menos_3m", 0], ["3_12m", 3], ["mas_1a", 6]]) {
    await responderCuestionario(a, { pausa_entrenamiento: pausa });
    const plan = await generar(a);
    if (suaves) assert.ok(!alto(plan, 0, suaves) && plan.avisos.length > 0, pausa);
    else assert.ok(alto(plan));
  }

  await responderCuestionario(a, { lesion: "molestia", lesion_zona: "Rodilla" });
  const suave = await generar(a);
  assert.ok(!alto(suave));
  await responderCuestionario(a, { lesion: "lesion" });
  assert.match(await intentar(403), /profesional de salud/);
  await falla(403, "POST", `/sesiones/${normal.sesiones[0].id}/alternativa-ligera`, { ...t, body: {} });

  const torneo = sumarDias(HOY, 20);
  await responderCuestionario(a, { proximo_torneo: torneo });
  const conTorneo = await generar(a, { fecha_fin: torneo });
  assert.ok(conTorneo.avisos.some((x) => x.includes("torneo")));
  const ultimas = conTorneo.sesiones.filter((s) => s.fecha_sesion > sumarDias(torneo, -7));
  assert.ok(ultimas.length > 0 && ultimas.every((s) => s.ejercicios.every((e) => e.impacto !== "alto")));

  const nacimiento = `${Number(HOY.slice(0, 4)) - 16}-01-01`;
  const menor = await registrar("practicante", { fecha_nacimiento: nacimiento });
  assert.ok(calcularEdad(nacimiento) < 18);
  await responderCuestionario(menor, { fecha_nacimiento: nacimiento });
  const planMenor = await generar(menor);
  assert.ok(!alto(planMenor) && planMenor.avisos.some((x) => x.includes("adulto responsable")));

  // Modifica los planes que él creó.
  const s = normal.sesiones[0];
  await ok("PUT", `/sesiones/${s.id}`, { ...t, body: cambiosDe(s) });
  await falla(404, "PUT", `/sesiones/${s.id}`, { token: menor.token, body: cambiosDe(s) });
});

prueba("unirse: informa antes, conserva el historial y lo comparte solo si se marca", async () => {
  const club = await crearClub("Club Jaguar");
  const t = { token: club.token };
  const ayer = sumarDias(HOY, -1);
  for (const compartir of [false, true]) {
    const a = await registrar("practicante");
    await responderCuestionario(a, { lesion: "molestia", lesion_zona: "Rodilla" });
    const plan = await generar(a, { fecha_inicio: sumarDias(HOY, -14), fecha_fin: sumarDias(HOY, 20) });
    const terminado = await generar(a, { fecha_inicio: sumarDias(HOY, -40), fecha_fin: sumarDias(HOY, -15) });
    const vieja = await ok("POST", "/rutinas", { token: a.token, body: rutina({ fecha: ayer, rpe: 9 }) });

    const aviso = await ok("POST", "/club/unirse", { token: a.token, body: { codigo: club.codigo } });
    assert.equal(aviso.estado, "por_confirmar");
    assert.ok(aviso.visible.some((x) => x.includes("lesión")));
    await falla(404, "GET", `/deportistas/${a.id}`, t);

    await ok("POST", "/club/unirse", { token: a.token, body: { codigo: club.codigo, confirmar: true, compartir_historial: compartir } });
    await ok("POST", "/rutinas", { token: a.token, body: rutina() });
    const pasada = plan.sesiones[0];
    const futura = plan.sesiones.at(-1);
    const ficha = await ok("GET", `/deportistas/${a.id}?desde=2020-01-01`, t);
    assert.equal(ficha.deportista.lesion, "molestia");
    assert.equal(ficha.sesiones.some((s) => s.fecha_sesion < HOY), compartir);
    const rutinas = (await ok("GET", `/rutinas?deportistaId=${a.id}`, t)).rutinas;
    assert.equal(rutinas.length, compartir ? 2 : 1);
    await ok("GET", `/sesiones/${futura.id}`, t);
    const detalle = await ok("GET", `/macrociclos/${plan.id}/detalle`, t);
    assert.equal(detalle.sesiones.some((s) => s.fecha_sesion < HOY), compartir);
    const enLista = (await ok("GET", "/deportistas", t)).deportistas.find((d) => d.id === a.id);
    assert.equal(enLista.esfuerzos_altos, compartir ? 1 : 0);
    if (compartir) await ok("GET", `/sesiones/${pasada.id}`, t);
    else {
      await falla(404, "GET", `/sesiones/${pasada.id}`, t);
      await falla(404, "GET", `/macrociclos/${terminado.id}/detalle`, t);
      await falla(404, "POST", `/rutinas/${vieja.id}/revision`, { ...t, body: {} });
      await falla(400, "PUT", `/sesiones/${futura.id}`, { ...t, body: cambiosDe(futura, { fecha_sesion: ayer }) });
    }
    // Conserva todo lo suyo.
    assert.equal((await ok("GET", "/macrociclos", { token: a.token })).macrociclos.length, 2);
    assert.equal((await ok("GET", "/rutinas", { token: a.token })).rutinas.length, 2);
    await ok("GET", `/sesiones/${pasada.id}`, { token: a.token });

    // En el club manda el entrenador, y la molestia propia nunca vuelve el plan más exigente.
    await ok("POST", `/deportistas/${a.id}/estado`, { ...t, body: { estado: "disponible" } });
    const conMolestia = await generar(club, { practicante_id: a.id });
    assert.ok(conMolestia.sesiones.every((s) => s.ejercicios.every((e) => e.impacto !== "alto")));

    // Lo que el entrenador cambió en el plan propio ya no lo cambia el deportista.
    const editada = (await ok("PUT", `/sesiones/${futura.id}`, { ...t, body: cambiosDe(futura) })).sesion;
    await falla(403, "PUT", `/sesiones/${futura.id}`, { token: a.token, body: cambiosDe(futura, { version: editada.version }) });
  }
});

// Nacido hace `anios` años justos, más `dias` (positivo: aún no los cumple).
const nacidoHace = (anios, dias = 0) => sumarDias(`${Number(HOY.slice(0, 4)) - anios}${HOY.slice(4)}`, dias);
const perfil = (quien) => ok("GET", "/auth/perfil", { token: quien.token }).then((d) => d.usuario);
const guardar = (quien, cambios = {}) =>
  ok("PUT", "/auth/perfil", { token: quien.token, body: { ...PERFIL, ...cambios } }).then((d) => d.usuario);
const entrenadorDe = (club, grado, extra = {}) => registrar("entrenador", { grado, codigo_club: club.codigo, ...extra });
const aprobar = (actor, id, body = {}) => ["POST", `/club/solicitudes/${id}/aprobar`, { token: actor.token, body }];

prueba("grado y edad: el servidor valida la combinación en registro y perfil", async () => {
  const intento = (fecha_nacimiento, grado, rol = "practicante") => ({
    ip: "10.8.0.1",
    body: { nombre: "N", email: "edad@prueba.test", password: "clave-de-prueba", acepta_privacidad: true, ...PERMISO, rol, modalidad: "kyorugi", nivel: "intermedio", fecha_nacimiento, grado },
  });
  const [vispera, cumple] = [nacidoHace(15, 1), nacidoHace(15)];
  for (const rol of ["practicante", "entrenador"]) {
    for (const [nacimiento, grado] of [
      [vispera, "1dan"], [vispera, "4gup_x"], [vispera, "1poom_pend"], [vispera, "4poom"],
      [cumple, "3gup"], [cumple, "1poom"], [nacidoHace(18, 1), "4dan"], [null, "2gup"],
      // El deportista puede completar su grado después; el entrenador, no.
      ...(rol === "entrenador" ? [[cumple, null]] : []),
    ]) await falla(400, "POST", "/auth/registro", intento(nacimiento, grado, rol));
  }
  for (const [nacimiento, grado] of [
    [vispera, "3gup"], [vispera, "1poom"], [cumple, "1dan"], [cumple, "3dan"], [cumple, "2poom_pend"], [nacidoHace(18), "4dan"],
  ]) {
    const a = await registrar("practicante", { fecha_nacimiento: nacimiento, grado });
    assert.equal(a.usuario.grado, grado);
    assert.equal(a.usuario.grado_por_corregir, null);
  }
  // Cambiar la fecha deja inválido el grado: se rechaza y no se guarda nada.
  const a = await registrar("practicante", { fecha_nacimiento: vispera, grado: "3gup" });
  await falla(400, "PUT", "/auth/perfil", { token: a.token, body: { ...PERFIL, fecha_nacimiento: cumple, grado: "3gup" } });
  assert.equal((await perfil(a)).fecha_nacimiento, vispera);
});

prueba("grado y edad: lo guardado que ya no corresponde se pregunta, sin cambiarlo ni quitar acceso", async () => {
  const a = await registrar("practicante");
  await pool.query("UPDATE usuarios SET acudiente_en = NOW() WHERE id = ?", [a.id]);
  const poner = async (grado, nacimiento) => {
    await pool.query("UPDATE usuarios SET grado = ?, fecha_nacimiento = ? WHERE id = ?", [grado, nacimiento, a.id]);
    return perfil(a);
  };
  let u = await poner("3gup", nacidoHace(15));
  assert.match(u.grado_por_corregir, /cuenta como azul/);
  assert.equal(u.grado, "3gup");
  assert.match((await poner("1dan", nacidoHace(14))).grado_por_corregir, /cuenta como rojo/);

  assert.equal((await poner("1poom", nacidoHace(15, 1))).grado_por_corregir, null);
  u = await poner("1poom", nacidoHace(15));
  assert.match(u.grado_por_corregir, /ya convertiste tu 1\.er poom a dan/);
  assert.equal(u.grado_nombre, "1.er poom, conversión pendiente");
  const base = { fecha_nacimiento: nacidoHace(15), ...CUESTIONARIO };
  await ok("PUT", "/auth/perfil", { token: a.token, body: { ...PERFIL, ...base, grado: "1poom_pend" } });
  u = await perfil(a);
  assert.deepEqual([u.grado, u.grado_por_corregir], ["1poom_pend", null]);
  u = await guardar(a, { ...base, grado: "1dan" });
  assert.equal(u.grado_nombre, "Negro, 1.er dan");

  // Con un grado por corregir sigue generando.
  await poner("9gup", "2000-01-01");
  const plan = await generar(a);
  assert.ok(plan.sesiones.every((s) => s.ejercicios.every((e) => e.impacto !== "alto")));
});

prueba("entrenadores: cada grado al registrarse y crear club", async () => {
  const base = { nombre: "N", email: "bajo@prueba.test", password: "clave-de-prueba", acepta_privacidad: true, ...PERMISO, rol: "entrenador", ...PERFIL, seminarios: [SEMINARIO] };
  const rechazado = async (estado, extra, patron) =>
    assert.match(await falla(estado, "POST", "/auth/registro", { ip: "10.8.0.2", body: { ...base, ...extra } }), patron);
  for (const grado of ["6gup", "8gup"]) await rechazado(403, { grado }, /cinturón azul.*cuenta de deportista/);
  await rechazado(403, { grado: "2gup", fecha_nacimiento: nacidoHace(18, 1) }, /18 años/);
  for (const [cambio, patron] of [
    [{ fecha: sumarDias(HOY, 1) }, /futura/], [{ fecha: PERFIL.fecha_nacimiento }, /nacimiento/],
    [{ entidad: "" }, /Liga/], [{ tipo: "otro" }, /Tipo/], [{ nivel: "municipal" }, /Nivel/],
  ]) await rechazado(400, { seminarios: [{ ...SEMINARIO, ...cambio }] }, patron);
  const justo = await registrar("entrenador", { grado: "2gup", fecha_nacimiento: nacidoHace(18) });
  assert.equal(justo.usuario.habilitacion.estado, "habilitado");
  const { grado, ...sinGrado } = base;
  await falla(400, "POST", "/auth/registro", { ip: "10.8.0.2", body: sinGrado });

  for (const extra of [{ grado: "4gup" }]) {
    const azul = await registrar("entrenador", extra);
    assert.equal(azul.usuario.habilitacion.estado, "pendiente");
    await falla(403, "POST", "/club", { token: azul.token, body: { nombre: "No" } });
    await falla(403, "POST", "/macrociclos/generar", { token: azul.token, body: PLAN });
    assert.equal((await ok("GET", "/macrociclos", { token: azul.token })).macrociclos.length, 0);
  }
  for (const extra of [{ grado: "2gup" }, { grado: "1poom_pend" }, { grado: "1dan" }]) {
    const e = await registrar("entrenador", extra);
    assert.equal(e.usuario.habilitacion.estado, "habilitado");
    await generar(e);
    await ok("POST", "/club", { token: e.token, body: { nombre: `Club ${extra.grado}` } });
  }
});

prueba("entrenadores: quién autoriza a un azul, retiro y salida del club", async () => {
  const club = await crearClub("Club Oso");
  const otroClub = await crearClub("Club Lince");
  const a = await deportistaEn(club);
  const [rojo, negro, poom, azul] = [
    await entrenadorDe(club, "2gup"), await entrenadorDe(club, "1dan"),
    await entrenadorDe(club, "3poom_pend"), await entrenadorDe(club, "4gup"),
  ];
  const t = { token: azul.token };
  const estado = async () => (await perfil(azul)).habilitacion.estado;
  const sinAcceso = async () => {
    assert.equal(await estado(), "pendiente");
    await falla(404, "GET", `/deportistas/${a.id}`, t);
    assert.equal((await ok("GET", "/deportistas", t)).deportistas.length, 0);
    await falla(403, "POST", `/deportistas/${a.id}/estado`, { ...t, body: { estado: "bloqueado", motivo: "x" } });
    assert.equal((await ok("GET", "/club", t)).solicitudes, undefined);
  };
  await sinAcceso();
  // Un negro aún sin aprobar en el club tampoco autoriza.
  await falla(403, ...aprobar(negro, azul.id));
  for (const e of [rojo, negro, poom]) await ok(...aprobar(club, e.id));
  await falla(403, ...aprobar(rojo, azul.id));
  await falla(403, ...aprobar(poom, azul.id));
  await falla(404, ...aprobar(otroClub, azul.id));
  await falla(403, ...aprobar(azul, azul.id));
  await falla(403, ...aprobar(a, azul.id));
  await falla(409, ...aprobar(negro, azul.id, { grado: "2gup" }));
  await sinAcceso();

  const vista = await ok("GET", "/club", { token: negro.token });
  assert.deepEqual(vista.solicitudes.map((s) => [s.id, s.grado_nombre]), [[azul.id, "Azul"]]);
  assert.equal(vista.club.codigo, undefined);
  assert.equal(vista.miembros, undefined);
  await ok(...aprobar(negro, azul.id, { grado: "4gup" }));
  const u = await perfil(azul);
  assert.equal(u.habilitacion.estado, "habilitado");
  assert.equal(u.autorizado_por, negro.usuario.nombre);
  assert.ok(u.autorizado_en);
  await ok("GET", `/deportistas/${a.id}`, t);
  await falla(403, "POST", "/club", { ...t, body: { nombre: "No" } });
  // El azul autorizado no autoriza a otro azul, y el negro no aprueba a un rojo.
  const [azul2, rojo2] = [await entrenadorDe(club, "4gup"), await entrenadorDe(club, "2gup")];
  await falla(403, ...aprobar(azul, azul2.id));
  await falla(403, ...aprobar(negro, rojo2.id));

  await falla(403, "DELETE", `/club/autorizaciones/${azul.id}`, { token: rojo.token });
  await falla(404, "DELETE", `/club/autorizaciones/${azul.id}`, { token: otroClub.token });
  await ok("DELETE", `/club/autorizaciones/${azul.id}`, { token: negro.token });
  await sinAcceso();
  const [[registro]] = await pool.query("SELECT * FROM autorizaciones_entrenador WHERE entrenador_id = ?", [azul.id]);
  const [[delRojo]] = await pool.query("SELECT autorizado_por, grado FROM autorizaciones_entrenador WHERE entrenador_id = ?", [rojo.id]);
  assert.deepEqual([delRojo.autorizado_por, delRojo.grado], [club.id, "2gup"]);
  assert.deepEqual([registro.autorizado_por, registro.retirada_por, registro.grado], [negro.id, negro.id, "4gup"]);

  await ok(...aprobar(club, azul.id));
  await ok("DELETE", `/club/miembros/${azul.id}`, { token: club.token });
  await sinAcceso();
  // Vuelve al mismo club: la autorización anterior no revive.
  await ok("POST", "/club/unirse", { ...t, body: { codigo: club.codigo, confirmar: true } });
  await sinAcceso();
  await ok("POST", "/club/unirse", { ...t, body: { codigo: otroClub.codigo, confirmar: true } });
  await falla(404, ...aprobar(negro, azul.id));
  await ok("DELETE", `/club/solicitudes/${azul.id}`, { token: otroClub.token });
  assert.equal((await perfil(azul)).club_id, null);
});

prueba("entrenadores: cambio de grado con registro y sin aprobarse por su cuenta", async () => {
  const club = await crearClub("Club Zorro");
  const a = await deportistaEn(club);
  const e = await entrenadorDe(club, "4gup");
  const verlo = (estado) => falla(estado, "GET", `/deportistas/${a.id}`, { token: e.token });
  const entra = () => ok("GET", `/deportistas/${a.id}`, { token: e.token });
  await guardar(e, { grado: "1dan" });
  await verlo(404);
  const vista = await ok("GET", "/club", { token: club.token });
  const [solicitud] = vista.solicitudes;
  assert.deepEqual([solicitud.cambios_grado[0].anterior, solicitud.cambios_grado[0].nuevo], ["Azul", "Negro, 1.er dan"]);
  assert.ok(solicitud.cambios_grado[0].fecha);
  await ok(...aprobar(club, e.id));
  await entra();

  // Baja del mínimo: suspendido; al corregirlo vuelve. No pierde rol ni planes.
  await generar(e);
  const bajo = await guardar(e, { grado: "6gup" });
  assert.deepEqual([bajo.rol, bajo.habilitacion.estado], ["entrenador", "insuficiente"]);
  await verlo(404);
  assert.equal((await ok("GET", "/macrociclos", { token: e.token })).macrociclos.length, 1);
  await guardar(e, { grado: "2gup" });
  await entra();
  // Pasa a azul sin autorización: queda pendiente y subirlo otra vez no lo aprueba.
  await guardar(e, { grado: "4gup" });
  await verlo(404);
  await guardar(e, { grado: "2gup" });
  await verlo(404);
  await ok(...aprobar(club, e.id));
  await entra();

  // El responsable también queda suspendido, y al corregir recupera su club.
  await guardar(club, { grado: "6gup" });
  await falla(403, "POST", "/club/codigo", { token: club.token });
  assert.equal((await ok("GET", "/club", { token: club.token })).club.codigo, undefined);
  await falla(404, "GET", `/deportistas/${a.id}`, { token: club.token });
  await guardar(club, { grado: "2gup" });
  await ok("GET", `/deportistas/${a.id}`, { token: club.token });
});

prueba("entrenadores: cuenta antigua sin grado", async () => {
  const casos = { "2gup": "habilitado", "4gup": "pendiente", "8gup": "insuficiente" };
  for (const [grado, esperado] of Object.entries(casos)) {
    const club = await crearClub(`Antiguo ${grado}`);
    const a = await deportistaEn(club);
    await generar(club);
    await pool.query("UPDATE usuarios SET grado = NULL, fecha_nacimiento = NULL WHERE id = ?", [club.id]);
    await pool.query("DELETE FROM seminarios_entrenador WHERE usuario_id = ?", [club.id]);
    const viejo = await registrar("entrenador");
    await pool.query("UPDATE usuarios SET grado = NULL, fecha_nacimiento = NULL WHERE id = ?", [viejo.id]);
    await falla(403, "POST", "/club", { token: viejo.token, body: { nombre: "No" } });

    await ok("POST", "/auth/login", { body: { email: club.email, password: "clave-de-prueba" } });
    const t = { token: club.token };
    const u = await perfil(club);
    assert.deepEqual([u.perfil_completo, u.habilitacion.estado], [false, "incompleto"]);
    assert.equal((await ok("GET", "/macrociclos", t)).macrociclos.length, 1);
    await falla(404, "GET", `/deportistas/${a.id}`, t);
    await falla(400, "PUT", "/auth/perfil", { ...t, body: { modalidad: "kyorugi", nivel: "competitivo", grado } });
    let nuevo = await guardar(club, { grado, seminarios: [SEMINARIO] });
    if (esperado === "habilitado") {
      assert.match(nuevo.habilitacion.mensaje, /foto de su certificado/);
      await falla(404, "GET", `/deportistas/${a.id}`, t);
    }
    await ok(...subirFoto(club, nuevo.seminarios[0].id));
    nuevo = await perfil(club);
    assert.deepEqual([nuevo.rol, nuevo.habilitacion.estado], ["entrenador", esperado]);
    assert.equal((await ok("GET", "/macrociclos", t)).macrociclos.length, 1);
    if (esperado === "habilitado") await ok("GET", `/deportistas/${a.id}`, t);
    else await falla(404, "GET", `/deportistas/${a.id}`, t);
  }
});

prueba("seminarios: borrar el único suspende, los cambios quedan a la vista y no se publican", async () => {
  const club = await crearClub("Club Tortuga");
  const a = await deportistaEn(club);
  const e = await entrenadorDe(club, "2gup");
  await ok(...aprobar(club, e.id));
  const ver = (estado) => falla(estado, "GET", `/deportistas/${a.id}`, { token: e.token });
  const entra = () => ok("GET", `/deportistas/${a.id}`, { token: e.token });
  await entra();
  const [s] = (await perfil(e)).seminarios;
  assert.deepEqual(s, { id: s.id, ...SEMINARIO, con_foto: true });

  // Editar conserva la foto; un id ajeno no sirve.
  let u = await guardar(e, { grado: "2gup", seminarios: [{ ...s, entidad: "Federación" }, { ...SEMINARIO, tipo: "juez" }] });
  assert.deepEqual(u.seminarios.map((x) => x.con_foto), [true, false]);
  const ajeno = (await perfil(club)).seminarios[0].id;
  await falla(400, "PUT", "/auth/perfil", { token: e.token, body: { ...PERFIL, seminarios: [{ ...SEMINARIO, id: ajeno }] } });
  await falla(400, "PUT", "/auth/perfil", { token: e.token, body: { ...PERFIL, fecha_nacimiento: "2024-06-01", grado: "8gup" } });

  u = await guardar(e, { grado: "2gup", seminarios: [] });
  assert.equal(u.habilitacion.estado, "incompleto");
  await ver(404);
  assert.equal((await pool.query("SELECT COUNT(*) AS n FROM certificados_foto WHERE seminario_id = ?", [s.id]))[0][0].n, 0);
  const visto = (await ok("GET", "/club", { token: club.token })).miembros.find((m) => m.id === e.id);
  assert.equal(visto.cambios_seminarios.length, 2);
  assert.equal(visto.cambios_seminarios[0].nuevos.length, 0);
  assert.equal(visto.edad, calcularEdad(PERFIL.fecha_nacimiento));
  assert.equal(visto.fecha_nacimiento, undefined);
  u = await guardar(e, { grado: "2gup", seminarios: [SEMINARIO] });
  await ver(404);
  await ok(...subirFoto(e, u.seminarios[0].id));
  await entra();

  await ok("PUT", "/club/ficha", { token: club.token, body: { nombre: "Club Tortuga", publicado: true } });
  const { clubes } = await ok("GET", "/clubes?nombre=tortuga");
  const publico = JSON.stringify(await ok("GET", `/clubes/${clubes[0].id}`));
  const paraDeportista = JSON.stringify(await ok("GET", "/club", { token: a.token }));
  for (const texto of [publico, paraDeportista]) assert.ok(!/seminario|Liga de|Rojo/i.test(texto));
});

prueba("foto del certificado: quién la ve, archivos falsos, metadatos y borrado", async () => {
  const club = await crearClub("Club Nutria");
  const otroClub = await crearClub("Club Garza");
  const a = await deportistaEn(club);
  const [negro, rojo, azul, solicitante] = [
    await entrenadorDe(club, "1dan"), await entrenadorDe(club, "2gup"),
    await entrenadorDe(club, "4gup"), await entrenadorDe(club, "2gup"),
  ];
  for (const e of [negro, rojo]) await ok(...aprobar(club, e.id));
  const fotoDe = (e) => `/certificados/${e.usuario.seminarios[0].id}`;
  const administrador = await elAdmin();

  const { s, h } = await api("GET", fotoDe(azul), { token: azul.token });
  assert.deepEqual([s, h.get("cache-control"), h.get("x-content-type-options"), h.get("content-type")], [200, "no-store", "nosniff", "image/jpeg"]);
  const guardada = (await pool.query("SELECT imagen FROM certificados_foto WHERE seminario_id = ?", [azul.usuario.seminarios[0].id]))[0][0].imagen;
  assert.ok(!/SECRET/.test(guardada.toString("latin1")) && guardada.includes("tabla") && guardada.length < FOTO.length);

  await falla(401, "GET", fotoDe(azul));
  for (const e of [club, negro]) assert.equal((await api("GET", fotoDe(azul), { token: e.token })).s, 200);
  for (const e of [rojo, solicitante, otroClub, a, administrador]) await falla(404, "GET", fotoDe(azul), { token: e.token });
  // De un rojo que pide entrar, solo el responsable.
  assert.equal((await api("GET", fotoDe(solicitante), { token: club.token })).s, 200);
  await falla(404, "GET", fotoDe(solicitante), { token: negro.token });
  // Ya autorizado, el negro deja de verla y el responsable no.
  await ok(...aprobar(negro, azul.id));
  await falla(404, "GET", fotoDe(azul), { token: negro.token });
  assert.equal((await api("GET", fotoDe(azul), { token: club.token })).s, 200);
  // Al rechazar o salir, el club pierde el acceso.
  await ok("DELETE", `/club/solicitudes/${solicitante.id}`, { token: club.token });
  await falla(404, "GET", fotoDe(solicitante), { token: club.token });
  await ok("POST", "/club/salir", { token: azul.token });
  await falla(404, "GET", fotoDe(azul), { token: club.token });

  const id = azul.usuario.seminarios[0].id;
  for (const falso of [Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'></svg>"), Buffer.from("%PDF-1.7 documento de prueba"), Buffer.from("ffd8ffe000104a464946", "hex"), Buffer.concat([Buffer.from("ffd8ff", "hex"), Buffer.alloc(60, 7)])]) {
    await falla(400, ...subirFoto(azul, id, falso));
  }
  await falla(413, ...subirFoto(azul, id, Buffer.concat([FOTO, Buffer.alloc(1.5 * 1024 * 1024)])));
  await falla(404, ...subirFoto(rojo, id));
  await falla(403, ...subirFoto(a, id));
  await falla(404, "DELETE", fotoDe(azul), { token: club.token });

  // Los listados dicen si hay foto, pero no la traen.
  for (const [ruta, quien] of [["/club", club], ["/auth/perfil", rojo], ["/avisos", club], ["/admin/solicitudes", administrador]]) {
    assert.ok(!/imagen|"data":\[/.test(JSON.stringify(await ok("GET", ruta, { token: quien.token }))), ruta);
  }

  // Reemplazar después de aprobado queda a la vista del responsable; borrar elimina y suspende.
  await new Promise((r) => setTimeout(r, 1100));
  await ok(...subirFoto(rojo, rojo.usuario.seminarios[0].id));
  const visto = (await ok("GET", "/club", { token: club.token })).miembros.find((m) => m.id === rojo.id);
  assert.equal(visto.cambio_tras_aprobacion, true);
  assert.equal(visto.cambios_seminarios[0].nuevos[0].foto, "nueva");
  await ok("DELETE", fotoDe(rojo), { token: rojo.token });
  assert.equal((await pool.query("SELECT COUNT(*) AS n FROM certificados_foto WHERE seminario_id = ?", [rojo.usuario.seminarios[0].id]))[0][0].n, 0);
  assert.equal((await perfil(rojo)).habilitacion.estado, "incompleto");
  await falla(404, "GET", fotoDe(rojo), { token: rojo.token });
  let ultimo;
  for (let i = 0; i < 25; i++) ultimo = await api(...subirFoto(negro, negro.usuario.seminarios[0].id));
  assert.equal(ultimo.s, 429);
});

prueba("administrador: la marca no se consigue por la API y no da acceso a otros clubes", async () => {
  const trampa = { administrador: true, es_admin: 1, admin: true, administradores: [1] };
  const tramposo = await registrar("entrenador", trampa);
  await ok("PUT", "/auth/perfil", { token: tramposo.token, body: { ...PERFIL, ...trampa } });
  const club = await crearClub("Club Búho");
  const a = await deportistaEn(club);
  const { sesiones, id: planId } = await generar(club, { practicante_id: a.id });
  const administrador = await elAdmin();
  for (const quien of [tramposo, club, a]) {
    const t = { token: quien.token };
    await falla(403, "GET", "/admin/solicitudes", t);
    await falla(403, "POST", "/admin/solicitudes/1/aprobar", t);
    await falla(403, "POST", "/admin/solicitudes/1/rechazar", { ...t, body: { motivo: "x" } });
    assert.equal((await ok("GET", "/avisos", t)).clubes_por_revisar, undefined);
  }
  await falla(401, "GET", "/admin/solicitudes");
  const t = { token: administrador.token };
  assert.ok(!/admin/i.test(JSON.stringify(await ok("GET", "/auth/perfil", t))));
  await falla(403, "GET", `/deportistas/${a.id}`, t);
  await falla(404, "GET", `/sesiones/${sesiones[0].id}`, t);
  await falla(404, "GET", `/macrociclos/${planId}/detalle`, t);

  const { hacerAdmin } = require("../scripts/hacerAdmin");
  assert.match(await hacerAdmin(pool, "nadie@x.test", async () => true), /No hay ninguna cuenta/);
  assert.match(await hacerAdmin(pool, a.email, async () => false), /Cancelado/);
  await falla(403, "GET", "/admin/solicitudes", { token: a.token });
  // Si se quita la marca, deja de servir en la siguiente petición.
  await hacerAdmin(pool, tramposo.email, async () => true);
  await ok("GET", "/admin/solicitudes", { token: tramposo.token });
  // Su propio club queda aprobado y registrado.
  assert.equal((await ok("POST", "/club", { token: tramposo.token, body: { nombre: "Club del admin" } })).aprobada, true);
  const [[propia]] = await pool.query("SELECT estado, decidido_por, decidido_en FROM solicitudes_club WHERE solicitante_id = ?", [tramposo.id]);
  assert.deepEqual([propia.estado, propia.decidido_por], ["aprobada", tramposo.id]);
  assert.ok(propia.decidido_en && (await ok("GET", "/club", { token: tramposo.token })).club.codigo);
  await pool.query("DELETE FROM administradores WHERE usuario_id = ?", [tramposo.id]);
  await falla(403, "GET", "/admin/solicitudes", { token: tramposo.token });
});

prueba("clubes nuevos: pendiente, foto para el administrador, rechazo, reenvío y aprobación", async () => {
  const e = await registrar("entrenador", { grado: "2gup" });
  const t = { token: e.token };
  const administrador = await elAdmin();
  const foto = `/certificados/${e.usuario.seminarios[0].id}`;
  await falla(404, "GET", foto, { token: administrador.token });
  const pedir = (nombre) => ["POST", "/club", { ...t, body: { nombre, ciudad: "Cali" } }];
  assert.equal((await ok(...pedir("Club Pantera"))).aprobada, false);
  await falla(409, ...pedir("Otro"));
  const pendiente = await ok("GET", "/club", t);
  assert.deepEqual([pendiente.club, pendiente.solicitud.estado], [null, "pendiente"]);
  await falla(403, "POST", "/club/codigo", t);
  await falla(403, "PUT", "/club/ficha", { ...t, body: { nombre: "X", publicado: true } });
  assert.equal((await ok("GET", "/clubes?nombre=pantera")).clubes.length, 0);
  const solicitud = await solicitudDe("Club Pantera");
  assert.deepEqual([solicitud.grado_nombre, solicitud.seminarios[0].con_foto, solicitud.ya_existia], ["Rojo", true, false]);
  assert.ok(!JSON.stringify(solicitud).includes(PERFIL.fecha_nacimiento) && !JSON.stringify(solicitud).includes(e.email));
  assert.equal((await api("GET", foto, { token: administrador.token })).s, 200);
  assert.ok((await ok("GET", "/avisos", { token: administrador.token })).clubes_por_revisar >= 1);

  await falla(400, ...(await decidirClub("Club Pantera", "rechazar")));
  await ok(...(await decidirClub("Club Pantera", "rechazar", { motivo: "La foto no se lee." })));
  await falla(404, "GET", foto, { token: administrador.token });
  assert.equal((await ok("GET", "/club", t)).solicitud.motivo, "La foto no se lee.");
  const { personales } = await ok("GET", "/avisos", t);
  assert.match(personales[0].mensaje, /La foto no se lee/);
  await ok("POST", "/avisos/leidos", { ...t, body: { hasta: personales[0].id } });
  assert.equal((await ok("GET", "/avisos", t)).personales.length, 0);

  await ok(...pedir("Club Pantera"));
  // Si deja de cumplir mientras espera, no se puede aprobar.
  await guardar(e, { grado: "4gup" });
  await falla(409, ...(await decidirClub("Club Pantera", "aprobar")));
  await guardar(e, { grado: "2gup" });
  const aprobacion = await decidirClub("Club Pantera", "aprobar");
  await ok(...aprobacion);
  await falla(404, ...aprobacion);
  await falla(404, "GET", foto, { token: administrador.token });
  assert.ok((await ok("GET", "/club", t)).club.codigo);

  // Cancelar; y no se entra a otro club con una solicitud abierta.
  const otro = await registrar("entrenador");
  await ok("POST", "/club", { token: otro.token, body: { nombre: "Club Iguana" } });
  const { codigo } = (await ok("GET", "/club", t)).club;
  const unirse = { token: otro.token, body: { codigo } };
  await falla(409, "POST", "/club/unirse", unirse);
  await ok("DELETE", "/club/solicitud", { token: otro.token });
  await falla(404, "DELETE", "/club/solicitud", { token: otro.token });
  await ok("POST", "/club/unirse", unirse);
  assert.equal((await ok("GET", "/avisos", t)).entrenadores_por_aprobar, 1);
  await ok(...aprobar(e, otro.id));
  assert.match((await ok("GET", "/avisos", { token: otro.token })).personales[0].mensaje, /aprobada/);
});

prueba("club que ya existía con la 002: conserva todo y funciona al aprobarlo", async () => {
  const club = await crearClub("Club Condor");
  const a = await deportistaEn(club);
  await ok("PUT", "/club/ficha", { token: club.token, body: { nombre: "Club Condor", publicado: true } });
  await pool.query("DELETE FROM solicitudes_club WHERE solicitante_id = ?", [club.id]);
  const { aplicarArchivo, CARPETA } = require("../scripts/aplicarMigracion");
  const conexion = await pool.getConnection();
  await aplicarArchivo(conexion, path.join(CARPETA, "003_autorizacion_entrenadores.sql"));
  conexion.release();

  const t = { token: club.token };
  const vista = await ok("GET", "/club", t);
  assert.deepEqual([vista.club.nombre, vista.club.aprobado, vista.club.codigo, vista.solicitud.estado], ["Club Condor", false, undefined, "pendiente"]);
  await falla(404, "GET", `/deportistas/${a.id}`, t);
  await falla(409, "POST", "/club", { ...t, body: { nombre: "Club Condor" } });
  await falla(404, "DELETE", "/club/solicitud", t);
  assert.equal((await ok("GET", "/clubes?nombre=condor")).clubes.length, 0);
  const nuevo = await registrar("practicante");
  await falla(400, "POST", "/club/unirse", { token: nuevo.token, body: { codigo: club.codigo, confirmar: true } });
  assert.ok((await perfil(a)).club_id);

  assert.equal((await solicitudDe("Club Condor")).ya_existia, true);
  await ok(...(await decidirClub("Club Condor", "rechazar", { motivo: "Revisar" })));
  assert.equal((await ok("GET", "/club", t)).solicitud.motivo, "Revisar");
  await ok("POST", "/club", { ...t, body: { nombre: "Club Cóndor", ciudad: "Pasto" } });
  await ok(...(await decidirClub("Club Cóndor", "aprobar")));
  assert.equal((await ok("GET", "/club", t)).club.codigo, club.codigo);
  await ok("GET", `/deportistas/${a.id}`, t);
  assert.equal((await ok("GET", "/clubes?nombre=condor")).clubes.length, 1);
});

prueba("correo al administrador: sin configurar, caído, lento de reenviar y sin datos personales", async () => {
  const http = require("node:http");
  const recibidos = [];
  let responder = 500;
  const falso = http.createServer((req, res) => {
    let cuerpo = "";
    req.on("data", (d) => (cuerpo += d));
    req.on("end", () => {
      recibidos.push({ clave: req.headers.authorization, ...JSON.parse(cuerpo) });
      res.writeHead(responder).end("{}");
    });
  });
  await new Promise((r) => falso.listen(0, "127.0.0.1", r));
  const errores = [];
  const original = console.error;
  console.error = (...x) => errores.push(x.join(" "));
  const espera = () => new Promise((r) => setTimeout(r, 300));
  const pedirYRechazar = async (e, nombre) => {
    await ok("POST", "/club", { token: e.token, body: { nombre } });
    await espera();
    await ok(...(await decidirClub(nombre, "rechazar", { motivo: "x" })));
  };
  try {
    await elAdmin();
    const e = await registrar("entrenador");
    await pedirYRechazar(e, "Club Correo");
    assert.match(errores.at(-1), /falta configurar RESEND_API_KEY/);
    Object.assign(process.env, {
      RESEND_API_KEY: "clave-secreta", ADMIN_NOTIFY_EMAIL: "admin@privado.test",
      RESEND_API_URL: `http://127.0.0.1:${falso.address().port}/`, APP_URL: "https://sitio.test/web/",
    });
    await pedirYRechazar(e, "Club Correo");
    assert.match(errores.at(-1), /http_500$/);
    assert.ok(!/clave-secreta|admin@privado/.test(errores.join(" ")));
    responder = 200;
    for (let i = 0; i < 3; i++) await pedirYRechazar(e, "Club Correo");
    assert.equal(recibidos.length, 2); // el que falló y uno solo de los tres seguidos
    const correo = recibidos[1];
    assert.deepEqual([correo.from, correo.to, correo.clave], ["onboarding@resend.dev", ["admin@privado.test"], "Bearer clave-secreta"]);
    assert.equal(correo.text, "Hay una solicitud de club por revisar.\n\nhttps://sitio.test/web/solicitudes.html");
    falso.close();
    const otro = await registrar("entrenador");
    process.env.RESEND_API_URL = "http://127.0.0.1:1/";
    await pedirYRechazar(otro, "Club Caído");
    assert.match(errores.at(-1), /no se pudo conectar/);
  } finally {
    console.error = original;
    falso.close();
    for (const k of ["RESEND_API_KEY", "ADMIN_NOTIFY_EMAIL", "RESEND_API_URL", "APP_URL"]) process.env[k] = "";
  }
});

prueba("registro sin seminario: crea la cuenta, no da funciones y puede ser administrador", async () => {
  const club = await crearClub("Club Colibrí");
  const a = await deportistaEn(club);
  for (const seminarios of [undefined, [], [SEMINARIO]]) {
    const e = await registrar("entrenador", { sinFoto: true, seminarios, codigo_club: club.codigo });
    const t = { token: e.token };
    assert.equal(e.usuario.habilitacion.estado, "incompleto");
    assert.match(e.usuario.habilitacion.mensaje, /un seminario de entrenador o juez, con la foto/);
    assert.equal(e.usuario.puede_crear_club, false);
    await falla(403, "POST", "/club", { ...t, body: { nombre: "Sin foto" } });
    // Con el código queda pedida la entrada, pero no se puede aprobar hasta que complete.
    assert.equal(e.usuario.club_estado, "pendiente");
    assert.ok([403, 409].includes((await api(...aprobar(club, e.id))).s));
    await falla(404, "GET", `/deportistas/${a.id}`, t);
  }
  const repetido = await registrar("entrenador", { sinFoto: true, seminarios: undefined });
  assert.match(
    await falla(409, "POST", "/auth/registro", {
      ip: "10.8.0.9", body: { nombre: "N", email: repetido.email, password: "clave-de-prueba", acepta_privacidad: true, ...PERMISO, rol: "entrenador", ...PERFIL },
    }),
    /Ya hay una cuenta con ese correo. Inicia sesión/
  );

  const { hacerAdmin } = require("../scripts/hacerAdmin");
  assert.match(await hacerAdmin(pool, repetido.email, async () => true), /ya es administrador/);
  const t = { token: repetido.token };
  await ok("GET", "/admin/solicitudes", t);
  assert.ok((await ok("GET", "/avisos", t)).clubes_por_revisar >= 0);
  assert.equal((await perfil(repetido)).habilitacion.estado, "incompleto");
  await falla(403, "POST", "/club", { ...t, body: { nombre: "Club propio" } });
  const [s] = (await guardar(repetido, { seminarios: [SEMINARIO] })).seminarios;
  await falla(403, "POST", "/club", { ...t, body: { nombre: "Club propio" } });
  await ok(...subirFoto(repetido, s.id));
  assert.equal((await ok("POST", "/club", { ...t, body: { nombre: "Club propio" } })).aprobada, true);
  await pool.query("DELETE FROM administradores WHERE usuario_id = ?", [repetido.id]);
});
