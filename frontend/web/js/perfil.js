// Mi perfil: los datos de la persona, su estado como entrenador, la contraseña y el club.

// --- Mis datos: primero se ven; el formulario se abre con un botón ---

const SIN_DATO = "Sin registrar";

function filasDeDatos(usuario) {
  const filas = [
    ["Nombre", usuario.nombre],
    ["Correo", usuario.email],
    ["Edad", usuario.edad !== null && `${usuario.edad} años`],
    ["Fecha de nacimiento", usuario.fecha_nacimiento && fechaCorta(usuario.fecha_nacimiento)],
    ["Cinturón", usuario.grado_nombre],
    ["Modalidad", MODALIDADES[usuario.modalidad]],
    ["Nivel", NIVELES[usuario.nivel]],
  ];
  if (usuario.rol === "entrenador") return filas;
  return [
    ...filas,
    ["Tiempo sin entrenar", PAUSAS[usuario.pausa_entrenamiento]],
    ["Días disponibles por semana", usuario.dias_disponibles],
    ["Lesión o molestia", usuario.lesion && [LESIONES[usuario.lesion], usuario.lesion_zona].filter(Boolean).join(" · ")],
    ["Universidad o institución", usuario.institucion],
    ["Próximo torneo", usuario.proximo_torneo && fechaCorta(usuario.proximo_torneo)],
  ];
}

const htmlMisSeminarios = (seminarios) => html`
  <h2>Mis seminarios</h2>
  ${seminarios.length === 0 && html`<p>${SIN_DATO}</p>`}
  <ul class="lista-simple">${seminarios.map((s) => html`<li>
    <p>${textoSeminario({ ...s, foto: null })}</p>
    ${s.con_foto
      ? html`<button type="button" class="btn-secundario" data-ver-certificado="${s.id}">Ver la foto del certificado</button>
        <div data-vista-certificado="${s.id}"></div>`
      : html`<p class="estado cuidado">Falta la foto del certificado</p>`}</li>`)}</ul>`;

const htmlCuestionario = (usuario, obligatorio) => html`
  <h2>Cuestionario para generar entrenamientos</h2>
  <p class="ayuda-corta">
    ${usuario.necesita_cuestionario
      ? "Es obligatorio para generar tus propios planes. Mantenlo al día, sobre todo la pausa y la lesión."
      : "En tu club es opcional: ayuda a tu entrenador y solo puede hacer el plan más suave."}
    Si cambias el próximo torneo, los planes ya creados no cambian.
  </p>
  <div class="grid-form">
    <label>Tiempo sin entrenar de forma regular
      <select name="pausa_entrenamiento" ${obligatorio}>${opcionesHtml(PAUSAS, usuario.pausa_entrenamiento, "Elige una opción")}</select>
    </label>
    <label>Días disponibles por semana
      <input type="number" name="dias_disponibles" min="1" max="7" value="${usuario.dias_disponibles}" ${obligatorio} />
    </label>
    <label>¿Tienes una lesión o molestia ahora?
      <select name="lesion" ${obligatorio}>${opcionesHtml(LESIONES, usuario.lesion, "Elige una opción")}</select>
    </label>
    <label>Zona (opcional)<input name="lesion_zona" maxlength="120" value="${usuario.lesion_zona}" /></label>
    <label>Universidad o institución (opcional)<input name="institucion" maxlength="120" value="${usuario.institucion}" /></label>
    <label>Próximo torneo (opcional)<input type="date" name="proximo_torneo" min="${hoyLocal()}" value="${usuario.proximo_torneo}" /></label>
  </div>
  <p id="aviso-lesion" class="aviso" hidden>
    Con una lesión no se generan entrenamientos. Lo recomendable es consultar a un profesional de salud.
    Cuando tu situación cambie, actualiza esta respuesta.
  </p>`;

