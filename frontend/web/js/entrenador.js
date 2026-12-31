// Sección del entrenador: deportistas que le compartieron su código (o de su club, si los clubes
// están activos) y ficha de cada uno.
const deportistaId = new URLSearchParams(window.location.search).get("deportista");

const etiquetaEstado = (d) =>
  html`<span class="badge estado-${d.estado}">${DISPONIBILIDADES[d.estado]}</span>`;

function alertasDe(d) {
  const { estado, fecha_revision: revision } = d.disponibilidad;
  return [
    estado !== "disponible" && etiquetaEstado(d.disponibilidad),
    d.revision_pendiente && html`<span class="estado cuidado">Revisar su estado (${fechaCorta(revision)})</span>`,
    d.aviso_lesion && d.aviso_lesion !== "no" && html`<span class="estado mal">${icono("sin_reporte")}Reporta: ${LESIONES[d.aviso_lesion].toLowerCase()}</span>`,
    d.esfuerzos_altos > 0 && html`<span class="estado cuidado">${icono("sin_reporte")}Esfuerzo alto: ${d.esfuerzos_altos} ${d.esfuerzos_altos === 1 ? "vez" : "veces"}</span>`,
  ].filter(Boolean);
}

function filaDeportista(d) {
  const alertas = alertasDe(d);
  const ver = d.proxima_sesion && `./plan.html?id=${d.proxima_sesion.macrociclo_id}`;
  return html`<tr data-nombre-buscado="${sinTildes(d.nombre)}">
    <td class="entero"><strong>${d.nombre}</strong><br />${d.edad === null ? "Edad sin registrar" : `${d.edad} años`}${!d.puede_ajustar && " · Solo ver"}</td>
    <td data-nombre="Cinturón">${franjaCinturon(d)}</td>
    <td data-nombre="Próxima sesión"><span>${d.proxima_sesion ? `${conMayuscula(nombreDia(d.proxima_sesion.fecha))} ${diaYMes(d.proxima_sesion.fecha)}` : "Sin sesiones"}</span></td>
    <td data-nombre="Esfuerzo reciente"><span>${d.esfuerzo_promedio === null ? "Sin datos" : `${d.esfuerzo_promedio.toLocaleString("es", { maximumFractionDigits: 1 })} de 10`}</span></td>
    <td data-nombre="Alertas"><span class="estados">${alertas.length > 0 ? alertas : "Ninguna"}</span></td>
    <td data-nombre="Rutinas por revisar"><span>${d.rutinas_por_revisar > 0 ? html`<a href="./informe-rutinas.html?deportista=${d.id}">${d.rutinas_por_revisar} por revisar</a>` : "0"}</span></td>
    <td class="entero"><div class="acciones">
      ${ver ? html`<a class="btn-primario" href="${ver}">Ver plan</a>` : d.puede_ajustar && html`<a class="btn-primario" href="./planes.html?nuevo=1&deportista=${d.id}">Crear plan</a>`}
      <a class="btn-secundario" href="?deportista=${d.id}">Ver ficha</a></div></td>
  </tr>`;
}
const sinTildes = (texto) => texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

const htmlTablaDeportistas = (deportistas) => html`
  <label>Buscar por nombre<input type="search" id="buscar-deportista" autocomplete="off" /></label>
  <p id="sin-resultados" role="status" hidden>Nadie tiene ese nombre.</p>
  <table class="tabla-tarjetas">
    <thead><tr><th>Nombre</th><th>Cinturón</th><th>Próxima sesión</th><th>Esfuerzo reciente</th><th>Alertas</th><th>Rutinas</th><th>Acciones</th></tr></thead>
    <tbody>${deportistas.map(filaDeportista)}</tbody></table>
  <p class="ayuda-corta">Esfuerzo reciente: promedio de los últimos 14 días. Es alto desde 8.</p>`;

// Siempre a la vista: sin aprobar se ve igual, apagada y con lo que falta. Con clubes activos y sin
// revisión propia los deportistas llegan por el club, y ahí el servidor tampoco acepta códigos.
function htmlUsarCodigo(usuario) {
  const puede = usuario.puede_usar_codigos;
  return html`
  <section class="panel" id="agregar-deportista">
    <form id="form-canjear" class="stack">
      <h2>Agregar deportista con código</h2>
      ${!puede && html`<p class="aviso" id="por-que-no">Todavía no puedes usar códigos. ${usuario.habilitacion.mensaje ?? "Tu perfil de entrenador debe estar aprobado."}
        <a href="./perfil.html">Ver qué me falta en mi perfil</a>. Mientras tanto puedes <a href="./planes.html?nuevo=1">crear planes para ti y modelos</a>.</p>`}
      <fieldset class="stack" ${!puede && html`disabled aria-describedby="por-que-no"`}>
        <label>Código que te dio tu deportista
          <input name="codigo" class="campo-codigo" autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="XXXXX-XXXXX" required /></label>
        <p data-mensaje class="feedback-msg" aria-live="polite"></p>
        <p class="ayuda-corta">Puedes pegarlo o escribirlo como quieras: con o sin guion, en mayúsculas o minúsculas. Tu deportista
          lo crea en su cuenta, en «Compartir». Sirve una sola vez y dura 7 días.</p>
        <button class="btn-primario">Agregar deportista</button>
      </fieldset>
    </form>
  </section>`;
}

