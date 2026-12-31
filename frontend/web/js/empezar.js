// Recorrido de quien entrena, también si es entrenador: sus datos, el test, el plan y las sesiones. Cada respuesta se guarda
// al momento, así que se puede salir y seguir después.
const opcionesGrandes = (nombre, opciones, elegida) => html`
  <div class="opciones-grandes">${Object.entries(opciones).map(
    ([valor, texto]) => html`<label class="opcion-grande">
      <input type="radio" name="${nombre}" value="${valor}" required ${String(elegida ?? "") === valor && html`checked`} />${texto}</label>`
  )}</div>`;

const DIAS = Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((n) => [n, `${n} ${n === 1 ? "día" : "días"}`]));

const PREGUNTAS = [
  {
    campo: "fecha_nacimiento",
    titulo: "¿Cuándo naciste?",
    ayuda: "Tu edad define los límites de carga. No se la mostramos a nadie.",
    pintar: (u) => html`<label>Fecha de nacimiento<input type="date" name="fecha_nacimiento" max="${hoyLocal()}" value="${u.fecha_nacimiento}" required /></label>
      <fieldset class="aviso stack" id="permiso-acudiente" hidden disabled>${htmlAcudiente()}</fieldset>`,
    alPintar: (f, u) => activarAcudiente(f.fecha_nacimiento, porId("permiso-acudiente"), u.con_acudiente),
  },
  {
    campo: "grado",
    titulo: "¿Qué cinturón tienes?",
    pintar: (u) => html`<input type="hidden" id="nacimiento" value="${u.fecha_nacimiento}" />
      <label>Grado<select name="grado" required></select></label>`,
    alPintar: (f, u) => llenarGrados(f.grado, porId("nacimiento"), u.grado),
  },
  { campo: "modalidad", titulo: "¿Qué entrenas?", pintar: (u) => opcionesGrandes("modalidad", {
      kyorugi: html`Kyorugi<small>Combate</small>`, poomsae: html`Poomsae<small>Formas</small>`, mixto: html`Las dos` }, u.modalidad) },
  { campo: "nivel", titulo: "¿Cuál es tu nivel?", pintar: (u) => opcionesGrandes("nivel", {
      iniciacion: html`Estoy empezando<small>Pocos meses de práctica</small>`,
      intermedio: html`Intermedio<small>Entreno con regularidad</small>`,
      competitivo: html`Compito<small>Entreno para torneos</small>` }, u.nivel) },
  { campo: "pausa_entrenamiento", titulo: "¿Hace cuánto no entrenas de forma regular?", pintar: (u) => opcionesGrandes("pausa_entrenamiento", PAUSAS, u.pausa_entrenamiento) },
  { campo: "dias_disponibles", titulo: "¿Cuántos días a la semana puedes entrenar?", pintar: (u) => opcionesGrandes("dias_disponibles", DIAS, u.dias_disponibles) },
  {
    campo: "lesion",
    titulo: "¿Tienes una lesión o molestia ahora?",
    ayuda: "Con molestia, el plan va más suave. Con una lesión no se generan entrenamientos: lo recomendable es consultar a un profesional de salud.",
    pintar: (u) => html`${opcionesGrandes("lesion", LESIONES, u.lesion)}
      <label>¿Dónde? (opcional)<input name="lesion_zona" maxlength="120" value="${u.lesion_zona}" /></label>`,
  },
];

// El grado y el nacimiento del entrenador los revisa el administrador: aquí solo se piden si faltan.
const preguntasDe = (usuario) =>
  (usuario.es_entrenador || usuario.rol === "entrenador") && usuario.perfil_completo ? PREGUNTAS.slice(2) : PREGUNTAS;

const FALTAN = {
  "fecha de nacimiento": 0,
  grado: 1,
  "tiempo sin entrenar": 2, // modalidad y nivel van antes y ya traen un valor: se confirman
  "días disponibles por semana": 5,
  "si tienes una lesión o molestia": 6,
};
const primeraQueFalta = (usuario) => Math.max(0, (FALTAN[usuario.datos_faltantes[0]] ?? 0) - (PREGUNTAS.length - preguntasDe(usuario).length));

