// Planes: lista y creación paso a paso. El deportista crea para sí mismo; el entrenador, para sí
// mismo, para un deportista que le dio permiso (?deportista=) o un modelo (?para=mi o modelo).
const parametros = new URLSearchParams(window.location.search);
const DIAS_SEMANA = { lunes: "Lunes", martes: "Martes", miercoles: "Miércoles", jueves: "Jueves", viernes: "Viernes", sabado: "Sábado", domingo: "Domingo" };
// Hasta cuántos días conviene proponer: los mismos patrones que ya usaba el formulario de planes.
const DIAS_SUGERIDOS = [[], ["lunes"], ["lunes", "jueves"], ["lunes", "miercoles", "viernes"], ["lunes", "martes", "jueves", "viernes"]];
const OBJETIVOS = {
  tecnica: "Mejorar mi técnica",
  condicion: "Mejorar mi condición física",
  torneo: "Preparar un torneo",
  volver: "Volver a entrenar",
};
const OBJETIVOS_DE_OTRO = { ...OBJETIVOS, tecnica: "Mejorar la técnica", condicion: "Mejorar la condición física" };
let tipos = null;
let duraciones = [];
let borrador = null;
let deportistas = [];
let opcionesModelo = null;

const app = () => porId("app");
function pintar(contenido) {
  app().innerHTML = html`<section class="panel stack angosto">${contenido}</section>`;
  window.scrollTo(0, 0);
}
const rango = (p) => `Del ${fechaCorta(p.fecha_inicio)} al ${fechaCorta(p.fecha_fin)}`;

// --- Lista ---

function tarjetaPlan(p) {
  const hoy = hoyLocal();
  const estado = p.fecha_fin < hoy ? "Terminado" : p.fecha_inicio > hoy ? "Por empezar" : "En curso";
  const deOtro = !p.es_propio && !p.es_modelo;
  const perfil = p.es_modelo && Object.fromEntries(p.perfil_modelo);
  return html`<li class="sesion-card">
    <div class="stack">
      <h3>${p.titulo}</h3>
      <p>${deOtro && html`<strong>${p.deportista_nombre ?? "Plantilla sin deportista"}</strong> · `}${TIPOS_PLAN[p.tipo]} · ${rango(p)}</p>
      ${perfil && html`<p>${[perfil.Edad, perfil["Cinturón"], perfil.Nivel, perfil.Modalidad].join(" · ")}</p>`}
      <p>${p.es_modelo ? html`<span class="estado info">${icono("plan")}Modelo</span>` : html`<span class="estado ${estado === "En curso" && "info"}">${estado}</span>`}</p>
      ${p.sesiones_total > 0 && html`<p>${p.sesiones_hechas} de ${p.sesiones_total} sesiones hechas</p>${barraAvance(p.sesiones_hechas, p.sesiones_total, "Avance del plan")}`}
    </div>
    <a class="btn-primario" href="./plan.html?id=${p.id}">${p.es_modelo ? "Ver modelo" : "Ver plan"}<span hidden> ${p.titulo}</span></a></li>`;
}

const seccionPlanes = (titulo, planes, vacio = null) =>
  (planes.length > 0 || vacio) && html`<section class="panel stack"><h2>${titulo}</h2>
    ${planes.length > 0 ? html`<ul class="lista-sesiones">${planes.map(tarjetaPlan)}</ul>` : vacio}</section>`;

