// Inicio del deportista, y "Mi entrenamiento" del entrenador que también entrena: qué toca hoy, la semana y el avance de su plan.
const HOY = hoyLocal();
const LUNES = sumarDias(HOY, -((new Date(`${HOY}T00:00:00Z`).getUTCDay() + 6) % 7));
const pendiente = (s) => s.situacion === "sin_reporte";
const TONOS = { cumplida: "hecha", reemplazada: "hecha", no_asistida: "fallo", suspendida: "cuidado" };
const DIBUJO = { cumplida: "hecho", reemplazada: "cambio", no_asistida: "fallo", suspendida: "pausa" };

function htmlHoy(sesiones, hayPlan) {
  const deHoy = sesiones.filter((s) => s.fecha_sesion === HOY);
  const tocaHoy = deHoy.find(pendiente);
  const s = tocaHoy ?? sesiones.find((x) => pendiente(x) && x.fecha_sesion > HOY);
  const titulo = tocaHoy ? s.tipo_sesion : deHoy.length > 0 ? "Hoy ya está" : hayPlan ? "Hoy descansas" : "Todavía no tienes un plan";
  if (!s) {
    return html`<section class="panel hoy stack"><p class="cuando">Hoy, ${nombreDia(HOY)} ${diaYMes(HOY)}</p><h1>${titulo}</h1>
      <p>${hayPlan ? "No tienes más entrenamientos en las próximas semanas." : "Responde unas preguntas cortas y arma tus entrenamientos."}</p>
      <a class="btn-primario" href="${hayPlan ? "./planes.html?nuevo=1&para=mi" : "./empezar.html"}">${hayPlan ? "Crear otro plan" : "Crear mi plan"}</a></section>`;
  }
  return html`<section class="panel hoy stack">
    <p class="cuando">Hoy, ${nombreDia(HOY)} ${diaYMes(HOY)}</p>
    <h1>${titulo}</h1>
    ${!tocaHoy && html`<h2>Próximo: ${nombreDia(s.fecha_sesion)} ${diaYMes(s.fecha_sesion)}, ${s.tipo_sesion}</h2>`}
    <p>${s.duracion_estimada && `Unos ${s.duracion_estimada} minutos · `}${s.ejercicios.length} ejercicios · ${s.lugar_terreno}</p>
    ${Boolean(s.modificada_en || s.aligerada) && estadosSesion(s)}
    ${s.nota_entrenador && html`<p class="texto-libre">Nota de tu entrenador: ${s.nota_entrenador}</p>`}
    <a class="btn-primario" href="./sesion-detalle.html?sesionId=${s.id}">${tocaHoy ? "Empezar" : "Ver entrenamiento"}</a>
  </section>`;
}

function htmlSemana(sesiones) {
  const dias = Array.from({ length: 7 }, (_, i) => sumarDias(LUNES, i));
  const casilla = (fecha) => {
    const s = sesiones.find((x) => x.fecha_sesion === fecha);
    const cabeza = html`<span>${nombreDia(fecha).slice(0, 3)}</span><strong>${Number(fecha.slice(8))}</strong>`;
    if (!s) return html`<span>${cabeza}${icono("descanso")}<span hidden>Descanso</span></span>`;
    const estado = pendiente(s) ? (fecha < HOY ? "Sin reporte" : "Pendiente") : SITUACIONES[s.situacion];
    return html`<a class="${TONOS[s.situacion]}" href="./sesion-detalle.html?sesionId=${s.id}" aria-label="${nombreDia(fecha)} ${diaYMes(fecha)}: ${s.tipo_sesion}. ${estado}">${cabeza}${icono(DIBUJO[s.situacion] ?? (fecha < HOY ? "sin_reporte" : "pendiente"))}</a>`;
  };
  return html`<section class="panel stack"><h2>Esta semana</h2>
    <ul class="semana-corta">${dias.map((f) => html`<li class="${f === HOY && "es-hoy"}">${casilla(f)}</li>`)}</ul></section>`;
}

const htmlAvance = (p) => html`<section class="panel stack">
  <h2>${p.titulo}</h2>
  <p><span class="cifra">${p.sesiones_hechas}</span> de ${p.sesiones_total} sesiones hechas · termina el ${fechaCorta(p.fecha_fin)}</p>
  ${barraAvance(p.sesiones_hechas, p.sesiones_total, "Avance del plan")}
  <a class="btn-secundario" href="./plan.html?id=${p.id}">Ver el plan completo</a></section>`;

// Al entrenador estas secciones no le salen en el menú.
const htmlMas = () => html`<section class="panel stack"><h2>Más de mi entrenamiento</h2><div class="acciones">
  <a class="btn-secundario" href="./rutinas.html">Registrar una rutina</a>
  <a class="btn-secundario" href="./test.html">Mi test</a>
  <a class="btn-secundario" href="./empezar.html">Mis datos para entrenar</a></div></section>`;

iniciarPagina(async ({ id, rol, pasos }) => {
  const [{ sesiones }, { macrociclos: todos }] = await Promise.all([
    peticionAPI(`/sesiones?desde=${LUNES}&hasta=${sumarDias(HOY, 28)}&deportistaId=${id}`),
    peticionAPI("/macrociclos"),
  ]);
  const macrociclos = todos.filter((p) => p.es_propio);
  const enCurso = macrociclos.filter((p) => p.fecha_inicio <= HOY && p.fecha_fin >= HOY);
  porId("app").innerHTML = html`
    ${htmlHoy(sesiones, macrociclos.length > 0)}
    ${sesiones.length > 0 && htmlSemana(sesiones)}
    ${enCurso.map(htmlAvance)}
    ${pasos.plan && pasos.test && html`<section class="panel stack"><h2>Tu test</h2><p>${AVISOS_TEST[pasos.test]}</p>
      <a class="btn-secundario" href="./test.html">Ir al test</a></section>`}
    ${rol === "entrenador" && htmlMas()}`;
});
