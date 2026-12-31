// Confirma el correo con el enlace. La clave va después de "#" y se quita de la barra al leerla.
const claveDelEnlace = window.location.hash.slice(1);
window.history.replaceState(null, "", window.location.pathname);

const pintar = (titulo, texto) => {
  porId("app").innerHTML = html`<h1>${titulo}</h1><p role="status">${texto}</p><a class="btn-primario" href="./index.html">Ir a MasCiWondo</a>`;
};

// Con un botón: algunos correos abren los enlaces solos para revisarlos.
if (!claveDelEnlace) pintar("Falta el enlace", "Abre el enlace completo que te llegó por correo.");
else {
  porId("app").innerHTML = html`<h1>Confirma tu correo</h1>
    <form id="form-confirmar" class="stack"><p>Pulsa el botón si abriste una cuenta de MasCiWondo.</p>
      <button class="btn-primario">Confirmar mi correo</button><p data-mensaje class="feedback-msg" aria-live="polite"></p></form>`;
  alEnviar(porId("form-confirmar"), async () => {
    pintar("Correo confirmado", (await enviarAPI("POST", "/auth/correo/confirmar", { token: claveDelEnlace })).mensaje);
  });
}