// Si pegan el mensaje completo que envía el deportista, se toma solo el código.
const soloCodigo = (texto) => /\b[a-z0-9]{5}-[a-z0-9]{5}\b/i.exec(texto)?.[0] ?? texto.trim();
const CLAVE_AGREGADO = "masciwondo_agregado";

const vacioPorCodigo = (usuario) =>
  usuario.puede_usar_codigos
    ? html`<p>Aún nadie te ha compartido sus entrenamientos. Pídele el código a tu deportista y ponlo arriba, en «Agregar deportista con código».</p>`
    : html`<p>Verás a tus deportistas cuando tu perfil de entrenador esté aprobado. Si ya te habían dado permiso, no se pierde: vuelven a aparecer. Revisa qué te falta en <a href="./perfil.html">Mi perfil</a>.</p>`;

async function pintarLista(usuario) {
  const { deportistas } = await peticionAPI("/deportistas");
  const vacio = !usuario.clubes_activos ? vacioPorCodigo(usuario)
    : !esHabilitado(usuario) || (usuario.club_id && !usuario.club_aprobado)
      ? html`<p>Verás a los deportistas cuando tu cuenta de entrenador y tu club estén aprobados.</p>`
      : usuario.club_estado === "aprobado"
      ? html`<p>Aún no hay deportistas. Comparte el código del club: está en <a href="./perfil.html">Perfil y club</a>.</p>`
      : usuario.club_estado === "pendiente"
        ? html`<p>El responsable del club debe aprobarte antes de que veas a los deportistas.</p>`
        : html`<p>Crea tu club o entra a uno con su código en <a href="./perfil.html">Perfil y club</a>.</p>`;
  porId("app").innerHTML = html`
    <div class="titulo-pagina"><h1>Mis deportistas ${usuario.club_nombre && `· ${usuario.club_nombre}`}</h1>
      <a class="btn-primario" href="./planes.html?nuevo=1">Crear plan</a></div>
    ${(!usuario.clubes_activos || usuario.puede_usar_codigos) && htmlUsarCodigo(usuario)}
    <section class="panel stack">
      ${deportistas.length > 0 ? htmlTablaDeportistas(deportistas) : vacio}
    </section>`;
  porId("buscar-deportista")?.addEventListener("input", ({ target }) => {
    const buscado = sinTildes(target.value.trim());
    const filas = [...document.querySelectorAll("[data-nombre-buscado]")];
    filas.forEach((fila) => (fila.hidden = !fila.dataset.nombreBuscado.includes(buscado)));
    porId("sin-resultados").hidden = filas.some((fila) => !fila.hidden);
  });
  alEnviar(porId("form-canjear"), async ({ codigo }) => {
    const { mensaje, deportista_id: id } = await enviarAPI("POST", "/compartir/canjear", { codigo: soloCodigo(codigo) });
    sessionStorage.setItem(CLAVE_AGREGADO, mensaje);
    window.location.href = `./entrenador.html?deportista=${id}`;
    return "Listo. Abriendo su ficha...";
  });
}

const htmlTests = (tests) => html`
  <section class="panel stack">
    <h2>Test inicial</h2>
    <ul class="lista-simple">${tests.map((t) => html`<li><strong>${fechaCorta(t.fecha_evaluacion)}</strong> · ${resultadosDe(t)
      .map(({ campo, nombre, unidad }) => `${nombre}: ${t[campo]}${unidad}`)
      .join(" · ")}${t.anterior && " · Medido con la forma anterior del test: no lo compares con los nuevos."}</li>`)}</ul>
  </section>`;

