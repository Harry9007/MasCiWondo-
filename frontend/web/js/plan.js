// Página de un plan: resumen, fases, y el cuadro de la semana con sus días y ejercicios.
// La usan el deportista y el entrenador; cada botón depende de lo que el servidor permite.
const direccion = new URLSearchParams(window.location.search);
const planId = Number(direccion.get("id"));
const PARTES = { calentamiento: "Calentamiento", principal: "Parte principal", vuelta_calma: "Vuelta a la calma" };
const HOY = hoyLocal();
const sesionesDelPlan = { biblioteca: null };
let usuarioActual = null;
let plan = null;
let semanaElegida = null; // numero_semana
let edicion = null; // { sesion, editor, inicial } mientras se edita un día
let ultimoCambio = null; // { sesionId, antes, texto } para deshacer
const diasAbiertos = new Set();

const app = () => porId("app");
const semanaActiva = () => plan.microciclos.find((mi) => mi.numero_semana === semanaElegida);
const faseDe = (mi) => plan.mesociclos.find((me) => me.id === mi.mesociclo_id);
const semanasDe = (me) => plan.microciclos.filter((mi) => mi.mesociclo_id === me.id);
const domingoDe = (mi) => sumarDias(mi.fecha_lunes, 6);
const textoSemanas = (n) => `${n} ${n === 1 ? "semana" : "semanas"}`;
const estaHecha = (s) => ["cumplida", "reemplazada"].includes(s.situacion);
const estaPendiente = (s) => s.situacion === "sin_reporte" && s.fecha_sesion >= HOY;

/** Una sesión y su copia ligera son el mismo entrenamiento: queda la que tenga reporte. */
function unirCopias(sesiones) {
  const porOrigen = new Map();
  for (const s of sesiones) {
    const clave = s.sesion_origen_id ?? s.id;
    const previa = porOrigen.get(clave);
    if (!previa) porOrigen.set(clave, s);
    else {
      const [queda, otra] = previa.situacion === "sin_reporte" && s.situacion !== "sin_reporte" ? [s, previa] : [previa, s];
      porOrigen.set(clave, { ...queda, otra_version: otra });
    }
  }
  return [...porOrigen.values()].sort((a, b) => a.fecha_sesion.localeCompare(b.fecha_sesion));
}

// Semana de hoy; si el plan no ha empezado, la primera, y si ya terminó, la última.
const semanaDeHoy = () =>
  (plan.microciclos.find((mi) => domingoDe(mi) >= HOY) ?? plan.microciclos.at(-1))?.numero_semana ?? null;

// --- Resumen ---

function htmlProxima(proxima) {
  if (!proxima) return "";
  const esMia = plan.macrociclo.es_propio;
  return html`<div class="proxima">
    <p><strong>${proxima.fecha_sesion === HOY ? "Entrenamiento de hoy" : "Próxima sesión"}</strong></p>
    <p class="cifra">${conMayuscula(nombreDia(proxima.fecha_sesion))} ${diaYMes(proxima.fecha_sesion)}</p>
    <p>${proxima.tipo_sesion}${proxima.duracion_estimada && ` · unos ${proxima.duracion_estimada} min`}</p>
    <a class="btn-primario no-imprimir" href="./sesion-detalle.html?sesionId=${proxima.id}">${esMia ? "Empezar" : "Ver sesión"}</a>
  </div>`;
}

