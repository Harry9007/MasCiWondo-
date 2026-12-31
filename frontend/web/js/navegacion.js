// Encabezado, menú y control de acceso de las páginas internas.
// Si una página es solo para un rol, lo declara en <body>: data-rol="practicante" o "entrenador".
const ES_MOVIL = document.body.classList.contains("movil");
const RUTA_WEB = ES_MOVIL ? "../web/" : "./";

// Página, texto, texto corto para el celular e icono. `tambien`: otras páginas de esa sección. `extra`: en el celular va dentro de Perfil.
const CREAR_PLAN = "planes.html?nuevo=1";
const MENUS = {
  practicante: [
    { ruta: "sesiones.html", texto: "Inicio", icono: "inicio", tambien: ["empezar.html"] },
    { ruta: "planes.html", texto: "Mis planes", corto: "Planes", icono: "plan", tambien: ["plan.html", "sesion-detalle.html", CREAR_PLAN] },
    { ruta: "rutinas.html", texto: "Registrar rutina", corto: "Rutina", icono: "registrar" },
    { ruta: "test.html", texto: "Mi test", corto: "Test", icono: "reloj" },
    { ruta: "compartir.html", texto: "Compartir", icono: "compartir", extra: true },
    { ruta: "perfil.html", texto: "Perfil", icono: "persona" },
  ],
  entrenador: [
    { ruta: "entrenador.html", texto: "Mis deportistas", corto: "Deportistas", icono: "grupo" },
    { ruta: "informe-rutinas.html", texto: "Por revisar", corto: "Revisar", icono: "revisar" },
    { ruta: "planes.html", texto: "Planes", icono: "plan", tambien: ["plan.html", "macrociclo.html", "sesion-detalle.html"] },
    { ruta: CREAR_PLAN, texto: "Crear plan", corto: "Crear", icono: "registrar" },
    { ruta: "sesiones.html", texto: "Mi entrenamiento", icono: "cinturon", extra: true, tambien: ["empezar.html", "test.html", "rutinas.html"] },
    { ruta: "perfil.html", texto: "Perfil", icono: "persona" },
  ],
};
const MENU_ADMIN = { ruta: "solicitudes.html", texto: "Entrenadores por revisar", icono: "escudo", extra: true };

const nombrePerfil = (usuario) => (usuario.clubes_activos ? "Perfil y club" : "Perfil");

// Entrenador que ya puede usar sus funciones.
const esHabilitado = (usuario) => usuario.habilitacion?.estado === "habilitado";

const paginaInicial = (usuario) => {
  if (usuario.grado_por_corregir) return "./perfil.html";
  if (usuario.rol === "entrenador") return esHabilitado(usuario) ? "./entrenador.html" : "./perfil.html";
  return usuario.pasos?.datos && usuario.pasos.plan ? "./sesiones.html" : "./empezar.html";
};

const obtenerUsuarioActivo = () => obtenerSesionUsuario();

// Manda al inicio si no hay sesión, y a su propia sección si la página es del otro rol.
function exigirSesionActiva() {
  const usuario = obtenerSesionUsuario();
  if (!usuario) {
    window.location.replace("./index.html");
    return null;
  }
  const rol = document.body.dataset.rol;
  if (rol && rol !== usuario.rol) {
    window.location.replace(paginaInicial(usuario));
    return null;
  }
  return usuario;
}

