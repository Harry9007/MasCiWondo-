// Formato de informe de un plan: para los modelos de un entrenador y para su propio plan.
// Aquí está el contenido; descargaPlanService.js pone el papel (PDF) y el libro (Excel).
const { errorHttp } = require("./sesionEjerciciosService");
const { texto } = require("./validacion");
const { NIVELES, MODALIDADES, SUPUESTO } = require("./modeloService");
const { nombreGrado } = require("../../../shared/grados");
const { calcularEdad } = require("../../../shared/perfilDeportista");

const LARGO_OBSERVACIONES = 3000;
const SOBRE_LAS_CARGAS =
  "El volumen y la intensidad son porcentajes de referencia: 100 es la mayor carga prevista. Las cargas se ajustan a cada persona.";
const AVISO_MODELO = "Es un modelo: antes de usarlo, las cargas se ajustan a cada persona.";

const FASES = {
  acumulacion: ["Construir la base física y técnica", "Se trabaja con más cantidad que intensidad para ganar resistencia, fuerza general y una técnica limpia."],
  transformacion: ["Convertir la base en rendimiento de combate o de formas", "Baja la cantidad y sube la intensidad. La fuerza y la resistencia se acercan a los gestos de competencia."],
  realizacion: ["Llegar en el mejor momento", "Poco volumen y mucha calidad: velocidad, precisión y situaciones de competencia, con recuperación suficiente."],
  preparacion_general: ["Construir la base física y técnica", "Primera parte de la temporada: adaptación, resistencia y fundamentos, con cargas que suben poco a poco."],
  preparacion_especial: ["Acercar el trabajo a la competencia", "El entrenamiento se vuelve más específico y más intenso, con combinaciones y trabajo bajo fatiga."],
  competitivo: ["Rendir en competencia", "Se mantiene la forma con sesiones intensas y cortas, simulación y estrategia."],
  descarga: ["Recuperar y afinar", "Baja la carga para llegar con energía, sin perder velocidad ni ritmo."],
};

// Los enfoques de cada fase se guardan sin tildes: en un informe formal sí deben llevarlas.
const TILDES = {
  adaptacion: "adaptación", anatomica: "anatómica", aerobica: "aeróbica", basica: "básica", tecnicos: "técnicos", tecnico: "técnico",
  tecnica: "técnica", tecnicas: "técnicas", lactica: "láctica", tactica: "táctica", especifica: "específica", reaccion: "reacción",
  coordinacion: "coordinación", maxima: "máxima", anticipacion: "anticipación", simulacion: "simulación", hipertrofia: "hipertrofia",
  energetica: "energética", glucolitica: "glucolítica", activacion: "activación", precision: "precisión",
};
const conTildes = (frase) =>
  frase.replace(/[a-z]+/gi, (palabra) => {
    const corregida = TILDES[palabra.toLowerCase()];
    if (!corregida) return palabra;
    return palabra[0] === palabra[0].toUpperCase() ? corregida[0].toUpperCase() + corregida.slice(1) : corregida;
  });

function exigirPuedeInforme(macrociclo) {
  if (!macrociclo.puede_informe) throw errorHttp(403, "El formato de informe es para tus modelos y para tu propio plan de entrenador.");
}

async function guardarInforme(db, macrociclo, body) {
  exigirPuedeInforme(macrociclo);
  const datos = [texto(body.institucion, "Institución o liga", 160), texto(body.observaciones, "Observaciones", LARGO_OBSERVACIONES)];
  await db.query(
    `INSERT INTO informes_plan (macrociclo_id, institucion, observaciones) VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE institucion = ?, observaciones = ?`,
    [macrociclo.id, ...datos, ...datos]
  );
}

const promedio = (valores) => Math.round(valores.reduce((a, b) => a + b, 0) / valores.length);