function htmlResumen(sesiones) {
  const p = plan.macrociclo;
  const hechas = sesiones.filter(estaHecha).length;
  const proxima = !p.es_modelo && sesiones.find(estaPendiente);
  const enCurso = p.fecha_inicio <= HOY && p.fecha_fin >= HOY;
  const actual = plan.microciclos.find((mi) => mi.numero_semana === semanaDeHoy());
  const datos = [
    ["Deportista", usuarioActual.rol === "entrenador" && !p.es_modelo && !p.es_propio && (p.deportista_nombre ?? "Plantilla sin deportista")],
    ["Fechas", `${fechaCorta(p.fecha_inicio)} al ${fechaCorta(p.fecha_fin)}`],
    ["Objetivo", p.objetivo_principal],
    ["Fase actual", !p.es_modelo && (enCurso ? actual && faseDe(actual).fase : p.fecha_fin < HOY ? "Plan terminado" : "Todavía no empieza")],
  ].filter(([, valor]) => valor);
  return html`
    <section class="panel stack">
      <div class="plan-resumen ${(proxima || p.es_modelo) && "con-proxima"}">
        <div class="stack">
          <p class="no-imprimir"><a href="./planes.html">${usuarioActual.rol === "entrenador" ? "Planes" : "Mis planes"}</a> · ${TIPOS_PLAN[p.tipo]}</p>
          ${p.es_modelo && html`<p><span class="estado info">${icono("plan")}Modelo</span></p>`}
          <h1>${p.titulo}</h1>
          <dl class="datos">${datos.map(([n, v]) => html`<dt>${n}</dt><dd>${v}</dd>`)}</dl>
          ${!p.es_modelo && !sesiones.some((s) => s.solo_plan) && html`<p><span class="cifra">${hechas}</span> de ${sesiones.length} sesiones hechas</p>
          ${barraAvance(hechas, sesiones.length, "Sesiones hechas")}`}
        </div>
        ${p.es_modelo && html`<div class="proxima"><p><strong>Perfil supuesto</strong></p>
          <dl class="datos">${p.perfil_modelo.map(([n, v]) => html`<dt>${n}</dt><dd>${v}</dd>`)}</dl></div>`}
        ${htmlProxima(proxima)}
      </div>
      ${sesiones.some((s) => s.solo_plan) && html`<p class="aviso">Ves el plan que hiciste. Lo que el deportista reporta solo se ve si te comparte un código.</p>`}
      ${p.es_modelo && html`<p class="ayuda-corta">Solo tú ves este modelo. Las cargas se ajustan a cada persona: no lo uses sin revisarlas.</p>`}
      ${p.explicacion_test && html`<p class="ayuda-corta no-imprimir">${p.explicacion_test}</p>`}
      <div class="acciones no-imprimir">
        <button type="button" class="btn-secundario" id="btn-descargar">${icono("descargar")} Descargar</button>
        <button type="button" class="btn-secundario" id="btn-imprimir">${icono("imprimir")} Imprimir semana</button>
        ${p.es_modelo && html`<button type="button" class="btn-secundario" id="btn-duplicar">Duplicar</button>
        <button type="button" class="btn-secundario" id="btn-nombre">Cambiar nombre</button>
        <button type="button" class="btn-secundario" id="btn-borrar">Borrar</button>`}
      </div>
    </section>`;
}

// --- Fases y semanas ---

function htmlNavegacion() {
  const activa = semanaActiva();
  const fase = faseDe(activa);
  const momento = (me) => {
    if (plan.macrociclo.es_modelo) return "";
    const semanas = semanasDe(me);
    if (semanas.length === 0 || domingoDe(semanas.at(-1)) < HOY) return "pasada";
    return semanas[0].fecha_lunes <= HOY ? "actual" : "";
  };
  const varias = plan.mesociclos.length > 1;
  const indice = plan.microciclos.indexOf(activa);
  return html`
    <section class="panel stack no-imprimir" aria-label="Elegir semana">
      ${varias && html`
        <h2>Fases del plan</h2>
        <div class="linea-fases" aria-hidden="true">${plan.mesociclos.map((me) => html`<span class="${momento(me)} ${me.id === fase.id && "elegida"}" style="--semanas:${me.semanas_duracion}"></span>`)}</div>
        <ol class="fases">${plan.mesociclos.map((me, i) => html`<li>
          <button type="button" class="fase ${momento(me)}" data-fase="${me.id}" aria-pressed="${me.id === fase.id}">
            <strong>${i + 1}. ${me.fase}</strong><small>${textoSemanas(me.semanas_duracion)}${momento(me) === "actual" && " · fase actual"}</small></button></li>`)}</ol>
        <label class="elegir-fase">Fase<select id="elegir-fase">${plan.mesociclos.map((me, i) => html`<option value="${me.id}" ${me.id === fase.id && html`selected`}>${i + 1}. ${me.fase} (${textoSemanas(me.semanas_duracion)})${momento(me) === "actual" && ", actual"}</option>`)}</select></label>`}
      ${plan.microciclos.length > 1 && html`<ul class="semanas-fase">${semanasDe(fase).map((mi) => html`<li>
        <button type="button" data-semana="${mi.numero_semana}" aria-pressed="${mi === activa}">Semana ${mi.numero_semana}
          <small>${diaYMes(mi.fecha_lunes)}</small></button></li>`)}</ul>`}
    </section>
    <div class="paso-semana">
      <button type="button" class="btn-secundario no-imprimir" data-semana="${plan.microciclos[indice - 1]?.numero_semana}" ${indice === 0 && html`disabled`}>${icono("anterior")} Semana anterior</button>
      <h2 id="titulo-semana" tabindex="-1">Semana ${activa.numero_semana}: ${diaYMes(activa.fecha_lunes)} al ${diaYMes(domingoDe(activa))}${Boolean(activa.es_descarga) && ", más suave"}</h2>
      <button type="button" class="btn-secundario no-imprimir" data-semana="${plan.microciclos[indice + 1]?.numero_semana}" ${indice === plan.microciclos.length - 1 && html`disabled`}>Semana siguiente ${icono("siguiente")}</button>
    </div>`;
}

