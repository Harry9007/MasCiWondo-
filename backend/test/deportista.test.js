// El programa como arranca: sin clubes. Deportista con su perfil, test y planes, y entrenador unido
// solo por el código. Mismas reglas que integracion.test.js: solo MySQL local y desechable.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const PUERTO = process.env.TEST_DB_PORT;
const BASE = "masciwondo_prueba_codigo";
Object.assign(process.env, {
  DB_HOST: "127.0.0.1",
  DB_PORT: PUERTO || "1",
  DB_USER: "root",
  DB_PASSWORD: "",
  DB_NAME: BASE,
  DB_SSL: "false",
  CLUBES_ACTIVOS: "",
  MAIL_PROVIDER: "", BREVO_API_KEY: "", BREVO_API_URL: "",
  RESEND_API_KEY: "",
  ADMIN_NOTIFY_EMAIL: "",
  RESEND_API_URL: "",
  MAIL_FROM: "",
  APP_URL: "",
});

const { hoyIso } = require("../../shared/perfilDeportista");
const RAIZ = path.resolve(__dirname, "../..");
const leer = (ruta) => fs.readFileSync(path.join(RAIZ, ruta), "utf8").replace(/\r\n/g, "\n");
const HOY = hoyIso();
const sumarDias = (dia, n) => new Date(Date.parse(dia) + n * 86400000).toISOString().slice(0, 10);
const nacidoHace = (anos) => `${Number(HOY.slice(0, 4)) - anos}-01-01`;
const LUNES = sumarDias(HOY, 7 - ((new Date(HOY).getUTCDay() + 6) % 7));

let root;
let pool;
let servidor;
let url;

let pedidos = 0; // cada pedido desde otra dirección: el límite de cuentas por red se prueba aparte
async function api(metodo, ruta, quien, body, tipo = "application/json") {
  const r = await fetch(url + ruta, {
    method: metodo,
    headers: { "cf-connecting-ip": `10.7.${++pedidos >> 8}.${pedidos & 255}`, ...(quien && { Authorization: `Bearer ${quien.token}` }), ...(body && { "Content-Type": tipo }) },
    body: Buffer.isBuffer(body) ? body : body && JSON.stringify(body),
  });
  const esJson = (r.headers.get("content-type") || "").includes("json");
  return { s: r.status, d: esJson ? await r.json() : null };
}
async function ok(...pedido) {
  const r = await api(...pedido);
  assert.ok(r.s < 300, `${pedido[0]} ${pedido[1]}: ${r.s} ${JSON.stringify(r.d)}`);
  return r.d;
}
async function falla(estado, ...pedido) {
  const r = await api(...pedido);
  assert.equal(r.s, estado, `${pedido[0]} ${pedido[1]}: ${r.s} ${JSON.stringify(r.d)?.slice(0, 300)}`);
  return r.d?.error ?? "";
}

const SEMINARIO = { tipo: "entrenador", nivel: "nacional", entidad: "Liga", fecha: "2024-05-01", certificado: "" };
const parte = (marca, texto) => {
  const c = Buffer.from([0xff, marca, 0, 0]);
  c.writeUInt16BE(texto.length + 2, 2);
  return Buffer.concat([c, Buffer.from(texto, "latin1")]);
};
const FOTO = Buffer.concat([
  Buffer.from([0xff, 0xd8]), parte(0xe0, "JFIF\0datos"), parte(0xdb, "tabla"), parte(0xda, "inicio"),
  Buffer.from([1, 2, 0xff, 0xd9]),
]);
const DATOS = {
  fecha_nacimiento: "2000-01-01", grado: "1dan", modalidad: "kyorugi", nivel: "competitivo",
  pausa_entrenamiento: "activo", dias_disponibles: 4, lesion: "no",
};
const PLAN = { tipo: "mesociclo", fecha_inicio: LUNES, dias_entrenamiento: ["lunes", "martes", "jueves", "viernes"], datos_confirmados: true };
const SANO = { alarma: false, lesion: "no" };
const TEST = { flexiones: 8, sentadillas: 40, plancha_seg: 60, flexibilidad_cm: 2, patadas: 17, patadas_izq: 12, patadas_der: 18, salto_cm: 180 };

const PERMISO = { acudiente_nombre: "Mamá", acudiente_autoriza: true }; // solo cuenta si es menor
let contador = 0;
async function cuenta(rol, extra = {}) {
  contador++;
  const d = await ok("POST", "/auth/registro", null, {
    nombre: `${rol} ${contador}`, email: `c${contador}@prueba.test`, password: "clave-de-prueba", acepta_privacidad: true, rol, ...extra,
  });
  return { token: d.token, id: d.usuario.id, email: d.usuario.email, usuario: d.usuario };
}
const perfil = async (quien) => (await ok("GET", "/auth/perfil", quien)).usuario;
const deportista = async (cambios = {}) => {
  const d = await cuenta("practicante");
  await ok("PUT", "/auth/perfil", d, { ...DATOS, ...PERMISO, ...cambios });
  return d;
};
const subirFoto = (quien, seminarioId) => ok("PUT", `/certificados/${seminarioId}`, quien, FOTO, "image/jpeg");

let admin;
async function elAdmin() {
  if (!admin) {
    admin = await cuenta("practicante");
    await require("../scripts/hacerAdmin").hacerAdmin(pool, admin.email, async () => true);
  }
  return admin;
}
const revisiones = async () => ok("GET", "/admin/revisiones", await elAdmin());
const revisionDe = async (quien) =>
  (await revisiones()).pendientes.find((r) => r.nombre === quien.usuario.nombre);

const NEGRO = { ...DATOS, seminarios: [SEMINARIO] };
async function entrenador({ aprobar = true, ...extra } = {}) {
  const e = await cuenta("entrenador", { ...NEGRO, ...extra });
  await subirFoto(e, e.usuario.seminarios[0].id);
  if (aprobar) await ok("POST", `/admin/revisiones/${(await revisionDe(e)).id}/aprobar`, await elAdmin(), {});
  return e;
}
const codigoDe = async (d, opciones = {}) =>
  (await ok("POST", "/compartir/codigo", d, { permiso: "ajustar", historial: false, ...opciones })).codigo;
const canjear = (e, codigo) => ok("POST", "/compartir/canjear", e, { codigo });
const generar = async (quien, extra = {}) => {
  const d = await ok("POST", "/macrociclos/generar", quien, { ...PLAN, ...extra });
  return { ...d, detalle: await ok("GET", `/macrociclos/${d.macrociclo_id}/detalle`, quien) };
};
const cambiosDe = (s, extra = {}) => ({
  version: s.version, fecha_sesion: s.fecha_sesion, lugar_terreno: "Parque", nota: "Ajuste",
  ejercicios: s.ejercicios.map(({ id, ejercicio_id, series, repeticiones_o_tiempo, pausa_seg, porcentaje_intensidad }) => ({
    id, ejercicio_id, series, repeticiones_o_tiempo, pausa_seg, porcentaje_intensidad,
  })),
  ...extra,
});
const rutina = (fecha = HOY) => ({
  fecha, motivo: "extra", duracion_min: 30, rpe: 5,
  ejercicios: [{ nombre_libre: "Trote", series: 1, repeticiones_o_tiempo: "20 min" }],
});

const prueba = (nombre, fn) => test(nombre, { skip: !PUERTO && "requiere TEST_DB_PORT" }, fn);

test.before(async () => {
  if (!PUERTO) return;
  root = await require("mysql2/promise").createConnection({
    host: "127.0.0.1", port: Number(PUERTO), user: "root", multipleStatements: true,
  });
  await root.query(`DROP DATABASE IF EXISTS ${BASE}`);
  await root.query(leer("database/schema.sql").replaceAll("taekwondo_periodizacion", BASE));
  await root.query(leer("database/seed_taekwondo.sql"));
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
  await pool?.end();
  await root.query(`DROP DATABASE IF EXISTS ${BASE}`);
  await root.end();
});

prueba("recorrido: cuenta corta, datos por partes, y el servidor no deja saltarlos", async () => {
  const d = await cuenta("practicante");
  assert.deepEqual(d.usuario.pasos, { datos: false, test: "primero", plan: false });
  await falla(400, "POST", "/tests/previa", d, SANO);
  const orden = ["fecha_nacimiento", "grado", "modalidad", "nivel", "pausa_entrenamiento", "dias_disponibles", "lesion"];
  for (const campo of orden) {
    assert.match(await falla(400, "POST", "/macrociclos/generar", d, PLAN), /completa en Mi perfil/);
    await ok("PUT", "/auth/perfil", d, { [campo]: DATOS[campo] });
  }
  const p = await perfil(d);
  assert.equal(p.pasos.datos, true);
  for (const campo of orden) assert.equal(p[campo], DATOS[campo]);
  await falla(400, "PUT", "/auth/perfil", d, { grado: "3poom" });
  const plan = await generar(d);
  assert.match(plan.explicacion_test, /Sin test/);
  assert.equal((await perfil(d)).pasos.plan, true);
});