/** La semana normal más completa y más cercana a la mitad de la fase. */
function semanaTipo(semanas) {
  const normales = semanas.filter((w) => !w.suave && w.sesiones.length > 0);
  const candidatas = normales.length > 0 ? normales : semanas.filter((w) => w.sesiones.length > 0);
  const mitad = (semanas.length - 1) / 2;
  return candidatas.sort(
    (a, b) => b.sesiones.length - a.sesiones.length || Math.abs(semanas.indexOf(a) - mitad) - Math.abs(semanas.indexOf(b) - mitad)
  )[0] ?? null;
}

/** Contenido del informe, igual para el PDF y el Excel. `semanas` son las que prepara la descarga. */
function prepararInforme({ macrociclo: p, mesociclos }, semanas, { autor, anexo }) {
  const dias = Math.max(...semanas.map((w) => w.sesiones.length));
  return {
    anexo,
    esModelo: p.es_modelo,
    institucion: p.informe.institucion,
    observaciones: p.informe.observaciones,
    entrenador: { nombre: autor.nombre, grado: nombreGrado(autor.grado, calcularEdad(autor.fecha_nacimiento)) },
    perfil: p.perfil_modelo ?? [
      ["Cinturón", nombreGrado(autor.grado, calcularEdad(autor.fecha_nacimiento)) ?? "Sin registrar"],
      ["Nivel", NIVELES[autor.nivel]],
      ["Modalidad", MODALIDADES[p.modalidad]],
      ["Días por semana", String(dias)],
    ],
    supuesto: p.es_modelo ? SUPUESTO : null,
    cargas: semanas.map((w) => ({ semana: w.numero, lunes: w.lunes, fase: w.fase?.numero_meso, suave: w.suave, volumen: w.volumen, intensidad: w.intensidad })),
    fases: mesociclos.map((me) => {
      const suyas = semanas.filter((w) => w.fase?.id === me.id);
      const [objetivo, descripcion] = FASES[me.periodo];
      return {
        numero: me.numero_meso,
        nombre: me.fase,
        objetivo,
        descripcion,
        semanas: suyas.length,
        desde: suyas[0]?.numero,
        hasta: suyas.at(-1)?.numero,
        suaves: suyas.filter((w) => w.suave).map((w) => w.numero),
        volumen: promedio(suyas.map((w) => w.volumen)),
        intensidad: promedio(suyas.map((w) => w.intensidad)),
        enfoques: [["Fuerza", me.enfoque_fuerza], ["Resistencia", me.enfoque_resistencia], ["Velocidad", me.enfoque_velocidad], ["Técnica y táctica", me.enfoque_tecnico]]
          .map(([nombre, valor]) => [nombre, conTildes(valor)]),
        tipo: semanaTipo(suyas),
      };
    }),
  };
}

const textoSemanas = ({ desde, hasta, semanas }) => (semanas === 1 ? `Semana ${desde}` : `Semanas ${desde} a ${hasta}`);
const textoSuaves = ({ suaves }) =>
  suaves.length === 0 ? null : `${suaves.length === 1 ? "Semana más suave" : "Semanas más suaves"}, para recuperar: ${suaves.join(", ")}.`;

// --- PDF ---