// --- Cuadro de la semana ---

const celda = (nombre, valor) => html`<td role="cell" data-nombre="${nombre}">${valor}</td>`;

function filasDeEjercicios(s) {
  let parte = null;
  return s.ejercicios.map((e) => {
    const cambia = e.bloque !== parte;
    parte = e.bloque;
    return html`${cambia && html`<tr role="row" class="detalle bloque"><th role="rowheader" colspan="5">${PARTES[e.bloque]}</th></tr>`}
      <tr role="row" class="detalle">
        <td role="cell"><button type="button" class="btn-texto" data-ejercicio="${e.id}">${e.ejercicio_nombre}</button></td>
        ${celda("Series", e.series)}${celda("Rep. o tiempo", e.repeticiones_o_tiempo)}
        ${celda("Pausa", e.pausa_seg ? `${e.pausa_seg} s` : "—")}${celda("Intensidad", e.porcentaje_intensidad || "—")}
      </tr>`;
  });
}

const htmlEdicion = (s) => html`<tr role="row" class="detalle edicion"><td role="cell" colspan="5">
  <form id="form-edicion">
    <p><strong>Estás editando este día.</strong> Nada cambia hasta que pulses Guardar.</p>
    <div class="grid-form">
      <label>Fecha<input type="date" name="fecha_sesion" value="${s.fecha_sesion}" required /></label>
      <label>Lugar<input name="lugar_terreno" maxlength="100" value="${s.lugar_terreno}" required /></label>
    </div>
    <div id="editor-dia"></div>
    <label>${s.deportista_id && s.deportista_id !== usuarioActual.id ? "Nota para el deportista" : "Nota"} (opcional)<textarea name="nota" maxlength="500" rows="2">${s.nota_entrenador}</textarea></label>
    <div class="acciones">
      <button class="btn-primario">Guardar</button>
      <button type="button" class="btn-secundario" id="btn-cancelar">Cancelar</button>
    </div>
    <p data-mensaje class="feedback-msg" aria-live="polite"></p>
  </form></td></tr>`;

function htmlDia(s) {
  const editando = edicion?.sesion.id === s.id;
  const abierto = editando || diasAbiertos.has(s.id);
  const esMia = plan.macrociclo.es_propio;
  return html`<tbody role="rowgroup" id="dia-${s.id}" class="${abierto && "abierto"} ${s.fecha_sesion === HOY && "dia-hoy"}">
    <tr role="row" class="dia"><th role="columnheader" colspan="5"><div class="dia-cabeza">
      <div class="stack">
        <span class="dia-nombre">${conMayuscula(nombreDia(s.fecha_sesion))} ${diaYMes(s.fecha_sesion)}</span>
        <span>${s.tipo_sesion}${s.duracion_estimada && ` · unos ${s.duracion_estimada} min`}</span>
        ${estadosSesion(s, HOY)}
        ${s.nota_entrenador && html`<span class="texto-libre">Nota: ${s.nota_entrenador}</span>`}
      </div>
      ${!editando && html`<div class="acciones">
        <button type="button" class="btn-secundario abrir-dia" data-abrir="${s.id}" aria-expanded="${abierto}">${abierto ? "Ocultar ejercicios" : "Ver ejercicios"}</button>
        ${s.puede_modificar && html`<button type="button" class="btn-secundario" data-editar="${s.id}">${icono("lapiz")} Editar</button>`}
        <a class="btn-${esMia && estaPendiente(s) ? "primario" : "secundario"}" href="./sesion-detalle.html?sesionId=${s.id}">${esMia && s.situacion === "sin_reporte" ? "Empezar" : "Ver sesión"}</a>
        ${s.otra_version && html`<a class="btn-secundario" href="./sesion-detalle.html?sesionId=${s.otra_version.id}">${s.otra_version.tipo_plan === "alternativa_ligera" ? "Ver la versión ligera" : "Ver la versión original"}</a>`}
      </div>`}
    </div></th></tr>
    ${editando ? htmlEdicion(s) : filasDeEjercicios(s)}
  </tbody>`;
}