function pintarLista(usuario, planes) {
  const esEntrenador = usuario.rol === "entrenador";
  const crear = (para, texto) => html`<a class="btn-primario" href="?nuevo=1${para && `&para=${para}`}">${texto}</a>`;
  const propios = planes.filter((p) => p.es_propio);
  const modelos = planes.filter((p) => p.es_modelo);
  const otros = planes.filter((p) => !p.es_propio && !p.es_modelo);
  app().innerHTML = html`
    <div class="titulo-pagina"><h1>${esEntrenador ? "Planes" : "Mis planes"}</h1>${(esEntrenador || planes.length > 0) && crear("", "Crear plan")}</div>
    ${esEntrenador
      ? html`${seccionPlanes("Mis planes", propios, vacioCon("Aquí quedan los planes con los que entrenas tú.", html`<a class="btn-secundario" href="?nuevo=1&para=mi">Crear un plan para mí</a>`))}
        ${seccionPlanes("Planes de mis deportistas", otros)}
        ${seccionPlanes("Mis modelos", modelos, vacioCon("Un modelo es un plan para un perfil supuesto. Sirve para presentar un informe y solo lo ves tú.", html`<a class="btn-secundario" href="?nuevo=1&para=modelo">Crear un modelo</a>`))}`
      : html`<section class="panel">${propios.length === 0
          ? vacioCon("Todavía no tienes planes. Crea el primero: son unas preguntas cortas.", crear("", "Crear un plan"))
          : html`<ul class="lista-sesiones">${propios.map(tarjetaPlan)}</ul>`}</section>
        ${!usuario.es_entrenador && seccionPlanes("Mis modelos", modelos)}`}
    ${esEntrenador && html`<p>¿Quieres elegir el modelo de periodización o hacer una plantilla? ${esHabilitado(usuario)
      ? html`<a href="${RUTA_WEB}macrociclo.html">Crear con opciones avanzadas</a>`
      : html`Podrás cuando tu perfil de entrenador esté aprobado. <a href="./perfil.html">Ver qué me falta</a>`}</p>`}`;
}

// --- Crear, un paso por pantalla ---

const proximoLunes = () => {
  const dia = new Date(`${hoyLocal()}T00:00:00Z`).getUTCDay();
  return sumarDias(hoyLocal(), dia === 1 ? 0 : (8 - dia) % 7);
};
const radio = (nombre, valor, texto, elegido) => html`<label class="opcion-grande">
  <input type="radio" name="${nombre}" value="${valor}" required ${elegido && html`checked`} />${texto}</label>`;

const esPara = (tipo) => borrador.para?.tipo === tipo;
const objetivos = () => {
  if (esPara("mi")) return OBJETIVOS;
  const { volver, ...resto } = OBJETIVOS_DE_OTRO;
  return esPara("modelo") ? resto : OBJETIVOS_DE_OTRO; // un modelo supone a alguien que entrena con regularidad
};
const topeDeDias = (usuario) => (esPara("mi") ? usuario.dias_disponibles : borrador.para?.dias) ?? null;

/** Lo que falta para que la persona cree un plan para sí misma, o null. */
function faltaParaMi(usuario) {
  if (!usuario.pasos.datos) {
    return { texto: `Antes de crear tu plan completa: ${usuario.datos_faltantes.join(", ")}.`, boton: "Completar mis datos" };
  }
  if (usuario.disponibilidad?.estado === "bloqueado") {
    return { texto: `${usuario.disponibilidad.entrenador_nombre ?? "Tu entrenador"} bloqueó la creación de entrenamientos. Motivo: ${usuario.disponibilidad.motivo}. Habla con esa persona. Si ya no entrenan juntos, puedes dejar de compartir.`, boton: "Ir a Compartir", ruta: "./compartir.html" };
  }
  return usuario.lesion === "lesion"
    ? { texto: "Dijiste que tienes una lesión, y así no se generan entrenamientos. Lo recomendable es consultar a un profesional de salud. Cuando cambie, actualiza tu respuesta.", boton: "Actualizar mis datos" }
    : null;
}

function pintarFalta(usuario, { texto, boton, ruta = "./empezar.html" }) {
  pintar(html`<h1>Falta algo para tu plan</h1><p class="aviso">${texto}</p>
    <a class="btn-primario" href="${ruta}">${boton}</a>
    ${usuario.rol === "entrenador"
      ? html`<button type="button" class="btn-secundario" id="btn-atras">Atrás</button>`
      : html`<a class="btn-secundario" href="./planes.html">Volver a mis planes</a>`}`);
  alPulsar(app(), "#btn-atras", () => pintarPaso(usuario, 0));
}

const radioDeportista = (d) => {
  const impedimento = d.impedimento_plan;
  return html`<label class="opcion-grande ${impedimento && "no-disponible"}">
    <input type="radio" name="para" value="${d.id}" required ${impedimento && html`disabled`} ${esPara("deportista") && borrador.para.id === d.id && html`checked`} />${d.nombre}
    ${impedimento && html`<small>${impedimento}</small>`}</label>`;
};