function pintarAvisos(usuario) {
  const avisos = [];
  const estado = usuario.disponibilidad?.estado;
  if (estado === "bloqueado") {
    avisos.push(
      html`<strong>${usuario.disponibilidad.entrenador_nombre ?? "Tu entrenador"} bloqueó la generación de entrenamientos.</strong> Motivo: ${usuario.disponibilidad.motivo}`
    );
  } else if (estado === "con_restriccion") {
    avisos.push(
      html`<strong>Entrenas con restricción</strong>, puesta por ${usuario.disponibilidad.entrenador_nombre ?? "tu entrenador"}: ${usuario.disponibilidad.motivo}. Los planes nuevos van sin alto impacto y con carga mínima.`
    );
  }
  if (usuario.grado_por_corregir) {
    avisos.push(html`${usuario.grado_por_corregir} <a href="./perfil.html">Ir a ${nombrePerfil(usuario)}</a>`);
  }
  if (usuario.rol === "entrenador") {
    // En el perfil y en Mis deportistas ya se explica qué falta.
    if (usuario.habilitacion?.mensaje && !/\/(perfil|entrenador)\.html$/.test(window.location.pathname)) avisos.push(html`${usuario.habilitacion.mensaje} <a href="./perfil.html">Ir a ${nombrePerfil(usuario)}</a>.
      Mientras tanto puedes <a href="./${CREAR_PLAN}">crear planes para ti y modelos</a>.`);
  } else if (usuario.pasos && !usuario.pasos.datos && !window.location.pathname.endsWith("/empezar.html")) {
    avisos.push(html`Te faltan datos para crear tus planes. <a href="./empezar.html">Completarlos</a>`);
  }
  porId("avisos-usuario").innerHTML = avisos.map((a) => html`<p class="aviso">${a}</p>`).join("");
}

const htmlContador = (n) => n > 0 && html`<span class="contador" aria-label="${n} pendientes">${n}</span>`;

function entradaMenu({ ruta, texto, corto, icono: dibujo, extra, tambien = [] }, actual, pendientes = 0) {
  const aqui = ruta === actual ? html`aria-current="page"` : tambien.includes(actual) && html`aria-current="true"`;
  return html`<li class="${extra && "extra"}"><a href="./${ruta}" ${aqui}>${icono(dibujo)}
    ${corto ? html`<span class="largo">${texto}</span><span class="corto">${corto}</span>` : html`<span>${texto}</span>`}${htmlContador(pendientes)}</a></li>`;
}

// `pendientes`: { "perfil.html": 2 }. `esAdmin` agrega la revisión de entrenadores.
function pintarMenu(usuario, { esAdmin = false, pendientes = {} } = {}) {
  const archivo = window.location.pathname.split("/").pop();
  const creando = archivo === "planes.html" && new URLSearchParams(window.location.search).get("nuevo");
  const pagina = creando ? CREAR_PLAN : archivo;
  const entradas = [...MENUS[usuario.rol]];
  if (esAdmin || pagina === MENU_ADMIN.ruta) entradas.splice(-1, 0, MENU_ADMIN);
  const extras = entradas.filter((e) => e.extra);
  // En el celular los extras van dentro de Perfil: ahí se suma lo que tienen pendiente.
  const deExtras = ES_ANGOSTA.matches ? extras.reduce((n, e) => n + (pendientes[e.ruta] ?? 0), 0) : 0;
  porId("menu").innerHTML = entradas
    .map((e) => {
      const esPerfil = e.ruta === "perfil.html";
      const dentro = esPerfil && extras.some((x) => x.ruta === pagina || x.tambien?.includes(pagina));
      return entradaMenu({ ...e, texto: esPerfil ? nombrePerfil(usuario) : e.texto, corto: esPerfil ? "Perfil" : e.corto, tambien: dentro && ES_ANGOSTA.matches ? [pagina] : e.tambien }, pagina, (pendientes[e.ruta] ?? 0) + (esPerfil ? deExtras : 0));
    })
    .join("");
  const mas = porId("mas-opciones");
  if (mas) mas.innerHTML = extras.map((e) => html`<a href="./${e.ruta}">${icono(e.icono)} ${e.texto} ${htmlContador(pendientes[e.ruta])}</a>`).join("");
}
const ES_ANGOSTA = window.matchMedia("(max-width: 999.98px)");

// Solo para la cuenta que tiene los dos perfiles.
const NOMBRES_PERFIL = { practicante: "Deportista", entrenador: "Entrenador" };
const htmlCambioPerfil = (usuario) => html`<div class="cambio-perfil" role="group" aria-label="Perfil que estás usando">${Object.entries(NOMBRES_PERFIL).map(
  ([perfil, nombre]) => html`<button type="button" data-perfil="${perfil}" aria-pressed="${perfil === usuario.rol ? "true" : "false"}">${icono(perfil === "entrenador" ? "grupo" : "cinturon")} ${nombre}</button>`
)}</div>`;

async function cambiarPerfil(perfil) {
  const { usuario } = await enviarAPI("POST", "/auth/cambiar-perfil", { perfil });
  guardarSesionUsuario(usuario);
  window.location.assign(paginaInicial(usuario));
}

