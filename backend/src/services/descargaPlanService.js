// Descarga de un plan en PDF o Excel, para tenerlo sin internet. Solo lleva el entrenamiento:
// nada de lesiones, motivos, correo, nacimiento ni resultados del test.
const PDFDocument = require("pdfkit");
const escribirExcel = require("write-excel-file/node");
const { sesionesUnicas } = require("./planService");
const { errorHttp } = require("./sesionEjerciciosService");
const { hoyIso } = require("../../../shared/perfilDeportista");
const { AVISO_MODELO, prepararInforme, dibujarInforme, hojasInforme } = require("./informePlanService");
const { TIPOS_PLAN } = require("../../../shared/tiposPlan");

const MAXIMO_SESIONES = 400; // un año entrenando todos los días
const SEMANAS_POR_HOJA = 12; // con más semanas, el Excel trae una hoja por fase
const BLOQUES = { calentamiento: "Calentamiento", principal: "Parte principal", vuelta_calma: "Vuelta a la calma" };
const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const AVISO = "Los cambios que haga tu entrenador después de esa fecha no aparecen aquí.";

const enUTC = (iso) => new Date(`${iso}T00:00:00Z`);
const diaDe = (iso) => DIAS[enUTC(iso).getUTCDay()];
const mayuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const fechaLarga = (iso, opciones = { day: "numeric", month: "long", year: "numeric" }) =>
  enUTC(iso).toLocaleDateString("es", { timeZone: "UTC", ...opciones });
const sumarDias = (iso, n) => new Date(enUTC(iso).getTime() + n * 864e5).toISOString().slice(0, 10);

const estadoDe = (s) =>
  ({
    cumplida: s.rpe_reportado ? `Hecha, esfuerzo ${s.rpe_reportado}/10` : "Hecha",
    reemplazada: "Reemplazada por otra rutina",
    suspendida: "Suspendida",
    no_asistida: "No asistida",
  })[s.situacion] ?? "";

// Lo privado (motivos, notas y comentarios) no llega a los archivos.
const paraDescargar = ({ fecha_sesion, tipo_sesion, duracion_estimada, situacion, rpe_reportado, ejercicios }) => ({
  fecha_sesion, tipo_sesion, duracion_estimada, situacion, rpe_reportado, ejercicios,
});

/**
 * Solo lo que va en el archivo, por semanas. `semana` es el número o null para todo el plan.
 * `informe` ({ autor, anexo }) agrega lo del formato de informe.
 */
function prepararDescarga(plan, semana, informe = null) {
  const { macrociclo: p, mesociclos, microciclos } = plan;
  const elegidos = microciclos.filter((mi) => semana === null || mi.numero_semana === semana);
  if (elegidos.length === 0) throw errorHttp(404, "Ese plan no tiene esa semana");
  const sesiones = sesionesUnicas(plan);
  const semanas = elegidos.map((mi) => ({
    numero: mi.numero_semana,
    lunes: mi.fecha_lunes,
    suave: Boolean(mi.es_descarga),
    volumen: mi.volumen_carga,
    intensidad: mi.intensidad_carga,
    fase: mesociclos.find((me) => me.id === mi.mesociclo_id),
    sesiones: sesiones.filter((s) => s.microciclo_id === mi.id).map(paraDescargar),
  }));
  if (semanas.reduce((n, s) => n + s.sesiones.length, 0) > MAXIMO_SESIONES) {
    throw errorHttp(413, "El plan es muy largo para un solo archivo. Descarga una semana a la vez.");
  }
  return {
    titulo: p.titulo,
    tipo: `${TIPOS_PLAN[p.tipo]?.nombre ?? "Plan"}${p.es_modelo && !informe ? " · Modelo" : ""}`,
    esModelo: p.es_modelo,
    informe: informe ? prepararInforme(plan, semanas, informe) : null,
    deportista: p.deportista_nombre,
    objetivo: p.objetivo_principal,
    inicio: p.fecha_inicio,
    fin: p.fecha_fin,
    fases: mesociclos,
    semanas,
    completo: semana === null,
    descargado: hoyIso(),
  };
}