async function pintarPerfil(usuario, aviso = "") {
  const esDeportista = usuario.rol === "practicante";
  const obligatorio = usuario.necesita_cuestionario && html`required`;
  porId("panel-perfil").innerHTML = html`
    <h1>Mi perfil</h1>
    ${aviso && html`<p class="aviso bien" role="status">${aviso}</p>`}
    <div id="ver-datos" class="stack">
      <h2>Mis datos</h2>
      <dl class="datos">${filasDeDatos(usuario).map(([n, v]) => html`<dt>${n}</dt><dd>${v || SIN_DATO}</dd>`)}</dl>
      ${!esDeportista && htmlMisSeminarios(usuario.seminarios)}
      <div class="acciones"><button type="button" class="btn-primario" id="btn-cambiar">Cambiar mis datos</button></div>
      ${!esDeportista && html`<p class="ayuda-corta">¿También entrenas? Tus respuestas para crear tus propios planes están en
        <a href="./empezar.html">Mis datos para entrenar</a>. No cambian la revisión de tu perfil.</p>`}
    </div>
    <form id="form-perfil" class="stack" novalidate hidden>
      <h2>Cambiar mis datos</h2>
      ${usuario.cambios_piden_revision && html`<p class="aviso">Si cambias tu nombre, tu fecha de nacimiento, tu
        cinturón, un seminario o su foto, tu perfil se revisa de nuevo y mientras tanto no verás a tus deportistas.
        No se pierde ningún permiso. La modalidad y el nivel los puedes cambiar sin revisión.</p>`}
      ${!esDeportista && usuario.clubes_activos && html`<p class="ayuda-corta">Quien aprueba en tu club ve tu edad, tu grado, tus seminarios y los cambios que hagas.
        Sin seminarios se suspenden tus funciones de entrenador. Si cambias a azul sin autorización, quedas pendiente.</p>`}
      <div class="grid-form">
        <label>Nombre completo<input name="nombre" maxlength="120" autocomplete="name" value="${usuario.nombre}" required /></label>
        <label>Correo (por ahora no se puede cambiar)<input type="email" value="${usuario.email}" disabled /></label>
        <label>Fecha de nacimiento<input type="date" name="fecha_nacimiento" max="${hoyLocal()}" value="${usuario.fecha_nacimiento}" required /></label>
        <label>Grado (cinturón)<select name="grado" required></select></label>
        <label>Modalidad<select name="modalidad">${opcionesHtml(MODALIDADES, usuario.modalidad)}</select></label>
        <label>Nivel<select name="nivel">${opcionesHtml(NIVELES, usuario.nivel)}</select></label>
      </div>
      <fieldset class="aviso stack" id="permiso-acudiente" hidden disabled>${htmlAcudiente()}</fieldset>
      ${esDeportista ? htmlCuestionario(usuario, obligatorio) : html`<fieldset id="seminarios" class="stack"></fieldset>`}
      <p data-mensaje class="feedback-msg" aria-live="polite"></p>
      <div class="acciones"><button class="btn-primario">Guardar mis datos</button>
        <button type="button" class="btn-secundario" id="btn-no-cambiar">Cancelar</button></div>
    </form>`;

  const panel = porId("panel-perfil");
  const formulario = porId("form-perfil");
  activarVerCertificados(panel);
  activarAcudiente(formulario.fecha_nacimiento, porId("permiso-acudiente"), usuario.con_acudiente);
  alPulsar(panel, "#btn-cambiar", () => abrirDatos());
  alPulsar(panel, "#btn-no-cambiar", () => pintarPerfil(usuario));
  if (esDeportista) {
    const avisar = () => (porId("aviso-lesion").hidden = formulario.lesion.value !== "lesion");
    formulario.lesion.addEventListener("change", avisar);
    avisar();
  }
  const leerSeminarios = esDeportista ? null : montarSeminarios(porId("seminarios"), usuario.seminarios, async () => {
    await pintarTodo(await refrescarUsuario(), "Foto borrada.");
  });
  alEnviar(formulario, async (datos) => {
    const seminarios = leerSeminarios?.();
    if (usuario.cambios_piden_revision && cambiaLoRevisado(usuario, datos, seminarios) &&
      !confirm("Con este cambio tu perfil de entrenador vuelve a revisión. Hasta que lo aprueben no verás a tus deportistas. ¿Guardar?")) {
      return "No se guardó nada.";
    }
    let actual = actualizarUsuario(
      (await enviarAPI("PUT", "/auth/perfil", { ...conPermiso(datos), seminarios: seminarios?.datos })).usuario
    );
    let mensaje = "Datos guardados.";
    if (seminarios) {
      try {
        await subirFotos(actual.seminarios, seminarios.fotos);
      } catch (error) {
        avisarEnPerfil(`Tus datos se guardaron, pero la foto no se subió: elígela otra vez y guarda. Motivo: ${error.message}`);
      }
      actual = await refrescarUsuario();
      if (actual.habilitacion.estado === "en_revision") mensaje += " Tu perfil de entrenador quedó en revisión.";
    }
    await pintarTodo(actual, mensaje);
    mostrarAvisoPendiente();
    window.scrollTo({ top: 0 });
  });
  await llenarGrados(formulario.grado, formulario.fecha_nacimiento, usuario.grado);
}