function htmlDeportistas(usuario) {
  if (!esHabilitado(usuario)) {
    return html`<p class="aviso">Todavía no puedes crear planes para otras personas. ${usuario.habilitacion.mensaje} <a href="./perfil.html">Ir a mi perfil</a></p>`;
  }
  if (deportistas.length === 0) {
    return html`<p class="aviso">Nadie te ha compartido sus entrenamientos. Pídele el código a tu deportista y úsalo en <a href="./entrenador.html">Mis deportistas</a>.</p>`;
  }
  return html`<div class="opciones-grandes">${deportistas.map(radioDeportista)}</div>`;
}

const PASOS = [
  {
    titulo: "¿Para quién?",
    si: (usuario) => usuario.rol === "entrenador" && !borrador.fijo,
    pintar: (usuario) => html`<div class="opciones-grandes">
        ${radio("para", "mi", html`<span>Para mí</span><small>Entrenas tú, con tus datos y tu test.</small>`, esPara("mi"))}
        ${radio("para", "modelo", html`<span>Modelo (sin deportista)</span><small>Para un perfil supuesto. Sirve para un informe.</small>`, esPara("modelo"))}
      </div>
      <h2>Para un deportista</h2>
      ${htmlDeportistas(usuario)}`,
    leer: (formulario, usuario) => {
      const elegido = formulario.querySelector("[name=para]:checked").value;
      if (elegido === "mi") return { para: { tipo: "mi", id: usuario.id } };
      if (elegido === "modelo") return { para: { tipo: "modelo" } };
      return { para: paraDeportista(deportistas.find((d) => String(d.id) === elegido)) };
    },
  },
  {
    titulo: "¿Para qué perfil es el modelo?",
    si: () => esPara("modelo"),
    pintar: () => {
      const { edad, grado, nivel, modalidad } = borrador.modelo;
      return html`<p class="ayuda-corta">Se supone una persona que entrena con regularidad y sin lesiones. Los límites de carga son los mismos que para alguien real.</p>
        <label>Edad<select name="edad" required>${opcionesHtml(Object.fromEntries(opcionesModelo.edades.map((e) => [e.codigo, e.nombre])), edad, "Elige un rango")}</select></label>
        <label>Cinturón<select name="grado" required data-elegido="${grado}"></select></label>
        <label>Nivel<select name="nivel" required>${opcionesHtml(NIVELES, nivel, "Elige un nivel")}</select></label>
        <label>Modalidad<select name="modalidad" required>${opcionesHtml(MODALIDADES, modalidad, "Elige una modalidad")}</select></label>`;
    },
    alPintar: (formulario) => {
      const llenar = () => {
        const rangoEdad = opcionesModelo.edades.find((e) => e.codigo === formulario.edad.value);
        formulario.grado.innerHTML = opcionesHtml(
          Object.fromEntries((rangoEdad?.grados ?? []).map((g) => [g.codigo, g.nombre])),
          formulario.grado.value || formulario.grado.dataset.elegido,
          rangoEdad ? "Elige un cinturón" : "Primero elige la edad"
        );
      };
      formulario.edad.addEventListener("change", llenar);
      llenar();
    },
    leer: (formulario) => ({ modelo: { ...borrador.modelo, ...Object.fromEntries(["edad", "grado", "nivel", "modalidad"].map((c) => [c, formulario[c].value])) } }),
  },
  {
    titulo: "¿Qué quieres crear?",
    pintar: () => html`<div class="opciones-grandes">${Object.entries(tipos).map(([codigo, t]) =>
      radio("tipo", codigo, html`<span>${t.nombre}: ${t.duracion.toLowerCase()}</span><small>${t.explicacion}</small>`, borrador.tipo === codigo)
    )}</div>`,
  },
  {
    titulo: () => (esPara("mi") ? "¿Cuál es tu objetivo?" : "¿Cuál es el objetivo?"),
    pintar: () => html`<div class="opciones-grandes">${Object.entries(objetivos()).map(([codigo, texto]) =>
      radio("objetivo", codigo, texto, borrador.objetivo === codigo)
    )}</div>`,
  },
  {
    titulo: "¿Cuándo?",
    pintar: (usuario) => {
      const { minimo, maximo, sugeridas } = tipos[borrador.tipo].semanas;
      const conTorneo = borrador.objetivo === "torneo";
      return html`
        <label>${esPara("mi") ? "Empiezo" : "Empieza"} el<input type="date" name="fecha_inicio" min="${hoyLocal()}" value="${borrador.fecha_inicio ?? proximoLunes()}" required /></label>
        ${conTorneo && html`<label>Fecha del torneo<input type="date" name="fecha_torneo" min="${hoyLocal()}" value="${borrador.fecha_torneo ?? (esPara("mi") && usuario.proximo_torneo)}" required /></label>
          <p class="ayuda-corta">El plan termina el día del torneo.</p>`}
        ${!conTorneo && minimo < maximo && html`<label>Duración<select name="semanas">${opcionesHtml(
          Object.fromEntries(Array.from({ length: maximo - minimo + 1 }, (_, i) => minimo + i).map((n) => [n, `${n} semanas${n === sugeridas ? " (sugerida)" : ""}`])),
          borrador.semanas ?? sugeridas
        )}</select></label>`}
        ${minimo === maximo && html`<p class="ayuda-corta">Si empiezas a mitad de semana, el plan llega hasta el domingo.</p>`}`;
    },
  },
  {
    titulo: () => (esPara("mi") ? "¿Qué días vas a entrenar?" : "¿Qué días de la semana?"),
    pintar: (usuario) => html`
      ${topeDeDias(usuario) && html`<p class="ayuda-corta">Elige hasta ${topeDeDias(usuario)}. Si puedes, deja al menos un día libre en medio.</p>`}
      <div class="opciones-grandes dias-grandes">${Object.entries(DIAS_SEMANA).map(([codigo, texto]) => html`<label class="opcion-grande">
        <input type="checkbox" name="dia" value="${codigo}" ${borrador.dias.slice(0, topeDeDias(usuario) ?? 7).includes(codigo) && html`checked`} />${texto}</label>`)}</div>`,
    leer: (formulario, usuario) => {
      const tope = topeDeDias(usuario);
      const dias = [...formulario.querySelectorAll("[name=dia]:checked")].map((d) => d.value);
      if (dias.length === 0) throw new Error("Elige al menos un día.");
      if (tope && dias.length > tope) throw new Error(`Elige máximo ${tope} días. ${esPara("mi") ? "Si puedes más, cámbialo en tus datos." : "Son los que tiene disponibles esa persona."}`);
      return { dias };
    },
  },
  {
    titulo: () => (esPara("mi") ? "¿Cuánto tiempo tienes por entrenamiento?" : "¿Cuánto dura cada entrenamiento?"),
    pintar: () => html`<div class="opciones-grandes">${duraciones.map((minutos) =>
      radio("duracion_min", minutos, `${minutos} minutos`, Number(borrador.duracion_min) === minutos)
    )}</div><p class="ayuda-corta">Incluye el calentamiento, las pausas y la vuelta a la calma. En semanas suaves puede ser menos.</p>`,
  },
  {
    titulo: "Resultados de test supuestos (opcional)",
    si: () => esPara("modelo"),
    pintar: () => html`<p class="ayuda-corta">Puedes dejarlos vacíos: el modelo usará el extremo bajo de las cargas.</p>
      <div class="grid-form">${opcionesModelo.pruebas.map(({ campo, nombre, unidad, limites: [minimo, maximo] }) => html`<label>${nombre} (${unidad})
        <input type="number" name="${campo}" min="${minimo}" max="${maximo}" step="1" value="${borrador.modelo.test?.[campo]}" /></label>`)}</div>`,
    leer: (formulario) => ({ modelo: { ...borrador.modelo, test: Object.fromEntries(opcionesModelo.pruebas.map(({ campo }) => [campo, formulario[campo].value])) } }),
  },
  {
    titulo: "¿Tus datos siguen iguales?",
    si: () => esPara("mi"),
    pintar: (usuario) => html`
      <dl class="datos">
        <dt>Tiempo sin entrenar</dt><dd>${PAUSAS[usuario.pausa_entrenamiento]}</dd>
        <dt>Lesión o molestia</dt><dd>${[LESIONES[usuario.lesion], usuario.lesion_zona].filter(Boolean).join(" · ")}</dd>
      </dl>
      <label class="opcion"><input type="checkbox" name="confirmado" required /> Sí, siguen iguales</label>
      <p class="ayuda-corta">Si algo cambió, corrígelo en <a href="${usuario.rol === "entrenador" ? "./empezar.html" : "./perfil.html"}">${usuario.rol === "entrenador" ? "Mis datos para entrenar" : "Mi perfil"}</a> antes de seguir.</p>`,
    leer: (formulario) => {
      if (!formulario.confirmado.checked) throw new Error("Confirma tus datos para seguir.");
      return { datos_confirmados: true };
    },
  },
];

