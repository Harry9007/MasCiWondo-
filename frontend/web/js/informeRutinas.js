// Sección del entrenador: informe de rutinas independientes, revisión y descarga.
let rutinas = [];

const htmlRutina = (r) => html`
  <article class="sesion-card">
    <div class="ancho">
      <strong>${r.deportista_nombre}</strong> · ${fechaCorta(r.fecha)} · ${MOTIVOS_RUTINA[r.motivo]}
      <p class="sesion-meta">${r.duracion_min} min · Esfuerzo ${r.rpe}/10 · Carga ${r.duracion_min * r.rpe}
        ${r.sesion_reemplazada_id && ` · Reemplaza la sesión del ${fechaCorta(r.sesion_fecha)}`}</p>
      <ul class="lista-simple">${r.ejercicios.map((e) => html`<li>${e.nombre} ${textoTrabajoEjercicio(e)}</li>`)}</ul>
      ${r.notas && html`<p class="texto-libre">Notas: ${r.notas}</p>`}
      ${!r.puede_revisar && r.comentario_entrenador && html`<p class="texto-libre">Comentario: ${r.comentario_entrenador}</p>`}
      ${r.puede_revisar && html`<form class="barra-filtro" data-rutina="${r.id}">
        <label class="ancho">Comentario<input name="comentario" maxlength="1000" value="${r.comentario_entrenador}" /></label>
        <button class="btn-secundario">${r.revisada_en ? "Actualizar" : "Marcar revisada"}</button>
        <p data-mensaje class="feedback-msg" aria-live="polite"></p>
      </form>`}
    </div>
    <span class="badge ${r.revisada_en ? "situacion-cumplida" : "situacion-suspendida"}">${r.revisada_en ? `Revisada por ${r.revisor_nombre}` : "Por revisar"}</span>
  </article>`;

function descargarInforme() {
  const filas = rutinas.map((r) => [
    r.fecha,
    r.deportista_nombre,
    MOTIVOS_RUTINA[r.motivo],
    r.sesion_fecha,
    r.duracion_min,
    r.rpe,
    r.duracion_min * r.rpe,
    r.ejercicios.map((e) => `${e.nombre} ${textoTrabajoEjercicio(e)}`.trim()).join("; "),
    r.notas,
    r.revisada_en ? "Sí" : "No",
    r.comentario_entrenador,
  ]);
  const titulos = ["Fecha", "Deportista", "Motivo", "Reemplaza sesión del", "Duración (min)", "Esfuerzo", "Carga", "Ejercicios", "Notas", "Revisada", "Comentario"];
  descargarArchivo(filasACSV([titulos, ...filas]), `rutinas_${hoyLocal()}.csv`, "text/csv;charset=utf-8");
}

// Sesiones recientes con esfuerzo de 8 o más: conviene hablar con el deportista.
async function pintarEsfuerzos() {
  const hoy = hoyLocal();
  const { sesiones } = await peticionAPI(`/sesiones?desde=${sumarDias(hoy, -14)}&hasta=${hoy}`);
  const altas = sesiones.filter((s) => s.rpe_reportado >= 8 && s.deportista_id !== obtenerUsuarioActivo().id).reverse();
  porId("esfuerzos").innerHTML = html`
    <h2>Esfuerzo alto en los últimos 14 días</h2>
    ${altas.length === 0 && html`<p>Nadie ha reportado un esfuerzo de 8 o más.</p>`}
    <ul class="lista-sesiones">${altas.map((s) => html`<li class="sesion-card">
      <div><strong>${s.deportista_nombre}</strong> · ${conMayuscula(nombreDia(s.fecha_sesion))} ${fechaCorta(s.fecha_sesion)}
        <p>${s.tipo_sesion}${s.motivo_ajuste && ` · ${s.motivo_ajuste}`}</p>${estadosSesion(s)}</div>
      <a class="btn-secundario" href="./sesion-detalle.html?sesionId=${s.id}">Ver sesión</a></li>`)}</ul>`;
}

iniciarPagina(async (usuario) => {
  const { deportistas } = await peticionAPI("/deportistas");
  if (deportistas.length === 0) {
    porId("app").innerHTML = html`<h1>Por revisar</h1><section class="panel">${vacioCon(
      `Aquí verás las rutinas y los esfuerzos altos de tus deportistas. ${esHabilitado(usuario) ? "Todavía no tienes deportistas: agrega el primero con su código." : usuario.habilitacion.mensaje}`,
      esHabilitado(usuario)
        ? html`<a class="btn-primario" href="./entrenador.html">Agregar deportista</a>`
        : html`<a class="btn-primario" href="./perfil.html">Ver qué me falta</a>`
    )}</section>`;
    return;
  }
  porId("app").innerHTML = html`
    <h1>Por revisar</h1>
    <section class="panel stack" id="esfuerzos"></section>
    <section class="panel stack">
      <h2>Rutinas que hicieron por su cuenta</h2>
      <form id="form-filtros" class="barra-filtro">
        <label>Deportista<select name="deportistaId" data-lista-deportistas="Todos"></select></label>
        <label>Desde<input type="date" name="desde" value="${sumarDias(hoyLocal(), -30)}" /></label>
        <label>Hasta<input type="date" name="hasta" value="${hoyLocal()}" /></label>
        <label>Mostrar<select name="pendientes">${opcionesHtml({ 1: "Por revisar" }, "1", "Todas")}</select></label>
        <button class="btn-primario">Filtrar</button>
        <button type="button" class="btn-secundario" id="btn-csv">Descargar CSV</button>
        <p data-mensaje class="feedback-msg" aria-live="polite"></p>
      </form>
      <div id="lista" class="lista-sesiones"></div>
    </section>`;
  await Promise.all([llenarListasDeportistas(), pintarEsfuerzos()]);
  const formulario = porId("form-filtros");
  alEnviar(formulario, async (filtros) => {
    ({ rutinas } = await peticionAPI(`/rutinas?${new URLSearchParams(filtros)}`));
    porId("lista").innerHTML = rutinas.map(htmlRutina).join("");
    porId("lista").querySelectorAll("form").forEach((f) =>
      alEnviar(f, async (datos) => {
        await enviarAPI("POST", `/rutinas/${f.dataset.rutina}/revision`, datos);
        formulario.requestSubmit();
      })
    );
    return rutinas.length > 0 ? `${rutinas.length} ${rutinas.length === 1 ? "rutina" : "rutinas"}` : "No hay rutinas con esos filtros.";
  });
  porId("btn-csv").addEventListener("click", descargarInforme);
  formulario.requestSubmit();
});