const htmlDescanso = (fecha) => html`<tbody role="rowgroup" class="${fecha === HOY && "dia-hoy"}"><tr role="row" class="descanso"><th role="rowheader" colspan="5">
  <div class="dia-cabeza"><span class="dia-nombre">${conMayuscula(nombreDia(fecha))} ${diaYMes(fecha)}</span><span>${icono("descanso")} Descanso</span></div></th></tr></tbody>`;

function htmlCuadro(sesiones) {
  const mi = semanaActiva();
  const { fecha_inicio: inicio, fecha_fin: fin } = plan.macrociclo;
  const deLaSemana = sesiones.filter((s) => s.microciclo_id === mi.id);
  const dias = Array.from({ length: 7 }, (_, i) => sumarDias(mi.fecha_lunes, i));
  // Una sesión que se movió fuera de las fechas del plan también se muestra.
  const fueraDeLaSemana = deLaSemana.filter((s) => !dias.includes(s.fecha_sesion));
  return html`<div class="cuadro"><table role="table" aria-labelledby="titulo-semana">
    <colgroup><col class="c-ej" /><col class="c-se" /><col class="c-re" /><col class="c-pa" /><col /></colgroup>
    <thead role="rowgroup" class="titulos"><tr role="row">${["Ejercicio", "Series", "Repeticiones o tiempo", "Pausa", "Intensidad"].map((t) => html`<th role="columnheader" scope="col">${t}</th>`)}</tr></thead>
    ${dias.map((fecha) => {
      const suyas = deLaSemana.filter((s) => s.fecha_sesion === fecha);
      if (suyas.length > 0) return suyas.map(htmlDia);
      return fecha >= inicio && fecha <= fin && htmlDescanso(fecha);
    })}
    ${fueraDeLaSemana.map(htmlDia)}
  </table></div>`;
}

const htmlDeshacer = () => ultimoCambio && html`<div class="aviso bien no-imprimir" role="status"><div class="titulo-pagina">
  <p>${icono("hecho")} ${ultimoCambio.texto}</p>
  ${ultimoCambio.antes && html`<button type="button" class="btn-secundario" id="btn-deshacer">Deshacer</button>`}</div></div>`;

// --- Modelos ---

async function duplicar() {
  const { macrociclo_id: id } = await enviarAPI("POST", `/macrociclos/${planId}/duplicar`);
  sessionStorage.setItem("masciwondo_plan_nuevo", "[]");
  window.location.href = `./plan.html?id=${id}`;
}

function abrirNombre() {
  const dialogo = porId("dialogo");
  dialogo.innerHTML = html`<form id="form-nombre" class="stack">
    <h2>Cambiar el nombre</h2>
    <label>Nombre del modelo<input name="titulo" maxlength="150" value="${plan.macrociclo.titulo}" required /></label>
    <p data-mensaje class="feedback-msg" aria-live="polite"></p>
    <div class="acciones"><button class="btn-primario">Guardar</button>
      <button type="button" class="btn-secundario" data-cerrar>Cerrar</button></div></form>`;
  alEnviar(porId("form-nombre"), async ({ titulo }) => {
    await enviarAPI("PUT", `/macrociclos/${planId}/titulo`, { titulo });
    dialogo.close();
    ultimoCambio = { texto: "Nombre guardado." };
    await recargar();
  });
  dialogo.showModal();
}

async function borrar() {
  if (!confirm(`¿Borrar el modelo «${plan.macrociclo.titulo}»? No se puede deshacer. Tus otros planes no cambian.`)) return;
  await enviarAPI("DELETE", `/macrociclos/${planId}`);
  edicion = null;
  window.location.replace("./planes.html");
}

// --- Descargar ---