/** Abre el formulario y, si se pide, va directo a lo que hay que completar. */
function abrirDatos(destino = "nombre") {
  const formulario = porId("form-perfil");
  porId("ver-datos").hidden = true;
  formulario.hidden = false;
  if (["seminario", "foto"].includes(destino)) {
    const lista = porId("seminarios");
    if (!lista.querySelector("[data-seminario]")) lista.querySelector("[data-agregar-seminario]").click();
    const sinFoto = [...lista.querySelectorAll("[data-seminario]")].find((s) => !s.querySelector("[data-ver-foto]"));
    const fila = sinFoto ?? lista.querySelector("[data-seminario]");
    fila.scrollIntoView({ block: "start" });
    fila.querySelector(destino === "foto" ? "[data-foto]" : "[data-campo]").focus({ preventScroll: true });
    return;
  }
  formulario.scrollIntoView({ block: "start" });
  formulario[destino].focus({ preventScroll: true });
}

// Lo mismo que compara el servidor. Agregar un seminario nuevo no pide otra revisión.
// En el perfil de deportista no llegan seminarios.
function cambiaLoRevisado(usuario, datos, seminarios) {
  if (["nombre", "fecha_nacimiento", "grado"].some((campo) => datos[campo].trim() !== usuario[campo])) return true;
  if (!seminarios) return false;
  const { datos: nuevos, fotos } = seminarios;
  return usuario.seminarios.some((antes) => {
    const i = nuevos.findIndex((s) => String(s.id) === String(antes.id));
    return i < 0 || (fotos[i] && antes.con_foto) ||
      ["tipo", "nivel", "entidad", "fecha", "certificado"].some((c) => nuevos[i][c].trim() !== (antes[c] ?? ""));
  });
}

// --- Estado como entrenador: cada punto que falta tiene su botón ---

const ESTADOS_ENTRENADOR = {
  habilitado: ["Aprobado", "bien", "Ya puedes agregar deportistas con el código que te den."],
  en_revision: ["En revisión", "info", "Tienes todo completo. El administrador está revisando tus datos; no tienes que hacer nada más."],
  rechazado: ["No aprobado", "mal", "Corrige lo que dice el motivo y guarda: se envía de nuevo solo."],
};
const INCOMPLETO = ["Falta completar", "cuidado", "Completa los puntos marcados. Después el administrador revisa tus datos."];
const RESOLVER = {
  edad: ["fecha_nacimiento", "Corregir mi fecha de nacimiento"],
  grado: ["grado", "Cambiar mi cinturón"],
  seminario: ["seminario", "Agregar un seminario"],
  foto: ["foto", "Subir la foto"],
};

// El deportista adulto puede pedir además el perfil de entrenador. Se aprueba igual que los demás.
function pintarPedirEntrenador(panel) {
  panel.innerHTML = html`
    <h2>¿También eres entrenador?</h2>
    <p>Puedes tener los dos perfiles en esta misma cuenta y cambiar entre ellos cuando quieras. Tus planes y tus datos no cambian.</p>
    <p>Para ser entrenador necesitas ser cinturón negro, tener 18 años cumplidos y un seminario de entrenador o juez
      con la foto de su certificado. El administrador lo revisa antes de aprobarte.</p>
    <button type="button" class="btn-secundario" id="btn-pedir-entrenador">Pedir perfil de entrenador</button>
    <p id="pedir-mensaje" class="feedback-msg" aria-live="polite"></p>`;
  alPulsar(panel, "#btn-pedir-entrenador", async () => {
    try {
      guardarSesionUsuario((await enviarAPI("POST", "/auth/perfil-entrenador")).usuario);
      window.location.replace("./perfil.html?completar=1"); // directo a lo que le falta
    } catch (error) {
      mostrarMensaje(porId("pedir-mensaje"), error.message, true);
    }
  });
}

