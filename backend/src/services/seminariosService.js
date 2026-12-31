const { errorHttp } = require("./sesionEjerciciosService");
const { texto, entero, fecha, opcion } = require("./validacion");
const { hoyIso } = require("../../../shared/perfilDeportista");

const TIPOS = ["entrenador", "juez"];
const NIVELES = ["departamental", "nacional"];
const MAXIMO = 5;
const CAMPOS = ["tipo", "nivel", "entidad", "fecha", "certificado"];

/** Lee los seminarios que declara un entrenador. `id` solo viene en los ya guardados. */
function leerSeminarios(lista, nacimiento) {
  if (!Array.isArray(lista)) throw errorHttp(400, "Seminarios: valor inválido");
  if (lista.length > MAXIMO) throw errorHttp(400, `Seminarios: máximo ${MAXIMO}`);
  return lista.map((s) => {
    const dia = fecha(s?.fecha, "Fecha del seminario", { requerido: true });
    if (dia > hoyIso()) throw errorHttp(400, "Fecha del seminario: no puede ser futura");
    if (dia <= nacimiento) {
      throw errorHttp(400, "Fecha del seminario: debe ser posterior a tu nacimiento");
    }
    return {
      id: entero(s.id, "Seminario", 1, 2147483647),
      tipo: opcion(s.tipo, "Tipo de seminario", TIPOS),
      nivel: opcion(s.nivel, "Nivel del seminario", NIVELES),
      entidad: texto(s.entidad, "Liga o ente del seminario", 160, { requerido: true }),
      fecha: dia,
      certificado: texto(s.certificado, "Número de certificado", 60),
    };
  });
}

/** Map de id de usuario a su lista. Dice si hay foto, pero nunca la carga. */
async function seminariosDe(db, usuarioIds) {
  const listas = new Map(usuarioIds.map((id) => [id, []]));
  if (usuarioIds.length === 0) return listas;
  const [filas] = await db.query(
    `SELECT s.usuario_id, s.id, s.tipo, s.nivel, s.entidad, s.fecha, s.certificado,
            cf.seminario_id IS NOT NULL AS con_foto
     FROM seminarios_entrenador s LEFT JOIN certificados_foto cf ON cf.seminario_id = s.id
     WHERE s.usuario_id IN (?) ORDER BY s.id`,
    [usuarioIds]
  );
  for (const { usuario_id, ...s } of filas) {
    listas.get(usuario_id).push({ ...s, con_foto: Boolean(s.con_foto) });
  }
  return listas;
}

const seminariosDeUno = async (db, usuarioId) => (await seminariosDe(db, [usuarioId])).get(usuarioId);

const soloDatos = (s) => Object.fromEntries(CAMPOS.map((c) => [c, s[c]]));
const iguales = (a, b) => JSON.stringify(soloDatos(a)) === JSON.stringify(soloDatos(b));

async function insertarSeminarios(conn, usuarioId, lista) {
  for (const s of lista) {
    await conn.query("INSERT INTO seminarios_entrenador SET ?", [{ usuario_id: usuarioId, ...soloDatos(s) }]);
  }
}

const registrarCambio = (conn, usuarioId, anteriores, nuevos) =>
  conn.query("INSERT INTO cambios_seminarios (usuario_id, anteriores, nuevos) VALUES (?, ?, ?)", [
    usuarioId,
    JSON.stringify(anteriores),
    JSON.stringify(nuevos),
  ]);

/**
 * Deja la lista como `nuevos`. Los que conservan su `id` conservan su foto.
 * Devuelve si `cambio` o quitó alguno de los que ya estaban, y si `agrego` alguno.
 */
async function guardarSeminarios(conn, usuarioId, nuevos) {
  const anteriores = await seminariosDeUno(conn, usuarioId);
  const actuales = new Map(anteriores.map((s) => [s.id, s]));
  const conservados = nuevos.filter((s) => s.id);
  const ids = new Set(conservados.map((s) => s.id));
  if (ids.size !== conservados.length || conservados.some((s) => !actuales.has(s.id))) {
    throw errorHttp(400, "Seminarios: la lista cambió. Vuelve a cargar la página.");
  }
  const borrados = anteriores.filter((s) => !ids.has(s.id));
  const editados = conservados.filter((s) => !iguales(s, actuales.get(s.id)));
  const agregados = nuevos.filter((s) => !s.id);
  if (borrados.length + editados.length + agregados.length === 0) {
    return { cambio: false, agrego: false };
  }

  for (const { id } of borrados) {
    await conn.query("DELETE FROM certificados_foto WHERE seminario_id = ?", [id]);
    await conn.query("DELETE FROM seminarios_entrenador WHERE id = ?", [id]);
  }
  for (const s of editados) {
    await conn.query("UPDATE seminarios_entrenador SET ? WHERE id = ?", [soloDatos(s), s.id]);
  }
  await insertarSeminarios(conn, usuarioId, agregados);
  await registrarCambio(conn, usuarioId, anteriores.map(soloDatos), nuevos.map(soloDatos));
  return { cambio: borrados.length + editados.length > 0, agrego: agregados.length > 0 };
}

/** `trabajo` cambia la foto. Devuelve si ya había una. Si ya estaba aprobado en un club, queda registro para el responsable. */
async function cambiarFoto(conn, usuarioId, seminarioId, accion, trabajo) {
  const [[usuario]] = await conn.query("SELECT club_estado FROM usuarios WHERE id = ? FOR UPDATE", [usuarioId]);
  const lista = await seminariosDeUno(conn, usuarioId);
  const seminario = lista.find((s) => s.id === seminarioId);
  if (!seminario) throw errorHttp(404, "El seminario no existe");
  await trabajo();
  if (usuario.club_estado !== "aprobado") return seminario.con_foto;
  const anteriores = lista.map(soloDatos);
  const nuevos = lista.map((s) => (s.id === seminarioId ? { ...soloDatos(s), foto: accion } : soloDatos(s)));
  await registrarCambio(conn, usuarioId, anteriores, nuevos);
  return seminario.con_foto;
}

const guardarFoto = (conn, usuarioId, seminarioId, { imagen, tipo }) =>
  cambiarFoto(conn, usuarioId, seminarioId, "nueva", async () => {
    await conn.query("DELETE FROM certificados_foto WHERE seminario_id = ?", [seminarioId]);
    await conn.query("INSERT INTO certificados_foto (seminario_id, imagen, tipo) VALUES (?, ?, ?)", [
      seminarioId, imagen, tipo,
    ]);
  });

const borrarFoto = (conn, usuarioId, seminarioId) =>
  cambiarFoto(conn, usuarioId, seminarioId, "borrada", () =>
    conn.query("DELETE FROM certificados_foto WHERE seminario_id = ?", [seminarioId])
  );

module.exports = {
  leerSeminarios,
  seminariosDe,
  seminariosDeUno,
  insertarSeminarios,
  guardarSeminarios,
  guardarFoto,
  borrarFoto,
};
