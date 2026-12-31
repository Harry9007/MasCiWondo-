// Rutinas que cada quien hace por su cuenta.
let biblioteca = [];
let editor = null;
let editando = null;

const tarjetaRutina = (r) => html`
  <article class="sesion-card">
    <div>
      <strong>${fechaCorta(r.fecha)}</strong> · ${MOTIVOS_RUTINA[r.motivo]} · ${r.duracion_min} min · Esfuerzo ${r.rpe}/10
      ${r.sesion_reemplazada_id && html`<p class="sesion-meta">Reemplaza la sesión del ${fechaCorta(r.sesion_fecha)}</p>`}
      <ul class="lista-simple">${r.ejercicios.map((e) => html`<li>${e.nombre} ${textoTrabajoEjercicio(e)}</li>`)}</ul>
      ${r.notas && html`<p class="texto-libre">${r.notas}</p>`}
      ${r.revisada_en &&
      html`<p class="aviso">Revisada por ${r.revisor_nombre}${r.comentario_entrenador && `: ${r.comentario_entrenador}`}</p>`}
    </div>
    ${!r.revisada_en &&
    html`<div class="acciones-tarjeta">
      <button type="button" class="btn-mini" data-editar="${r.id}">Editar</button>
      <button type="button" class="btn-mini" data-borrar="${r.id}">Borrar</button>
    </div>`}
  </article>`;

async function abrirFormulario(rutina = null) {
  editando = rutina?.id ?? null;
  const formulario = porId("form-rutina");
  // Sesiones propias que se pueden reemplazar: sin reporte o marcadas como no asistidas.
  const hoy = hoyLocal();
  const { sesiones } = await peticionAPI(`/sesiones?desde=${sumarDias(hoy, -60)}&hasta=${sumarDias(hoy, 14)}&deportistaId=${obtenerUsuarioActivo().id}`);
  const reemplazables = Object.fromEntries(
    sesiones
      .filter((s) => ["sin_reporte", "no_asistida"].includes(s.situacion) || s.id === rutina?.sesion_reemplazada_id)
      .map((s) => [s.id, `${fechaCorta(s.fecha_sesion)} · ${s.lugar_terreno}`])
  );
  formulario.innerHTML = html`
    <h1>${rutina ? "Editar rutina" : "Registrar rutina"}</h1>
    <p class="ayuda-corta">Lo que entrenaste por tu cuenta, fuera del plan.</p>
    <div class="grid-form">
      <label>Fecha<input type="date" name="fecha" max="${hoy}" value="${rutina?.fecha ?? hoy}" required /></label>
      <label>Motivo<select name="motivo">${opcionesHtml(MOTIVOS_RUTINA, rutina?.motivo)}</select></label>
      <label>¿Reemplaza una sesión?
        <select name="sesion_reemplazada_id">${opcionesHtml(reemplazables, rutina?.sesion_reemplazada_id, "No")}</select>
      </label>
      <label>Duración (minutos)<input type="number" name="duracion_min" min="1" max="600" value="${rutina?.duracion_min}" required /></label>
      <label>Esfuerzo (1 a 10)<input type="number" name="rpe" min="1" max="10" value="${rutina?.rpe}" required /></label>
    </div>
    <h2>Ejercicios</h2>
    <div id="editor"></div>
    <label>Notas<textarea name="notas" maxlength="1000" rows="3">${rutina?.notas}</textarea></label>
    <div class="acciones">
      <button class="btn-primario">Guardar rutina</button>
      ${rutina && html`<button type="button" class="btn-secundario" id="btn-cancelar">Cancelar</button>`}
    </div>
    <p data-mensaje class="feedback-msg" aria-live="polite"></p>`;
  editor = crearEditorEjercicios(porId("editor"), {
    biblioteca,
    ejercicios: rutina?.ejercicios,
    permitirLibre: true,
  });
  porId("btn-cancelar")?.addEventListener("click", () => abrirFormulario());
}

async function cargarRutinas() {
  const { rutinas } = await peticionAPI(`/rutinas?deportistaId=${obtenerUsuarioActivo().id}`);
  const lista = porId("lista");
  lista.innerHTML = rutinas.map(tarjetaRutina).join("") || "<p>Aún no has registrado rutinas.</p>";
  alPulsar(lista, "[data-editar]", async (boton) => {
    await abrirFormulario(rutinas.find((r) => String(r.id) === boton.dataset.editar));
    porId("form-rutina").scrollIntoView({ behavior: "smooth" });
  });
  alPulsar(lista, "[data-borrar]", async (boton) => {
    if (!confirm("¿Borrar esta rutina? No se puede deshacer.")) return;
    await enviarAPI("DELETE", `/rutinas/${boton.dataset.borrar}`);
    await cargarRutinas();
    await abrirFormulario();
  });
}

iniciarPagina(async () => {
  porId("app").innerHTML = html`
    <section class="panel"><form id="form-rutina" class="stack"></form></section>
    <section class="panel"><h2>Rutinas registradas</h2><div id="lista" class="lista-sesiones"></div></section>`;
  alEnviar(porId("form-rutina"), async (datos) => {
    const rutina = { ...datos, ejercicios: editor.leer() };
    if (editando) await enviarAPI("PUT", `/rutinas/${editando}`, rutina);
    else await enviarAPI("POST", "/rutinas", rutina);
    await cargarRutinas();
    await abrirFormulario();
    alGuardar();
  });
  biblioteca = (await peticionAPI("/ejercicios")).ejercicios;
  await Promise.all([abrirFormulario(), cargarRutinas()]);
});

const alGuardar = () =>
  mostrarMensaje(porId("form-rutina").querySelector("[data-mensaje]"), "Rutina guardada.");