const htmlOpcionesInforme = ({ informe, es_modelo: esModelo }) => html`
  <fieldset class="stack"><legend>Formato</legend><div class="opciones-grandes">
    <label class="opcion-grande"><input type="radio" name="uso" value="plan" checked />Plan${esModelo ? "" : " para entrenar"}<small>Los días con sus ejercicios</small></label>
    <label class="opcion-grande"><input type="radio" name="uso" value="informe" />Formato de informe<small>Portada, resumen de fases, semana tipo y observaciones</small></label></div></fieldset>
  <fieldset class="stack" id="datos-informe" hidden><legend>Datos del informe</legend>
    <label>Institución o liga (opcional)<input name="institucion" maxlength="160" value="${informe.institucion}" /></label>
    <label>Observaciones (opcional)<textarea name="observaciones" maxlength="3000" rows="5">${informe.observaciones}</textarea></label>
    <label class="opcion"><input type="checkbox" name="anexo" value="1" /> Agregar al final el plan semanal completo</label>
    <p class="ayuda-corta">${plan.microciclos.length > 8 && "Con el plan completo el archivo queda largo. "}La portada lleva tu nombre y tu cinturón. Estos datos quedan guardados para la próxima vez.</p></fieldset>`;

function abrirDescarga() {
  const dialogo = porId("dialogo");
  const conInforme = plan.macrociclo.puede_informe;
  dialogo.innerHTML = html`<form id="form-descarga" class="stack">
    <h2>Descargar el plan</h2>
    <p>Queda guardado en tu celular o computador para verlo sin internet.</p>
    ${conInforme && htmlOpcionesInforme(plan.macrociclo)}
    <fieldset class="stack"><legend>Tipo de archivo</legend><div class="opciones-grandes">
      <label class="opcion-grande"><input type="radio" name="formato" value="pdf" checked />PDF<small>Para leer o imprimir${!plan.macrociclo.es_modelo && ", con casillas para marcar"}</small></label>
      <label class="opcion-grande"><input type="radio" name="formato" value="excel" />Excel<small>Para filtrar y anotar en una hoja de cálculo</small></label></div></fieldset>
    <fieldset class="stack" id="que-incluir"><legend>Qué incluir</legend><div class="opciones-grandes">
      <label class="opcion-grande"><input type="radio" name="parte" value="semana" checked />Esta semana (semana ${semanaElegida})</label>
      <label class="opcion-grande"><input type="radio" name="parte" value="todo" />Todo el plan (${textoSemanas(plan.microciclos.length)})</label></div></fieldset>
    <p class="ayuda-corta">Los cambios que se hagan después no aparecen en el archivo: descárgalo de nuevo.</p>
    <p data-mensaje class="feedback-msg" aria-live="polite"></p>
    <div class="acciones"><button class="btn-primario">${icono("descargar")} Descargar</button>
      <button type="button" class="btn-secundario" data-cerrar>Cerrar</button></div>
  </form>`;
  const formulario = porId("form-descarga");
  formulario.addEventListener("change", () => {
    if (!conInforme) return;
    porId("datos-informe").hidden = formulario.uso.value !== "informe";
    porId("que-incluir").hidden = formulario.uso.value === "informe";
  });
  alEnviar(formulario, async ({ formato, parte, uso, institucion, observaciones, anexo }) => {
    mostrarMensaje(dialogo.querySelector("[data-mensaje]"), "Creando el archivo…");
    if (uso === "informe") {
      await enviarAPI("PUT", `/macrociclos/${planId}/informe`, { institucion, observaciones });
      plan.macrociclo.informe = { institucion, observaciones };
    }
    const semana = uso === "informe" ? `&informe=1&anexo=${anexo ?? 0}` : parte === "semana" ? `&semana=${semanaElegida}` : "";
    const { archivo, nombre } = await descargarAPI(`/macrociclos/${planId}/descarga?formato=${formato}${semana}`);
    descargarArchivo(archivo, nombre, archivo.type);
    return `Listo: ${nombre}. Búscalo en tus descargas.`;
  });
  dialogo.showModal();
}