function pintarEstado(usuario) {
  const panel = porId("panel-estado");
  if (usuario.rol !== "entrenador") {
    panel.hidden = usuario.es_entrenador !== false || usuario.clubes_activos || !(usuario.edad >= 18);
    if (!panel.hidden) pintarPedirEntrenador(panel);
    return;
  }
  panel.hidden = false;
  const { habilitacion, revision, requisitos, clubes_activos: conClubes } = usuario;
  const [nombre, tono, texto] = ESTADOS_ENTRENADOR[habilitacion.estado] ?? INCOMPLETO;
  const puntos = requisitos.filter((r) => r.codigo !== "foto" || r.cumple || requisitos.find((s) => s.codigo === "seminario").cumple);
  panel.innerHTML = html`
    <h2>Estado como entrenador</h2>
    <p><span class="estado ${tono}">${nombre}</span></p>
    <p>${conClubes && habilitacion.mensaje ? habilitacion.mensaje : texto}</p>
    ${habilitacion.estado === "rechazado" && html`<div class="aviso stack">
      <p><strong>Motivo:</strong> ${revision.motivo}</p>
      <div class="acciones"><button type="button" class="btn-primario" data-resolver="nombre">Corregir mis datos</button>
        <button type="button" class="btn-secundario" id="btn-reenviar">Ya estaba bien: enviar de nuevo</button></div></div>`}
    <ul class="requisitos">${puntos.map((r) => html`<li>
      <span class="estado ${r.cumple ? "bien" : "mal"}">${icono(r.cumple ? "hecho" : "fallo")}${r.cumple ? "Listo" : "Falta"}</span>
      <span>${r.nombre}</span>
      ${!r.cumple && html`<button type="button" class="btn-secundario" data-resolver="${RESOLVER[r.codigo][0]}">${RESOLVER[r.codigo][1]}</button>`}</li>`)}</ul>
    <p class="ayuda-corta">El código de tus deportistas se pone en <a href="./entrenador.html">Mis deportistas</a>${!esHabilitado(usuario) && ", cuando tu perfil esté aprobado"}.</p>
    ${usuario.puede_pasar_a_deportista && html`<details class="fatiga-form"><summary>Quitar mi perfil de entrenador</summary>
      <p>Conservas tu correo, tus datos y tus planes, y sigues como deportista. Se cierran los permisos que te hayan
        dado. Cuando cumplas los requisitos podrás pedir el perfil otra vez.</p>
      <button type="button" class="btn-secundario" id="btn-a-deportista">Quitar perfil de entrenador</button></details>`}`;
  alPulsar(panel, "[data-resolver]", (boton) => abrirDatos(boton.dataset.resolver));
  alPulsar(panel, "#btn-reenviar", async () => {
    const { mensaje, usuario: actual } = await enviarAPI("POST", "/auth/revision");
    await pintarTodo(actualizarUsuario(actual), mensaje);
  });
  alPulsar(panel, "#btn-a-deportista", async () => {
    if (!confirm("¿Quitar tu perfil de entrenador? Se cierran los permisos que te dieron tus deportistas.")) return;
    entrarComo((await enviarAPI("POST", "/auth/pasar-a-deportista", { confirmar: true })).usuario);
  });
}

// --- Contraseña ---

function pintarClave(usuario) {
  porId("panel-clave").innerHTML = html`
    <h2>Contraseña</h2>
    <details><summary class="btn-secundario">Cambiar contraseña</summary>
      <form id="form-clave" class="stack" novalidate>
        <input type="email" autocomplete="username" value="${usuario.email}" hidden readonly />
        <label>Contraseña actual<input type="password" name="actual" autocomplete="current-password" required /></label>
        <label>Contraseña nueva (mínimo 8 caracteres)<input type="password" name="nueva" minlength="8" maxlength="200" autocomplete="new-password" required /></label>
        <label>Repite la contraseña nueva<input type="password" name="repetida" minlength="8" maxlength="200" autocomplete="new-password" required /></label>
        ${htmlVerClave()}
        <p class="ayuda-corta">Si tienes la sesión abierta en otro equipo, allá se cierra.</p>
        <button class="btn-primario">Cambiar contraseña</button>
        <p data-mensaje class="feedback-msg" aria-live="polite"></p>
      </form></details>`;
  const formulario = porId("form-clave");
  activarVerClave(formulario);
  alEnviar(formulario, async ({ actual, nueva }) => {
    exigirClavesIguales(formulario);
    const { mensaje } = await enviarAPI("POST", "/auth/clave", { actual, nueva });
    formulario.reset();
    return mensaje;
  });
}

// --- Correo por confirmar, privacidad y borrar la cuenta ---

function pintarCorreo(usuario) {
  const panel = porId("panel-correo");
  panel.hidden = !usuario.correo_por_confirmar;
  if (panel.hidden) return;
  panel.innerHTML = html`
    <h2>Confirma tu correo</h2>
    <p>Te enviamos un enlace a ${usuario.email}. Mientras no lo abras no podrás compartir datos con otras personas.</p>
    <form id="form-correo" class="stack"><button class="btn-secundario">Enviarme otro enlace</button>
      <p data-mensaje class="feedback-msg" aria-live="polite"></p></form>`;
  alEnviar(porId("form-correo"), async () => (await enviarAPI("POST", "/auth/correo/enlace")).mensaje);
}

