// Utilidades de pantalla compartidas por la web y el móvil.
function escaparHTML(texto) {
  return String(texto ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Plantilla html`...`: escapa todo lo que se inserta, salvo otras plantillas html`...`.
 * null, undefined y false no dejan nada.
 */
class HtmlSeguro {
  constructor(texto) {
    this.texto = texto;
  }
  toString() {
    return this.texto;
  }
}

function insertarEnHtml(valor) {
  if (valor instanceof HtmlSeguro) return valor.texto;
  if (Array.isArray(valor)) return valor.map(insertarEnHtml).join("");
  return valor === false ? "" : escaparHTML(valor);
}

const html = (partes, ...valores) =>
  new HtmlSeguro(partes.reduce((todo, parte, i) => todo + insertarEnHtml(valores[i - 1]) + parte));

const opcionesHtml = (opciones, elegida, vacia) =>
  html`${vacia !== undefined && html`<option value="">${vacia}</option>`}${Object.entries(opciones).map(
    ([valor, texto]) =>
      html`<option value="${valor}" ${String(elegida ?? "") === valor && html`selected`}>${texto}</option>`
  )}`;

const porId = (id) => document.getElementById(id);

function mostrarMensaje(elemento, texto, esError = false) {
  if (!elemento) return;
  elemento.textContent = texto;
  elemento.classList.toggle("error", esError);
}

function textoError({ validity, type, min, max, minLength }) {
  if (validity.valueMissing && type === "checkbox") return "Marca esta casilla para seguir.";
  if (validity.valueMissing) return "Completa este campo.";
  if (validity.typeMismatch && type === "email") return "Escribe un correo válido, por ejemplo nombre@correo.com.";
  if (validity.tooShort) return `Escribe al menos ${minLength} caracteres.`;
  if (validity.rangeOverflow) return type === "date" ? "La fecha no puede ser futura." : `El máximo es ${max}.`;
  if (validity.rangeUnderflow) return type === "date" ? "La fecha ya pasó." : `El mínimo es ${min}.`;
  return "Revisa este campo.";
}

// Escribe el error junto a su campo y lleva la pantalla hasta allí.
function marcarError(campo, texto) {
  campo.setAttribute("aria-invalid", "true");
  const nota = document.createElement("small");
  nota.className = "error-campo";
  nota.textContent = texto;
  campo.after(nota);
}

function limpiarErrores(formulario) {
  formulario.querySelectorAll(".error-campo").forEach((nota) => nota.remove());
  formulario.querySelectorAll("[aria-invalid]").forEach((campo) => campo.removeAttribute("aria-invalid"));
}

// En los formularios con `novalidate` reemplaza los avisos del navegador, que duran poco.
function revisarCampos(formulario) {
  const malos = [...formulario.elements].filter((campo) => campo.willValidate && !campo.checkValidity());
  malos.forEach((campo) => marcarError(campo, textoError(campo)));
  malos[0]?.focus();
  if (malos.length > 0) throw new Error("Revisa los campos marcados en rojo.");
}

// Casilla para ver lo que se escribe en los campos de contraseña del formulario.
const htmlVerClave = () => html`<label class="opcion"><input type="checkbox" data-ver-clave /> Ver lo que escribo</label>`;
function activarVerClave(formulario) {
  const claves = formulario.querySelectorAll("input[type=password]");
  formulario.querySelector("[data-ver-clave]").addEventListener("change", ({ target }) =>
    claves.forEach((campo) => (campo.type = target.checked ? "text" : "password"))
  );
}
// --- Privacidad ---
const enlacePrivacidad = () => /\/mobile\//.test(window.location.pathname) ? "../web/privacidad.html" : "./privacidad.html";
const htmlAceptaPrivacidad = () => html`<label class="opcion"><input type="checkbox" name="acepta_privacidad" required />
  <span>Leí el <a href="${enlacePrivacidad()}" target="_blank" rel="noopener">aviso de privacidad</a> y acepto que se guarden mis datos, incluidos los de lesiones.</span></label>`;
const htmlAcudiente = () => html`
  <p>Eres menor de 18 años. Pídele a tu mamá, tu papá o tu acudiente que lea el
    <a href="${enlacePrivacidad()}" target="_blank" rel="noopener">aviso de privacidad</a> y complete esto.</p>
  <label>Nombre del adulto responsable<input name="acudiente_nombre" maxlength="120" autocomplete="off" required /></label>
  <label class="opcion"><input type="checkbox" name="acudiente_autoriza" required />
    <span>Soy su mamá, su papá o su acudiente y autorizo que use el programa y que se guarden sus datos.</span></label>`;
const esMenorDeEdad = (nacimiento) => Boolean(nacimiento) && !yaCumplio(nacimiento, 18);

/** Muestra el permiso del adulto solo cuando la fecha escrita es de un menor de edad. */
function activarAcudiente(campoFecha, bloque, yaDado) {
  const revisar = () => {
    bloque.hidden = bloque.disabled = yaDado || !esMenorDeEdad(campoFecha.value);
  };
  campoFecha.addEventListener("change", revisar);
  revisar();
}
const conPermiso = (datos) => ({ ...datos, acudiente_autoriza: datos.acudiente_autoriza === "on" });

function exigirClavesIguales(formulario) {
  if (formulario.nueva.value === formulario.repetida.value) return;
  marcarError(formulario.repetida, "No es igual a la contraseña nueva.");
  throw new Error("Las dos contraseñas nuevas no coinciden.");
}

// Envía un formulario sin recargar: bloquea el botón y muestra el resultado o el error.
function alEnviar(formulario, accion) {
  formulario?.addEventListener("submit", async (evento) => {
    evento.preventDefault();
    const boton = evento.submitter;
    const mensaje = formulario.querySelector("[data-mensaje]");
    if (boton) boton.disabled = true;
    mostrarMensaje(mensaje, "Guardando...");
    try {
      limpiarErrores(formulario);
      if (formulario.noValidate) revisarCampos(formulario);
      const datos = Object.fromEntries(new FormData(formulario));
      mostrarMensaje(mensaje, (await accion(datos)) || "");
    } catch (error) {
      mostrarMensaje(mensaje, error.message, true);
    } finally {
      if (boton) boton.disabled = false;
    }
  });
}

const alPulsar = (contenedor, selector, accion) =>
  contenedor?.querySelectorAll(selector).forEach((boton) => {
    boton.addEventListener("click", async () => {
      boton.disabled = true;
      try {
        await accion(boton);
      } catch (error) {
        alert(error.message);
      } finally {
        boton.disabled = false;
      }
    });
  });

// Hoy en la misma zona horaria que usa el servidor (shared/configEntrenamiento.js).
const hoyLocal = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Bogota",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

function sumarDias(fechaIso, dias) {
  const fecha = new Date(`${fechaIso}T00:00:00Z`);
  fecha.setUTCDate(fecha.getUTCDate() + dias);
  return fecha.toISOString().slice(0, 10);
}

function fechaCorta(fechaIso) {
  if (!fechaIso) return "—";
  return new Date(`${String(fechaIso).slice(0, 10)}T00:00:00Z`).toLocaleDateString("es", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

const fechaHora = (valor) =>
  valor ? new Date(valor).toLocaleString("es", { dateStyle: "medium", timeStyle: "short" }) : "—";

// Iconos dibujados aquí mismo, para no depender de otra página.
const DIBUJOS = {
  cinturon: '<path d="M2 9h7.5M14.5 9H22M2 13h6.5M15.5 13H22M9 7.5h6v7H9zM10 14.5 7 22M14 14.5l3 7.5"/>',
  inicio: '<path d="M3 11 12 4l9 7M6 9.5V20h12V9.5M10 20v-6h4v6"/>',
  plan: '<path d="M4 5h16v16H4zM4 10h16M8 3v4M16 3v4M8 14h3M8 17h6"/>',
  registrar: '<path d="M12 5v14M5 12h14"/>',
  reloj: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M10 2h4"/>',
  compartir: '<circle cx="6" cy="12" r="2.5"/><circle cx="17" cy="6" r="2.5"/><circle cx="17" cy="18" r="2.5"/><path d="m8.3 10.8 6.400-3.5M8.3 13.2l6.400 3.5"/>',
  persona: '<circle cx="12" cy="8" r="4"/><path d="M4 21c.8-4.5 4-6.5 8-6.5s7.2 2 8 6.5"/>',
  grupo: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-4 3-6 6.5-6s5.900 2 6.5 6M15.5 5a3.5 3.5 0 0 1 0 6.5M18 14.5c2 .8 3.2 2.700 3.5 5.5"/>',
  revisar: '<path d="M5 4h14v17H5zM9 2.5h6V6H9zM8.5 13l2.5 2.5 4.5-5"/>',
  escudo: '<path d="M12 3 5 6v5c0 5 3 8.5 7 10 4-1.5 7-5 7-10V6zM9 12l2.2 2.2L15 10"/>',
  salir: '<path d="M10 4H4v16h6M15 8l4 4-4 4M19 12H9"/>',
  hecho: '<path d="m4 12.5 5 5L20 6.5"/>',
  pendiente: '<circle cx="12" cy="12" r="8.5"/>',
  sin_reporte: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v5M12 16v.1"/>',
  fallo: '<path d="M6 6l12 12M18 6 6 18"/>',
  pausa: '<path d="M8 5v14M16 5v14"/>',
  cambio: '<path d="M4 9h14l-4-4M20 15H6l4 4"/>',
  lapiz: '<path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4"/>',
  baja: '<path d="M4 6l6 6 3-3 7 8M20 11v6h-6"/>',
  descanso: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z"/>',
  imprimir: '<path d="M7 9V3h10v6M7 17H4V9h16v8h-3M7 14h10v7H7z"/>',
  descargar: '<path d="M12 3v12M7 10.5l5 5 5-5M4 20h16"/>',
  anterior: '<path d="m15 5-7 7 7 7"/>',
  siguiente: '<path d="m9 5 7 7-7 7"/>',
};
const icono = (nombre) => new HtmlSeguro(`<svg class="icono" viewBox="0 0 24 24" aria-hidden="true">${DIBUJOS[nombre]}</svg>`);

// Color del cinturón según el código de shared/grados.js. Dos colores: puntas y poom.
const TELAS = { blanco: "#ffffff", amarillo: "#f5c518", verde: "#1f8a4c", azul: "#1d5fc4", rojo: "#c8102e", negro: "#15181d" };
const CINTURONES = {
  "10gup": ["blanco"], "9gup": ["blanco", "amarillo"], "8gup": ["amarillo"], "7gup": ["amarillo", "verde"], "6gup": ["verde"],
  "5gup": ["verde", "azul"], "4gup": ["azul"], "3gup": ["azul", "rojo"], "2gup": ["rojo"], "1gup": ["rojo", "negro"],
};
function franjaCinturon({ grado, grado_nombre: nombre }) {
  if (!grado) return html`<span class="con-franja nombre-grado">${nombre ?? "Grado sin registrar"}</span>`;
  const esPoom = grado.includes("poom");
  const [uno, dos = uno] = esPoom ? ["rojo", "negro"] : CINTURONES[grado] ?? ["negro"];
  const danes = grado.endsWith("dan") ? Number.parseInt(grado, 10) : 0;
  return html`<span class="con-franja"><span class="franja ${esPoom && "mitades"}" style="--c1:${TELAS[uno]};--c2:${TELAS[dos]}" aria-hidden="true">${Array.from({ length: danes }, () => html`<i></i>`)}</span><span class="nombre-grado">${nombre}</span></span>`;
}

/** Cómo está una sesión, con icono y texto. Primero la situación y luego lo que le cambiaron. */
function estadosSesion(s, hoy = hoyLocal()) {
  const estados = [];
  const agregar = (dibujo, texto, tono = "") => estados.push(html`<span class="estado ${tono}">${icono(dibujo)}${texto}</span>`);
  if (!s.solo_plan && !s.es_modelo) {
    if (s.situacion === "cumplida") agregar("hecho", s.rpe_reportado ? `Hecha, esfuerzo ${s.rpe_reportado}/10` : "Hecha", "bien");
    else if (s.situacion === "reemplazada") agregar("cambio", "Reemplazada por rutina", "bien");
    else if (s.situacion === "no_asistida") agregar("fallo", "No asistida", "mal");
    else if (s.situacion !== "suspendida") agregar(...(s.fecha_sesion < hoy ? ["sin_reporte", "Sin reporte"] : ["pendiente", "Pendiente"]));
  }
  if (s.situacion === "suspendida") agregar("pausa", "Suspendida", "cuidado");
  else if (s.modificada_en) agregar("lapiz", s.es_modelo ? "Modificada" : s.modificada_por && s.modificada_por === s.deportista_id ? "Modificada por el deportista" : "Modificada por el entrenador", "info");
  if (s.aligerada || s.tipo_plan === "alternativa_ligera") agregar("baja", "Aligerada", "cuidado");
  return html`<span class="estados">${estados}</span>`;
}

const NOMBRES_DIA = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const nombreDia = (fechaIso) => NOMBRES_DIA[new Date(`${fechaIso}T00:00:00Z`).getUTCDay()];
const diaYMes = (fechaIso) =>
  new Date(`${fechaIso}T00:00:00Z`).toLocaleDateString("es", { timeZone: "UTC", day: "numeric", month: "long" });
const conMayuscula = (texto) => texto.charAt(0).toUpperCase() + texto.slice(1);
const barraAvance = (hechas, total, que) => html`<div class="avance" role="progressbar" aria-label="${que}" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${hechas}"><span style="width:${total > 0 ? Math.round((hechas / total) * 100) : 0}%"></span></div>`;
const vacioCon = (texto, enlace) => html`<div class="vacio"><p>${texto}</p>${enlace}</div>`;

const MODALIDADES = { kyorugi: "Kyorugi", poomsae: "Poomsae", mixto: "Mixto" };
const NIVELES = { iniciacion: "Iniciación", intermedio: "Intermedio", competitivo: "Competitivo" };
const PAUSAS = {
  activo: "Entreno ahora",
  menos_3m: "Menos de 3 meses",
  "3_12m": "De 3 a 12 meses",
  mas_1a: "Más de 1 año",
};
const LESIONES = { no: "No", molestia: "Molestia leve", lesion: "Lesión" };
const DISPONIBILIDADES = {
  disponible: "Disponible",
  con_restriccion: "Con restricción",
  bloqueado: "Bloqueado",
};
// Columnas del test inicial: nombre y unidad.
const RESULTADOS_TEST = {
  flexiones: ["Flexiones en 1 min", ""],
  sentadillas: ["Sentadillas en 1 min", ""],
  plancha_seg: ["Plancha", " s"],
  flexibilidad_cm: ["Flexibilidad", " cm"],
  patadas: ["Patadas alternadas", ""],
  patadas_izq: ["Patadas izquierda", ""],
  patadas_der: ["Patadas derecha", ""],
  salto_cm: ["Salto", " cm"],
};
// Los tests de la forma anterior medían las flexiones sin límite de tiempo.
const resultadosDe = (t) =>
  Object.entries(RESULTADOS_TEST)
    .filter(([campo]) => t[campo] !== null && t[campo] !== undefined)
    .map(([campo, [nombre, unidad]]) => ({
      campo, unidad, nombre: t.anterior && campo === "flexiones" ? "Flexiones sin límite de tiempo" : nombre,
    }));
const AVISOS_TEST = {
  primero: "Haz tu test inicial: así los próximos planes se ajustan mejor a ti.",
  repetir: "Ya pasaron más de 6 semanas desde tu test. Repítelo para ver cómo cambiaste.",
  cambio: "Mejoramos la forma de medir el test. Repítelo para que tus próximos planes se ajusten mejor a ti.",
};
const TIPOS_PLAN = { macrociclo: "Macrociclo", mesociclo: "Mesociclo", microciclo: "Microciclo" };
const MOTIVOS_RUTINA = {
  fuera_dojang: "Fuera del dojang",
  no_pude_asistir: "No pude asistir",
  extra: "Extra",
};
const SITUACIONES = {
  cumplida: "Cumplida",
  no_asistida: "No asistida",
  reemplazada: "Reemplazada por rutina",
  suspendida: "Suspendida",
  sin_reporte: "Sin reporte",
};

const textoTrabajoEjercicio = (e) =>
  [e.series && `${e.series} ${Number(e.series) === 1 ? "serie" : "series"}`, e.repeticiones_o_tiempo].filter(Boolean).join(" × ");

// ¿Quien nació en `nacimiento` ya tiene `edad` años? El día del cumpleaños ya cuenta.
function yaCumplio(nacimiento, edad) {
  const [anio, ...resto] = nacimiento.split("-");
  return [Number(anio) + edad, ...resto].join("-") <= hoyLocal();
}

/**
 * Llena la lista de grados según la fecha de nacimiento y la actualiza cuando cambia.
 * Los que no corresponden a la edad no aparecen; el servidor aplica la misma regla.
 */
async function llenarGrados(lista, campoFecha, elegido = "") {
  const reglas = await peticionAPI("/auth/grados");
  const { grados } = reglas;
  const nota = document.createElement("small");
  nota.setAttribute("aria-live", "polite");
  lista.after(nota);
  const yaCumple = (edad) => yaCumplio(campoFecha.value, edad);
  const avisar = () => {
    const grado = grados.find((g) => g.codigo === lista.value);
    nota.textContent =
      grado?.edad_habitual && !yaCumple(grado.edad_habitual) ? "Poco habitual a tu edad: verifica tu grado." : "";
  };
  const actualizar = () => {
    const opciones = grados.filter(
      (g) => campoFecha.value && (!g.desde || yaCumple(g.desde)) && !(g.hasta && yaCumple(g.hasta))
    );
    lista.innerHTML = opcionesHtml(
      Object.fromEntries(opciones.map((g) => [g.codigo, g.nombre])),
      lista.value || elegido,
      campoFecha.value ? "Elige tu grado" : "Primero escribe tu fecha de nacimiento"
    );
    lista.dispatchEvent(new Event("change"));
  };
  lista.addEventListener("change", avisar);
  campoFecha.addEventListener("change", actualizar);
  actualizar();
  return reglas;
}