prueba("planes: los tres tipos, vista previa sin guardar, choques y datos inválidos", async () => {
  const d = await deportista();
  const esperado = { macrociclo: ["anio", 12], mesociclo: ["mes", 4], microciclo: ["semana", 1] };
  for (const [tipo, [granularidad, semanas]] of Object.entries(esperado)) {
    const previa = await ok("POST", "/macrociclos/vista-previa", d, { ...PLAN, tipo });
    const antes = (await ok("GET", "/macrociclos", d)).macrociclos.length;
    const plan = await generar(d, { tipo });
    assert.equal((await ok("GET", "/macrociclos", d)).macrociclos.length, antes + 1);
    assert.equal(plan.detalle.macrociclo.tipo, tipo);
    assert.equal(plan.detalle.macrociclo.granularidad_generacion, granularidad);
    assert.equal(plan.detalle.microciclos.length, semanas);
    assert.equal(plan.detalle.sesiones.length, previa.sesiones);
    assert.equal(previa.fecha_fin, plan.resumen.fecha_fin);
    assert.equal(previa.avisos.some((a) => /Coincide con otro plan/.test(a)), antes > 0);
    assert.equal(plan.detalle.mesociclos.length === 1, tipo !== "macrociclo");
  }
  const mal = [
    { tipo: "otro" }, { fecha_inicio: sumarDias(HOY, -1) }, { fecha_inicio: "" }, { semanas: 9 }, { semanas: "x" },
    { fecha_torneo: LUNES }, { fecha_torneo: sumarDias(LUNES, 120) }, { dias_entrenamiento: [] },
    { datos_confirmados: false }, { dias_entrenamiento: ["lunes", "martes", "miercoles", "jueves", "viernes"] },
    { tipo: "microciclo", fecha_inicio: sumarDias(LUNES, 5), dias_entrenamiento: ["lunes"] },
  ];
  const total = (await ok("GET", "/macrociclos", d)).macrociclos.length;
  for (const cambio of mal) {
    await falla(400, "POST", "/macrociclos/generar", d, { ...PLAN, ...cambio });
    await falla(400, "POST", "/macrociclos/vista-previa", d, { ...PLAN, ...cambio });
  }
  assert.equal((await ok("GET", "/macrociclos", d)).macrociclos.length, total);

  // Con torneo, termina ese día y la fecha queda en el perfil solo al guardar.
  const torneo = sumarDias(LUNES, 7 * 17 + 5);
  const conTorneo = { tipo: "macrociclo", fecha_torneo: torneo };
  await ok("POST", "/macrociclos/vista-previa", d, { ...PLAN, ...conTorneo });
  assert.equal((await perfil(d)).proximo_torneo, null);
  const plan = await generar(d, conTorneo);
  assert.equal(plan.resumen.fecha_fin, torneo);
  assert.equal(plan.resumen.modelo_periodizacion, "preparatorio_competitivo");
  assert.equal((await perfil(d)).proximo_torneo, torneo);
});

prueba("test: seguridad, molestias, omisiones, valores absurdos e historial", async () => {
  const d = await deportista();
  const previa = (cuerpo, quien = d) => ok("POST", "/tests/previa", quien, cuerpo);
  const guardar = (seguridad, resultados) => ["POST", "/tests", d, { seguridad, resultados }];

  await falla(400, "POST", "/tests/previa", d, {});
  await falla(400, "POST", "/tests/previa", d, { alarma: false, lesion: "molestia" });
  assert.match((await previa({ alarma: true, lesion: "no" })).mensajes[0], /profesional de salud/);
  await falla(403, ...guardar({ alarma: true, lesion: "no" }, TEST));
  assert.equal((await previa(SANO)).pruebas.length, 7);

  for (const malo of [{}, { flexiones: 999 }, { flexiones: -1 }, { plancha_seg: 1.5 }, { sentadillas: "muchas" }, { salto_cm: 9000 }]) {
    await falla(400, ...guardar(SANO, malo));
  }
  await ok(...guardar(SANO, { flexiones: 10 }));
  await ok(...guardar(SANO, TEST));
  const { tests, sugerencia, pruebas } = await ok("GET", "/tests", d);
  assert.equal(pruebas.find((p) => p.codigo === "flexiones").referencia, 30);
  // Un resultado de la forma anterior se conserva marcado, invita a repetir y no se compara.
  await pool.query("UPDATE evaluaciones_fisicas SET protocolo = 1 WHERE practicante_id = ?", [d.id]);
  const antiguo = await ok("GET", "/tests", d);
  assert.deepEqual([antiguo.sugerencia, antiguo.tests.every((t) => t.anterior), antiguo.tests[0].flexiones], ["cambio", true, 8]);
  await pool.query("UPDATE evaluaciones_fisicas SET protocolo = 2 WHERE practicante_id = ?", [d.id]);
  assert.deepEqual([tests.length, tests[0].flexiones, tests[1].sentadillas, sugerencia], [2, 8, null, null]);
  await pool.query("UPDATE evaluaciones_fisicas SET fecha_evaluacion = ? WHERE practicante_id = ?", [sumarDias(HOY, -45), d.id]);
  assert.equal((await ok("GET", "/tests", d)).sugerencia, "repetir");

  // Una molestia en las piernas quita lo que las carga, también en el servidor, y pasa al perfil.
  const molestia = { alarma: false, lesion: "molestia", zonas: ["piernas"] };
  assert.deepEqual((await previa(molestia)).pruebas, ["flexiones", "plancha"]);
  await falla(400, ...guardar(molestia, { sentadillas: 20 }));
  assert.equal((await perfil(d)).lesion, "molestia");
  assert.equal((await previa({ alarma: false, lesion: "molestia", zonas: ["otra"] })).permitido, false);
  await previa({ alarma: false, lesion: "lesion" });
  assert.equal((await previa(SANO)).permitido, false);
  await falla(403, "POST", "/macrociclos/generar", d, PLAN);

  // Sin alto impacto no hay salto; menor de edad y pausa reciben su aviso.
  const menor = await deportista({ fecha_nacimiento: nacidoHace(11), grado: "6gup", pausa_entrenamiento: "3_12m" });
  const r = await previa(SANO, menor);
  assert.ok(!r.pruebas.includes("salto") && r.mensajes.some((m) => /adulto/.test(m)) && r.mensajes.some((m) => /sin entrenar/.test(m)));

  const otro = await deportista();
  await falla(404, "DELETE", `/tests/${tests[0].id}`, otro);
  assert.equal((await ok("GET", "/tests", otro)).tests.length, 0);
  assert.deepEqual((await ok("GET", "/tests", await entrenador())).tests, []);
  await ok("DELETE", `/tests/${tests[0].id}`, d);
});

prueba("test: ajusta el plan nuevo, no los ya creados, y nunca supera los límites", async () => {
  const d = await deportista();
  const antes = await generar(d);
  await ok("POST", "/tests", d, { seguridad: SANO, resultados: TEST });
  const igual = await ok("GET", `/macrociclos/${antes.macrociclo_id}/detalle`, d);
  assert.deepEqual(igual, antes.detalle);
  const despues = await generar(d);
  assert.match(despues.explicacion_test, /fuerza de brazos.*pierna izquierda/);
  const codigos = (plan) => new Set(plan.detalle.sesiones.flatMap((s) => s.ejercicios.map((e) => e.ejercicio_nombre)));
  const flexiones = [...codigos(despues)].find((n) => /Flexiones/.test(n));
  assert.ok(flexiones && ![...codigos(antes)].includes(flexiones));
  assert.ok(despues.detalle.sesiones.some((s) => s.ejercicios.some((e) => /pierna izquierda/.test(e.notas_tecnicas))));
});