async function pintarPregunta(usuario, indice) {
  const preguntas = preguntasDe(usuario);
  const { campo, titulo, ayuda, pintar, alPintar } = preguntas[indice];
  porId("app").innerHTML = html`
    <section class="panel angosto">
      <form id="form-pregunta" class="stack" novalidate>
        <p class="ayuda-corta">Tus datos · ${indice + 1} de ${preguntas.length}</p>
        <div class="avance"><span style="width:${Math.round(((indice + 1) / preguntas.length) * 100)}%"></span></div>
        <h1 tabindex="-1">${titulo}</h1>
        ${ayuda && html`<p class="ayuda-corta">${ayuda}</p>`}
        ${pintar(usuario)}
        <p data-mensaje class="feedback-msg" aria-live="polite"></p>
        <button class="btn-primario">Siguiente</button>
        ${indice > 0 && html`<button type="button" class="btn-secundario" id="btn-atras">Atrás</button>`}
      </form>
    </section>`;
  const formulario = porId("form-pregunta");
  window.scrollTo(0, 0);
  formulario.querySelector("h1").focus();
  await alPintar?.(formulario, usuario);
  alPulsar(formulario, "#btn-atras", () => pintarPregunta(usuario, indice - 1));
  alEnviar(formulario, async (datos) => {
    if (!datos[campo]) throw new Error("Elige una opción para seguir.");
    const actual = actualizarUsuario((await enviarAPI("PUT", "/auth/perfil", conPermiso(datos))).usuario);
    // Al completar el cinturón del entrenador su lista queda más corta.
    const siguiente = indice + 1 - (preguntas.length - preguntasDe(actual).length);
    if (siguiente < preguntasDe(actual).length) return pintarPregunta(actual, siguiente);
    pintarRecorrido(actual);
  });
}

function pintarRecorrido(usuario) {
  const { datos, test, plan } = usuario.pasos;
  const conLesion = usuario.lesion === "lesion";
  const pasos = [
    {
      titulo: "Tus datos",
      hecho: datos,
      texto: `${conMayuscula(preguntasDe(usuario).length === 7 ? "siete" : "cinco")} preguntas cortas para cuidar tu carga.`,
      boton: html`<button type="button" class="${datos ? "btn-secundario" : "btn-primario"}" id="btn-datos">${datos ? "Cambiar" : "Continuar"}</button>`,
    },
    {
      titulo: "Test inicial",
      hecho: test !== "primero",
      texto:
        test === "primero"
          ? "Siete pruebas en casa, sin equipo, para ajustar mejor los ejercicios. Puedes hacerlo después."
          : test
            ? AVISOS_TEST[test]
            : "Listo. Tus próximos planes lo tienen en cuenta.",
      boton: datos && html`<a class="${test === "primero" && !plan && !conLesion ? "btn-primario" : "btn-secundario"}" href="./test.html">${test === "primero" ? "Hacer el test" : "Ver mi test"}</a>`,
    },
    {
      titulo: "Crear tu plan",
      hecho: plan,
      texto: conLesion
        ? "Con una lesión no se generan entrenamientos. Cuando tengas el visto bueno de un profesional de salud, cambia tu respuesta en Tus datos."
        : "Elige si quieres varios meses, unas semanas o una sola semana.",
      boton: datos && !conLesion && html`<a class="${test !== "primero" && !plan ? "btn-primario" : "btn-secundario"}" href="./planes.html?nuevo=1&para=mi">${plan ? "Crear otro" : "Crear mi plan"}</a>`,
    },
    {
      titulo: "Entrenar",
      hecho: false,
      texto: "Abre cada sesión, mira los ejercicios y cuenta cómo te fue.",
      boton: plan && html`<a class="btn-primario" href="./sesiones.html">Ver mi próximo entrenamiento</a>`,
    },
  ];
  porId("app").innerHTML = html`
    <section class="panel stack angosto">
      <h1>Hola, ${usuario.nombre.split(" ")[0]}</h1>
      <p class="ayuda-corta">Puedes salir cuando quieras y seguir después.</p>
      <ol class="pasos">${pasos.map(
        (p, i) => html`<li class="${p.hecho && "paso-hecho"}">
          <span class="paso-numero" aria-label="${p.hecho ? "Hecho" : `Paso ${i + 1}`}">${p.hecho ? icono("hecho") : i + 1}</span>
          <div class="stack"><strong>${p.titulo}</strong><p class="ayuda-corta">${p.texto}</p>${p.boton}</div></li>`
      )}</ol>
    </section>`;
  window.scrollTo(0, 0);
  alPulsar(porId("app"), "#btn-datos", () => pintarPregunta(usuario, datos ? 0 : primeraQueFalta(usuario)));
}

iniciarPagina((usuario) => pintarRecorrido(usuario));