/** Sin tildes ni símbolos, para que el nombre sirva en cualquier equipo. */
function nombreArchivo({ titulo, semanas, completo, informe }, extension) {
  const palabras = titulo.replace(/ñ/g, "ni").normalize("NFD").replace(/[\u0300-\u036f]/g, "").match(/[a-zA-Z0-9]+/g) ?? [];
  let limpio = "";
  for (const palabra of palabras) {
    if (limpio.length + palabra.length > 40) break; // nombres cortos, sin palabras partidas
    limpio += limpio ? `-${palabra}` : palabra;
  }
  const parte = informe ? "informe" : completo ? "completo" : `semana-${semanas[0].numero}`;
  return `${["MasCiWondo", limpio || "Plan", parte].join("-")}.${extension}`;
}

// --- PDF ---

const MARGEN = 36;
const ANCHO = 595.28 - MARGEN * 2;
const COLOR = { azul: "#0b4ea2", suave: "#e8f0fa", tinta: "#12161c", gris: "#4a5362", borde: "#c3cad4" };
const COLUMNAS = [
  ["Ejercicio", 251], ["Series", 42], ["Repeticiones o tiempo", 104], ["Pausa", 50], ["Intensidad", 76],
];
const RELLENO = 5;

// Las letras incluidas en todo lector de PDF cubren el español, pero no los emojis.
const imprimible = (texto) =>
  String(texto ?? "")
    .replace(/[\u2010-\u2012\u2212]/g, "-")
    .replace(/[^\n\x20-\x7e\u00a0-\u00ff\u2013\u2014\u2018\u2019\u201c\u201d\u2022\u2026\u20ac]/g, "");