const paraDeportista = (d) => ({ tipo: "deportista", id: d.id, nombre: d.nombre, dias: d.dias_disponibles });

const cuerpoDelPlan = () => ({
  tipo: borrador.tipo,
  objetivo_principal: objetivos()[borrador.objetivo],
  fecha_inicio: borrador.fecha_inicio,
  fecha_torneo: borrador.objetivo === "torneo" ? borrador.fecha_torneo : null,
  semanas: borrador.objetivo === "torneo" ? null : borrador.semanas ?? null,
  dias_entrenamiento: borrador.dias,
  duracion_min: borrador.duracion_min,
  datos_confirmados: borrador.datos_confirmados,
  practicante_id: borrador.para.id ?? null,
  modelo: esPara("modelo") ? borrador.modelo : null,
});

const nombreDelPlan = (usuario) => {
  if (usuario.rol !== "entrenador" || !borrador.para) return "Crear un plan";
  return { mi: "Plan para mí", modelo: "Modelo", deportista: `Plan para ${borrador.para.nombre}` }[borrador.para.tipo];
};

function pintarPaso(usuario, indice) {
  const pasos = PASOS.filter((p) => !p.si || p.si(usuario));
  const paso = pasos[indice];
  pintar(html`
    <form id="form-paso" class="stack" novalidate>
      <p class="ayuda-corta">${nombreDelPlan(usuario)} · paso ${indice + 1}${borrador.para && ` de ${pasos.length}`}</p>
      <div class="avance"><span style="width:${Math.round(((indice + 1) / Math.max(pasos.length, 7)) * 100)}%"></span></div>
      <h1 tabindex="-1">${typeof paso.titulo === "function" ? paso.titulo() : paso.titulo}</h1>
      ${paso.pintar(usuario)}
      <p data-mensaje class="feedback-msg" aria-live="polite"></p>
      <div class="acciones">
        <button class="btn-primario">${indice + 1 < pasos.length ? "Siguiente" : "Ver cómo queda"}</button>
        <button type="button" class="btn-secundario" id="btn-atras">${indice > 0 ? "Atrás" : "Cancelar"}</button>
      </div>
    </form>`);
  const formulario = porId("form-paso");
  paso.alPintar?.(formulario);
  formulario.querySelector("h1").focus({ preventScroll: true });
  alPulsar(formulario, "#btn-atras", () => {
    if (indice > 0) return pintarPaso(usuario, indice - 1);
    window.location.href = borrador.fijo && esPara("deportista") ? `./entrenador.html?deportista=${borrador.para.id}` : "./planes.html";
  });
  alEnviar(formulario, async (datos) => {
    if (datos.tipo && datos.tipo !== borrador.tipo) delete borrador.semanas;
    Object.assign(borrador, paso.leer ? paso.leer(formulario, usuario) : datos);
    if (borrador.objetivo && !objetivos()[borrador.objetivo]) delete borrador.objetivo; // cambió para quién es
    const falta = usuario.rol === "entrenador" && esPara("mi") && faltaParaMi(usuario);
    if (falta) return pintarFalta(usuario, falta);
    if (indice + 1 < PASOS.filter((p) => !p.si || p.si(usuario)).length) return pintarPaso(usuario, indice + 1);
    pintarVistaPrevia(usuario, indice, await enviarAPI("POST", "/macrociclos/vista-previa", cuerpoDelPlan()));
  });
}

