// Detalle de una sesión: ejercicios, reporte, inasistencia y cambios. Web y móvil.
const parametrosSesion = new URLSearchParams(window.location.search);
const sesionId = Number(parametrosSesion.get("sesionId") || parametrosSesion.get("id"));
let sesion = null;
let ejercicios = [];
let duracion = null;

const ACCIONES_CAMBIO = { modificada: "la modificó", suspendida: "la suspendió", reactivada: "la reactivó" };

const PARTES_SESION = { calentamiento: "calentamiento", trabajo: "trabajo", pausas: "pausas y cambios", vuelta_calma: "vuelta a la calma" };

const tarjetaEjercicio = (e) => html`
  <li class="ejercicio-item ${e.es_alternativa_ligera && "alternativa-ligera"}">
    <div class="ejercicio-top">
      <strong>${e.orden}. ${e.ejercicio_nombre}</strong>
      ${e.es_alternativa_ligera && html`<span class="tag-ligera">Alternativa ligera</span>`}
    </div>
    <div class="ejercicio-carga">
      ${[textoTrabajoEjercicio(e), Number(e.pausa_seg) > 0 && `Pausa ${e.pausa_seg} s`, e.porcentaje_intensidad].filter(Boolean).join(" · ")}
    </div>
    <div class="ejercicio-detalle">Impacto: ${e.impacto} · Equipo: ${e.equipamiento}</div>
    ${e.notas_tecnicas && html`<p class="notas-tecnicas">${e.notas_tecnicas}</p>`}
    ${new HtmlSeguro(htmlGuiaEjercicio(e))}
  </li>`;

const htmlReporte = (s) => html`
  <form id="form-reporte" class="fatiga-form">
    <h2>${s.deportista_id === obtenerUsuarioActivo().id ? "¿Cómo te fue?" : "¿Cómo le fue?"}</h2>
    <div class="grid-form">
      <label>Esfuerzo (1 a 10)<input type="number" name="rpe_reportado" min="1" max="10" value="${s.rpe_reportado}" required /></label>
      <label>Duración (minutos)<input type="number" name="duracion_min" min="1" max="600" value="${s.duracion_min}" /></label>
      <label>Comentario (opcional)<input name="motivo_ajuste" maxlength="160" placeholder="Ej. piernas cargadas" /></label>
    </div>
    <p class="ayuda-corta">Con esfuerzo de 8 o más, los ejercicios se aligeran una sola vez.</p>
    <button class="btn-primario">Guardar reporte</button>
    <p data-mensaje class="feedback-msg" aria-live="polite"></p>
  </form>`;

const htmlInasistencia = () => html`
  <form id="form-inasistencia" class="fatiga-form">
    <h3>¿No pudiste asistir?</h3>
    <label>Motivo<input name="motivo" maxlength="255" required /></label>
    <button class="btn-secundario">Marcar como no asistida</button>
    <p class="ayuda-corta">Si entrenaste por tu cuenta, regístralo en <a href="./rutinas.html">Mis rutinas</a>.</p>
    <p data-mensaje class="feedback-msg" aria-live="polite"></p>
  </form>`;

const htmlComentarios = (comentarios, puedeComentar) => html`
  ${(comentarios.length > 0 || puedeComentar) && html`<h3>Comentarios del entrenador</h3>`}
  ${comentarios.length > 0 && html`<ul class="lista-simple">${comentarios.map(
    (c) => html`<li><strong>${c.entrenador_nombre}</strong> · ${fechaHora(c.creado_en)}<p class="texto-libre">${c.texto}</p></li>`
  )}</ul>`}
  ${puedeComentar && html`<form id="form-comentario" class="fatiga-form">
    <label>Escribe un comentario sobre esta sesión<textarea name="texto" maxlength="1000" rows="2" required></textarea></label>
    <button class="btn-secundario">Enviar comentario</button>
    <p data-mensaje class="feedback-msg" aria-live="polite"></p>
  </form>`}`;

const htmlCambio = (c) => html`
  <li>
    <strong>${c.usuario_nombre ?? "Alguien"}</strong> ${ACCIONES_CAMBIO[c.accion]} · ${fechaHora(c.creado_en)}
    ${c.nota && html`<p class="texto-libre">Nota: ${c.nota}</p>`}
    ${c.valores_anteriores &&
    html`<details><summary>Cómo estaba antes</summary>
      <p>${fechaCorta(c.valores_anteriores.fecha_sesion)} · ${c.valores_anteriores.lugar_terreno}</p>
      <ul class="lista-simple">${c.valores_anteriores.ejercicios.map(
        (e) => html`<li>${e.nombre}: ${textoTrabajoEjercicio(e)} · Pausa ${e.pausa_seg} s ${e.porcentaje_intensidad}</li>`
      )}</ul></details>`}
  </li>`;

async function abrirEditorSesion() {
  const caja = porId("caja-editor");
  const { ejercicios: biblioteca } = await peticionAPI("/ejercicios");
  caja.innerHTML = html`
    <form id="form-editar" class="fatiga-form">
      <h3>Modificar la sesión</h3>
      <div class="grid-form">
        <label>Fecha<input type="date" name="fecha_sesion" value="${sesion.fecha_sesion}" required /></label>
        <label>Lugar<input name="lugar_terreno" maxlength="100" value="${sesion.lugar_terreno}" required /></label>
      </div>
      <div id="editor"></div>
      <label>Nota<textarea name="nota" maxlength="500" rows="2">${sesion.nota_entrenador}</textarea></label>
      <button class="btn-primario">Guardar cambios</button>
      <p data-mensaje class="feedback-msg" aria-live="polite"></p>
    </form>`;
  const editor = crearEditorEjercicios(porId("editor"), { biblioteca, ejercicios, conCarga: true });
  alEnviar(porId("form-editar"), async (datos) => {
    await enviarAPI("PUT", `/sesiones/${sesionId}`, {
      ...datos,
      version: sesion.version,
      ejercicios: editor.leer(),
    });
    await cargarSesion("Cambios guardados.");
  });
  caja.scrollIntoView({ behavior: "smooth" });
}