function crearPdf(datos) {
  // Un modelo no lo entrena nadie: va sin casillas de "hecho". Un informe tampoco las lleva.
  const conCasillas = !datos.esModelo && !datos.informe;
  const aviso = datos.esModelo ? AVISO_MODELO : datos.informe ? "" : AVISO;
  const doc = new PDFDocument({
    size: "A4",
    margins: { top: MARGEN, left: MARGEN, right: MARGEN, bottom: 0 },
    bufferPages: true,
    lang: "es",
    info: { Title: imprimible(datos.titulo), Author: "MasCiWondo" },
  });
  const fin = doc.page.height - 52; // debajo va el pie
  const alturas = new Map();
  const letra = (negrita, tamano, color = COLOR.tinta) =>
    doc.font(negrita ? "Helvetica-Bold" : "Helvetica").fontSize(tamano).fillColor(color);
  // Los mismos textos se repiten en todo el plan: medirlos una vez ahorra casi todo el tiempo.
  const alto = (texto, ancho, negrita, tamano) => {
    const clave = `${negrita}|${tamano}|${ancho}|${texto}`;
    if (!alturas.has(clave)) {
      letra(negrita, tamano);
      alturas.set(clave, doc.heightOfString(texto, { width: ancho }));
    }
    return alturas.get(clave);
  };
  const escribir = (texto, x, y, ancho, { negrita = false, tamano = 10, color, ...mas } = {}) =>
    letra(negrita, tamano, color).text(texto, x, y, { width: ancho, ...mas });
  const parrafo = (texto, opciones = {}) => {
    escribir(imprimible(texto), MARGEN, doc.y, ANCHO, opciones);
    doc.y += (opciones.tamano ?? 10) * 0.35;
  };
  const casilla = (x, y) => doc.rect(x, y, 11, 11).lineWidth(1).strokeColor(COLOR.tinta).stroke();

  function encabezadoColumnas(y) {
    doc.rect(MARGEN, y, ANCHO, 18).fill(COLOR.suave);
    let x = MARGEN;
    for (const [titulo, ancho] of COLUMNAS) {
      escribir(titulo, x + RELLENO, y + 5, ancho - RELLENO, { negrita: true, tamano: 9, lineBreak: false });
      x += ancho;
    }
    return y + 18;
  }

  const nuevaPagina = () => { doc.addPage(); doc.y = MARGEN; };
  const espacio = (necesario) => { if (doc.y + necesario > fin) nuevaPagina(); };

  function encabezadoDia(s, y, continua, sinFecha) {
    doc.rect(MARGEN, y, ANCHO, 24).fill(COLOR.azul);
    const fecha = sinFecha ? "" : ` ${fechaLarga(s.fecha_sesion, { day: "numeric", month: "long" })}`;
    const texto = `${mayuscula(diaDe(s.fecha_sesion))}${fecha}${continua ? " (continúa)" : ""}`;
    escribir(texto, MARGEN + 8, y + 6, 215, { negrita: true, tamano: 12, color: "#fff", lineBreak: false });
    const detalle = [s.tipo_sesion, s.duracion_estimada && `unos ${s.duracion_estimada} min`].filter(Boolean).join(" · ");
    escribir(imprimible(detalle), MARGEN + 225, y + 7, ANCHO - 233, { tamano: 10, color: "#fff", align: "right", lineBreak: false });
    return encabezadoColumnas(y + 24);
  }

  // `compacto`: sin fecha, guía técnica ni video, para la semana tipo de un informe.
  const sangria = conCasillas ? 17 : 0;
  function dia(s, { compacto = false } = {}) {
    const filas = [];
    let bloque = null;
    for (const e of s.ejercicios) {
      if (e.bloque !== bloque) filas.push({ bloque: BLOQUES[(bloque = e.bloque)] });
      const celdas = [
        e.ejercicio_nombre, e.series, e.repeticiones_o_tiempo, e.pausa_seg ? `${e.pausa_seg} s` : "-", e.porcentaje_intensidad || "-",
      ].map(imprimible);
      const guia = compacto ? "" : imprimible(e.correccion_tecnica);
      const ancho = COLUMNAS[0][1] - RELLENO * 2 - sangria;
      const altoNombre = alto(celdas[0], ancho, true, 10);
      const altoGuia = guia ? alto(guia, ancho, false, 9) + 2 : 0;
      const video = !compacto && /^https:\/\//.test(e.video_url ?? "") ? e.video_url : null;
      filas.push({
        celdas, guia, ancho, altoNombre, altoGuia, video,
        alto: Math.max(
          altoNombre + altoGuia + (video ? 13 : 0),
          ...celdas.slice(1).map((t, i) => alto(t, COLUMNAS[i + 1][1] - RELLENO * 2, false, 10))
        ) + RELLENO * 2,
      });
    }
    // El título no se queda solo al final de la página.
    const minimo = 42 + 16 + (filas[1]?.alto ?? 0) + (filas[2] ? 30 : 0);
    let y = doc.y;
    if (y + minimo > fin) { doc.addPage(); y = MARGEN; }
    y = encabezadoDia(s, y, false, compacto);
    const pasarPagina = () => { doc.addPage(); y = encabezadoDia(s, MARGEN, true, compacto); };

    filas.forEach((f, i) => {
      if (f.bloque) {
        if (y + 16 + (filas[i + 1]?.alto ?? 0) > fin) pasarPagina();
        escribir(f.bloque, MARGEN + RELLENO, y + 5, ANCHO, { negrita: true, tamano: 9, color: COLOR.azul, lineBreak: false });
        y += 16;
        return;
      }
      if (y + f.alto > fin) pasarPagina();
      if (conCasillas) casilla(MARGEN + RELLENO, y + RELLENO);
      const xNombre = MARGEN + RELLENO + sangria;
      escribir(f.celdas[0], xNombre, y + RELLENO, f.ancho, { negrita: true });
      if (f.guia) escribir(f.guia, xNombre, y + RELLENO + f.altoNombre + 2, f.ancho, { tamano: 9, color: COLOR.gris });
      if (f.video) {
        escribir("Ver video (necesita internet)", xNombre, y + RELLENO + f.altoNombre + f.altoGuia + 2, f.ancho, {
          tamano: 9, color: COLOR.azul, link: f.video, underline: true,
        });
      }
      let x = MARGEN + COLUMNAS[0][1];
      f.celdas.slice(1).forEach((texto, c) => {
        const ancho = COLUMNAS[c + 1][1];
        escribir(texto, x + RELLENO, y + RELLENO, ancho - RELLENO * 2);
        x += ancho;
      });
      y += f.alto;
      doc.moveTo(MARGEN, y).lineTo(MARGEN + ANCHO, y).lineWidth(0.5).strokeColor(COLOR.borde).stroke();
    });

    if (!conCasillas) {
      doc.y = y + 14;
      return;
    }
    if (y + 26 > fin) pasarPagina();
    const estado = estadoDe(s);
    if (estado) escribir(estado, MARGEN + RELLENO, y + 8, ANCHO, { negrita: true, lineBreak: false });
    else {
      casilla(MARGEN + RELLENO, y + 7);
      escribir("Hecho", MARGEN + RELLENO + 17, y + 8, 60, { lineBreak: false });
      escribir("Esfuerzo (1 a 10): ______     Notas: ______________________________", MARGEN + 90, y + 8, ANCHO - 90, { lineBreak: false });
    }
    doc.y = y + 34;
  }

  function semana(w) {
    parrafo(`Semana ${w.numero}: del ${fechaLarga(w.lunes, { day: "numeric", month: "long" })} al ${fechaLarga(sumarDias(w.lunes, 6))}`, { negrita: true, tamano: 16 });
    parrafo([w.fase?.fase, w.suave && "semana más suave"].filter(Boolean).join(" · "), { tamano: 11, color: COLOR.gris });
    const conSesion = new Set(w.sesiones.map((s) => s.fecha_sesion));
    const descanso = Array.from({ length: 7 }, (_, i) => sumarDias(w.lunes, i))
      .filter((f) => f >= datos.inicio && f <= datos.fin && !conSesion.has(f))
      .map(diaDe);
    if (descanso.length > 0) parrafo(`Descanso: ${new Intl.ListFormat("es").format(descanso)}.`, { tamano: 11 });
    doc.y += 6;
    w.sesiones.forEach(dia);
  }

  function cuerpo() {
    parrafo(`MasCiWondo · ${datos.tipo}`, { negrita: true, tamano: 11, color: COLOR.azul });
    parrafo(datos.titulo, { negrita: true, tamano: 22 });
    if (datos.deportista) parrafo(`Deportista: ${datos.deportista}`, { tamano: 11 });
    parrafo(`Fechas: del ${fechaLarga(datos.inicio)} al ${fechaLarga(datos.fin)}`, { tamano: 11 });
    if (datos.objetivo) parrafo(`Objetivo: ${datos.objetivo}`, { tamano: 11 });
    parrafo(`Descargado el ${fechaLarga(datos.descargado)}. ${aviso} Los videos necesitan internet; lo demás no.`, { tamano: 10, color: COLOR.gris });
    if (datos.completo && datos.fases.length > 1) {
      doc.y += 8;
      parrafo("Fases", { negrita: true, tamano: 14 });
      datos.fases.forEach((f, i) => parrafo(`${i + 1}. ${f.fase}: ${f.semanas_duracion} ${f.semanas_duracion === 1 ? "semana" : "semanas"}`, { tamano: 11 }));
    }
    doc.y += 10;
    datos.semanas.forEach((w, i) => {
      if (i > 0 || (datos.completo && datos.fases.length > 1)) { doc.addPage(); doc.y = MARGEN; }
      semana(w);
    });
  }

  if (datos.informe) {
    dibujarInforme({ doc, parrafo, escribir, alto, imprimible, espacio, nuevaPagina, dia, semana, fechaLarga, MARGEN, ANCHO, COLOR }, datos);
  } else cuerpo();

  const { count } = doc.bufferedPageRange();
  for (let i = 0; i < count; i++) {
    doc.switchToPage(i);
    const y = doc.page.height - 34;
    escribir(`Descargado el ${fechaLarga(datos.descargado)}. ${aviso}`, MARGEN, y, ANCHO - 90, { tamano: 8.5, color: COLOR.gris, lineBreak: false });
    escribir(`${i + 1} de ${count}`, MARGEN + ANCHO - 80, y, 80, { tamano: 8.5, color: COLOR.gris, align: "right", lineBreak: false });
  }
  return new Promise((listo, fallo) => {
    const partes = [];
    doc.on("data", (parte) => partes.push(parte));
    doc.on("end", () => listo(Buffer.concat(partes)));
    doc.on("error", fallo);
    doc.end();
  });
}