function pintarVistaPrevia(usuario, ultimoPaso, previa) {
  pintar(html`
    <p class="ayuda-corta">${nombreDelPlan(usuario)}</p>
    <h1>Así queda el ${TIPOS_PLAN[previa.tipo].toLowerCase()}</h1>
    <p>${rango(previa)} · ${previa.sesiones} sesiones</p>
    ${previa.avisos.map((a) => html`<p class="aviso">${a}</p>`)}
    ${previa.explicacion && html`<p class="ayuda-corta">${previa.explicacion}</p>`}
    ${previa.etapas.length > 1 && html`<h3>Etapas</h3><ul class="lista-vinetas">${previa.etapas.map((e) => html`<li>${e.nombre}: ${e.semanas} semanas</li>`)}</ul>`}
    <h3>Primera semana</h3>
    ${previa.primera_semana.map((s) => html`<details class="micro-card"><summary>${conMayuscula(nombreDia(s.fecha_sesion))} ${diaYMes(s.fecha_sesion)} · unos ${s.duracion_estimada} min</summary>
      <ul class="lista-simple">${s.ejercicios.map((e) => html`<li>${e.nombre}<br /><small>${textoTrabajoEjercicio(e)}</small></li>`)}</ul></details>`)}
    <form id="form-guardar" class="stack">
      <label>Nombre del ${esPara("modelo") ? "modelo" : "plan"} (opcional)<input name="titulo" maxlength="150" placeholder="${previa.titulo}" /></label>
      <button class="btn-primario">Guardar ${esPara("modelo") ? "modelo" : "plan"}</button>
      <button type="button" class="btn-secundario" id="btn-atras">Cambiar algo</button>
      <p data-mensaje class="feedback-msg" aria-live="polite"></p>
    </form>`);
  alPulsar(app(), "#btn-atras", () => pintarPaso(usuario, ultimoPaso));
  alEnviar(porId("form-guardar"), async ({ titulo }) => {
    const { macrociclo_id: id } = await enviarAPI("POST", "/macrociclos/generar", { ...cuerpoDelPlan(), titulo });
    sessionStorage.setItem("masciwondo_plan_nuevo", "[]");
    window.location.href = `./plan.html?id=${id}`;
    return "Plan guardado.";
  });
}