function pintarEncabezado(usuario) {
  document.body.classList.add("con-menu");
  const principal = document.querySelector("main");
  principal.id ||= "contenido";
  const encabezado = document.createElement("header");
  encabezado.className = "topbar";
  encabezado.innerHTML = html`
    <a class="marca" href="${paginaInicial(usuario)}">${icono("cinturon")} MasCiWondo</a>
    <nav aria-label="Secciones"><ul class="menu" id="menu"></ul></nav>
    <div class="quien">
      <span class="quien-nombre">${usuario.nombre}</span>
      <span id="mi-cinturon">${franjaCinturon(usuario)}</span>
      ${!usuario.es_entrenador && html`<span class="quien-rol subtitulo">${NOMBRES_PERFIL[usuario.rol]}</span>`}
    </div>
    ${usuario.es_entrenador && htmlCambioPerfil(usuario)}
    <button type="button" id="btn-cerrar-sesion" class="btn-menu">${icono("salir")} Salir</button>`;
  document.body.prepend(encabezado);
  document.body.insertAdjacentHTML("afterbegin", html`<a class="saltar" href="#${principal.id}">Saltar al contenido</a>`);
  const avisos = document.createElement("div");
  avisos.id = "avisos-usuario";
  const personales = document.createElement("div");
  personales.id = "avisos-personales";
  encabezado.after(personales, avisos);
  if (window.location.pathname.endsWith("/perfil.html")) {
    avisos.insertAdjacentHTML("afterend", html`<nav class="mas-opciones solo-celular" id="mas-opciones" aria-label="Más secciones"></nav>`);
  }
  pintarMenu(usuario);
  pintarAvisos(usuario);

  alPulsar(encabezado, "[data-perfil]", async ({ dataset }) => {
    if (dataset.perfil !== usuario.rol) await cambiarPerfil(dataset.perfil);
  });
  porId("btn-cerrar-sesion").addEventListener("click", async () => {
    try {
      await enviarAPI("POST", "/auth/logout");
    } catch {
      // Aunque el servidor no responda, en este equipo la sesión se cierra igual.
    }
    cerrarSesionUsuario();
    window.location.replace("./index.html");
  });
}

// Contadores del menú y decisiones sin leer. Si falla, la página sigue funcionando.
async function pintarAvisosDelPrograma() {
  try {
    const {
      personales,
      entrenadores_por_aprobar = 0,
      clubes_por_revisar = 0,
      entrenadores_por_revisar,
    } = await peticionAPI("/avisos");
    pintarMenu(obtenerUsuarioActivo(), {
      esAdmin: entrenadores_por_revisar !== undefined,
      pendientes: {
        "perfil.html": entrenadores_por_aprobar,
        "solicitudes.html": (entrenadores_por_revisar ?? 0) + clubes_por_revisar,
      },
    });
    porId("avisos-personales").innerHTML = html`${personales.length > 0 &&
    html`<div class="aviso stack">${personales.map((a) => html`<p>${a.mensaje}</p>`)}
      <button type="button" class="btn-mini" data-leidos="${personales.at(-1).id}">Entendido</button></div>`}`;
    alPulsar(porId("avisos-personales"), "[data-leidos]", async (boton) => {
      await enviarAPI("POST", "/avisos/leidos", { hasta: boton.dataset.leidos });
      await pintarAvisosDelPrograma();
    });
  } catch (error) {
    console.error("No se cargaron los avisos:", error.message);
  }
}

function actualizarUsuario(usuario) {
  guardarSesionUsuario(usuario);
  porId("mi-cinturon").innerHTML = franjaCinturon(usuario);
  pintarAvisos(usuario);
  return usuario;
}

// Vuelve a pedir el perfil: el club o la disponibilidad pueden haber cambiado.
const refrescarUsuario = async () => actualizarUsuario((await peticionAPI("/auth/perfil")).usuario);