prueba("clubes apagados: nada responde ni da acceso, y sus datos siguen intactos", async () => {
  const [d, e] = [await deportista(), await entrenador()];
  const [{ insertId: club }] = await pool.query(
    "INSERT INTO clubes (nombre, nombre_busqueda, codigo, responsable_id, publicado) VALUES ('Tigre', 'tigre', 'ABCDEFGH', ?, 1)", [e.id]);
  await pool.query("INSERT INTO solicitudes_club (solicitante_id, nombre, club_id, estado) VALUES (?, 'Tigre', ?, 'aprobada')", [e.id, club]);
  await pool.query("UPDATE usuarios SET club_id = ?, club_estado = 'aprobado', club_desde = '2020-01-01', comparte_historial = 1 WHERE id IN (?)", [club, [d.id, e.id]]);
  await pool.query("INSERT INTO estados_deportista (practicante_id, club_id, entrenador_id, estado, motivo, fecha_inicio, creado_en) VALUES (?, ?, ?, 'bloqueado', 'Rodilla', ?, DATE_ADD(NOW(), INTERVAL 1 MINUTE))", [d.id, club, e.id, HOY]);
  const [[{ id: macro }]] = [[{ id: (await pool.query(
    "INSERT INTO macrociclos (creador_id, practicante_id, titulo, modelo_periodizacion, granularidad_generacion, modalidad, objetivo_principal, fecha_inicio, fecha_fin) VALUES (?, ?, 'Del club', 'atr', 'mes', 'kyorugi', 'x', ?, ?)",
    [e.id, d.id, HOY, sumarDias(HOY, 20)]))[0].insertId }]];
  const foto = async () => JSON.stringify(await Promise.all(["clubes", "solicitudes_club", "estados_deportista"].map(async (t) => (await pool.query(`SELECT * FROM ${t}`))[0])));
  const inicial = await foto();

  for (const quien of [d, e, await elAdmin()]) {
    for (const [m, r] of [["GET", "/clubes?nombre=tigre"], ["GET", `/clubes/${club}`], ["GET", `/clubes/${club}/logo`],
      ["GET", "/club"], ["POST", "/club"], ["POST", "/club/unirse"], ["POST", "/club/salir"], ["POST", "/club/codigo"],
      ["DELETE", `/club/miembros/${d.id}`], ["PUT", "/club/ficha"], ["GET", "/club/logo"]]) {
      await falla(404, m, r, quien, m === "GET" || m === "DELETE" ? undefined : { codigo: "ABCDEFGH", nombre: "X", confirmar: true });
    }
  }
  await falla(404, "GET", "/admin/solicitudes", await elAdmin());
  await falla(404, "POST", "/admin/solicitudes/1/aprobar", await elAdmin(), {});
  const [pd, pe] = [await perfil(d), await perfil(e)];
  for (const p of [pd, pe]) assert.deepEqual([p.club_id, p.club_estado, p.club_nombre], [null, null, null]);

  // El antiguo entrenador del club no ve a nadie, pero conserva el plan que hizo, sin reportes.
  assert.equal((await ok("GET", "/deportistas", e)).deportistas.length, 0);
  await falla(404, "GET", `/deportistas/${d.id}`, e);
  await falla(404, "POST", `/deportistas/${d.id}/estado`, e, { estado: "disponible", fecha_inicio: HOY });
  assert.deepEqual((await ok("GET", "/macrociclos", e)).macrociclos.map((m) => m.id), [macro]);
  assert.ok((await ok("GET", "/macrociclos", d)).macrociclos.some((m) => m.id === macro));

  // El bloqueo del club ya no aplica, pero hay que responder de nuevo por la lesión.
  assert.equal(pd.disponibilidad.estado, "disponible");
  assert.deepEqual(pd.datos_faltantes, ["si tienes una lesión o molestia"]);
  assert.match(await falla(400, "POST", "/macrociclos/generar", d, PLAN), /lesión/);
  await pool.query("UPDATE estados_deportista SET creado_en = '2024-01-01' WHERE practicante_id = ?", [d.id]);
  const inicial2 = await foto();
  await ok("PUT", "/auth/perfil", d, { lesion: "no" });
  await generar(d);
  assert.equal(await foto(), inicial2);
  assert.notEqual(inicial, "");
  assert.equal((await ok("GET", "/avisos", await elAdmin())).clubes_por_revisar, undefined);
});

prueba("entrenador: solo cinturón negro mayor de 18; los demás pueden pasar a deportista", async () => {
  const intento = (extra) => ["POST", "/auth/registro", null, { nombre: "X", email: "x@prueba.test", password: "clave-de-prueba", acepta_privacidad: true, rol: "entrenador", ...NEGRO, ...extra }];
  for (const grado of ["2gup", "4gup", "1poom_pend", "10gup"]) {
    assert.match(await falla(403, ...intento({ grado })), /1\.er dan.*poom/);
  }
  await falla(403, ...intento({ fecha_nacimiento: nacidoHace(17) }));

  const e = await entrenador();
  const plan = await generar(e, { tipo: undefined, titulo: "Propio", fecha_fin: sumarDias(LUNES, 20) });
  const d = await deportista();
  await canjear(e, await codigoDe(d));
  await falla(403, "POST", "/auth/pasar-a-deportista", e, { confirmar: true });
  await pool.query("UPDATE usuarios SET grado = '2gup' WHERE id = ?", [e.id]);
  const p = await perfil(e);
  assert.equal(p.habilitacion.estado, "insuficiente");
  assert.ok(p.puede_pasar_a_deportista && !p.puede_usar_codigos);
  assert.equal((await ok("GET", "/deportistas", e)).deportistas.length, 0);
  await falla(404, "GET", `/deportistas/${d.id}`, e);
  await falla(403, "POST", "/macrociclos/generar", e, PLAN);
  assert.equal((await ok("GET", "/macrociclos", e)).macrociclos.length, 1);

  await falla(400, "POST", "/auth/pasar-a-deportista", e, {});
  const { usuario } = await ok("POST", "/auth/pasar-a-deportista", e, { confirmar: true });
  assert.deepEqual([usuario.rol, usuario.email, usuario.grado], ["practicante", e.email, "2gup"]);
  assert.ok((await ok("GET", "/macrociclos", e)).macrociclos.some((m) => m.id === plan.macrociclo_id));
  assert.equal((await ok("GET", "/compartir", d)).entrenadores.length, 0);
  await falla(403, "POST", "/auth/pasar-a-deportista", e, { confirmar: true });
  await falla(403, "POST", "/auth/pasar-a-deportista", d, { confirmar: true });
});

prueba("revisión: pasa sola a la lista, rechazo, corrección, aprobación y cambios que la anulan", async () => {
  const e = await cuenta("entrenador", NEGRO);
  assert.equal(await revisionDe(e), undefined); // falta la foto
  const [s] = e.usuario.seminarios;
  await falla(404, "GET", `/certificados/${s.id}`, await elAdmin());
  await subirFoto(e, s.id);
  const d = await deportista();
  const codigo = await codigoDe(d);
  const r = await revisionDe(e);
  assert.ok(r.edad >= 18 && r.seminarios.length === 1 && !JSON.stringify(r).match(/2000-01-01|@prueba/));
  assert.ok((await ok("GET", "/avisos", admin)).entrenadores_por_revisar >= 1);
  assert.equal((await ok("GET", "/avisos", e)).entrenadores_por_revisar, undefined);
  assert.equal((await api("GET", `/certificados/${s.id}`, admin)).s, 200);
  assert.equal((await perfil(e)).habilitacion.estado, "en_revision");

  // Mientras espera no usa el código, y el código no se gasta.
  assert.match(await falla(403, "POST", "/compartir/canjear", e, { codigo }), /en revisión/);
  for (const quien of [e, d]) {
    await falla(403, "GET", "/admin/revisiones", quien);
    await falla(403, "POST", `/admin/revisiones/${r.id}/aprobar`, quien, {});
  }
  await falla(403, "POST", "/auth/revision", d, {});
  await falla(400, "POST", `/admin/revisiones/${r.id}/rechazar`, admin, {});
  await ok("POST", `/admin/revisiones/${r.id}/rechazar`, admin, { motivo: "Foto borrosa" });
  assert.deepEqual([(await perfil(e)).revision.estado, (await perfil(e)).revision.motivo], ["rechazada", "Foto borrosa"]);
  await falla(403, "POST", "/compartir/canjear", e, { codigo });
  await falla(404, "GET", `/certificados/${s.id}`, admin); // ya decidió
  await falla(404, "POST", `/admin/revisiones/${r.id}/aprobar`, admin, {});
  // Guardar sin cambiar nada no reenvía; corregir la foto, sí.
  await ok("PUT", "/auth/perfil", e, { ...DATOS, seminarios: (await perfil(e)).seminarios });
  assert.equal(await revisionDe(e), undefined);
  await subirFoto(e, s.id);
  await ok("POST", `/admin/revisiones/${(await revisionDe(e)).id}/aprobar`, admin, {});
  await canjear(e, codigo);
  const [[fila]] = await pool.query("SELECT * FROM revisiones_entrenador WHERE entrenador_id = ? ORDER BY id DESC LIMIT 1", [e.id]);
  assert.deepEqual([fila.estado, fila.metodo, fila.decidido_por], ["aprobada", "administrador", admin.id]);
  assert.ok(fila.decidido_en);

  // El administrador no ve deportistas por serlo.
  await falla(403, "GET", "/deportistas", admin);
  await falla(403, "GET", `/deportistas/${d.id}`, admin);

  const veA = async () => (await ok("GET", "/deportistas", e)).deportistas.length;
  const aprobar = async () => ok("POST", `/admin/revisiones/${(await revisionDe(e)).id}/aprobar`, admin, {});
  assert.equal(await veA(), 1);
  // Cada cambio suspende el acceso sin borrar el vínculo; al aprobar de nuevo, vuelve.
  const guardar = (cambio) => ok("PUT", "/auth/perfil", e, { ...DATOS, grado: "2dan", ...cambio });
  const cambios = [
    () => guardar({}),
    () => subirFoto(e, s.id),
    async () => { await ok("DELETE", `/certificados/${s.id}`, e); assert.equal(await veA(), 0); await subirFoto(e, s.id); },
    async () => guardar({ seminarios: (await perfil(e)).seminarios.map((x) => ({ ...x, entidad: "Otra" })) }),
  ];
  for (const cambiar of cambios) {
    await cambiar();
    assert.equal(await veA(), 0);
    await falla(404, "GET", `/deportistas/${d.id}`, e);
    assert.equal((await ok("GET", "/compartir", d)).entrenadores[0].en_pausa, true);
    await aprobar();
    assert.equal(await veA(), 1);
  }
  // Agregar otro seminario no toca lo ya aprobado.
  await guardar({ seminarios: [...(await perfil(e)).seminarios, SEMINARIO] });
  assert.equal(await veA(), 1);

  // Quien ya cumplía antes de existir la revisión aparece solo; y reenviar sin cambios funciona.
  const viejo = await entrenador({ aprobar: false });
  await pool.query("DELETE FROM revisiones_entrenador WHERE entrenador_id = ?", [viejo.id]);
  const rv = await revisionDe(viejo);
  await ok("POST", `/admin/revisiones/${rv.id}/rechazar`, admin, { motivo: "x" });
  await ok("POST", "/auth/revision", viejo, {});
  assert.ok(await revisionDe(viejo));

  // El administrador que cumple queda aprobado y registrado.
  const jefe = await cuenta("entrenador", NEGRO);
  await require("../scripts/hacerAdmin").hacerAdmin(pool, jefe.email, async () => true);
  await subirFoto(jefe, jefe.usuario.seminarios[0].id);
  assert.equal((await perfil(jefe)).puede_usar_codigos, true);
  const [[suya]] = await pool.query("SELECT * FROM revisiones_entrenador WHERE entrenador_id = ?", [jefe.id]);
  assert.deepEqual([suya.estado, suya.metodo, suya.decidido_por], ["aprobada", "administrador", jefe.id]);
});