/** Barras claras para el volumen y línea oscura con puntos para la intensidad: se distinguen en blanco y negro. */
function dibujarCargas({ doc, escribir, MARGEN, ANCHO, COLOR }, cargas) {
  const alto = 150;
  const x0 = MARGEN + 34;
  const ancho = ANCHO - 34;
  const y0 = doc.y + 38;
  const base = y0 + alto;
  const yDe = (valor) => base - (alto * valor) / 100;
  const paso = ancho / cargas.length;
  const xDe = (i) => x0 + paso * (i + 0.5);
  const BARRA = "#c5d0de";

  // Leyenda
  const yL = doc.y + 4;
  doc.rect(x0, yL, 12, 10).fill(BARRA);
  escribir("Volumen", x0 + 17, yL, 70, { tamano: 10, lineBreak: false });
  doc.moveTo(x0 + 90, yL + 5).lineTo(x0 + 112, yL + 5).lineWidth(2).strokeColor(COLOR.tinta).stroke();
  doc.circle(x0 + 101, yL + 5, 3.2).fill(COLOR.tinta);
  escribir("Intensidad", x0 + 117, yL, 80, { tamano: 10, lineBreak: false });

  for (const marca of [0, 25, 50, 75, 100]) {
    doc.moveTo(x0, yDe(marca)).lineTo(x0 + ancho, yDe(marca)).lineWidth(marca === 0 ? 1 : 0.5).strokeColor(COLOR.borde).stroke();
    escribir(`${marca} %`, MARGEN, yDe(marca) - 4, 28, { tamano: 9, color: COLOR.gris, align: "right", lineBreak: false });
  }
  const barra = Math.min(22, paso - 2);
  cargas.forEach((c, i) => doc.rect(xDe(i) - barra / 2, yDe(c.volumen), barra, base - yDe(c.volumen)).fill(BARRA));
  // Separación y número de cada fase
  cargas.forEach((c, i) => {
    if (i > 0 && cargas[i - 1].fase === c.fase) return;
    const x = x0 + paso * i;
    if (i > 0) doc.moveTo(x, y0 - 14).lineTo(x, base).lineWidth(0.8).dash(3, { space: 2 }).strokeColor(COLOR.gris).stroke().undash();
    const suyas = cargas.filter((d) => d.fase === c.fase).length;
    escribir(suyas * paso > 40 ? `Fase ${c.fase}` : String(c.fase), x + 3, y0 - 14, suyas * paso, { tamano: 9, negrita: true, color: COLOR.gris, lineBreak: false });
  });
  cargas.forEach((c, i) => (i === 0 ? doc.moveTo(xDe(0), yDe(c.intensidad)) : doc.lineTo(xDe(i), yDe(c.intensidad))));
  doc.lineWidth(2).lineJoin("round").strokeColor(COLOR.tinta).stroke();
  cargas.forEach((c, i) => doc.circle(xDe(i), yDe(c.intensidad), paso > 14 ? 3.2 : 2).fill(COLOR.tinta));
  const cada = Math.ceil(16 / paso);
  cargas.forEach((c, i) => {
    if (i % cada === 0) escribir(String(c.semana), xDe(i) - 12, base + 5, 24, { tamano: 9, color: COLOR.gris, align: "center", lineBreak: false });
  });
  escribir("Semana", x0, base + 18, ancho, { tamano: 9, color: COLOR.gris, align: "center", lineBreak: false });
  doc.y = base + 36;
}

function tablaFases({ doc, escribir, alto, imprimible, MARGEN, ANCHO, COLOR, espacio }, fases) {
  const columnas = [["Fase", 132], ["Objetivo", 190], ["Semanas", 81], ["Volumen", 58], ["Intensidad", ANCHO - 461]];
  const fila = (celdas, titulo) => {
    const altura = Math.max(...celdas.map((c, i) => alto(c, columnas[i][1] - 10, titulo || i === 0, 10))) + 10;
    espacio(altura);
    const y = doc.y;
    if (titulo) doc.rect(MARGEN, y, ANCHO, altura).fill(COLOR.suave);
    let x = MARGEN;
    celdas.forEach((c, i) => {
      escribir(c, x + 5, y + 5, columnas[i][1] - 10, { negrita: titulo || i === 0 });
      x += columnas[i][1];
    });
    doc.moveTo(MARGEN, y + altura).lineTo(MARGEN + ANCHO, y + altura).lineWidth(0.5).strokeColor(COLOR.borde).stroke();
    doc.y = y + altura;
  };
  fila(columnas.map(([titulo]) => titulo), true);
  for (const f of fases) {
    fila([`${f.numero}. ${f.nombre}`, f.objetivo, `${f.semanas} (${f.desde === f.hasta ? f.desde : `${f.desde} a ${f.hasta}`})`, `${f.volumen} %`, `${f.intensidad} %`].map(imprimible), false);
  }
  doc.y += 8;
}

