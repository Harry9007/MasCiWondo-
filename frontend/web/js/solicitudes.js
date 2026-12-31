// Sección del administrador: revisa a los entrenadores y, si están activos, los clubes nuevos.
// El servidor comprueba el permiso.
const ESTADOS_SOLICITUD = { aprobada: "Aprobado", rechazada: "No aprobado", anulada: "Cambió sus datos después y se revisa de nuevo. Decidido" };

const tituloClub = (s) => html`
  <strong>${s.nombre}</strong> ${s.ciudad && `· ${s.ciudad}`}
  ${s.ya_existia && html`<br /><small>Este club ya existía antes de la revisión.</small>`}
  <br />Lo pide ${s.solicitante} · ${fechaHora(s.creado_en)}`;
const tituloEntrenador = (r) => html`<strong>${r.nombre}</strong><br />Enviado el ${fechaHora(r.creado_en)}`;

const tarjetaSolicitud = (s, titulo) => html`
  <article class="fatiga-form stack">
    <div>
      ${titulo(s)}
      ${htmlEdadYGrado(s)}
      ${htmlSeminariosDeclarados(s.seminarios, true)}
    </div>
    <label>Motivo, si no lo apruebas<input data-motivo="${s.id}" maxlength="500" /></label>
    <div class="acciones">
      <button type="button" class="btn-primario" data-aprobar="${s.id}">Aprobar</button>
      <button type="button" class="btn-secundario" data-rechazar="${s.id}">No aprobar</button>
    </div>
  </article>`;

const LISTAS = {
  revisiones: { nombre: "Entrenadores por revisar", titulo: tituloEntrenador },
  solicitudes: { nombre: "Clubes por revisar", titulo: tituloClub },
};

async function pintarLista(ruta, aviso = "") {
  const { pendientes, decididas } = await peticionAPI(`/admin/${ruta}`);
  const { nombre, titulo } = LISTAS[ruta];
  const rutasVarias = obtenerUsuarioActivo().clubes_activos;
  const panel = porId(`lista-${ruta}`);
  panel.innerHTML = html`
    <section class="panel stack">
      <h2>${rutasVarias ? nombre : "Pendientes"} (${pendientes.length})</h2>
      <p class="feedback-msg" aria-live="polite">${aviso}</p>
      ${pendientes.length > 0 ? pendientes.map((s) => tarjetaSolicitud(s, titulo)) : html`<p>No hay nadie pendiente.</p>`}
    </section>
    ${decididas.length > 0 &&
    html`<section class="panel stack"><h2>Últimas decisiones</h2><ul class="lista-simple">${decididas.map(
      (s) => html`<li>${s.nombre} · ${s.solicitante && `${s.solicitante} · `}${ESTADOS_SOLICITUD[s.estado]} por ${s.decidido_por ?? "una cuenta borrada"},
        ${fechaHora(s.decidido_en)}${s.motivo && html`<br />Motivo: ${s.motivo}`}</li>`
    )}</ul></section>`}`;

  const decidir = async (id, accion, datos) => {
    const { mensaje } = await enviarAPI("POST", `/admin/${ruta}/${id}/${accion}`, datos);
    await pintarLista(ruta, mensaje);
    await pintarAvisosDelPrograma();
  };
  activarVerCertificados(panel);
  alPulsar(panel, "[data-aprobar]", async (b) => {
    if (!confirm("El grado y los seminarios son declarados. ¿Ya los verificaste y quieres aprobar?")) return;
    await decidir(b.dataset.aprobar, "aprobar");
  });
  alPulsar(panel, "[data-rechazar]", async (b) => {
    const campo = panel.querySelector(`[data-motivo="${b.dataset.rechazar}"]`);
    if (!campo.value.trim()) {
      campo.focus();
      throw new Error("Escribe el motivo: la persona lo leerá para corregir.");
    }
    await decidir(b.dataset.rechazar, "rechazar", { motivo: campo.value });
  });
}

// Sin nombres ni direcciones: solo que algo impide enviar los enlaces y qué hacer.
async function pintarProblemaDeCorreo() {
  const { problema } = await peticionAPI("/admin/correo");
  porId("problema-correo").innerHTML = html`${problema && html`<p class="aviso"><strong>Los correos para recuperar la contraseña no están llegando a todas las personas:</strong>
    ${problema}. Mientras tanto puedes crear un enlace en tu equipo con <code>npm run restablecer-clave -- correo</code>.</p>`}`;
}

iniciarPagina(async (usuario) => {
  const rutas = usuario.clubes_activos ? ["revisiones", "solicitudes"] : ["revisiones"];
  porId("app").innerHTML = html`<h1>${rutas.length > 1 ? "Por revisar" : "Entrenadores por revisar"}</h1><div id="problema-correo"></div>${rutas.map((ruta) => html`<div id="lista-${ruta}" class="stack"></div>`)}`;
  for (const ruta of rutas) await pintarLista(ruta);
  await pintarProblemaDeCorreo();
});