prueba("código: solo lo genera el deportista; usado, vencido, anulado, adivinado y límites", async () => {
  const [d, e, otro] = [await deportista(), await entrenador(), await entrenador()];
  await falla(403, "POST", "/compartir/codigo", e, { permiso: "ver" });
  await falla(403, "GET", "/compartir", e);
  await falla(400, "POST", "/compartir/codigo", d, {});
  await falla(400, "POST", "/compartir/codigo", d, { permiso: "todo" });
  const primero = await codigoDe(d);
  assert.match(primero, /^[A-Z2-9]{5}-[A-Z2-9]{5}$/);
  const [[guardado]] = await pool.query("SELECT * FROM codigos_compartir WHERE deportista_id = ?", [d.id]);
  assert.ok(!JSON.stringify(guardado).includes(primero.replace("-", "")));
  assert.ok(!JSON.stringify(await ok("GET", "/compartir", d)).includes(primero));
  const dias = (guardado.expira_en - Date.now()) / 86400000;
  assert.ok(dias > 6 && dias < 8.1);

  await falla(403, "POST", "/compartir/canjear", d, { codigo: primero });
  await falla(403, "POST", "/compartir/canjear", await deportista(), { codigo: primero });
  const segundo = await codigoDe(d); // anula el primero
  await ok("DELETE", "/compartir/codigo", d);
  const tercero = await codigoDe(d);
  await pool.query("UPDATE codigos_compartir SET expira_en = '2020-01-01' WHERE deportista_id = ? AND anulado_en IS NULL", [d.id]);
  // Cada motivo se dice claro y nunca de quién es el código.
  for (const [codigo, motivo] of [
    [primero, /anulado/], [segundo, /anulado/], [tercero, /venció/], ["AAAAA-AAAAA", /no existe/], ["AAAA", /son 10 letras y números, y escribiste 4/],
  ]) {
    const error = await falla(400, "POST", "/compartir/canjear", e, { codigo });
    assert.match(error, motivo);
    assert.ok(!error.includes(d.usuario.nombre));
  }

  const bueno = await codigoDe(d, { permiso: "ver" });
  const [r1, r2] = await Promise.all([e, otro].map((x) => api("POST", "/compartir/canjear", x, { codigo: ` ${bueno.toLowerCase().replace("-", " - ")} ` })));
  assert.deepEqual([r1.s, r2.s].sort(), [200, 400]); // un solo uso, aun a la vez
  assert.match([r1, r2].find((r) => r.s === 400).d.error, /ya se usó/);
  const { personales } = await ok("GET", "/avisos", d);
  assert.ok(personales.some((a) => /usó tu código/.test(a.mensaje)));

  const terco = await entrenador();
  for (let i = 0; i < 10; i++) await falla(400, "POST", "/compartir/canjear", terco, { codigo: "BBBBB-BBBBB" });
  await falla(429, "POST", "/compartir/canjear", terco, { codigo: await codigoDe(d) });
});

prueba("solo ver: consulta y comenta, pero no cambia nada por la API", async () => {
  const [d, e] = [await deportista({ lesion: "molestia", lesion_zona: "Tobillo", institucion: "UN" }), await entrenador()];
  const plan = await generar(d);
  const { id: rutinaId } = await ok("POST", "/rutinas", d, rutina());
  await ok("POST", "/tests", d, { seguridad: { alarma: false, lesion: "molestia", zonas: ["piernas"] }, resultados: { flexiones: 9 } });
  await canjear(e, await codigoDe(d, { permiso: "ver" }));
  const ficha = await ok("GET", `/deportistas/${d.id}`, e);
  assert.equal(ficha.deportista.puede_ajustar, false);
  assert.equal(ficha.tests.length, 1);
  assert.ok(!new RegExp(`${d.email}|2000-01-01`).test(JSON.stringify(ficha)));
  assert.ok(!JSON.stringify(await ok("GET", "/deportistas", e)).includes(d.email));

  const s = plan.detalle.sesiones[0];
  await ok("GET", `/sesiones/${s.id}`, e);
  const prohibido = [
    ["PUT", `/sesiones/${s.id}`, cambiosDe(s)], ["POST", `/sesiones/${s.id}/suspension`, { version: 1, suspendida: true }],
    ["POST", `/sesiones/${s.id}/ajustar-fatiga`, { rpe_reportado: 9 }], ["POST", `/sesiones/${s.id}/alternativa-ligera`, {}],
    ["POST", `/deportistas/${d.id}/estado`, { estado: "bloqueado", motivo: "x", fecha_inicio: HOY }],
    ["POST", `/deportistas/${d.id}/suspender-pendientes`, { suspender: true }], ["POST", `/rutinas/${rutinaId}/revision`, { comentario: "x" }],
    ["POST", "/macrociclos/generar", { ...PLAN, practicante_id: d.id }], ["POST", "/macrociclos/vista-previa", { ...PLAN, practicante_id: d.id }],
  ];
  for (const [m, r, b] of prohibido) await falla(403, m, r, e, b);
  assert.deepEqual((await ok("GET", `/macrociclos/${plan.macrociclo_id}/detalle`, d)).sesiones[0], s);

  await ok("POST", "/compartir/comentarios", e, { deportista_id: d.id, texto: "Buen trabajo" });
  await ok("POST", "/compartir/comentarios", e, { sesion_id: s.id, texto: "Cuida la guardia" });
  assert.equal((await ok("GET", "/compartir", d)).comentarios.length, 2);
  assert.equal((await ok("GET", `/sesiones/${s.id}/cambios`, d)).comentarios[0].texto, "Cuida la guardia");
  assert.ok(!/Buen trabajo|guardia/.test(JSON.stringify(await ok("GET", "/avisos", d))));

  // Otro entrenador no ve ni al deportista ni los comentarios.
  const ajeno = await entrenador();
  for (const [m, r, b] of [["GET", `/deportistas/${d.id}`], ["GET", `/sesiones/${s.id}`], ["GET", `/macrociclos/${plan.macrociclo_id}/detalle`],
    ["POST", "/compartir/comentarios", { deportista_id: d.id, texto: "x" }], ["POST", "/compartir/comentarios", { sesion_id: s.id, texto: "x" }]]) {
    await falla(404, m, r, ajeno, b);
  }
  assert.equal((await ok("GET", "/rutinas", ajeno)).rutinas.length, 0);
});

