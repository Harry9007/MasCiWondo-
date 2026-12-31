// Ficha pública de un club: la usan la página pública y la vista previa del responsable.
function enlaceSeguro(valor, protocolos = ["https:", "tel:", "mailto:"]) {
  try {
    const url = new URL(String(valor ?? ""));
    return protocolos.includes(url.protocol) ? url.href : "";
  } catch {
    return "";
  }
}

function contactoTelefono(telefono) {
  const numero = telefono.replace(/[^\d+]/g, "");
  // WhatsApp necesita el indicativo del país.
  const whatsapp = numero.startsWith("+") ? enlaceSeguro(`https://wa.me/${numero.slice(1)}`) : "";
  return html`<a href="${enlaceSeguro(`tel:${numero}`)}">${telefono}</a>${whatsapp &&
    html` · <a href="${whatsapp}" target="_blank" rel="noopener noreferrer">WhatsApp</a>`}`;
}

function htmlFichaClub(club, urlLogo) {
  const enlace = enlaceSeguro(club.enlace, ["https:"]);
  const correo = club.correo_contacto && enlaceSeguro(`mailto:${club.correo_contacto}`);
  const datos = [
    ["Modalidades", club.modalidades],
    ["Horarios", club.horarios],
    ["Dirección", [club.direccion, club.ciudad].filter(Boolean).join(", ")],
    ["Teléfono", club.telefono && contactoTelefono(club.telefono)],
    ["Correo", correo && html`<a href="${correo}">${club.correo_contacto}</a>`],
    ["Red social", enlace && html`<a href="${enlace}" target="_blank" rel="noopener noreferrer">${enlace}</a>`],
  ].filter(([, valor]) => valor);
  return html`
    <article class="ficha-club">
      <div class="ficha-club-titulo">
        ${urlLogo && html`<img src="${urlLogo}" alt="Logo de ${club.nombre}" class="logo-club" />`}
        <h2>${club.nombre}</h2>
      </div>
      ${club.descripcion && html`<p class="texto-libre">${club.descripcion}</p>`}
      <dl class="datos">${datos.map(([nombre, valor]) => html`<dt>${nombre}</dt><dd class="texto-libre">${valor}</dd>`)}</dl>
      <p class="aviso">¿Ya entrenas aquí? Pide el código a tu entrenador.</p>
    </article>`;
}
