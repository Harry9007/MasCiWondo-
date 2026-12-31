// Inicio de sesión y registro, para la web y el móvil.

function pintarAcceso() {
  porId("acceso").innerHTML = html`
    <div class="auth-tabs">
      <button type="button" class="auth-tab activa" aria-pressed="true" data-panel="form-login">Iniciar sesión</button>
      <button type="button" class="auth-tab" aria-pressed="false" data-panel="form-registro">Crear cuenta</button>
    </div>

    <form id="form-login" class="card-acceso activo">
      <label>Correo electrónico<input type="email" name="email" autocomplete="email" required /></label>
      <label>Contraseña<input type="password" name="password" autocomplete="current-password" required /></label>
      <button type="submit" class="btn-acceso">Iniciar sesión</button>
      <p data-mensaje class="feedback-msg" aria-live="polite"></p>
      <button type="button" class="btn-secundario" id="btn-olvide">¿Olvidaste tu contraseña?</button>
    </form>

    <form id="form-olvide" class="card-acceso" novalidate>
      <h2>¿Olvidaste tu contraseña?</h2>
      <p>Escribe el correo de tu cuenta. Te enviamos un enlace para poner una contraseña nueva; vence en 30 minutos.</p>
      <label>Correo electrónico<input type="email" name="email" maxlength="150" autocomplete="email" required /></label>
      <button type="submit" class="btn-acceso">Enviarme el enlace</button>
      <p data-mensaje class="feedback-msg" aria-live="polite"></p>
      <p class="ayuda-corta">Si no llega, revisa la carpeta de spam. Si pides otro, el anterior deja de servir.</p>
      <button type="button" class="btn-secundario" id="btn-volver-entrar">Volver a iniciar sesión</button>
    </form>

    <form id="form-registro" class="card-acceso" novalidate>
      <label>Soy
        <select name="rol">${opcionesHtml({ practicante: "Deportista", entrenador: "Entrenador" })}</select>
      </label>
      <div class="aviso" id="requisitos" data-solo-entrenador hidden>${requisitosEntrenador(false)}</div>
      <label>Nombre completo<input name="nombre" maxlength="120" autocomplete="name" required /></label>
      <label>Correo electrónico<input type="email" name="email" maxlength="150" autocomplete="email" required /></label>
      <label>Contraseña (mínimo 8 caracteres)
        <input type="password" name="password" minlength="8" maxlength="200" autocomplete="new-password" required />
      </label>
      <fieldset class="stack" data-solo-entrenador hidden>
        <label>Fecha de nacimiento<input type="date" name="fecha_nacimiento" max="${hoyLocal()}" required /></label>
        <label>Grado (cinturón)<select name="grado" required></select></label>
        <div id="aviso-grado" class="aviso stack" aria-live="polite" hidden></div>
        <label>Modalidad<select name="modalidad">${opcionesHtml(MODALIDADES)}</select></label>
        <label>Nivel<select name="nivel">${opcionesHtml(NIVELES, "intermedio")}</select></label>
      </fieldset>
      <fieldset id="seminarios" class="stack" data-solo-entrenador hidden></fieldset>
      <fieldset class="stack" id="campo-club" disabled hidden>
        <label>Código del club (opcional)
          <input name="codigo_club" maxlength="20" autocapitalize="characters" autocomplete="off" />
        </label>
        <p class="ayuda-corta">Con el código entras a un club, o pides entrar si eres entrenador. También puedes hacerlo después.</p>
      </fieldset>
      <p class="ayuda-corta" data-solo-deportista>
        Tus datos los ves solo tú. Si quieres ayuda de un entrenador, después le compartes un código.
      </p>
      ${htmlAceptaPrivacidad()}
      <button type="submit" class="btn-acceso">Registrarme</button>
      <p data-mensaje class="feedback-msg" aria-live="polite"></p>
    </form>`;
}

// Los errores del servidor se muestran junto al campo del que hablan.
const CAMPOS_POR_ERROR = [
  [/correo/i, "email"],
  [/contraseña/i, "password"],
  [/código|club/i, "codigo_club"],
  [/nacimiento|años/i, "fecha_nacimiento"],
  [/cinturón|grado/i, "grado"],
  [/nombre/i, "nombre"],
];

function senalarError(formulario, mensaje) {
  const esDeSeminario = /seminario|certificado/i.test(mensaje);
  const nombre = !esDeSeminario && CAMPOS_POR_ERROR.find(([patron]) => patron.test(mensaje))?.[1];
  // Del seminario, lo único que las pantallas no revisan antes es que la fecha sea posterior al nacimiento.
  const campo = esDeSeminario
    ? [...formulario.querySelectorAll("[data-campo=fecha]")].find((c) => c.value <= formulario.fecha_nacimiento.value)
    : formulario[nombre];
  if (!campo) return;
  marcarError(campo, mensaje);
  campo.focus();
}

// Primero crea la cuenta y luego sube las fotos con ella. Si una foto falla, la cuenta queda
// creada y en el perfil se ve qué falta.
async function registrar(datos, seminarios) {
  const cuenta = await enviarAPI("POST", "/auth/registro", { ...datos, seminarios: seminarios?.datos });
  if (seminarios) {
    guardarSesionUsuario(cuenta.usuario, cuenta.token);
    try {
      await subirFotos(cuenta.usuario.seminarios, seminarios.fotos);
      cuenta.usuario = (await peticionAPI("/auth/perfil")).usuario;
    } catch (error) {
      avisarEnPerfil(`Tu cuenta ya está creada. Solo falta la foto del certificado: elígela otra vez y guarda. Motivo: ${error.message}`);
      return window.location.replace("./perfil.html");
    }
  }
  entrar(cuenta);
}