function pintarBorrarCuenta() {
  porId("panel-borrar").innerHTML = html`
    <h2>Privacidad</h2>
    <p><a href="${enlacePrivacidad()}">Leer el aviso de privacidad</a></p>
    <details><summary>Borrar mi cuenta</summary>
      <form id="form-borrar" class="stack" novalidate>
        <p>Se borran tu cuenta, tus datos, tus planes, tus tests y tus rutinas. No se pueden recuperar.
          Los planes que hayas creado para otras personas se quedan con ellas.</p>
        <label>Tu contraseña<input type="password" name="password" autocomplete="current-password" required /></label>
        <label class="opcion"><input type="checkbox" name="confirmar" required /> <span>Entiendo que no se puede deshacer</span></label>
        <button class="btn-secundario">Borrar mi cuenta para siempre</button>
        <p data-mensaje class="feedback-msg" aria-live="polite"></p>
      </form></details>`;
  alEnviar(porId("form-borrar"), async ({ password }) => {
    if (!confirm("¿Borrar tu cuenta y todos tus datos para siempre?")) return "No se borró nada.";
    await enviarAPI("POST", "/auth/borrar-cuenta", { password, confirmar: true });
    cerrarSesionUsuario();
    window.location.replace("./index.html");
  });
}

async function pintarTodo(usuario, aviso = "") {
  pintarEstado(usuario);
  await pintarPerfil(usuario, aviso);
  await pintarClub(usuario);
  await pintarFicha();
}

function entrarComo(usuario) {
  guardarSesionUsuario(usuario);
  window.location.replace(paginaInicial(usuario));
}

// --- Club: solo si los clubes están activos ---

const formularioCodigo = (texto) => html`
  <form id="form-codigo" class="stack">
    <label>${texto}<input name="codigo" maxlength="20" autocapitalize="characters" autocomplete="off" required /></label>
    <button class="btn-secundario">Continuar</button>
    <p data-mensaje class="feedback-msg" aria-live="polite"></p>
  </form>
  <div id="confirmar-club"></div>`;

const htmlCrearClub = (solicitud, reenviar) => html`
        ${solicitud?.estado === "rechazada" && html`<p class="aviso">Tu club no fue aprobado. Motivo: ${solicitud.motivo}</p>`}
        <form id="form-crear-club" class="stack">
          <h3>${reenviar ? "Enviar mi club a revisión" : "Crear mi club"}</h3>
          <p class="ayuda-corta">El administrador revisa tus datos y tu certificado antes de activarlo.</p>
          <div class="grid-form">
            <label>Nombre del club<input name="nombre" maxlength="120" value="${solicitud?.nombre}" required /></label>
            <label>Ciudad<input name="ciudad" maxlength="80" value="${solicitud?.ciudad}" /></label>
          </div>
          <button class="btn-primario">Enviar solicitud</button>
          <p data-mensaje class="feedback-msg" aria-live="polite"></p>
        </form>`;

function htmlSinClub(usuario, solicitud) {
  if (usuario.rol === "practicante") {
    return html`<p>No estás en un club: solo tú ves tus datos.</p>${formularioCodigo("Código del club (pídelo a tu entrenador)")}`;
  }
  if (solicitud?.estado === "pendiente") {
    return html`<p class="aviso">Tu solicitud para crear ${solicitud.nombre} está en revisión. Te avisaremos aquí cuando se decida.</p>
      <button type="button" class="btn-secundario" id="btn-cancelar-club">Cancelar solicitud</button>`;
  }
  const { estado, mensaje } = usuario.habilitacion;
  if (usuario.puede_crear_club) return html`${htmlCrearClub(solicitud)}<h3>O entrar a uno que ya existe</h3>${formularioCodigo("Código del club (el responsable debe aprobarte)")}`;
  return html`<p class="aviso">${mensaje}</p>${estado === "pendiente" && formularioCodigo("Código del club que te va a autorizar")}`;
}

const htmlGrado = (p) => html`
  ${htmlEdadYGrado(p)}
  ${htmlSeminariosDeclarados(p.seminarios, p.puede_ver_fotos)}
  ${p.cambio_tras_aprobacion && html`<br /><small><strong>Cambió sus datos después de aprobado: revísalos.</strong></small>`}
  ${p.autorizacion && html`<br /><small>Aprobado por ${p.autorizacion.por ?? "una cuenta borrada"} · ${fechaHora(p.autorizacion.fecha)}</small>`}
  ${p.es_miembro && !p.habilitado && html`<br /><small>Sin funciones de entrenador por ahora</small>`}
  ${p.cambios_grado.length > 0 &&
  html`<details><summary>Cambios de grado</summary><ul class="lista-simple">${p.cambios_grado.map(
    (c) => html`<li>${c.anterior ?? "Sin registrar"} → ${c.nuevo} · ${fechaHora(c.fecha)}</li>`
  )}</ul></details>`}
  ${p.cambios_seminarios.length > 0 &&
  html`<details><summary>Cambios de seminarios</summary><ul class="lista-simple">${p.cambios_seminarios.map(
    (c) => html`<li>${fechaHora(c.fecha)}<br />Antes: ${c.anteriores.map(textoSeminario).join("; ") || "ninguno"}
      <br />Ahora: ${c.nuevos.map(textoSeminario).join("; ") || "ninguno"}</li>`
  )}</ul></details>`}`;