function dibujarInforme(lienzo, datos) {
  const { doc, parrafo, espacio, nuevaPagina, dia, semana, fechaLarga, MARGEN, ANCHO, COLOR } = lienzo;
  const { informe } = datos;
  const titulo = (texto, tamano = 16) => parrafo(texto, { negrita: true, tamano });
  const dato = (nombre, valor) => valor && parrafo(`${nombre}: ${valor}`, { tamano: 12 });

  // Portada
  doc.y = 120;
  parrafo(informe.esModelo ? "MODELO DE ENTRENAMIENTO" : "PLAN DE ENTRENAMIENTO", { negrita: true, tamano: 12, color: COLOR.azul });
  parrafo(datos.titulo, { negrita: true, tamano: 28 });
  doc.y += 6;
  doc.rect(MARGEN, doc.y, 90, 5).fill(COLOR.azul);
  doc.y += 24;
  parrafo(informe.entrenador.nombre, { negrita: true, tamano: 15 });
  parrafo(["Entrenador", informe.entrenador.grado].filter(Boolean).join(" · "), { tamano: 12 });
  if (informe.institucion) parrafo(informe.institucion, { tamano: 12 });
  parrafo(fechaLarga(datos.descargado), { tamano: 12 });
  doc.y += 20;
  dato("Tipo de plan", datos.tipo);
  dato("Fechas", `del ${fechaLarga(datos.inicio)} al ${fechaLarga(datos.fin)}`);
  dato("Objetivo", datos.objetivo);
  doc.y += 14;
  titulo(informe.esModelo ? "Perfil supuesto" : "Perfil");
  informe.perfil.forEach(([nombre, valor]) => dato(nombre, valor));
  if (informe.supuesto) parrafo(informe.supuesto, { tamano: 11, color: COLOR.gris });
  if (informe.esModelo) {
    doc.y += 10;
    parrafo(AVISO_MODELO, { negrita: true, tamano: 12 });
  }

  // Resumen
  nuevaPagina();
  titulo("Resumen de las fases", 18);
  tablaFases(lienzo, informe.fases);
  parrafo(`Son promedios de cada fase. ${SOBRE_LAS_CARGAS}`, { tamano: 10, color: COLOR.gris });
  if (informe.cargas.length > 1) {
    doc.y += 10;
    espacio(260);
    titulo("Volumen e intensidad por semana", 14);
    dibujarCargas(lienzo, informe.cargas);
  }

  // Descripción de cada fase y su semana tipo
  informe.fases.forEach((f, i) => {
    if (i === 0) nuevaPagina();
    else espacio(190);
    if (i === 0) titulo("Descripción de las fases", 18);
    titulo(`${f.numero}. ${f.nombre}`, 14);
    parrafo(`${textoSemanas(f)} · volumen ${f.volumen} % · intensidad ${f.intensidad} %`, { tamano: 11, color: COLOR.gris });
    parrafo(f.descripcion, { tamano: 11 });
    f.enfoques.forEach(([nombre, valor]) => parrafo(`${nombre}: ${valor}.`, { tamano: 11 }));
    if (textoSuaves(f)) parrafo(textoSuaves(f), { tamano: 11 });
    doc.y += 12;
  });
  for (const f of informe.fases) {
    if (!f.tipo) continue;
    nuevaPagina();
    titulo(`Semana tipo de la fase ${f.numero}: ${f.nombre}`, 16);
    parrafo(`Ejemplo tomado de la semana ${f.tipo.numero}. Las demás semanas de la fase siguen la misma estructura y cambian la carga.`, { tamano: 11, color: COLOR.gris });
    doc.y += 6;
    f.tipo.sesiones.forEach((s) => dia(s, { compacto: true }));
  }

  nuevaPagina();
  titulo("Observaciones", 18);
  for (const linea of (informe.observaciones ?? "Sin observaciones.").split(/\n+/)) {
    espacio(lienzo.alto(lienzo.imprimible(linea), ANCHO, false, 12) + 6);
    parrafo(linea, { tamano: 12 });
  }
  if (informe.anexo) {
    datos.semanas.forEach((w, i) => {
      nuevaPagina();
      if (i === 0) titulo("Anexo: plan semanal completo", 18);
      semana(w);
    });
  }
}

// --- Excel ---