function entrar({ usuario, token }) {
  guardarSesionUsuario(usuario, token);
  window.location.href = paginaInicial(usuario);
}

const htmlSerDeportista = (motivo) => html`<span>${motivo} Puedes entrenar con una cuenta de deportista.</span>
  <button type="button" class="btn-secundario" id="btn-ser-deportista">Crear cuenta de deportista</button>`;

const avisosGrado = (clubesActivos) => ({
  con_autorizacion: html`Con cinturón azul necesitas permiso: escribe el código del club y te autoriza su entrenador
    principal o un entrenador cinturón negro. Mientras tanto no podrás crear un club ni ver deportistas.`,
  insuficiente: htmlSerDeportista(
    clubesActivos
      ? "Para ser entrenador necesitas cinturón azul o superior."
      : "Para ser entrenador necesitas cinturón negro, desde 1.er dan. Si tienes poom, primero convierte tu grado a dan."
  ),
  sin_edad: htmlSerDeportista("Todavía no tienes la edad mínima para ser entrenador."),
});

// Avisa antes de enviar; el servidor aplica la misma regla.
function avisarGrado(formulario, { grados, edad_entrenador, clubes_activos }) {
  const nacimiento = formulario.fecha_nacimiento.value;
  const nivel =
    nacimiento && edad_entrenador && !yaCumplio(nacimiento, edad_entrenador)
      ? "sin_edad"
      : grados.find((g) => g.codigo === formulario.grado.value)?.entrenador;
  const aviso = formulario.rol.value === "entrenador" && avisosGrado(clubes_activos)[nivel];
  porId("aviso-grado").hidden = !aviso;
  porId("aviso-grado").innerHTML = aviso || "";
  formulario.querySelector("[type=submit]").disabled = Boolean(aviso) && nivel !== "con_autorizacion";
  porId("btn-ser-deportista")?.addEventListener("click", () => {
    formulario.rol.value = "practicante";
    formulario.rol.dispatchEvent(new Event("change"));
  });
}

function ajustarPorRol(formulario) {
  const esDeportista = formulario.rol.value === "practicante";
  formulario.querySelectorAll("[data-solo-deportista]").forEach((e) => (e.hidden = !esDeportista));
  formulario.querySelectorAll("[data-solo-entrenador]").forEach((e) => {
    e.hidden = esDeportista;
    if (e.matches("fieldset")) e.disabled = esDeportista;
  });
}

async function iniciarAcceso() {
  const activo = obtenerSesionUsuario();
  if (activo) return window.location.replace(paginaInicial(activo));

  pintarAcceso();
  const registro = porId("form-registro");
  document.querySelectorAll(".auth-tab").forEach((pestana) =>
    pestana.addEventListener("click", () => {
      document.querySelectorAll(".auth-tab").forEach((p) => {
        p.classList.toggle("activa", p === pestana);
        p.setAttribute("aria-pressed", p === pestana);
      });
      document
        .querySelectorAll(".card-acceso")
        .forEach((p) => p.classList.toggle("activo", p.id === pestana.dataset.panel));
    })
  );
  const leerSeminarios = montarSeminarios(porId("seminarios"));
  registro.rol.addEventListener("change", () => ajustarPorRol(registro));
  ajustarPorRol(registro);

  const olvide = porId("form-olvide");
  const mostrar = (formulario) => {
    document.querySelectorAll(".card-acceso").forEach((p) => p.classList.toggle("activo", p === formulario));
    formulario.email.focus();
  };
  porId("btn-olvide").addEventListener("click", () => {
    olvide.email.value ||= porId("form-login").email.value;
    mostrar(olvide);
  });
  porId("btn-volver-entrar").addEventListener("click", () => mostrar(porId("form-login")));
  alEnviar(olvide, async ({ email }) => (await enviarAPI("POST", "/auth/clave/olvide", { email })).mensaje);
  if (new URLSearchParams(window.location.search).has("olvide")) mostrar(olvide);

  alEnviar(porId("form-login"), async (datos) => {
    entrar(await enviarAPI("POST", "/auth/login", datos));
    return "Entrando...";
  });
  alEnviar(registro, async (datos) => {
    const seminarios = datos.rol === "entrenador" ? leerSeminarios() : null;
    try {
      await registrar({ ...datos, acepta_privacidad: datos.acepta_privacidad === "on" }, seminarios);
    } catch (error) {
      senalarError(registro, error.message);
      porId("form-login").email.value = datos.email; // por si la cuenta ya existía
      throw error;
    }
    return "Cuenta creada. Entrando...";
  });

  if (new URLSearchParams(window.location.search).has("vencida")) {
    mostrarMensaje(porId("form-login").querySelector("[data-mensaje]"), "Tu sesión venció. Entra de nuevo.");
  }
  try {
    const reglas = await llenarGrados(registro.grado, registro.fecha_nacimiento);
    if (reglas.clubes_activos) {
      porId("requisitos").innerHTML = requisitosEntrenador(true);
      porId("campo-club").hidden = porId("campo-club").disabled = false;
      document.querySelectorAll("[data-clubes]").forEach((e) => (e.hidden = false));
    }
    for (const campo of [registro.rol, registro.grado]) {
      campo.addEventListener("change", () => avisarGrado(registro, reglas));
    }
    avisarGrado(registro, reglas);
  } catch (error) {
    mostrarMensaje(registro.querySelector("[data-mensaje]"), `No se cargaron los grados: ${error.message}`, true);
  }
}

iniciarAcceso();