const htmlPersonas = (personas, botones) => html`
  <ul class="lista-simple">${personas.map(
    (p) => html`<li class="ejercicio-top">
      <span>${p.nombre} · ${p.rol === "entrenador" ? "Entrenador" : "Deportista"}${p.rol === "entrenador" && htmlGrado(p)}</span>
      <span>${botones(p)}</span></li>`
  )}</ul>`;

// Club del responsable cuando él no cumple los requisitos o el club aún no se aprueba.
const htmlClubSinFunciones = (usuario, club, solicitud) => html`
  ${usuario.habilitacion.mensaje && html`<p class="aviso">${usuario.habilitacion.mensaje}</p>`}
  ${!club.aprobado &&
  (solicitud?.estado === "rechazada"
    ? htmlCrearClub(solicitud, true)
    : html`<p class="aviso">Tu club está pendiente de revisión por el administrador. Se conserva toda su información.</p>`)}`;

// Para el responsable y para los entrenadores cinturón negro del club.
const htmlSolicitudes = ({ solicitudes, autorizados }) => html`
  <h3>Entrenadores por aprobar (${solicitudes.length})</h3>
  ${htmlPersonas(
    solicitudes,
    (p) => html`${p.puede_aprobarse && html`<button type="button" class="btn-mini" data-aprobar="${p.id}" data-grado="${p.grado}">Aprobar</button>`}
      ${!p.es_miembro && html`<button type="button" class="btn-mini" data-rechazar="${p.id}">Rechazar</button>`}`
  )}
  ${autorizados.length > 0 &&
  html`<h3>Entrenadores autorizados</h3>${htmlPersonas(
    autorizados,
    (p) => p.puede_resolver && html`<button type="button" class="btn-mini" data-desautorizar="${p.id}">Retirar autorización</button>`
  )}`}`;

const htmlResponsable = ({ club, miembros }) => html`
  <p>Código del club: <strong class="codigo">${club.codigo}</strong>
    <button type="button" class="btn-mini" id="btn-renovar">Renovar código</button></p>
  <p class="ayuda-corta">Compártelo con tus deportistas. Al renovarlo, el anterior deja de servir.</p>
  <h3>Miembros (${miembros.length})</h3>
  ${htmlPersonas(miembros, (p) => html`<button type="button" class="btn-mini" data-retirar="${p.id}">Retirar</button>`)}`;

