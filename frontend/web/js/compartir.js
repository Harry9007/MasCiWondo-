// El deportista decide con quién comparte: genera el código, cambia permisos y deja de compartir.
const PERMISOS = { ver: "Solo ver", ajustar: "Ver y ajustar mis entrenamientos" };

const tarjetaEntrenador = (e) => html`
  <form class="fatiga-form" data-acceso="${e.id}">
    <strong>${e.nombre}</strong>
    <p class="ayuda-corta">Desde el ${fechaCorta(e.desde)}${e.en_pausa && " · En pausa: por ahora no puede ver nada"}</p>
    <label>Permiso<select name="permiso">${opcionesHtml(PERMISOS, e.permiso)}</select></label>
    <label class="opcion"><input type="checkbox" name="historial" ${e.historial && html`checked`} /> Incluir mi historial anterior</label>
    <button class="btn-secundario">Guardar permiso</button>
    <button type="button" class="btn-secundario" data-dejar>Dejar de compartir</button>
    <p data-mensaje class="feedback-msg" aria-live="polite"></p>
  </form>`;

function pintarCodigoNuevo(usuario, codigo) {
  const texto = `Mi código de MasCiWondo es ${codigo}. Úsalo en «Mis deportistas». Vence en 7 días.`;
  porId("panel-codigo").innerHTML = html`
    <h2>Tu código</h2>
    <p class="codigo-grande">${codigo}</p>
    <p class="aviso">Dáselo solo a tu entrenador. Sirve una vez y vence en 7 días. Cópialo ahora: no se vuelve a mostrar.</p>
    ${navigator.share && html`<button type="button" class="btn-primario" id="btn-enviar">Compartir</button>`}
    <button type="button" class="btn-secundario" id="btn-copiar">Copiar</button>
    <p class="feedback-msg" id="estado-copia" aria-live="polite"></p>
    <button type="button" class="btn-secundario" id="btn-listo">Listo</button>`;
  const panel = porId("panel-codigo");
  panel.scrollIntoView();
  alPulsar(panel, "#btn-enviar", () => navigator.share({ text: texto }).catch(() => {}));
  alPulsar(panel, "#btn-copiar", async () => {
    try {
      await navigator.clipboard.writeText(codigo);
      mostrarMensaje(porId("estado-copia"), "Copiado.");
    } catch {
      mostrarMensaje(porId("estado-copia"), "No se pudo copiar: mantén presionado el código para copiarlo.", true);
    }
  });
  alPulsar(panel, "#btn-listo", () => pintarCompartir(usuario));
}

const htmlGenerar = (usuario, { codigo, que_compartes: que }) => html`
  <h2>Darle acceso a mi entrenador</h2>
  ${codigo && html`<div class="aviso stack"><p>Tienes un código sin usar (${PERMISOS[codigo.permiso].toLowerCase()}). Vence el ${fechaHora(codigo.expira_en)}.
    Si creas otro, ese deja de servir.</p><button type="button" class="btn-mini" id="btn-anular">Anular ese código</button></div>`}
  ${usuario.edad !== null && usuario.edad < 18 && html`<p class="aviso">Eres menor de 18 años: hazlo con tu mamá, tu papá o el adulto responsable.</p>`}
  <form id="form-codigo" class="stack">
    <h3>¿Qué podrá hacer?</h3>
    <div class="opciones-grandes">
      <label class="opcion-grande"><input type="radio" name="permiso" value="ver" required />Solo ver<small>Mira tus entrenamientos y te deja comentarios.</small></label>
      <label class="opcion-grande"><input type="radio" name="permiso" value="ajustar" required />Ver y ajustar mis entrenamientos<small>También los cambia y puede crearte planes.</small></label>
    </div>
    <label class="opcion"><input type="checkbox" name="historial" /> Incluir también mi historial anterior</label>
    <h3>Qué compartes</h3>
    <ul class="lista-vinetas">${que.siempre.map((t) => html`<li>${t}</li>`)}</ul>
    <div id="si-ajusta" hidden><p><strong>Además, si le dejas ajustar:</strong></p><ul class="lista-vinetas">${que.ajustar.map((t) => html`<li>${t}</li>`)}</ul></div>
    ${que.nunca.map((t) => html`<p><strong>${t}</strong></p>`)}
    <button class="btn-primario">Crear código</button>
    <p data-mensaje class="feedback-msg" aria-live="polite"></p>
  </form>`;

async function pintarCompartir(usuario, aviso = "") {
  const datos = await peticionAPI("/compartir");
  porId("app").innerHTML = html`
    <h1>Compartir</h1>
    ${(datos.entrenadores.length > 0 || aviso) && html`<section class="panel stack">
      <h2>Quién ve mis entrenamientos</h2>
      <p class="feedback-msg" aria-live="polite">${aviso}</p>
      ${datos.entrenadores.length === 0 && html`<p>Nadie: solo tú.</p>`}
      ${datos.entrenadores.map(tarjetaEntrenador)}</section>`}
    ${datos.comentarios.length > 0 && html`<section class="panel stack"><h2>Comentarios</h2>
      <ul class="lista-simple">${datos.comentarios.map((c) => html`<li><strong>${c.entrenador_nombre}</strong> · ${fechaHora(c.creado_en)}
        ${c.sesion_id && html`<br /><a href="./sesion-detalle.html?sesionId=${c.sesion_id}">Sesión del ${fechaCorta(c.fecha_sesion)}</a>`}
        <p class="texto-libre">${c.texto}</p></li>`)}</ul></section>`}
    <section class="panel stack" id="panel-codigo">${htmlGenerar(usuario, datos)}</section>`;

  const recargar = async (mensaje) => pintarCompartir(await refrescarUsuario(), mensaje);
  porId("app").querySelectorAll("[data-acceso]").forEach((formulario) => {
    const { permiso: anterior } = datos.entrenadores.find((e) => String(e.id) === formulario.dataset.acceso);
    const ruta = `/compartir/entrenadores/${formulario.dataset.acceso}`;
    alEnviar(formulario, async ({ permiso, historial }) => {
      if (anterior === "ver" && permiso === "ajustar" && !confirm(`¿Dejar que ajuste tus entrenamientos? ${datos.que_compartes.ajustar.join(" ")}`)) return "";
      await recargar((await enviarAPI("PUT", ruta, { permiso, historial: historial === "on" })).mensaje);
    });
    alPulsar(formulario, "[data-dejar]", async () => {
      if (!confirm("¿Dejar de compartir? Pierde el acceso de inmediato. Los ajustes que ya hizo se quedan.")) return;
      await recargar((await enviarAPI("DELETE", ruta)).mensaje);
    });
  });
  alPulsar(porId("app"), "#btn-anular", async () => recargar((await enviarAPI("DELETE", "/compartir/codigo")).mensaje));
  const formulario = porId("form-codigo");
  formulario.addEventListener("change", () => (porId("si-ajusta").hidden = formulario.permiso.value !== "ajustar"));
  alEnviar(formulario, async ({ permiso, historial }) => {
    const { codigo } = await enviarAPI("POST", "/compartir/codigo", { permiso, historial: historial === "on" });
    pintarCodigoNuevo(usuario, codigo);
  });
}

iniciarPagina((usuario) => pintarCompartir(usuario));