prueba("ver y ajustar: recorrido completo hasta dejar de compartir", async () => {
  const [d, e] = [await deportista(), await entrenador()];
  const plan = await generar(d);
  await canjear(e, await codigoDe(d));
  const { id: rutinaId } = await ok("POST", "/rutinas", d, rutina());
  const [s, s2] = plan.detalle.sesiones;
  await ok("PUT", `/sesiones/${s.id}`, e, cambiosDe(s));
  await ok("POST", `/sesiones/${s2.id}/suspension`, e, { version: s2.version, suspendida: true });
  await ok("POST", `/rutinas/${rutinaId}/revision`, e, { comentario: "Bien" });
  assert.match(await falla(403, "PUT", `/sesiones/${s.id}`, d, cambiosDe({ ...s, version: 2 })), /entrenador/);
  const suyo = await generar(e, { practicante_id: d.id, tipo: "microciclo", fecha_inicio: sumarDias(LUNES, 70) });
  assert.ok((await ok("GET", "/macrociclos", d)).macrociclos.some((m) => m.id === suyo.macrociclo_id));

  // Restricción y bloqueo: el deportista ve quién y por qué.
  const poner = (estado) => ok("POST", `/deportistas/${d.id}/estado`, e, { estado, motivo: "Dolor de rodilla", fecha_inicio: HOY });
  await poner("con_restriccion");
  assert.ok((await ok("POST", "/macrociclos/vista-previa", d, PLAN)).avisos.some((a) => /carga mínima/.test(a)));
  await poner("bloqueado");
  const { disponibilidad } = await perfil(d);
  assert.deepEqual([disponibilidad.estado, disponibilidad.motivo, disponibilidad.entrenador_nombre], ["bloqueado", "Dolor de rodilla", e.usuario.nombre]);
  await falla(403, "POST", "/macrociclos/generar", d, PLAN);
  await falla(403, "POST", "/macrociclos/generar", e, { ...PLAN, practicante_id: d.id });
  assert.equal((await ok("POST", "/tests/previa", d, SANO)).permitido, false);

  // Deja de compartir con la sesión del entrenador abierta: el efecto es inmediato.
  const [acceso] = (await ok("GET", "/compartir", d)).entrenadores;
  await falla(404, "DELETE", `/compartir/entrenadores/${acceso.id}`, await deportista());
  await ok("DELETE", `/compartir/entrenadores/${acceso.id}`, d);
  for (const [m, r, b] of [["GET", `/deportistas/${d.id}`], ["GET", `/sesiones/${s.id}`], ["PUT", `/sesiones/${s.id}`, cambiosDe(s)],
    ["GET", `/macrociclos/${plan.macrociclo_id}/detalle`], ["GET", `/macrociclos/${suyo.macrociclo_id}/detalle`],
    ["POST", `/deportistas/${d.id}/estado`, { estado: "disponible", fecha_inicio: HOY }], ["POST", "/compartir/comentarios", { deportista_id: d.id, texto: "x" }]]) {
    await falla(404, m, r, e, b);
  }
  // El bloqueo se va, pero debe responder por la lesión. Los ajustes y su historial quedan.
  const p = await perfil(d);
  assert.deepEqual([p.disponibilidad.estado, p.lesion], ["disponible", null]);
  assert.match(await falla(400, "POST", "/macrociclos/generar", d, PLAN), /lesión/);
  await ok("PUT", "/auth/perfil", d, { lesion: "no" });
  await generar(d);
  const { sesion } = await ok("GET", `/sesiones/${s.id}`, d);
  assert.deepEqual([sesion.lugar_terreno, sesion.puede_modificar], ["Parque", true]);
  assert.ok((await ok("GET", `/sesiones/${s.id}/cambios`, d)).cambios.length > 0);
});

prueba("historial: aparte y a elección; bajar a solo ver retira el bloqueo", async () => {
  const [d, e] = [await deportista(), await entrenador()];
  const ayer = sumarDias(HOY, -3);
  await ok("POST", "/rutinas", d, rutina(ayer));
  await ok("POST", "/tests", d, { seguridad: SANO, resultados: TEST });
  await pool.query("UPDATE evaluaciones_fisicas SET fecha_evaluacion = ? WHERE practicante_id = ?", [ayer, d.id]);
  await canjear(e, await codigoDe(d));
  const ve = async () => [(await ok("GET", "/rutinas", e)).rutinas.length, (await ok("GET", `/deportistas/${d.id}`, e)).tests.length];
  assert.deepEqual(await ve(), [0, 0]);
  const acceso = async () => (await ok("GET", "/compartir", d)).entrenadores[0];
  const permiso = async (cuerpo) => ok("PUT", `/compartir/entrenadores/${(await acceso()).id}`, d, cuerpo);
  await permiso({ permiso: "ajustar", historial: true });
  assert.deepEqual(await ve(), [1, 1]);
  await ok("POST", `/deportistas/${d.id}/estado`, e, { estado: "bloqueado", motivo: "x", fecha_inicio: HOY });
  await permiso({ permiso: "ver", historial: false });
  assert.deepEqual(await ve(), [0, 0]);
  const p = await perfil(d);
  assert.deepEqual([p.disponibilidad.estado, p.lesion], ["disponible", null]);
  await falla(403, "POST", `/deportistas/${d.id}/estado`, e, { estado: "bloqueado", motivo: "x", fecha_inicio: HOY });
  // Otro código al mismo entrenador actualiza el acceso, sin duplicarlo.
  await canjear(e, await codigoDe(d, { permiso: "ajustar" }));
  const { entrenadores } = await ok("GET", "/compartir", d);
  assert.deepEqual([entrenadores.length, entrenadores[0].permiso], [1, "ajustar"]);
});

// --- Página del plan y descargas ---

async function descargar(quien, id, consulta) {
  const r = await fetch(`${url}/macrociclos/${id}/descarga?${consulta}`, { headers: { Authorization: `Bearer ${quien.token}` } });
  return { s: r.status, tipo: r.headers.get("content-type"), nombre: r.headers.get("content-disposition"), datos: Buffer.from(await r.arrayBuffer()) };
}

prueba("página del plan: avance en la lista, partes de cada ejercicio y permiso de editar", async () => {
  const d = await deportista();
  const p = await generar(d);
  const [enLista] = (await ok("GET", "/macrociclos", d)).macrociclos;
  assert.equal(enLista.sesiones_total, p.detalle.sesiones.length);
  assert.equal(enLista.sesiones_hechas, 0);
  const s = p.detalle.sesiones[0];
  assert.ok(s.tipo_sesion && s.duracion_estimada > 0 && s.situacion === "sin_reporte");
  assert.equal(s.ejercicios[0].bloque, "calentamiento");
  assert.equal(s.ejercicios.at(-1).bloque, "vuelta_calma");
  assert.equal(s.puede_modificar, true);

  const e = await entrenador();
  await falla(404, "GET", `/macrociclos/${p.macrociclo_id}/detalle`, e);
  await canjear(e, await codigoDe(d, { permiso: "ver" }));
  const vista = await ok("GET", `/macrociclos/${p.macrociclo_id}/detalle`, e);
  assert.ok(vista.sesiones.every((x) => !x.puede_modificar), "con permiso de ver no edita");
  const [suyo] = (await ok("GET", "/deportistas", e)).deportistas;
  assert.equal(suyo.grado, DATOS.grado);
  assert.equal(suyo.proxima_sesion.macrociclo_id, p.macrociclo_id);
});

prueba("descargas: PDF y Excel, con los mismos permisos del plan y sin datos privados", async () => {
  const d = await deportista();
  const { macrociclo_id: id } = await generar(d, { titulo: "=1+1 Año ñandú" });
  for (const consulta of ["formato=pdf&semana=1", "formato=pdf"]) {
    const r = await descargar(d, id, consulta);
    assert.equal(r.s, 200);
    assert.equal(r.tipo, "application/pdf");
    assert.equal(r.datos.subarray(0, 5).toString(), "%PDF-");
    assert.match(r.nombre, /filename="MasCiWondo-1-1-Anio-niandu-(semana-1|completo)\.pdf"/);
  }
  const excel = await descargar(d, id, "formato=excel");
  assert.equal(excel.s, 200);
  assert.equal(excel.datos.subarray(0, 2).toString(), "PK");

  assert.equal((await descargar(d, id, "formato=word")).s, 400);
  assert.equal((await descargar(d, id, "formato=pdf&semana=99")).s, 404);
  assert.equal((await descargar(await deportista(), id, "formato=pdf")).s, 404);
  const e = await entrenador();
  assert.equal((await descargar(e, id, "formato=excel")).s, 404);
  await canjear(e, await codigoDe(d, { permiso: "ver" }));
  assert.equal((await descargar(e, id, "formato=excel")).s, 200);

  const { leerPlan } = require("../src/services/planService");
  const { prepararDescarga } = require("../src/services/descargaPlanService");
  const plan = await leerPlan({ id: d.id, rol: "practicante" }, id);
  plan.sesiones[0].motivo_inasistencia = "motivo reservado";
  const texto = JSON.stringify(prepararDescarga(plan, null));
  for (const privado of ["motivo reservado", d.email, DATOS.fecha_nacimiento]) assert.ok(!texto.includes(privado), privado);
});

// --- El entrenador también entrena, y crea modelos ---

const PARA_ENTRENAR = { pausa_entrenamiento: "activo", dias_disponibles: 4, lesion: "no", nivel: "competitivo", modalidad: "kyorugi" };
const MODELO = { edad: "18_35", grado: "1dan", nivel: "competitivo", modalidad: "kyorugi" };
const cambiarModelo = (extra = {}) => ({ ...PLAN, datos_confirmados: undefined, modelo: { ...MODELO, ...extra } });

// Cada estado en el que puede estar una cuenta de entrenador.
async function entrenadoresPorEstado() {
  const incompleto = await cuenta("entrenador", { ...NEGRO, seminarios: [] });
  const enRevision = await entrenador({ aprobar: false });
  const rechazado = await entrenador({ aprobar: false });
  await ok("POST", `/admin/revisiones/${(await revisionDe(rechazado)).id}/rechazar`, await elAdmin(), { motivo: "Foto borrosa" });
  const sinDan = await entrenador();
  await pool.query("UPDATE usuarios SET grado = '2gup' WHERE id = ?", [sinDan.id]);
  const administrador = await entrenador();
  await pool.query("INSERT INTO administradores (usuario_id) VALUES (?)", [administrador.id]);
  return { incompleto, en_revision: enRevision, rechazado, insuficiente: sinDan, habilitado: await entrenador(), administrador };
}