// --- Excel ---

const HOJA = [
  ["Semana", 9], ["Fecha", 12], ["Día", 11], ["Sesión", 24], ["Minutos", 9], ["Parte", 17], ["Ejercicio", 42], ["Series", 8],
  ["Repeticiones o tiempo", 23], ["Pausa (s)", 10], ["Intensidad", 12], ["Corrección técnica", 60], ["Video (necesita internet)", 34],
  ["Hecho", 9], ["Esfuerzo (1 a 10)", 17],
];
// Todo texto se guarda con tipo y formato de texto: Excel nunca lo lee como fórmula.
const celdaTexto = (valor, estilo) =>
  valor === null || valor === undefined || valor === ""
    ? null
    : { value: String(valor), type: String, format: "@", wrap: true, alignVertical: "top", ...estilo };
const celdaNumero = (valor) =>
  valor === null || valor === undefined ? null : { value: Number(valor), type: Number, alignVertical: "top" };
const celdaFecha = (iso) => ({ value: enUTC(iso), type: Date, format: "dd/mm/yyyy", alignVertical: "top", align: "left" });
const TITULO = { fontWeight: "bold", backgroundColor: COLOR.azul, textColor: "#ffffff" };

const filasDeSemana = (w) =>
  w.sesiones.flatMap((s) =>
    s.ejercicios.map((e) => [
      celdaNumero(w.numero), celdaFecha(s.fecha_sesion), celdaTexto(mayuscula(diaDe(s.fecha_sesion))), celdaTexto(s.tipo_sesion),
      celdaNumero(s.duracion_estimada), celdaTexto(BLOQUES[e.bloque]), celdaTexto(e.ejercicio_nombre, { fontWeight: "bold" }),
      celdaNumero(e.series), celdaTexto(e.repeticiones_o_tiempo), celdaNumero(e.pausa_seg), celdaTexto(e.porcentaje_intensidad),
      celdaTexto(e.correccion_tecnica), celdaTexto(e.video_url), celdaTexto(s.situacion === "cumplida" ? "Sí" : null),
      celdaNumero(s.rpe_reportado),
    ])
  );

