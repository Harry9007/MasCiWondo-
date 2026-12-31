// Test inicial: preguntas de seguridad, calentamiento, una prueba por pantalla y resumen.
// Lo que va haciendo se guarda en esta pestaña para poder seguir; al servidor va solo al final.
const CLAVE_AVANCE = "masciwondo_test";
const VERSION_AVANCE = 2; // cambia con las pruebas: un avance anterior ya no sirve
let definicion = null;
let avance = null;

const guardarAvance = () => sessionStorage.setItem(CLAVE_AVANCE, JSON.stringify(avance));
function leerAvance(usuarioId) {
  try {
    const guardado = JSON.parse(sessionStorage.getItem(CLAVE_AVANCE));
    return guardado?.usuario === usuarioId && guardado.dia === hoyLocal() && guardado.version === VERSION_AVANCE ? guardado : null;
  } catch {
    return null;
  }
}
const olvidarAvance = () => {
  avance = null;
  sessionStorage.removeItem(CLAVE_AVANCE);
};

function pintar(contenido) {
  porId("app").innerHTML = html`<section class="panel stack angosto">${contenido}</section>`;
  window.scrollTo(0, 0);
}

// Solo compara tests medidos de la misma forma.
const diferencia = (t, anterior, campo) => {
  if (!anterior || t.anterior !== anterior.anterior || t[campo] === null || anterior[campo] === null || t[campo] === anterior[campo]) return "";
  const cambio = t[campo] - anterior[campo];
  return ` (${cambio > 0 ? "+" : ""}${cambio})`;
};
const htmlTest = (t, anterior) => html`
  <li class="fatiga-form">
    <strong>${fechaCorta(t.fecha_evaluacion)}</strong>
    ${t.anterior && html`<p class="ayuda-corta">Medido con la forma anterior: se conserva, pero no se compara con los nuevos.</p>`}
    <dl class="datos">${resultadosDe(t).map(({ campo, nombre, unidad }) => html`<dt>${nombre}</dt><dd>${t[campo]}${unidad}${diferencia(t, anterior, campo)}</dd>`)}</dl>
    <button type="button" class="btn-mini" data-borrar="${t.id}">Borrar</button>
  </li>`;

function pintarInicio(usuario, aviso = "") {
  const { tests, sugerencia, semanas_repetir: [desde, hasta] } = definicion;
  const pendiente = leerAvance(usuario.id);
  pintar(html`
    <h1>Mi test</h1>
    <p class="feedback-msg" aria-live="polite">${aviso}</p>
    <p>Siete pruebas cortas en casa, sin equipo. Toma unos 30 minutos y puedes omitir la que quieras.
      Sirve para compararte contigo, no con otras personas, y ajusta los planes que crees después.</p>
    ${sugerencia === "repetir" && html`<p class="aviso">Es buen momento para repetirlo: se sugiere cada ${desde} a ${hasta} semanas.</p>`}
    ${sugerencia === "cambio" && html`<p class="aviso">${AVISOS_TEST.cambio}</p>`}
    ${!usuario.pasos.datos && html`<p class="aviso">Primero completa tus datos.</p><a class="btn-primario" href="./empezar.html">Completar mis datos</a>`}
    ${usuario.pasos.datos && pendiente && html`<button type="button" class="btn-primario" id="btn-seguir">Seguir donde iba</button>`}
    ${usuario.pasos.datos && html`<button type="button" class="${pendiente ? "btn-secundario" : "btn-primario"}" id="btn-empezar">${pendiente ? "Empezar de nuevo" : "Empezar"}</button>`}
    <a class="btn-secundario" href="./planes.html?nuevo=1&para=mi">Crear un plan</a>
    ${tests.length > 0 && html`<h3>Mis resultados</h3><ul class="lista-simple">${tests.map((t, i) => htmlTest(t, tests[i + 1]))}</ul>`}`);
  const app = porId("app");
  alPulsar(app, "#btn-empezar", () => pintarSeguridad(usuario));
  alPulsar(app, "#btn-seguir", () => {
    avance = pendiente;
    pintarPrueba(usuario);
  });
  alPulsar(app, "[data-borrar]", async (boton) => {
    if (!confirm("¿Borrar este test? Los planes ya creados no cambian.")) return;
    await enviarAPI("DELETE", `/tests/${boton.dataset.borrar}`);
    await recargar(usuario, "Test borrado.");
  });
}