function abrirEjercicio(ejercicio) {
  porId("dialogo").innerHTML = html`<div class="stack">
    <h2>${ejercicio.ejercicio_nombre}</h2>
    <p><strong>${[textoTrabajoEjercicio(ejercicio), ejercicio.pausa_seg && `Pausa ${ejercicio.pausa_seg} s`, ejercicio.porcentaje_intensidad].filter(Boolean).join(" · ")}</strong></p>
    ${ejercicio.notas_tecnicas && html`<p>${ejercicio.notas_tecnicas}</p>`}
    ${new HtmlSeguro(htmlGuiaEjercicio(ejercicio))}
    <button type="button" class="btn-primario" data-cerrar>Cerrar</button></div>`;
  porId("dialogo").showModal();
}

// --- Editar un día ---

const leerEdicion = () => JSON.stringify([...new FormData(porId("form-edicion")), edicion.editor.leer()]);
const hayCambios = () => Boolean(edicion) && leerEdicion() !== edicion.inicial;
const puedeDejarEdicion = () => !hayCambios() || confirm("Tienes cambios sin guardar en este día. ¿Salir sin guardarlos?");
window.addEventListener("beforeunload", (evento) => {
  if (edicion && porId("form-edicion") && hayCambios()) evento.preventDefault();
});

async function abrirEdicion(sesion) {
  if (!puedeDejarEdicion()) return;
  sesionesDelPlan.biblioteca ??= (await peticionAPI("/ejercicios")).ejercicios;
  ultimoCambio = null;
  edicion = { sesion };
  pintar();
  edicion.editor = crearEditorEjercicios(porId("editor-dia"), { biblioteca: sesionesDelPlan.biblioteca, ejercicios: sesion.ejercicios, conCarga: true });
  edicion.inicial = leerEdicion();
  porId(`dia-${sesion.id}`).scrollIntoView({ block: "start" });
  porId("form-edicion").querySelector("input").focus({ preventScroll: true });
}

function cerrarEdicion() {
  const { id } = edicion.sesion;
  edicion = null;
  pintar();
  document.querySelector(`[data-editar="${id}"]`)?.focus();
}

const paraGuardar = ({ ejercicio_id, series, repeticiones_o_tiempo, pausa_seg, porcentaje_intensidad }) => ({
  ejercicio_id, series, repeticiones_o_tiempo, pausa_seg, porcentaje_intensidad,
});

async function guardarEdicion(datos) {
  const { sesion, editor } = edicion;
  await enviarAPI("PUT", `/sesiones/${sesion.id}`, { ...datos, version: sesion.version, ejercicios: editor.leer() });
  edicion = null;
  diasAbiertos.add(sesion.id);
  ultimoCambio = {
    sesionId: sesion.id,
    antes: sesion,
    texto: `Cambios guardados: ${nombreDia(datos.fecha_sesion)} ${diaYMes(datos.fecha_sesion)}.`,
  };
  await recargar();
}

/** Vuelve a guardar el día como estaba. El historial conserva los dos cambios. */
async function deshacer() {
  const { sesionId, antes } = ultimoCambio;
  const ahora = plan.sesiones.find((s) => s.id === sesionId);
  const libres = [...ahora.ejercicios];
  const ejercicios = antes.ejercicios.map((e) => {
    // Con el mismo ID, el servidor conserva las notas técnicas de ese ejercicio.
    const igual = libres.findIndex((x) => x.ejercicio_id === e.ejercicio_id);
    return { ...paraGuardar(e), id: igual >= 0 ? libres.splice(igual, 1)[0].id : null };
  });
  await enviarAPI("PUT", `/sesiones/${sesionId}`, {
    version: ahora.version, fecha_sesion: antes.fecha_sesion, lugar_terreno: antes.lugar_terreno, nota: antes.nota_entrenador, ejercicios,
  });
  ultimoCambio = { texto: `Se deshizo el cambio: ${nombreDia(antes.fecha_sesion)} ${diaYMes(antes.fecha_sesion)} quedó como estaba.` };
  await recargar();
}

// --- Pintar ---

function elegirSemana(numero) {
  if (!puedeDejarEdicion()) return;
  edicion = null;
  ultimoCambio = null;
  semanaElegida = numero;
  const url = new URL(window.location.href);
  url.searchParams.set("semana", numero);
  window.history.replaceState(null, "", url);
  pintar();
  porId("titulo-semana").focus({ preventScroll: true });
}

