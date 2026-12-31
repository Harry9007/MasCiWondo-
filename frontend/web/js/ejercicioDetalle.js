// Funciones compartidas por el detalle de sesión web y móvil.
function escaparTextoEjercicio(valor) {
  return String(valor ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Devuelve la URL solo si es un enlace https válido.
function urlVideoSegura(valor) {
  try {
    const url = new URL(String(valor ?? ""));
    return url.protocol === "https:" ? url.href : "";
  } catch {
    return "";
  }
}

function htmlGuiaEjercicio(ej) {
  const video = urlVideoSegura(ej.video_url);
  return [
    ej.correccion_tecnica
      ? `<p class="ejercicio-guia"><strong>Corrección técnica:</strong> ${escaparTextoEjercicio(ej.correccion_tecnica)}</p>`
      : "",
    ej.transferencia
      ? `<p class="ejercicio-guia"><strong>Transferencia al combate:</strong> ${escaparTextoEjercicio(ej.transferencia)}</p>`
      : "",
    video
      ? `<a class="ejercicio-video" href="${escaparTextoEjercicio(video)}" target="_blank" rel="noopener noreferrer">Ver video</a>`
      : "",
  ].join("");
}
