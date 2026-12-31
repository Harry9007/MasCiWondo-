// Cronómetro del test. `segundos` cuenta hacia atrás; sin él, mide hasta que se pulse Parar.
// Se guía por la hora del equipo, así que no se atrasa si la pantalla se apaga un momento.
const SEGUNDOS_PREPARACION = 3;

function crearCronometro(contenedor, { segundos = null, preparacion = SEGUNDOS_PREPARACION, texto = "Empezar", alTerminar }) {
  contenedor.innerHTML = html`
    <p class="reloj" data-reloj role="timer">${segundos ?? 0}</p>
    <p class="ayuda-corta texto-centrado" data-estado aria-live="assertive"></p>
    <button type="button" class="btn-secundario" data-reloj-boton>${texto}</button>`;
  const reloj = contenedor.querySelector("[data-reloj]");
  const estado = contenedor.querySelector("[data-estado]");
  const boton = contenedor.querySelector("[data-reloj-boton]");
  let intervalo = null;

  const detener = (transcurrido) => {
    clearInterval(intervalo);
    intervalo = null;
    boton.textContent = "Repetir";
    estado.textContent = "¡Tiempo!";
    navigator.vibrate?.(400);
    alTerminar?.(transcurrido);
  };

  boton.addEventListener("click", () => {
    const inicio = Date.now() + preparacion * 1000;
    if (intervalo) {
      const llevado = Math.floor((Date.now() - Number(boton.dataset.inicio)) / 1000);
      if (llevado < 0 || segundos !== null) {
        clearInterval(intervalo);
        intervalo = null;
        boton.textContent = texto;
        reloj.textContent = segundos ?? 0;
        estado.textContent = "";
        return;
      }
      return detener(llevado);
    }
    boton.dataset.inicio = inicio;
    boton.textContent = segundos === null ? "Parar" : "Cancelar";
    let empezo = false;
    const pintar = () => {
      if (!contenedor.isConnected) return clearInterval(intervalo);
      const llevado = (Date.now() - inicio) / 1000;
      if (llevado < 0) {
        reloj.textContent = Math.ceil(-llevado);
        estado.textContent = "Prepárate";
        return;
      }
      if (!empezo) {
        empezo = true;
        estado.textContent = "¡Ya!";
        navigator.vibrate?.(150);
      }
      reloj.textContent = segundos === null ? Math.floor(llevado) : Math.max(0, Math.ceil(segundos - llevado));
      if (segundos !== null && llevado >= segundos) detener(segundos);
    };
    intervalo = setInterval(pintar, 100);
    pintar();
  });
}