prueba("entrenador: crea sus propios planes y modelos en cualquier estado, y para otros solo si está aprobado", async () => {
  const d = await deportista();
  for (const [estado, e] of Object.entries(await entrenadoresPorEstado())) {
    const aprobado = ["habilitado", "administrador"].includes(estado);
    assert.equal((await perfil(e)).habilitacion.estado, aprobado ? "habilitado" : estado);
    // Primero sus datos, como cualquiera; guardarlos no cambia su revisión.
    const mio = { ...PLAN, practicante_id: e.id };
    assert.match(await falla(400, "POST", "/macrociclos/vista-previa", e, mio), /completa en Mi entrenamiento: tiempo sin entrenar/);
    await ok("PUT", "/auth/perfil", e, PARA_ENTRENAR);
    const despues = await perfil(e);
    assert.equal(despues.habilitacion.estado, aprobado ? "habilitado" : estado);
    assert.equal(despues.pasos.datos, true);
    assert.equal(despues.rol, "entrenador");

    await falla(400, "POST", "/macrociclos/generar", e, { ...mio, datos_confirmados: false });
    await falla(400, "POST", "/macrociclos/generar", e, { ...mio, dias_entrenamiento: ["lunes", "martes", "miercoles", "jueves", "viernes"] });
    const { detalle } = await generar(e, { practicante_id: e.id });
    const [s, otra, tercera] = detalle.sesiones;
    assert.equal(detalle.macrociclo.es_propio, true);
    assert.ok(detalle.sesiones.every((x) => x.puede_modificar && !x.solo_plan && x.practicante_id === e.id));
    await ok("POST", `/sesiones/${s.id}/ajustar-fatiga`, e, { rpe_reportado: 6, duracion_min: 60, motivo_ajuste: "bien" });
    await ok("POST", `/sesiones/${otra.id}/no-asistida`, e, { motivo: "Viaje" });
    await ok("PUT", `/sesiones/${tercera.id}`, e, cambiosDe(tercera));
    await ok("POST", `/sesiones/${tercera.id}/alternativa-ligera`, e, {});
    const vista = (await ok("GET", `/macrociclos/${detalle.macrociclo.id}/detalle`, e)).sesiones;
    assert.equal(vista.find((x) => x.id === s.id).rpe_reportado, 6);
    assert.equal(vista.find((x) => x.id === otra.id).motivo_inasistencia, "Viaje");
    const enLista = (await ok("GET", "/macrociclos", e)).macrociclos.find((p) => p.id === detalle.macrociclo.id);
    assert.deepEqual([enLista.es_propio, enLista.es_modelo, enLista.sesiones_hechas], [true, false, 1]);

    // Test y rutinas propias
    await ok("POST", "/tests", e, { seguridad: SANO, resultados: TEST });
    assert.equal((await ok("GET", "/tests", e)).tests.length, 1);
    const { id: rutinaId } = await ok("POST", "/rutinas", e, rutina());
    await ok("PUT", `/rutinas/${rutinaId}`, e, rutina());
    assert.equal((await ok("GET", `/rutinas?deportistaId=${e.id}`, e)).rutinas.length, 1);
    assert.equal((await ok("GET", "/rutinas", e)).rutinas.length, 0); // no se revisa a sí mismo
    assert.ok(!(await ok("GET", "/deportistas", e)).deportistas.some((x) => x.id === e.id));
    await falla(404, "GET", `/deportistas/${e.id}`, e);

    // Modelo
    const modelo = await generar(e, cambiarModelo());
    assert.equal(modelo.detalle.macrociclo.es_modelo, true);
    await ok("PUT", `/sesiones/${modelo.detalle.sesiones[0].id}`, e, cambiosDe(modelo.detalle.sesiones[0]));

    // Para otros
    await falla(aprobado ? 404 : 403, "POST", "/macrociclos/generar", e, { ...PLAN, practicante_id: d.id });
    await falla(aprobado ? 404 : 403, "POST", "/macrociclos/vista-previa", e, { ...PLAN, practicante_id: d.id });
    if (!aprobado) {
      await falla(403, "POST", "/macrociclos/generar", e, PLAN);
      await falla(403, "POST", `/deportistas/${d.id}/estado`, e, { estado: "disponible" });
      await falla(403, "POST", `/rutinas/${rutinaId}/revision`, e, {});
    }
  }
});

prueba("entrenador: con permiso de ajustar crea para su deportista con los datos y límites de esa persona", async () => {
  const e = await entrenador();
  const ajusta = await deportista({ dias_disponibles: 3 });
  const soloVer = await deportista();
  const lesionado = await deportista({ lesion: "lesion" });
  await canjear(e, await codigoDe(ajusta));
  await canjear(e, await codigoDe(soloVer, { permiso: "ver" }));
  await canjear(e, await codigoDe(lesionado));
  const lista = new Map((await ok("GET", "/deportistas", e)).deportistas.map((d) => [d.id, d]));
  assert.equal(lista.get(ajusta.id).impedimento_plan, null);
  assert.equal(lista.get(ajusta.id).dias_disponibles, 3);
  assert.match(lista.get(soloVer.id).impedimento_plan, /Solo puedes ver/);
  assert.match(lista.get(lesionado.id).impedimento_plan, /lesión/);
  const tres = ["lunes", "miercoles", "viernes"];
  assert.match(await falla(400, "POST", "/macrociclos/generar", e, { ...PLAN, practicante_id: ajusta.id }), /máximo 3 días/);
  const { detalle } = await generar(e, { practicante_id: ajusta.id, dias_entrenamiento: tres });
  assert.equal(detalle.macrociclo.es_propio, false);
  await falla(403, "POST", "/macrociclos/generar", e, { ...PLAN, practicante_id: soloVer.id });
  await falla(403, "POST", "/macrociclos/generar", e, { ...PLAN, practicante_id: lesionado.id });
  // El permiso retirado y la cuenta sin aprobar cortan el acceso a lo ajeno, pero no a lo propio.
  await pool.query("UPDATE revisiones_entrenador SET estado = 'rechazada' WHERE entrenador_id = ?", [e.id]);
  await falla(403, "PUT", `/sesiones/${detalle.sesiones[0].id}`, e, cambiosDe(detalle.sesiones[0]));
  await falla(403, "POST", `/sesiones/${detalle.sesiones[0].id}/ajustar-fatiga`, e, { rpe_reportado: 5 });
  await ok("PUT", "/auth/perfil", e, PARA_ENTRENAR);
  await ok("POST", "/macrociclos/generar", e, { ...PLAN, practicante_id: e.id });
});

prueba("entrenador: lo suyo no lo ve otro entrenador ni un deportista", async () => {
  const e = await entrenador();
  await ok("PUT", "/auth/perfil", e, PARA_ENTRENAR);
  const propio = await generar(e, { practicante_id: e.id });
  const modelo = await generar(e, cambiarModelo());
  for (const quien of [await entrenador(), await deportista(), await elAdmin()]) {
    await falla(quien.usuario.rol === "entrenador" ? 404 : 403, "POST", "/macrociclos/generar", quien, { ...PLAN, practicante_id: e.id, modelo: quien.usuario.rol === "entrenador" ? undefined : MODELO });
    for (const { detalle } of [propio, modelo]) {
      const { id } = detalle.macrociclo;
      await falla(404, "GET", `/macrociclos/${id}/detalle`, quien);
      await falla(404, "GET", `/macrociclos/${id}/descarga?formato=pdf&informe=1`, quien);
      await falla(404, "PUT", `/macrociclos/${id}/informe`, quien, { institucion: "X" });
      await falla(404, "PUT", `/macrociclos/${id}/titulo`, quien, { titulo: "X" });
      await falla(404, "POST", `/macrociclos/${id}/duplicar`, quien, {});
      await falla(404, "DELETE", `/macrociclos/${id}`, quien);
      await falla(404, "GET", `/sesiones/${detalle.sesiones[0].id}`, quien);
      await falla(404, "PUT", `/sesiones/${detalle.sesiones[0].id}`, quien, cambiosDe(detalle.sesiones[0]));
    }
  }
  // Los cambios de modelo no sirven para borrar un plan de verdad.
  await falla(404, "DELETE", `/macrociclos/${propio.macrociclo_id}`, e);
  await falla(404, "POST", `/macrociclos/${propio.macrociclo_id}/duplicar`, e, {});
});

