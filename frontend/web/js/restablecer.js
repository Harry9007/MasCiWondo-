// Poner una contraseña nueva con el enlace del correo. La clave del enlace viene después de "#", así
// que no llega a ningún servidor al abrir la página; se quita de la barra y del historial al leerla.
const claveDelEnlace = window.location.hash.slice(1);
window.history.replaceState(null, "", window.location.pathname);
const ENTRADA = "./index.html";
const OTRO_ENLACE = "./index.html?olvide=1";

function pintarSinEnlace() {
  porId("app").innerHTML = html`<h1>Falta el enlace</h1>
    <p>Abre de nuevo el enlace completo que te llegó por correo. Si ya venció o lo usaste, pide otro.</p>
    <a class="btn-primario" href="${OTRO_ENLACE}">Pedir otro enlace</a>`;
}

function pintarFormulario() {
  porId("app").innerHTML = html`<h1>Pon una contraseña nueva</h1>
    <form id="form-nueva" class="stack" novalidate>
      <label>Contraseña nueva (mínimo 8 caracteres)<input type="password" name="nueva" minlength="8" maxlength="200" autocomplete="new-password" required /></label>
      <label>Escríbela otra vez<input type="password" name="repetida" minlength="8" maxlength="200" autocomplete="new-password" required /></label>
      ${htmlVerClave()}
      <p class="ayuda-corta">Al guardarla se cierra tu sesión en todos los equipos.</p>
      <button class="btn-primario">Guardar contraseña</button>
      <p data-mensaje class="feedback-msg" aria-live="polite"></p>
      <a href="${OTRO_ENLACE}">Pedir otro enlace</a>
    </form>`;
  const formulario = porId("form-nueva");
  activarVerClave(formulario);
  alEnviar(formulario, async ({ nueva }) => {
    exigirClavesIguales(formulario);
    const { mensaje } = await enviarAPI("POST", "/auth/clave/restablecer", { token: claveDelEnlace, nueva });
    cerrarSesionUsuario();
    porId("app").innerHTML = html`<h1>Contraseña guardada</h1><p class="aviso bien" role="status">${mensaje}</p>
      <a class="btn-primario" href="${ENTRADA}">Iniciar sesión</a>`;
  });
}

if (claveDelEnlace) pintarFormulario();
else pintarSinEnlace();