async function recargar(usuario, aviso) {
  definicion = await peticionAPI("/tests");
  pintarInicio(await refrescarUsuario(), aviso);
}

function pintarSeguridad(usuario) {
  pintar(html`
    <form id="form-seguridad" class="stack">
      <h1>Antes de empezar</h1>
      <h3>Hoy, ¿sientes dolor en el pecho, mareo o falta de aire?</h3>
      <div class="opciones-grandes">
        <label class="opcion-grande"><input type="radio" name="alarma" value="no" required />No</label>
        <label class="opcion-grande"><input type="radio" name="alarma" value="si" required />Sí</label>
      </div>
      <h3>¿Tienes dolor, una molestia o una lesión?</h3>
      <div class="opciones-grandes">${Object.entries(LESIONES).map(
        ([valor, texto]) => html`<label class="opcion-grande"><input type="radio" name="lesion" value="${valor}" required ${usuario.lesion === valor && html`checked`} />${texto}</label>`
      )}</div>
      <fieldset id="zonas" class="stack" hidden><h3>¿En qué zona?</h3>
        <div class="opciones-grandes">${Object.entries(definicion.zonas).map(
          ([valor, texto]) => html`<label class="opcion-grande"><input type="checkbox" name="zona" value="${valor}" />${texto}</label>`
        )}</div></fieldset>
      <p class="ayuda-corta">Si dices que tienes una molestia o lesión nueva, también se actualiza en tu perfil. Esto no reemplaza una revisión médica.</p>
      <button class="btn-primario">Continuar</button>
      <p data-mensaje class="feedback-msg" aria-live="polite"></p>
    </form>`);
  const formulario = porId("form-seguridad");
  const ajustar = () => (porId("zonas").hidden = formulario.lesion.value !== "molestia");
  formulario.addEventListener("change", ajustar);
  ajustar();
  alEnviar(formulario, async ({ alarma, lesion }) => {
    const seguridad = {
      alarma: alarma === "si",
      lesion,
      zonas: [...formulario.querySelectorAll("[name=zona]:checked")].map((z) => z.value),
    };
    const revision = await enviarAPI("POST", "/tests/previa", seguridad);
    await refrescarUsuario();
    if (!revision.permitido) {
      olvidarAvance();
      return pintar(html`<h1>Hoy no</h1><p class="aviso">${revision.mensajes[0]}</p>
        <a class="btn-secundario" href="./empezar.html">Volver</a>`);
    }
    avance = { version: VERSION_AVANCE, usuario: usuario.id, dia: hoyLocal(), seguridad, pruebas: revision.pruebas, indice: 0, resultados: {} };
    guardarAvance();
    pintarCalentamiento(usuario, revision.mensajes);
  });
}

function pintarCalentamiento(usuario, mensajes) {
  pintar(html`
    <h1>Calienta 5 minutos</h1>
    ${mensajes.map((m) => html`<p class="aviso">${m}</p>`)}
    <ul class="lista-vinetas">
      <li>Trota suave en el sitio o camina rápido.</li>
      <li>Mueve hombros, cadera, rodillas y tobillos.</li>
      <li>Haz algunas sentadillas y patadas suaves.</li>
    </ul>
    <div id="cronometro" class="stack"></div>
    <button type="button" class="btn-primario" id="btn-listo">Ya calenté</button>`);
  crearCronometro(porId("cronometro"), { segundos: definicion.calentamiento_segundos, preparacion: 0, texto: "Iniciar 5 minutos" });
  alPulsar(porId("app"), "#btn-listo", () => pintarPrueba(usuario));
}

const pruebaActual = () => definicion.pruebas.find((p) => p.codigo === avance.pruebas[avance.indice]);