prueba("modelos: no son sesiones de nadie; se renombran, duplican, editan y borran", async () => {
  const e = await entrenador();
  const d = await deportista();
  await canjear(e, await codigoDe(d));
  const antes = await ok("GET", "/deportistas", e);
  const { detalle, macrociclo_id: id } = await generar(e, { ...cambiarModelo(), tipo: "macrociclo", titulo: "Liga" });
  const [s] = detalle.sesiones;
  assert.deepEqual(await ok("GET", "/deportistas", e), antes);
  for (const quien of [e, d]) assert.equal((await ok("GET", "/sesiones", quien)).sesiones.length, 0);
  assert.equal((await perfil(e)).pasos.plan, false);
  const { sesion } = await ok("GET", `/sesiones/${s.id}`, e);
  assert.deepEqual([sesion.es_modelo, sesion.puede_modificar, sesion.puede_reportar, sesion.puede_marcar_inasistencia, sesion.puede_comentar], [true, true, false, false, false]);
  await falla(409, "POST", `/sesiones/${s.id}/ajustar-fatiga`, e, { rpe_reportado: 9 });
  await falla(409, "POST", `/sesiones/${s.id}/alternativa-ligera`, e, {});
  await falla(409, "POST", `/sesiones/${s.id}/suspension`, e, { suspendida: true, version: s.version });
  await falla(403, "POST", `/sesiones/${s.id}/no-asistida`, e, { motivo: "x" });
  await falla(404, "POST", "/rutinas", e, { ...rutina(), sesion_reemplazada_id: s.id });

  const cambio = cambiosDe(s);
  cambio.ejercicios[0].series = 7;
  await ok("PUT", `/sesiones/${s.id}`, e, cambio);
  await ok("PUT", `/macrociclos/${id}/informe`, e, { institucion: "Liga de prueba", observaciones: "Nota" });
  await ok("PUT", `/macrociclos/${id}/titulo`, e, { titulo: "Liga juvenil" });
  await falla(400, "PUT", `/macrociclos/${id}/titulo`, e, { titulo: " " });
  const copiaId = (await ok("POST", `/macrociclos/${id}/duplicar`, e, {})).macrociclo_id;
  const copia = await ok("GET", `/macrociclos/${copiaId}/detalle`, e);
  const original = await ok("GET", `/macrociclos/${id}/detalle`, e);
  assert.equal(copia.macrociclo.titulo, "Liga juvenil (copia)");
  assert.deepEqual(copia.macrociclo.perfil_modelo, original.macrociclo.perfil_modelo);
  assert.deepEqual(copia.macrociclo.informe, original.macrociclo.informe);
  const contenido = (p) => p.sesiones.map((x) => [x.fecha_sesion, x.lugar_terreno, x.ejercicios.map((y) => [y.ejercicio_id, y.series, y.repeticiones_o_tiempo, y.pausa_seg, y.porcentaje_intensidad])]);
  assert.deepEqual(contenido(copia), contenido(original));
  assert.equal(copia.sesiones[0].ejercicios[0].series, 7);
  assert.equal(copia.microciclos.length, original.microciclos.length);

  await ok("DELETE", `/macrociclos/${id}`, e);
  await falla(404, "GET", `/macrociclos/${id}/detalle`, e);
  assert.equal((await ok("GET", `/macrociclos/${copiaId}/detalle`, e)).sesiones.length, original.sesiones.length);
});

prueba("modelos: el perfil supuesto respeta los mismos topes que una persona real, también en los bordes", async () => {
  const { EDADES } = require("../src/services/modeloService");
  const { reglasDeCarga } = require("../../shared/perfilDeportista");
  const { gradoValido } = require("../../shared/grados");
  const bordes = { menos_14: [6, 13], "14_17": [14, 17], "18_35": [18, 35], "36_50": [36, 50], mas_50: [51, 80] };
  for (const [rango, [desde, hasta]] of Object.entries(bordes)) {
    for (let edad = desde; edad <= hasta; edad++) {
      for (const grado of ["10gup", "8gup", "6gup", "2gup", "1dan"]) {
        for (const nivel of ["iniciacion", "intermedio", "competitivo"]) {
          assert.deepEqual(reglasDeCarga({ edad, grado, nivel }), reglasDeCarga({ edad: EDADES[rango].edad, grado, nivel }), `${rango} ${edad} ${grado}`);
        }
      }
    }
  }
  // El mismo perfil, en un modelo y en una persona con entrenador, da los mismos ejercicios y cargas.
  const e = await entrenador();
  const ejercicios = (p) => p.detalle.sesiones.map((s) => s.ejercicios.map((x) => [x.ejercicio_id, x.series, x.repeticiones_o_tiempo, x.pausa_seg, x.porcentaje_intensidad]));
  const casos = [[18, "18_35", "2gup", TEST], [35, "18_35", "1dan", TEST], [36, "36_50", "1dan", null], [51, "mas_50", "1dan", TEST], [17, "14_17", "2gup", TEST], [13, "menos_14", "2gup", null]];
  for (const [anos, edad, grado, resultados] of casos) {
    const d = await deportista({ fecha_nacimiento: `${Number(LUNES.slice(0, 4)) - anos}-01-01`, grado });
    if (resultados) {
      await pool.query("INSERT INTO evaluaciones_fisicas SET ?", [{ practicante_id: d.id, fecha_evaluacion: HOY, deporte: "taekwondo", protocolo: 2, ...resultados }]);
    }
    await canjear(e, await codigoDe(d));
    const cuerpo = { duracion_min: 90 };
    const real = await generar(e, { ...cuerpo, practicante_id: d.id });
    const modelo = await generar(e, { ...cambiarModelo({ edad, grado, test: resultados }), ...cuerpo });
    assert.deepEqual(ejercicios(modelo), ejercicios(real), `${anos} años`);
    assert.match(modelo.explicacion_test, resultados ? /test supuesto/ : /extremo bajo/);
  }
  const mal = [{ edad: "otro" }, { grado: "3poom" }, { grado: "" }, { nivel: "x" }, { modalidad: "x" }, { test: { flexiones: 999 } }, { test: { flexiones: "a" } }, { edad: "menos_14" }];
  for (const cambio of mal) await falla(400, "POST", "/macrociclos/generar", e, cambiarModelo(cambio));
  await falla(400, "POST", "/macrociclos/generar", e, { ...PLAN, modelo: "x" });
});

prueba("informe: para modelos y plan propio del entrenador, no para planes de deportistas", async () => {
  const { prepararDescarga } = require("../src/services/descargaPlanService");
  const { leerPlan } = require("../src/services/planService");
  const e = await entrenador();
  const d = await deportista();
  await ok("PUT", "/auth/perfil", e, PARA_ENTRENAR);
  await canjear(e, await codigoDe(d));
  const modelo = await generar(e, { ...cambiarModelo(), tipo: "macrociclo", semanas: 24 });
  const propio = await generar(e, { practicante_id: e.id });
  const ajeno = await generar(e, { practicante_id: d.id });
  for (const { macrociclo_id: id } of [modelo, propio]) {
    await ok("PUT", `/macrociclos/${id}/informe`, e, { institucion: "Liga", observaciones: "Línea 1\nLínea 2" });
    for (const formato of ["pdf", "excel"]) {
      const paginas = [];
      for (const anexo of ["0", "1"]) {
        const r = await fetch(`${url}/macrociclos/${id}/descarga?formato=${formato}&informe=1&anexo=${anexo}`, { headers: { Authorization: `Bearer ${e.token}` } });
        assert.equal(r.status, 200);
        assert.match(r.headers.get("content-disposition"), /-informe\./);
        const archivo = Buffer.from(await r.arrayBuffer());
        paginas.push(formato === "pdf" ? archivo.toString("latin1").match(/\/Type \/Page\b/g).length : archivo.length);
      }
      assert.ok(paginas[0] < paginas[1]);
      if (formato === "pdf") assert.ok(paginas[0] <= 30, `${paginas[0]} páginas`);
    }
  }
  await falla(400, "PUT", `/macrociclos/${modelo.macrociclo_id}/informe`, e, { observaciones: "x".repeat(3001) });
  for (const quien of [e, d]) {
    await falla(403, "GET", `/macrociclos/${ajeno.macrociclo_id}/descarga?formato=pdf&informe=1`, quien);
    await falla(403, "PUT", `/macrociclos/${ajeno.macrociclo_id}/informe`, quien, { institucion: "X" });
  }
  // Nada privado del entrenador en el informe de su propio plan.
  const [[usuario]] = await pool.query("SELECT id, nombre, email, rol, grado, nivel, fecha_nacimiento, deporte FROM usuarios WHERE id = ?", [e.id]);
  const datos = JSON.stringify(prepararDescarga(await leerPlan(usuario, propio.macrociclo_id), null, { autor: usuario, anexo: true }));
  for (const privado of [e.email, DATOS.fecha_nacimiento, "lesion", "motivo"]) assert.ok(!datos.includes(privado), privado);
});

prueba("perfil del entrenador: datos y requisitos en cada estado; sin aprobar no gasta el código", async () => {
  const puntos = async (quien) => Object.fromEntries((await perfil(quien)).requisitos.map((r) => [r.codigo, r.cumple]));
  const e = await cuenta("entrenador", DATOS);
  assert.deepEqual(await puntos(e), { edad: true, grado: true, seminario: false, foto: false });
  const u = await perfil(e);
  assert.deepEqual([u.email, u.edad >= 25, u.grado_nombre.length > 0, u.cambios_piden_revision], [e.email, true, true, false]);
  assert.deepEqual((await perfil(await deportista())).requisitos, []);

  await ok("PUT", "/auth/perfil", e, { seminarios: [SEMINARIO] });
  assert.deepEqual(await puntos(e), { edad: true, grado: true, seminario: true, foto: false });
  await subirFoto(e, (await perfil(e)).seminarios[0].id);
  assert.deepEqual(Object.values(await puntos(e)), [true, true, true, true]);
  assert.equal((await perfil(e)).habilitacion.estado, "en_revision");

  const d = await deportista();
  const codigo = await codigoDe(d);
  await falla(403, "POST", "/compartir/canjear", e, { codigo });
  await ok("POST", `/admin/revisiones/${(await revisionDe(e)).id}/aprobar`, await elAdmin(), {});
  const { mensaje } = await canjear(e, codigo); // seguía sirviendo
  assert.ok(mensaje.includes(d.usuario.nombre));

  // Cambiar el nombre pide otra revisión; la modalidad no.
  await ok("PUT", "/auth/perfil", e, { modalidad: "poomsae", nombre: e.usuario.nombre });
  const aprobado = await perfil(e);
  assert.deepEqual([aprobado.habilitacion.estado, aprobado.cambios_piden_revision], ["habilitado", true]);
  await falla(400, "PUT", "/auth/perfil", e, { nombre: "  " });
  await ok("PUT", "/auth/perfil", e, { nombre: "Otro Nombre" });
  assert.equal((await perfil(e)).habilitacion.estado, "en_revision");
  await ok("PUT", "/auth/perfil", d, { nombre: "Nombre Nuevo" });
  assert.equal((await perfil(d)).nombre, "Nombre Nuevo");
});

