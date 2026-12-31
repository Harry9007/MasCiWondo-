// Página pública: buscar un club y ver lo que decidió publicar. No requiere cuenta.
const urlLogoPublico = (club) =>
  club.tiene_logo ? `${API_BASE_URL}/clubes/${encodeURIComponent(club.id)}/logo` : "";

async function verClubPublico(id) {
  const { club } = await peticionAPI(`/clubes/${encodeURIComponent(id)}`);
  document.title = `${club.nombre} · MasCiWondo`;
  porId("resultados-clubes").innerHTML = "";
  porId("club-elegido").innerHTML = html`<section class="panel">${htmlFichaClub(club, urlLogoPublico(club))}</section>`;
}

// Con los clubes apagados esta página no tiene qué mostrar.
peticionAPI("/auth/grados").then(
  ({ clubes_activos }) => !clubes_activos && window.location.replace("./index.html"),
  () => {}
);

alEnviar(porId("form-buscar-club"), async ({ nombre }) => {
  porId("club-elegido").innerHTML = "";
  porId("resultados-clubes").innerHTML = "";
  const { clubes } = await peticionAPI(`/clubes?nombre=${encodeURIComponent(nombre)}`);
  porId("resultados-clubes").innerHTML = clubes
    .map(
      (club) => html`
        <a class="sesion-card tarjeta-enlace" href="?club=${club.id}">
          ${club.tiene_logo && html`<img src="${urlLogoPublico(club)}" alt="" class="logo-club chico" />`}
          <span><strong>${club.nombre}</strong><br />${club.ciudad}</span>
        </a>`
    )
    .join("");
  return clubes.length > 0 ? "" : "No hay clubes publicados con ese nombre.";
});

const clubPedido = new URLSearchParams(window.location.search).get("club");
if (clubPedido) {
  verClubPublico(clubPedido).catch((error) => {
    porId("club-elegido").innerHTML = html`<p class="aviso error">${error.message}</p>`;
  });
}