function hojasInforme(datos, { texto: t, numero, fecha, TITULO, filasDeSemana, columnasPlan }) {
  const { informe } = datos;
  const cabeza = (nombres) => nombres.map((n) => t(n, TITULO));
  const dato = (nombre, celda) => [t(nombre, { fontWeight: "bold" }), celda];
  const portada = [
    cabeza([informe.esModelo ? "Modelo de entrenamiento" : "Plan de entrenamiento", datos.titulo]),
    dato("Entrenador", t(informe.entrenador.nombre)),
    informe.entrenador.grado && dato("Cinturón del entrenador", t(informe.entrenador.grado)),
    informe.institucion && dato("Institución o liga", t(informe.institucion)),
    dato("Fecha del informe", fecha(datos.descargado)),
    dato("Tipo de plan", t(datos.tipo)),
    dato("Empieza", fecha(datos.inicio)),
    dato("Termina", fecha(datos.fin)),
    dato("Objetivo", t(datos.objetivo)),
    cabeza([informe.esModelo ? "Perfil supuesto" : "Perfil", ""]),
    ...informe.perfil.map(([nombre, valor]) => dato(nombre, t(valor))),
    informe.supuesto && dato("Se supone", t(informe.supuesto)),
    dato("Sobre las cargas", t(SOBRE_LAS_CARGAS)),
    informe.esModelo && dato("Ten en cuenta", t(AVISO_MODELO)),
  ].filter(Boolean);
  const fases = [
    cabeza(["Fase", "Nombre", "Objetivo", "Semanas", "Desde la semana", "Hasta la semana", "Volumen (%)", "Intensidad (%)", "Descripción", ...informe.fases[0].enfoques.map(([n]) => n), "Semanas más suaves"]),
    ...informe.fases.map((f) => [
      numero(f.numero), t(f.nombre, { fontWeight: "bold" }), t(f.objetivo), numero(f.semanas), numero(f.desde), numero(f.hasta), numero(f.volumen),
      numero(f.intensidad), t(f.descripcion), ...f.enfoques.map(([, valor]) => t(valor)), t(f.suaves.join(", ")),
    ]),
  ];
  const cargas = [
    cabeza(["Semana", "Lunes", "Fase", "Volumen (%)", "Intensidad (%)", "Más suave"]),
    ...informe.cargas.map((c) => [numero(c.semana), fecha(c.lunes), numero(c.fase), numero(c.volumen), numero(c.intensidad), t(c.suave ? "Sí" : null)]),
  ];
  const plan = (sheet, semanas, conFase) => ({
    sheet,
    data: [cabeza([...(conFase ? ["Fase"] : []), ...columnasPlan.map(([n]) => n)]), ...semanas.flatMap(([w, f]) => filasDeSemana(w).map((fila) => (conFase ? [t(`${f.numero}. ${f.nombre}`), ...fila] : fila)))],
    columns: [...(conFase ? [{ width: 26 }] : []), ...columnasPlan.map(([, width]) => ({ width }))],
    stickyRowsCount: 1,
    orientation: "landscape",
  });
  return [
    { sheet: "Portada", data: portada, columns: [{ width: 28 }, { width: 80 }] },
    { sheet: "Fases", data: fases, columns: [8, 26, 40, 10, 12, 12, 12, 13, 60, 38, 38, 38, 38, 16].map((width) => ({ width })), stickyRowsCount: 1, orientation: "landscape" },
    { sheet: "Carga por semana", data: cargas, columns: [10, 13, 8, 13, 15, 11].map((width) => ({ width })), stickyRowsCount: 1 },
    plan("Semana tipo por fase", informe.fases.filter((f) => f.tipo).map((f) => [f.tipo, f]), true),
    { sheet: "Observaciones", data: [cabeza(["Observaciones"]), ...(informe.observaciones ?? "Sin observaciones.").split(/\n+/).map((l) => [t(l)])], columns: [{ width: 110 }] },
    ...(informe.anexo ? [plan("Anexo plan completo", datos.semanas.map((w) => [w]), false)] : []),
  ];
}

module.exports = { AVISO_MODELO, conTildes, exigirPuedeInforme, guardarInforme, prepararInforme, dibujarInforme, hojasInforme };