function pintar() {
  const sesiones = unirCopias(plan.sesiones);
  document.title = `${plan.macrociclo.titulo} · MasCiWondo`;
  if (plan.microciclos.length === 0) {
    app().innerHTML = html`<section class="panel"><h1>${plan.macrociclo.titulo}</h1>${vacioCon("Este plan no tiene semanas.", html`<a class="btn-primario" href="./planes.html">Volver a los planes</a>`)}</section>`;
    return;
  }
  app().innerHTML = html`${htmlResumen(sesiones)}${htmlNavegacion()}<div id="cambio">${htmlDeshacer()}</div>${htmlCuadro(sesiones)}`;

  const contenedor = app();
  const ejercicios = new Map(plan.sesiones.flatMap((s) => s.ejercicios.map((e) => [String(e.id), e])));
  alPulsar(contenedor, "[data-ejercicio]", (b) => abrirEjercicio(ejercicios.get(b.dataset.ejercicio)));
  alPulsar(contenedor, "button[data-semana]:not([disabled])", (b) => elegirSemana(Number(b.dataset.semana)));
  alPulsar(contenedor, "[data-fase]", (b) => elegirFase(b.dataset.fase));
  porId("elegir-fase")?.addEventListener("change", (e) => elegirFase(e.target.value));
  alPulsar(contenedor, "[data-abrir]", (b) => {
    const abierto = b.closest("tbody").classList.toggle("abierto");
    diasAbiertos[abierto ? "add" : "delete"](Number(b.dataset.abrir));
    b.setAttribute("aria-expanded", abierto);
    b.textContent = abierto ? "Ocultar ejercicios" : "Ver ejercicios";
  });
  alPulsar(contenedor, "[data-editar]", (b) => abrirEdicion(plan.sesiones.find((s) => String(s.id) === b.dataset.editar)));
  alPulsar(contenedor, "#btn-cancelar", () => puedeDejarEdicion() && cerrarEdicion());
  alEnviar(porId("form-edicion"), guardarEdicion);
  alPulsar(contenedor, "#btn-deshacer", deshacer);
  alPulsar(contenedor, "#btn-descargar", abrirDescarga);
  alPulsar(contenedor, "#btn-imprimir", () => window.print());
  alPulsar(contenedor, "#btn-duplicar", duplicar);
  alPulsar(contenedor, "#btn-nombre", () => puedeDejarEdicion() && abrirNombre());
  alPulsar(contenedor, "#btn-borrar", borrar);
}

function elegirFase(id) {
  const semanas = semanasDe(plan.mesociclos.find((me) => String(me.id) === String(id)));
  elegirSemana((semanas.find((mi) => mi.numero_semana === semanaDeHoy()) ?? semanas[0]).numero_semana);
}

/** Después de guardar o deshacer: vuelve a leer el plan y deja el aviso a la vista. */
async function recargar() {
  plan = await peticionAPI(`/macrociclos/${planId}/detalle`);
  pintar();
  porId("cambio").scrollIntoView({ block: "center" });
  porId("btn-deshacer")?.focus({ preventScroll: true });
}

iniciarPagina(async (usuario) => {
  if (!Number.isInteger(planId) || planId <= 0) throw new Error("Elige un plan de la lista.");
  usuarioActual = usuario;
  document.body.insertAdjacentHTML("beforeend", html`<dialog id="dialogo"></dialog>`);
  porId("dialogo").addEventListener("click", (e) => {
    if (e.target.closest("[data-cerrar]") || e.target.id === "dialogo") porId("dialogo").close();
  });
  plan = await peticionAPI(`/macrociclos/${planId}/detalle`);
  const pedida = Number(direccion.get("semana"));
  semanaElegida = plan.microciclos.some((mi) => mi.numero_semana === pedida) ? pedida : semanaDeHoy();
  // Abre el entrenamiento que toca; los demás días se abren al tocarlos.
  const proxima = unirCopias(plan.sesiones).find(estaPendiente);
  if (proxima) diasAbiertos.add(proxima.id);

  const nuevo = sessionStorage.getItem("masciwondo_plan_nuevo");
  sessionStorage.removeItem("masciwondo_plan_nuevo");
  if (nuevo) ultimoCambio = { texto: plan.macrociclo.es_modelo ? "El modelo quedó guardado en Mis modelos." : "El plan quedó guardado." };
  pintar();
  if (nuevo) porId("app").prepend(porId("cambio"));
  JSON.parse(nuevo ?? "[]").forEach((aviso) => porId("avisos-usuario").insertAdjacentHTML("beforeend", html`<p class="aviso">${aviso}</p>`));
});