function pintarSesion({ cambios, comentarios }, aviso) {
  const usuario = obtenerUsuarioActivo();
  porId("app").innerHTML = html`
    <section class="panel stack">
      <p><a href="./plan.html?id=${sesion.macrociclo_id}&semana=${sesion.numero_semana}">Volver al plan</a></p>
      <h1>${conMayuscula(nombreDia(sesion.fecha_sesion))} ${diaYMes(sesion.fecha_sesion)}: ${sesion.tipo_sesion}</h1>
      ${estadosSesion(sesion)}
      ${sesion.es_modelo && html`<p><span class="estado info">${icono("plan")}Modelo</span></p>
        <p class="ayuda-corta">Es un modelo: no lleva esfuerzo, asistencia ni avisos.</p>`}
      ${sesion.solo_plan && html`<p class="aviso">Ves el plan que hiciste. Lo que el deportista reporta solo se ve si te comparte un código.</p>`}
      <p class="feedback-msg" aria-live="polite">${aviso}</p>
      <p class="sesion-meta">
        ${[sesion.deportista_id !== usuario.id && sesion.deportista_nombre, sesion.macrociclo_titulo, sesion.lugar_terreno].filter(Boolean).join(" · ")}
      </p>
      ${sesion.rpe_reportado &&
      html`<p>Esfuerzo ${sesion.rpe_reportado}/10 · ${sesion.duracion_min ? `${sesion.duracion_min} min` : "falta la duración"}${sesion.motivo_ajuste && ` · ${sesion.motivo_ajuste}`}</p>`}
      ${sesion.motivo_inasistencia && html`<p>Motivo de la inasistencia: ${sesion.motivo_inasistencia}</p>`}
      ${sesion.modificada_en &&
      html`<p class="aviso">${icono("lapiz")} ${sesion.modificada_por_nombre} modificó esta sesión el ${fechaHora(sesion.modificada_en)}.
        ${sesion.nota_entrenador && html`<br />Nota: ${sesion.nota_entrenador}`}</p>`}
      ${sesion.puede_modificar &&
      html`<div class="acciones">
        <button type="button" class="btn-secundario" id="btn-editar">Modificar</button>
        ${!sesion.es_modelo && html`<button type="button" class="btn-secundario" id="btn-suspender">${sesion.suspendida ? "Reactivar" : "Suspender"}</button>`}
      </div>`}
      <div id="caja-editor"></div>
      <h2>Ejercicios</h2>
      ${duracion && html`<p class="sesion-meta">Dura unos <strong>${duracion.minutos} minutos</strong>:
        ${Object.entries(PARTES_SESION).filter(([parte]) => duracion.partes[parte] > 0).map(([parte, nombre]) => `${nombre} ${duracion.partes[parte]}`).join(" · ")}.</p>`}
      <ul class="lista-ejercicios">${ejercicios.map(tarjetaEjercicio)}</ul>
      ${sesion.puede_reportar && htmlReporte(sesion)}
      ${sesion.puede_marcar_inasistencia && htmlInasistencia()}
      ${htmlComentarios(comentarios, sesion.puede_comentar)}
      ${cambios.length > 0 && html`<h3>Historial de cambios</h3><ul class="lista-simple">${cambios.map(htmlCambio)}</ul>`}
    </section>`;

  alPulsar(porId("app"), "#btn-editar", abrirEditorSesion);
  alPulsar(porId("app"), "#btn-suspender", async () => {
    const suspendida = !sesion.suspendida;
    const nota = prompt(suspendida ? "Nota para la suspensión (opcional)" : "Nota al reactivar (opcional)", "");
    if (nota === null) return;
    await enviarAPI("POST", `/sesiones/${sesionId}/suspension`, { version: sesion.version, suspendida, nota });
    await cargarSesion(suspendida ? "Sesión suspendida." : "Sesión reactivada.");
  });
  alEnviar(porId("form-reporte"), async (datos) => {
    const { mensaje } = await enviarAPI("POST", `/sesiones/${sesionId}/ajustar-fatiga`, datos);
    await cargarSesion(mensaje);
  });
  alEnviar(porId("form-comentario"), async ({ texto }) => {
    const { mensaje } = await enviarAPI("POST", "/compartir/comentarios", { sesion_id: sesionId, texto });
    await cargarSesion(mensaje);
  });
  alEnviar(porId("form-inasistencia"), async (datos) => {
    const { mensaje } = await enviarAPI("POST", `/sesiones/${sesionId}/no-asistida`, datos);
    await cargarSesion(mensaje);
  });
}

async function cargarSesion(aviso = "") {
  const [datos, lista, historial] = await Promise.all([
    peticionAPI(`/sesiones/${sesionId}`),
    peticionAPI(`/sesiones/${sesionId}/ejercicios`),
    peticionAPI(`/sesiones/${sesionId}/cambios`),
  ]);
  sesion = datos.sesion;
  ejercicios = lista.ejercicios;
  duracion = lista.duracion ?? null;
  pintarSesion(historial, aviso);
  if (aviso) window.scrollTo({ top: 0, behavior: "smooth" });
}

iniciarPagina(async () => {
  if (!Number.isInteger(sesionId) || sesionId <= 0) throw new Error("Elige una sesión de la lista.");
  await cargarSesion();
});