// Sin las columnas de "Hecho" y "Esfuerzo", para los modelos y los informes.
const SIN_REPORTE = HOJA.length - 2;

const nombreHoja = (texto) => texto.replace(/[[\]:*?/\\]/g, " ").slice(0, 31);

async function crearExcel(datos) {
  const columnas = datos.esModelo || datos.informe ? HOJA.slice(0, SIN_REPORTE) : HOJA;
  const filas = (w) => filasDeSemana(w).map((fila) => fila.slice(0, columnas.length));
  const opciones = { fontFamily: "Calibri", fontSize: 12 };
  if (datos.informe) {
    const celdas = { texto: celdaTexto, numero: celdaNumero, fecha: celdaFecha, TITULO, filasDeSemana: filas, columnasPlan: columnas };
    return escribirExcel(hojasInforme(datos, celdas), opciones).toBuffer();
  }
  const hoja = (nombre, semanas) => {
    const data = [columnas.map(([titulo]) => celdaTexto(titulo, TITULO)), ...semanas.flatMap(filas)];
    return {
      sheet: nombreHoja(nombre),
      data,
      columns: columnas.map(([, width]) => ({ width })),
      stickyRowsCount: 1,
      autoFilter: { from: { row: 1, column: 1 }, to: { row: data.length, column: columnas.length } },
      orientation: "landscape",
    };
  };
  const porFase = datos.semanas.length > SEMANAS_POR_HOJA;
  const hojas = porFase
    ? datos.fases.map((f, i) => hoja(`Fase ${i + 1} ${f.fase}`, datos.semanas.filter((w) => w.fase?.id === f.id)))
    : datos.semanas.map((w) => hoja(`Semana ${w.numero}`, [w]));
  const dato = (nombre, celda) => [celdaTexto(nombre, { fontWeight: "bold" }), celda];
  const resumen = [
    [celdaTexto("Plan", TITULO), celdaTexto(datos.titulo, TITULO)],
    dato("Tipo", celdaTexto(datos.tipo)),
    datos.deportista && dato("Deportista", celdaTexto(datos.deportista)),
    dato("Objetivo", celdaTexto(datos.objetivo)),
    dato("Empieza", celdaFecha(datos.inicio)),
    dato("Termina", celdaFecha(datos.fin)),
    dato("Semanas en este archivo", { ...celdaNumero(datos.semanas.length), align: "left" }),
    dato("Descargado el", celdaFecha(datos.descargado)),
    dato("Ten en cuenta", celdaTexto(datos.esModelo ? AVISO_MODELO : AVISO)),
    ...datos.fases.map((f, i) => dato(`Fase ${i + 1}`, celdaTexto(`${f.fase}: ${f.semanas_duracion} ${f.semanas_duracion === 1 ? "semana" : "semanas"}`))),
  ].filter(Boolean);
  return escribirExcel([{ sheet: "Resumen", data: resumen, columns: [{ width: 26 }, { width: 70 }] }, ...hojas], opciones).toBuffer();
}

const FORMATOS = {
  pdf: { crear: crearPdf, extension: "pdf", mime: "application/pdf" },
  excel: { crear: crearExcel, extension: "xlsx", mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" },
};

module.exports = { FORMATOS, prepararDescarga, nombreArchivo };