async function pintarClub(usuario, aviso = "") {
  if (!usuario.clubes_activos) return;
  const datos = await peticionAPI("/club");
  const { club } = datos;
  const panel = porId("panel-club");
  panel.innerHTML = html`
    <h2>Mi club</h2>
    <p class="feedback-msg" aria-live="polite">${aviso}</p>
    ${!club && htmlSinClub(usuario, datos.solicitud)}
    ${club &&
    html`<p><strong>${club.nombre}</strong> ${club.ciudad && `· ${club.ciudad}`}</p>
      ${club.estado === "pendiente" && html`<p class="aviso">${usuario.habilitacion?.mensaje ?? "Tu solicitud espera la aprobación del responsable del club."}</p>`}
      ${usuario.autorizado_en && html`<p class="ayuda-corta">Te aprobó ${usuario.autorizado_por ?? "una cuenta borrada"} el ${fechaHora(usuario.autorizado_en)}. Vale solo para este club.</p>`}
      ${usuario.rol === "practicante" &&
      html`<p class="ayuda-corta">${
        usuario.comparte_historial
          ? "Los entrenadores ven también tu historial anterior."
          : `Los entrenadores ven tus sesiones y rutinas desde el ${fechaCorta(usuario.club_desde)}.`
      }</p>`}
      ${datos.solicitudes && htmlSolicitudes(datos)}
      ${club.administra && htmlResponsable(datos)}
      ${club.es_responsable
        ? !club.administra && htmlClubSinFunciones(usuario, club, datos.solicitud)
        : html`${club.estado === "pendiente" && formularioCodigo("Cambiar el código del club")}
          <button type="button" class="btn-secundario" id="btn-salir-club">${club.estado === "pendiente" ? "Cancelar solicitud" : "Salir del club"}</button>`}`}`;

  const recargar = async (mensaje) => {
    await pintarClub(await refrescarUsuario(), mensaje);
    await pintarAvisosDelPrograma();
  };
  const recargarTodo = async (mensaje) => {
    const actual = await refrescarUsuario();
    pintarEstado(actual);
    await pintarPerfil(actual);
    await pintarClub(actual, mensaje);
    await pintarFicha();
  };

  alEnviar(porId("form-crear-club"), async (valores) => {
    await recargarTodo((await enviarAPI("POST", "/club", valores)).mensaje);
  });
  alPulsar(panel, "#btn-cancelar-club", async () => {
    await recargar((await enviarAPI("DELETE", "/club/solicitud")).mensaje);
  });
  activarVerCertificados(panel);
  alEnviar(porId("form-codigo"), async ({ codigo }) => {
    const respuesta = await enviarAPI("POST", "/club/unirse", { codigo });
    if (respuesta.estado !== "por_confirmar") return recargarTodo(respuesta.mensaje);
    porId("confirmar-club").innerHTML = html`
      <form id="form-confirmar" class="fatiga-form">
        <h3>Vas a entrar a ${respuesta.club}</h3>
        <p>Los entrenadores aprobados del club podrán ver:</p>
        <ul class="lista-vinetas">${respuesta.visible.map((v) => html`<li>${v}</li>`)}</ul>
        <label class="opcion"><input type="checkbox" name="compartir" /> Compartir también mi historial anterior</label>
        <button class="btn-primario">Confirmar y entrar</button>
        <p data-mensaje class="feedback-msg" aria-live="polite"></p>
      </form>`;
    alEnviar(porId("form-confirmar"), async ({ compartir }) => {
      const final = await enviarAPI("POST", "/club/unirse", {
        codigo,
        confirmar: true,
        compartir_historial: compartir === "on",
      });
      await recargarTodo(final.mensaje);
    });
    return respuesta.mensaje;
  });

  alPulsar(panel, "#btn-salir-club", async () => {
    if (!confirm("¿Seguro? El club deja de ver tus datos. Tú conservas todo lo tuyo.")) return;
    await recargarTodo((await enviarAPI("POST", "/club/salir")).mensaje);
  });
  alPulsar(panel, "#btn-renovar", async () => {
    if (!confirm("El código actual dejará de servir. ¿Renovarlo?")) return;
    await recargar((await enviarAPI("POST", "/club/codigo")).mensaje);
  });
  alPulsar(panel, "[data-aprobar]", async (b) => {
    if (!confirm("El grado y los seminarios los declaró esta persona. ¿Ya los verificaste y quieres aprobarla?")) return;
    await recargar((await enviarAPI("POST", `/club/solicitudes/${b.dataset.aprobar}/aprobar`, { grado: b.dataset.grado })).mensaje);
  });
  alPulsar(panel, "[data-desautorizar]", async (b) => {
    if (!confirm("¿Retirar la autorización? Dejará de ver deportistas hasta que lo autoricen de nuevo.")) return;
    await recargar((await enviarAPI("DELETE", `/club/autorizaciones/${b.dataset.desautorizar}`)).mensaje);
  });
  alPulsar(panel, "[data-rechazar]", async (b) =>
    recargar((await enviarAPI("DELETE", `/club/solicitudes/${b.dataset.rechazar}`)).mensaje)
  );
  alPulsar(panel, "[data-retirar]", async (b) => {
    if (!confirm("¿Retirar a esta persona del club? Dejarás de ver sus datos.")) return;
    await recargar((await enviarAPI("DELETE", `/club/miembros/${b.dataset.retirar}`)).mensaje);
  });
}

// --- Página pública del club (solo el responsable) ---

let urlLogoPropio = "";

async function cargarLogoPropio(tieneLogo) {
  if (urlLogoPropio) URL.revokeObjectURL(urlLogoPropio);
  urlLogoPropio = "";
  if (!tieneLogo) return;
  const respuesta = await fetch(`${API_BASE_URL}/club/logo`, { headers: cabeceraAcceso() });
  if (respuesta.ok) urlLogoPropio = URL.createObjectURL(await respuesta.blob());
}

