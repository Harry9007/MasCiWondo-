// Lista editable de ejercicios: la usan las rutinas y la modificación de sesiones.
// `conCarga` agrega pausa e intensidad; `permitirLibre` deja escribir un ejercicio a mano.
function crearEditorEjercicios(contenedor, { biblioteca, ejercicios = [], conCarga, permitirLibre }) {
  const opciones = Object.fromEntries(biblioteca.map((e) => [e.id, e.nombre]));

  const fila = (e = {}) => html`
    <div class="fila-ejercicio ${conCarga && "con-carga"}" data-id="${e.id}">
      <label class="ancho">Ejercicio
        <select data-campo="ejercicio_id">${opcionesHtml(opciones, e.ejercicio_id, permitirLibre ? "Escribir a mano" : "Elige un ejercicio")}</select>
      </label>
      ${permitirLibre &&
      html`<label class="ancho" data-libre>Nombre<input data-campo="nombre_libre" maxlength="160" value="${e.nombre_libre}" /></label>`}
      <label>Series<input data-campo="series" type="number" min="1" max="${conCarga ? 20 : 50}" value="${e.series}" /></label>
      <label>Repeticiones o tiempo<input data-campo="repeticiones_o_tiempo" maxlength="80" value="${e.repeticiones_o_tiempo}" /></label>
      ${conCarga &&
      html`<label>Pausa (s)<input data-campo="pausa_seg" type="number" min="0" max="900" value="${e.pausa_seg}" /></label>
        <label>Intensidad<input data-campo="porcentaje_intensidad" maxlength="60" value="${e.porcentaje_intensidad}" /></label>`}
      <div class="botones-fila">
        <button type="button" class="btn-mini" data-accion="subir">Subir</button>
        <button type="button" class="btn-mini" data-accion="bajar">Bajar</button>
        <button type="button" class="btn-mini" data-accion="quitar">Quitar</button>
      </div>
    </div>`;

  contenedor.innerHTML = html`<div data-filas></div>
    <button type="button" class="btn-secundario" data-accion="agregar">Agregar ejercicio</button>`;
  const filas = contenedor.querySelector("[data-filas]");
  const agregar = (e) => filas.insertAdjacentHTML("beforeend", fila(e));
  (ejercicios.length > 0 ? ejercicios : [{}]).forEach(agregar);

  const ajustarLibres = () =>
    filas.querySelectorAll("[data-libre]").forEach((libre) => {
      libre.hidden = Boolean(libre.closest(".fila-ejercicio").querySelector("[data-campo=ejercicio_id]").value);
    });
  ajustarLibres();

  contenedor.addEventListener("change", ajustarLibres);
  contenedor.addEventListener("click", (evento) => {
    const accion = evento.target.dataset.accion;
    if (!accion) return;
    const actual = evento.target.closest(".fila-ejercicio");
    if (accion === "agregar") agregar({});
    if (accion === "quitar") actual.remove();
    if (accion === "subir" && actual.previousElementSibling) actual.previousElementSibling.before(actual);
    if (accion === "bajar" && actual.nextElementSibling) actual.nextElementSibling.after(actual);
    ajustarLibres();
  });

  return {
    leer: () =>
      [...filas.children].map((elemento) => {
        const datos = { id: elemento.dataset.id || null };
        elemento.querySelectorAll("[data-campo]").forEach((c) => (datos[c.dataset.campo] = c.value));
        return datos;
      }),
  };
}
