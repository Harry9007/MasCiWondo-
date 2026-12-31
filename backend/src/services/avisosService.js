// Avisos dentro del programa. Lo pendiente de otros se cuenta al momento; las decisiones
// sobre una persona se guardan hasta que las marca como leídas.
const { esEntrenadorDeClub, entrenadoresDelClub } = require("./entrenadorService");

const avisar = (db, usuarioId, mensaje) =>
  db.query("INSERT INTO avisos_usuario (usuario_id, mensaje) VALUES (?, ?)", [usuarioId, mensaje]);

const avisosSinLeer = async (db, usuarioId) =>
  (
    await db.query(
      "SELECT id, mensaje, creado_en FROM avisos_usuario WHERE usuario_id = ? AND leido_en IS NULL ORDER BY id LIMIT 20",
      [usuarioId]
    )
  )[0];

const marcarLeidos = (db, usuarioId, hastaId) =>
  db.query(
    "UPDATE avisos_usuario SET leido_en = CURRENT_TIMESTAMP WHERE usuario_id = ? AND id <= ? AND leido_en IS NULL",
    [usuarioId, hastaId]
  );

// Entrenadores que esta persona puede aprobar o autorizar en su club.
async function porAprobarEnClub(db, usuario) {
  if (!esEntrenadorDeClub(usuario)) return 0;
  const [[club]] = await db.query("SELECT responsable_id FROM clubes WHERE id = ?", [usuario.club_id]);
  const lista = await entrenadoresDelClub(db, usuario, club.responsable_id === usuario.id);
  return lista.filter((e) => e.por_resolver && e.puede_resolver).length;
}

module.exports = { avisar, avisosSinLeer, marcarLeidos, porAprobarEnClub };