async function pintarFicha(aviso = "") {
  if (!obtenerUsuarioActivo().clubes_activos) return;
  const { ficha } = await peticionAPI("/club");
  const panel = porId("panel-ficha");
  panel.hidden = !ficha;
  if (!ficha) return;
  await cargarLogoPropio(ficha.tiene_logo);

  panel.innerHTML = html`
    <h2>Página pública del club</h2>
    <p class="aviso">${ficha.publicado
      ? "Publicada: cualquier persona puede verla, aunque no tenga cuenta."
      : "Sin publicar: solo tú la ves. Si la publicas, la verá cualquier persona, aunque no tenga cuenta."}</p>
    <form id="form-ficha" class="stack">
      <div class="grid-form">
        <label>Nombre<input name="nombre" maxlength="120" value="${ficha.nombre}" required /></label>
        <label>Ciudad<input name="ciudad" maxlength="80" value="${ficha.ciudad}" /></label>
        <label>Dirección<input name="direccion" maxlength="200" value="${ficha.direccion}" /></label>
        <label>Modalidades<input name="modalidades" maxlength="200" value="${ficha.modalidades}" /></label>
        <label>Teléfono o WhatsApp<input name="telefono" maxlength="30" placeholder="+57 300 123 4567" value="${ficha.telefono}" /></label>
        <label>Correo de contacto<input type="email" name="correo_contacto" maxlength="150" value="${ficha.correo_contacto}" /></label>
        <label>Red social (https://...)<input type="url" name="enlace" maxlength="255" value="${ficha.enlace}" /></label>
      </div>
      <label>Horarios<textarea name="horarios" maxlength="500" rows="2">${ficha.horarios}</textarea></label>
      <label>Descripción<textarea name="descripcion" maxlength="1500" rows="4">${ficha.descripcion}</textarea></label>
      <label>Logo (PNG, JPG o WebP, máximo 300 KB)<input type="file" id="archivo-logo" accept="image/png,image/jpeg,image/webp" /></label>
      ${ficha.tiene_logo && html`<button type="button" class="btn-mini" id="btn-quitar-logo">Quitar logo</button>`}
      <div class="acciones">
        <button class="btn-primario" name="accion" value="guardar">Guardar</button>
        <button class="btn-secundario" name="accion" value="${ficha.publicado ? "ocultar" : "publicar"}">
          ${ficha.publicado ? "Guardar y ocultar" : "Guardar y publicar"}
        </button>
      </div>
      <p data-mensaje class="feedback-msg" aria-live="polite">${aviso}</p>
    </form>
    <h3>Vista previa</h3>
    <div id="vista-previa"></div>`;

  const formulario = porId("form-ficha");
  const previsualizar = () => {
    const datos = Object.fromEntries(new FormData(formulario));
    porId("vista-previa").innerHTML = htmlFichaClub(datos, urlLogoPropio);
  };
  formulario.addEventListener("input", previsualizar);
  previsualizar();

  let publicado = ficha.publicado;
  formulario.addEventListener(
    "submit",
    (evento) => {
      const accion = evento.submitter?.value;
      publicado = accion === "publicar" || (accion !== "ocultar" && ficha.publicado);
      if (accion === "publicar" && !confirm("La página será visible para cualquier persona en internet. ¿Publicarla?")) {
        evento.preventDefault();
        evento.stopImmediatePropagation();
      }
    },
    true
  );
  alEnviar(formulario, async (datos) => {
    const { mensaje } = await enviarAPI("PUT", "/club/ficha", { ...datos, publicado });
    await pintarFicha(mensaje);
  });
  porId("archivo-logo").addEventListener("change", async (evento) => {
    const [archivo] = evento.target.files;
    if (!archivo) return;
    const mensaje = formulario.querySelector("[data-mensaje]");
    if (archivo.size > 300 * 1024) return mostrarMensaje(mensaje, "El logo pesa más de 300 KB.", true);
    try {
      await peticionAPI("/club/logo", { method: "PUT", headers: { "Content-Type": archivo.type || "image/*" }, body: archivo });
      await cargarLogoPropio(true);
      previsualizar();
      mostrarMensaje(mensaje, "Logo guardado.");
    } catch (error) {
      mostrarMensaje(mensaje, error.message, true);
    }
  });
  alPulsar(panel, "#btn-quitar-logo", async () => {
    await enviarAPI("DELETE", "/club/logo");
    await pintarFicha("Logo quitado.");
  });
}

iniciarPagina(async (usuario) => {
  porId("app").innerHTML = html`
    <section class="panel stack" id="panel-perfil"></section>
    <section class="panel stack" id="panel-clave"></section>
    <section class="panel stack" id="panel-estado" hidden></section>
    <section class="panel stack" id="panel-correo" hidden></section>
    <section class="panel stack">
      <h2>Cómo se ve la página</h2>
      <label class="opcion"><input type="checkbox" id="letra-grande" ${localStorage.getItem(LETRA_KEY) === "grande" && html`checked`} /> Letra más grande</label>
      <p class="ayuda-corta">Se guarda solo en este equipo.</p>
    </section>
    <section class="panel stack" id="panel-club" ${!usuario.clubes_activos && html`hidden`}></section>
    <section class="panel stack" id="panel-ficha" hidden></section>
    <section class="panel stack" id="panel-borrar"></section>`;
  porId("letra-grande").addEventListener("change", ({ target }) => {
    localStorage.setItem(LETRA_KEY, target.checked ? "grande" : "normal");
    aplicarLetra();
  });
  pintarClave(usuario);
  pintarCorreo(usuario);
  pintarBorrarCuenta();
  await pintarTodo(usuario);
  if (usuario.grado_por_corregir) abrirDatos("grado");
  mostrarAvisoPendiente();
  if (new URLSearchParams(window.location.search).get("completar")) porId("panel-estado").scrollIntoView({ block: "start" });
});