/** Si el enlace ya dice para quién es el plan, no se vuelve a preguntar. */
function elegirDestino(usuario) {
  const para = parametros.get("para");
  const pedido = deportistas.find((d) => String(d.id) === parametros.get("deportista"));
  if (para === "mi") borrador.para = { tipo: "mi", id: usuario.id };
  else if (para === "modelo") borrador.para = { tipo: "modelo" };
  else if (pedido && !pedido.impedimento_plan) borrador.para = paraDeportista(pedido);
  borrador.fijo = Boolean(borrador.para);
}

iniciarPagina(async (usuario) => {
  // Enlaces de antes: el plan ahora tiene su propia página.
  if (parametros.get("ver")) return window.location.replace(`./plan.html?id=${encodeURIComponent(parametros.get("ver"))}`);
  if (usuario.rol === "practicante" && parametros.get("nuevo") && !usuario.pasos.datos) {
    return window.location.replace("./empezar.html");
  }
  const esEntrenador = usuario.rol === "entrenador";
  const { macrociclos, tipos: disponibles, duraciones: opciones, opciones_modelo: paraModelo } = await peticionAPI("/macrociclos");
  if (!parametros.get("nuevo")) return pintarLista(usuario, macrociclos);
  tipos = disponibles;
  duraciones = opciones;
  opcionesModelo = paraModelo;
  const cuantos = Math.min(usuario.dias_disponibles ?? 3, DIAS_SUGERIDOS.length - 1);
  borrador = { duracion_min: opciones[0], dias: DIAS_SUGERIDOS[cuantos], modelo: {} };
  if (!esEntrenador) borrador.para = { tipo: "mi", id: usuario.id };
  else {
    if (esHabilitado(usuario)) ({ deportistas } = await peticionAPI("/deportistas"));
    elegirDestino(usuario);
  }
  const falta = (borrador.fijo || !esEntrenador) && esPara("mi") && faltaParaMi(usuario);
  if (falta) {
    borrador.fijo = false;
    return pintarFalta(usuario, falta);
  }
  pintarPaso(usuario, 0);
});