const htmlComentar = (comentarios) => html`
  <section class="panel stack">
    <h2>Mis comentarios</h2>
    <form id="form-comentario" class="stack">
      <label>Comentario para el deportista<textarea name="texto" maxlength="1000" rows="2" required></textarea></label>
      <button class="btn-secundario">Enviar comentario</button>
      <p data-mensaje class="feedback-msg" aria-live="polite"></p>
    </form>
    <ul class="lista-simple">${comentarios.map(
      (c) => html`<li>${fechaHora(c.creado_en)}${c.fecha_sesion && ` · Sesión del ${fechaCorta(c.fecha_sesion)}`}<p class="texto-libre">${c.texto}</p></li>`
    )}</ul>
  </section>`;

const htmlSemanas = (semanas) => html`
  <div class="tabla-scroll"><table class="tabla-tarjetas">
    <thead><tr><th>Semana del</th><th>Plan</th><th>Cumplidas</th><th>No asistió</th><th>Reemplazadas</th>
      <th>Rutinas</th><th>Carga plan</th><th>Carga independiente</th><th>Total</th></tr></thead>
    <tbody>${semanas.map(
      (s) => html`<tr>
        <td data-nombre="Semana del">${fechaCorta(s.lunes)}</td><td data-nombre="Plan">${s.planificadas}</td>
        <td data-nombre="Cumplidas">${s.cumplidas}</td><td data-nombre="No asistió">${s.no_asistidas}</td>
        <td data-nombre="Reemplazadas">${s.reemplazadas}</td><td data-nombre="Rutinas">${s.rutinas}</td>
        <td data-nombre="Carga plan">${s.carga_plan}</td><td data-nombre="Carga independiente">${s.carga_independiente}</td>
        <td data-nombre="Total"><strong>${s.carga_total}</strong>${s.reportes_sin_duracion > 0 && html`<br /><small>Faltan ${s.reportes_sin_duracion} duraciones</small>`}</td>
      </tr>`
    )}</tbody></table></div>`;

const htmlEstado = (ficha) => html`
  <form id="form-estado" class="fatiga-form">
    <h3>Disponibilidad ${etiquetaEstado(ficha.disponibilidad)}</h3>
    ${ficha.disponibilidad.motivo && html`<p class="texto-libre">${ficha.disponibilidad.motivo}</p>`}
    <div class="grid-form">
      <label>Estado<select name="estado">${opcionesHtml(DISPONIBILIDADES, ficha.disponibilidad.estado)}</select></label>
      <label>Motivo<input name="motivo" maxlength="500" /></label>
      <label>Desde<input type="date" name="fecha_inicio" value="${hoyLocal()}" /></label>
      <label>Revisar el (opcional)<input type="date" name="fecha_revision" /></label>
    </div>
    <p class="ayuda-corta">El deportista verá tu nombre y el motivo. Bloqueado: nadie puede generarle entrenamientos.</p>
    <button class="btn-primario">Guardar estado</button>
    <p data-mensaje class="feedback-msg" aria-live="polite"></p>
    ${ficha.historial_disponibilidad.length > 0 &&
    html`<details><summary>Historial</summary><ul class="lista-simple">${ficha.historial_disponibilidad.map(
      (h) => html`<li>${fechaCorta(h.fecha_inicio)} · ${DISPONIBILIDADES[h.estado]} · ${h.entrenador_nombre}
        ${h.motivo && html`<br />${h.motivo}`}${h.fecha_revision && html`<br />Revisión: ${fechaCorta(h.fecha_revision)}`}</li>`
    )}</ul></details>`}
  </form>`;

const filaSesion = (s) => html`
  <li class="ejercicio-top">
    <span><a class="enlace-sesion" href="./sesion-detalle.html?sesionId=${s.id}">${s.dia_semana} ${fechaCorta(s.fecha_sesion)} · ${s.lugar_terreno}</a>
      ${s.rpe_reportado && (s.duracion_min ? ` · ${s.duracion_min} min` : " · falta duración")}
      ${s.motivo_inasistencia && ` · ${s.motivo_inasistencia}`}</span>
    ${estadosSesion(s)}
  </li>`;