// Llena los <select data-lista-deportistas>. Con data-solo-ajustar, solo quienes dieron ese permiso.
async function llenarListasDeportistas() {
  const listas = document.querySelectorAll("select[data-lista-deportistas]");
  if (listas.length === 0) return;
  const { deportistas } = await peticionAPI("/deportistas");
  const elegido = new URLSearchParams(window.location.search).get("deportista");
  listas.forEach((lista) => {
    lista.innerHTML = opcionesHtml({}, "", lista.dataset.listaDeportistas) +
      deportistas
        .filter((d) => d.puede_ajustar || lista.dataset.soloAjustar === undefined)
        .map((d) => html`<option value="${d.id}" ${String(d.id) === elegido && html`selected`}>${d.nombre}</option>`).join("");
  });
}

// Mensaje que una página deja para mostrar una sola vez en el perfil.
const avisarEnPerfil = (texto) => sessionStorage.setItem("masciwondo_aviso", texto);

function mostrarAvisoPendiente() {
  const texto = sessionStorage.getItem("masciwondo_aviso");
  sessionStorage.removeItem("masciwondo_aviso");
  if (texto) porId("avisos-usuario").insertAdjacentHTML("afterbegin", html`<p class="aviso error" role="alert">${texto}</p>`);
}

// Sin aceptar el aviso, o sin el permiso del adulto si es menor, el servidor no responde nada más.
function pedirPrivacidad(app, { aviso, acudiente }) {
  const caja = app ?? document.querySelector("main");
  caja.innerHTML = html`<section class="panel stack angosto">
    <h1>Antes de seguir</h1>
    <form id="form-privacidad" class="stack" novalidate>
      ${aviso && html`<p>Ahora tenemos un aviso de privacidad. Explica qué datos guardamos, quién los ve y cómo borrarlos.</p>${htmlAceptaPrivacidad()}`}
      ${acudiente && htmlAcudiente()}
      <button class="btn-primario">Aceptar y seguir</button>
      <p data-mensaje class="feedback-msg" aria-live="polite"></p>
      <p class="ayuda-corta">¿Prefieres no seguir? Puedes borrar tu cuenta aquí mismo.</p>
    </form>
    <details><summary>Borrar mi cuenta</summary>
      <form id="form-borrar-ya" class="stack" novalidate>
        <p>Se borran tu cuenta y todos tus datos. No se pueden recuperar.</p>
        <label>Tu contraseña<input type="password" name="password" autocomplete="current-password" required /></label>
        <button class="btn-secundario">Borrar mi cuenta para siempre</button>
        <p data-mensaje class="feedback-msg" aria-live="polite"></p>
      </form></details></section>`;
  alEnviar(porId("form-privacidad"), async (datos) => {
    await enviarAPI("POST", "/auth/privacidad", { ...conPermiso(datos), acepta_privacidad: true });
    window.location.reload();
  });
  alEnviar(porId("form-borrar-ya"), async ({ password }) => {
    if (!confirm("¿Borrar tu cuenta y todos tus datos para siempre?")) return "No se borró nada.";
    await enviarAPI("POST", "/auth/borrar-cuenta", { password, confirmar: true });
    cerrarSesionUsuario();
    window.location.replace("./index.html");
  });
}

// Cada página arranca con: iniciarPagina(async (usuario) => { ... })
async function iniciarPagina(arrancar) {
  const guardado = exigirSesionActiva();
  if (!guardado) return;
  pintarEncabezado(guardado);
  const app = porId("app");
  if (app) app.innerHTML = html`<p role="status">Cargando…</p>`;
  try {
    const usuario = await refrescarUsuario();
    // Cambió de perfil en otra pestaña: se vuelve a pintar con el menú que toca.
    if (usuario.rol !== guardado.rol) return window.location.reload();
    if (usuario.privacidad_pendiente) return pedirPrivacidad(app, usuario.privacidad_pendiente);
    pintarAvisosDelPrograma();
    if (usuario.rol === "entrenador") await llenarListasDeportistas();
    await arrancar(usuario);
  } catch (error) {
    const aviso = html`<div class="aviso error stack" role="alert"><p>${error.message}</p>
      <button type="button" class="btn-secundario" onclick="window.location.reload()">Intentar de nuevo</button></div>`;
    if (app?.querySelector("[role=status]")) app.innerHTML = aviso;
    else porId("avisos-usuario").insertAdjacentHTML("beforeend", aviso);
  }
}