prueba("cambiar contraseña: pide la actual y cierra las otras sesiones", async () => {
  for (const rol of ["practicante", "entrenador"]) {
    const c = await cuenta(rol, rol === "entrenador" ? DATOS : {});
    const entrar = (password) => api("POST", "/auth/login", null, { email: c.email, password });
    const otra = (await entrar("clave-de-prueba")).d;
    const cambiar = (estado, actual, nueva) => falla(estado, "POST", "/auth/clave", c, { actual, nueva });
    await cambiar(403, "equivocada", "nueva-clave");
    await cambiar(400, "clave-de-prueba", "corta");
    await cambiar(400, "clave-de-prueba", "clave-de-prueba");
    await cambiar(400, "", "nueva-clave");
    await falla(401, "POST", "/auth/clave", null, { actual: "clave-de-prueba", nueva: "nueva-clave" });
    await ok("POST", "/auth/clave", c, { actual: "clave-de-prueba", nueva: "nueva-clave" });
    await falla(401, "GET", "/auth/perfil", otra);
    await perfil(c);
    assert.equal((await entrar("clave-de-prueba")).s, 401);
    assert.equal((await entrar("nueva-clave")).s, 200);
    for (let i = 0; i < 5; i++) await cambiar(403, "equivocada", "otra-distinta");
    await cambiar(429, "nueva-clave", "otra-distinta");
  }
});

// --- Una misma cuenta como deportista y entrenador ---

const cambiarA = (quien, perfil) => ok("POST", "/auth/cambiar-perfil", quien, { perfil });
const entrar = async (quien) => {
  const { token, usuario } = await ok("POST", "/auth/login", null, { email: quien.email, password: "clave-de-prueba" });
  return { ...quien, token, usuario };
};

prueba("dos perfiles: el deportista pide ser entrenador, conserva lo suyo y solo lo aprueba el administrador", async () => {
  const d = await deportista();
  const { macrociclo_id } = await generar(d);
  const suEntrenador = await entrenador();
  await canjear(suEntrenador, await codigoDe(d));
  await falla(403, "POST", "/auth/cambiar-perfil", d, { perfil: "entrenador" });

  const otroEquipo = await entrar(d);
  const { usuario } = await ok("POST", "/auth/perfil-entrenador", d, {});
  assert.deepEqual([usuario.rol, usuario.es_entrenador, usuario.habilitacion.estado], ["entrenador", true, "incompleto"]);
  await falla(409, "POST", "/auth/perfil-entrenador", d, {});
  assert.equal((await perfil(otroEquipo)).rol, "practicante"); // los otros equipos no cambian solos
  assert.equal((await entrar(d)).usuario.rol, "practicante"); // y mientras no elija, entra como siempre

  // Sin aprobar no usa códigos, y cambiar de perfil no lo aprueba.
  const alumno = await deportista();
  const codigo = await codigoDe(alumno);
  await falla(403, "POST", "/compartir/canjear", d, { codigo });
  await ok("PUT", "/auth/perfil", d, { seminarios: [SEMINARIO] });
  await subirFoto(d, (await perfil(d)).seminarios[0].id);
  await cambiarA(d, "practicante");
  assert.match(await falla(403, "POST", "/compartir/canjear", d, { codigo }), /Cambia a Entrenador/);
  await cambiarA(d, "entrenador");
  assert.equal((await perfil(d)).habilitacion.estado, "en_revision");
  await falla(403, "POST", "/compartir/canjear", d, { codigo });

  // Lo aprueban aunque en ese momento esté usando el otro perfil.
  await cambiarA(d, "practicante");
  await ok("POST", `/admin/revisiones/${(await revisionDe(d)).id}/aprobar`, await elAdmin(), {});
  const comoDeportista = await perfil(d);
  assert.deepEqual([comoDeportista.rol, comoDeportista.habilitacion, comoDeportista.pasos.plan], ["practicante", null, true]);
  assert.ok((await ok("GET", "/macrociclos", d)).macrociclos.some((p) => p.id === macrociclo_id));
  await falla(403, "GET", "/deportistas", d);

  const { usuario: listo } = await cambiarA(d, "entrenador");
  assert.equal(listo.habilitacion.estado, "habilitado");
  await canjear(d, codigo);
  assert.deepEqual((await ok("GET", "/deportistas", d)).deportistas.map((x) => x.id), [alumno.id]);
  assert.ok((await ok("GET", "/macrociclos", d)).macrociclos.some((p) => p.id === macrociclo_id && p.es_propio));
  assert.equal((await entrar(d)).usuario.rol, "entrenador"); // recuerda el último que eligió

  // Su entrenador lo sigue viendo, use el perfil que use; y su alumno no lo ve en pausa.
  for (const cual of ["entrenador", "practicante"]) {
    await cambiarA(d, cual);
    assert.ok((await ok("GET", "/deportistas", suEntrenador)).deportistas.some((x) => x.id === d.id), cual);
    assert.equal((await ok("GET", "/compartir", alumno)).entrenadores[0].en_pausa, false);
  }
  // Como deportista no ve a sus alumnos.
  const { macrociclo_id: deAlumno } = await generar(alumno);
  await falla(404, "GET", `/macrociclos/${deAlumno}/detalle`, d);
});

prueba("dos perfiles: no sirven para saltarse la revisión, el bloqueo ni el código propio", async () => {
  const e = await entrenador();
  await ok("PUT", "/auth/perfil", e, PARA_ENTRENAR);
  await cambiarA(e, "practicante");
  const propio = await codigoDe(e);
  // Guardar el formulario igual no pide revisión; cambiar el cinturón, sí, también desde Deportista.
  const p = await perfil(e);
  await ok("PUT", "/auth/perfil", e, { nombre: p.nombre, grado: p.grado, fecha_nacimiento: p.fecha_nacimiento });
  await cambiarA(e, "entrenador");
  assert.equal((await perfil(e)).habilitacion.estado, "habilitado");
  assert.match(await falla(400, "POST", "/compartir/canjear", e, { codigo: propio }), /es tuyo/);

  // Su propio entrenador lo bloquea: tampoco puede cambiar ni crear desde el perfil de entrenador.
  const { detalle } = await generar(e, { practicante_id: e.id });
  const jefe = await entrenador();
  await canjear(jefe, propio);
  await ok("POST", `/deportistas/${e.id}/estado`, jefe, { estado: "bloqueado", motivo: "Rodilla", fecha_inicio: HOY });
  await falla(403, "PUT", `/sesiones/${detalle.sesiones[0].id}`, e, cambiosDe(detalle.sesiones[0]));
  await falla(403, "POST", "/macrociclos/generar", e, { ...PLAN, practicante_id: e.id });

  await cambiarA(e, "practicante");
  await ok("PUT", "/auth/perfil", e, { grado: "2dan" });
  await cambiarA(e, "entrenador");
  assert.equal((await perfil(e)).habilitacion.estado, "en_revision");
});

prueba("dos perfiles: quien no cumple no puede pedirlo, y las cuentas de antes siguen igual", async () => {
  await falla(400, "POST", "/auth/perfil-entrenador", await cuenta("practicante"), {});
  for (const cambios of [{ grado: "2gup" }, { fecha_nacimiento: nacidoHace(16), grado: "2gup" }]) {
    const d = await deportista(cambios);
    await falla(403, "POST", "/auth/perfil-entrenador", d, {});
    assert.deepEqual([(await perfil(d)).rol, (await perfil(d)).es_entrenador], ["practicante", false]);
  }
  await falla(401, "POST", "/auth/cambiar-perfil", null, { perfil: "entrenador" });
  const e = await entrenador();
  await falla(400, "POST", "/auth/cambiar-perfil", e, { perfil: "admin" });
  assert.equal((await entrar(e)).usuario.rol, "entrenador");
});

prueba("migración 009: agrega el cambio de perfil a una base con cuentas, dos veces, sin cambiarlas", async () => {
  const { aplicarArchivo, CARPETA } = require("../scripts/aplicarMigracion");
  const e = await entrenador();
  const d = await deportista();
  await pool.query("ALTER TABLE usuarios DROP COLUMN ultimo_perfil");
  await pool.query("ALTER TABLE accesos DROP COLUMN perfil");
  const conexion = await pool.getConnection();
  for (let i = 0; i < 2; i++) await aplicarArchivo(conexion, path.join(CARPETA, "009_cambiar_perfil.sql"));
  conexion.release();
  assert.equal((await perfil(e)).habilitacion.estado, "habilitado"); // con la misma sesión abierta
  assert.equal((await perfil(d)).rol, "practicante");
});