async function pintarFichaDeportista(aviso = "") {
  const id = encodeURIComponent(deportistaId);
  const ficha = await peticionAPI(`/deportistas/${id}`);
  const d = ficha.deportista;
  const hoy = hoyLocal();
  const pendientes = ficha.sesiones.filter((s) => s.situacion === "sin_reporte" && s.fecha_sesion >= hoy);
  const suspendidas = ficha.sesiones.filter((s) => s.situacion === "suspendida" && s.fecha_sesion >= hoy);
  const datos = [
    ["Edad", d.edad === null ? "Sin registrar" : `${d.edad} años`],
    ["Nivel", NIVELES[d.nivel]],
    ["Modalidad", MODALIDADES[d.modalidad]],
    ["Tiempo sin entrenar", PAUSAS[d.pausa_entrenamiento]],
    ["Días disponibles", d.dias_disponibles],
    ["Lesión o molestia que reporta", d.lesion && [LESIONES[d.lesion], d.lesion_zona].filter(Boolean).join(" · ")],
    ["Institución", d.institucion],
    ["Próximo torneo", d.proximo_torneo && fechaCorta(d.proximo_torneo)],
  ].filter(([, valor]) => valor);

  const agregado = sessionStorage.getItem(CLAVE_AGREGADO);
  sessionStorage.removeItem(CLAVE_AGREGADO);
  porId("app").innerHTML = html`
    ${agregado && html`<p class="aviso bien" role="status">${icono("hecho")} ${agregado}</p>`}
    <section class="panel stack">
      <p><a href="./entrenador.html">Mis deportistas</a></p>
      <h1>${d.nombre}</h1>
      <p>${franjaCinturon(d)}</p>
      <p class="feedback-msg" aria-live="polite">${aviso}</p>
      <dl class="datos">${datos.map(([n, v]) => html`<dt>${n}</dt><dd>${v}</dd>`)}</dl>
      <div class="acciones">
        ${d.puede_ajustar && html`<a class="btn-primario" href="./planes.html?nuevo=1&deportista=${d.id}">Crear plan</a>`}
        ${ficha.proxima_sesion && html`<a class="btn-secundario" href="./plan.html?id=${ficha.proxima_sesion.macrociclo_id}">Ver plan</a>`}
        <a class="btn-secundario" href="./informe-rutinas.html?deportista=${d.id}">Ver rutinas</a>
      </div>
    </section>
    ${!d.puede_ajustar && html`<p class="aviso">Tienes permiso para ver y comentar. Si necesitas hacer cambios, pídele al deportista que lo active en «Compartir».</p>`}
    ${d.puede_ajustar && html`<section class="panel stack">
      ${htmlEstado(ficha)}
      <div class="acciones">
        <button type="button" class="btn-secundario" data-suspender="si">Suspender sesiones pendientes</button>
        ${suspendidas.length > 0 &&
        html`<button type="button" class="btn-secundario" data-suspender="no">Reactivar sesiones suspendidas</button>`}
      </div>
      <p class="ayuda-corta">Cambiar el estado no toca las sesiones que ya existen.</p>
    </section>`}
    ${d.puede_comentar && htmlComentar(ficha.comentarios)}
    ${ficha.tests.length > 0 && htmlTests(ficha.tests)}
    <section class="panel stack">
      <h2>Carga por semana</h2>
      <p class="ayuda-corta">Carga = minutos × esfuerzo. Una sesión reemplazada suma solo como rutina.
        ${d.visible_desde && `Ves lo registrado desde el ${fechaCorta(d.visible_desde)}.`}</p>
      ${ficha.semanas.length > 0 ? htmlSemanas(ficha.semanas) : html`<p>Sin sesiones ni rutinas en estas fechas.</p>`}
    </section>
    <section class="panel stack">
      <h2>Sesiones</h2>
      ${ficha.sesiones.length === 0 && html`<p>No tiene sesiones en estas fechas.</p>`}
      <ul class="lista-simple">${ficha.sesiones.map(filaSesion)}</ul>
    </section>`;

  const cambiarPendientes = async (suspender) => {
    const { mensaje } = await enviarAPI("POST", `/deportistas/${id}/suspender-pendientes`, { suspender });
    await pintarFichaDeportista(mensaje);
  };
  alEnviar(porId("form-comentario"), async ({ texto }) => {
    const { mensaje } = await enviarAPI("POST", "/compartir/comentarios", { deportista_id: d.id, texto });
    await pintarFichaDeportista(mensaje);
  });
  alEnviar(porId("form-estado"), async (valores) => {
    await enviarAPI("POST", `/deportistas/${id}/estado`, valores);
    if (
      valores.estado === "bloqueado" &&
      pendientes.length > 0 &&
      confirm("Estado guardado. ¿Suspender también sus sesiones pendientes desde hoy?")
    ) {
      return cambiarPendientes(true);
    }
    await pintarFichaDeportista("Estado guardado.");
  });
  alPulsar(porId("app"), "[data-suspender]", async (boton) => {
    const suspender = boton.dataset.suspender === "si";
    if (!confirm(`¿${suspender ? "Suspender" : "Reactivar"} todas sus sesiones pendientes desde hoy?`)) return;
    await cambiarPendientes(suspender);
  });
}

iniciarPagina((usuario) => (deportistaId ? pintarFichaDeportista() : pintarLista(usuario)));