function pintarPrueba(usuario) {
  const prueba = pruebaActual();
  if (!prueba) return pintarResumen(usuario);
  const { cronometro, campos } = prueba;
  pintar(html`
    <p class="ayuda-corta">Prueba ${avance.indice + 1} de ${avance.pruebas.length}</p>
    <div class="avance"><span style="width:${Math.round(((avance.indice + 1) / avance.pruebas.length) * 100)}%"></span></div>
    <h1>${prueba.nombre}</h1>
    <p>${prueba.instruccion}</p>
    ${prueba.referencia !== null && html`<p class="ayuda-corta">Referencia aproximada: ${prueba.referencia} ${campos[0].unidad}. Es solo una guía, haz lo que puedas con buena técnica.</p>`}
    ${cronometro && html`<div id="cronometro" class="stack"></div>`}
    ${cronometro?.porLado && html`<p class="ayuda-corta">Usa el cronómetro una vez con cada pierna.</p>`}
    <form id="form-prueba" class="stack" novalidate>
      ${campos.map(({ campo, etiqueta, unidad }) => {
        const [minimo, maximo] = definicion.limites[campo];
        return html`<label>${etiqueta} (${unidad})<input type="number" name="${campo}" min="${minimo}" max="${maximo}" step="1"
          ${minimo >= 0 && html`inputmode="numeric"`} value="${avance.resultados[campo]}" required /></label>`;
      })}
      <button class="btn-primario">Guardar y seguir</button>
      <button type="button" class="btn-secundario" id="btn-omitir">Omitir esta prueba</button>
      <p data-mensaje class="feedback-msg" aria-live="polite"></p>
    </form>
    <p class="ayuda-corta">Si algo te duele o te mareas, para.</p>`);
  const formulario = porId("form-prueba");
  if (cronometro) {
    crearCronometro(porId("cronometro"), {
      segundos: cronometro.segundos ?? null,
      alTerminar: (segundos) => {
        if (cronometro.tipo === "libre") formulario[campos[0].campo].value = segundos;
      },
    });
  }
  const seguir = () => {
    avance.indice++;
    guardarAvance();
    return avance.indice < avance.pruebas.length ? pintarDescanso(usuario) : pintarResumen(usuario);
  };
  alEnviar(formulario, async (datos) => {
    for (const [campo, valor] of Object.entries(datos)) avance.resultados[campo] = Number(valor);
    seguir();
  });
  alPulsar(formulario, "#btn-omitir", () => {
    for (const { campo } of campos) delete avance.resultados[campo];
    seguir();
  });
}

function pintarDescanso(usuario) {
  pintar(html`
    <h1>Descansa</h1>
    <p>Respira y toma agua. Sigue: <strong>${pruebaActual().nombre}</strong>.</p>
    <div id="cronometro" class="stack"></div>
    <button type="button" class="btn-primario" id="btn-listo">Estoy listo o lista</button>`);
  crearCronometro(porId("cronometro"), { segundos: definicion.descanso_segundos, preparacion: 0, texto: "Iniciar descanso" });
  porId("cronometro").querySelector("[data-reloj-boton]").click();
  alPulsar(porId("app"), "#btn-listo", () => pintarPrueba(usuario));
}

function pintarResumen(usuario) {
  const hechos = resultadosDe(avance.resultados);
  pintar(html`
    <h1>Tus resultados</h1>
    ${hechos.length === 0 && html`<p>Omitiste todas las pruebas. No hay nada que guardar.</p>`}
    <dl class="datos">${hechos.map(({ campo, nombre, unidad }) => html`<dt>${nombre}</dt><dd>${avance.resultados[campo]}${unidad}</dd>`)}</dl>
    ${hechos.length > 0 && html`<button type="button" class="btn-primario" id="btn-guardar">Guardar test</button>`}
    <button type="button" class="btn-secundario" id="btn-corregir">Volver a las pruebas</button>`);
  alPulsar(porId("app"), "#btn-corregir", () => {
    avance.indice = 0;
    guardarAvance();
    pintarPrueba(usuario);
  });
  alPulsar(porId("app"), "#btn-guardar", async () => {
    const { seguridad, resultados } = avance;
    const { mensaje } = await enviarAPI("POST", "/tests", { seguridad, resultados });
    olvidarAvance();
    await recargar(usuario, `${mensaje}. Los planes que crees desde ahora lo tendrán en cuenta.`);
  });
}

iniciarPagina(async (usuario) => {
  definicion = await peticionAPI("/tests");
  pintarInicio(usuario);
});
