// web/js/macrociclo.js
let ultimoCicloCargado = null;

function cicloACSV(detalle) {
  const filas = [
    [
      "Macrociclo",
      "Microciclo",
      "Sesion_ID",
      "Fecha",
      "Dia",
      "Tipo_Plan",
      "Estado",
      "RPE",
      "Lugar",
      "Ejercicio",
      "Series",
      "Repeticiones_Tiempo",
      "Intensidad",
      "Pausa_Seg",
      "Notas",
    ],
  ];

  const macroTitulo = detalle?.macrociclo?.titulo || "Macrociclo";
  const microMap = new Map(
    (detalle?.microciclos || []).map((m) => [m.id, m.numero_semana])
  );

  for (const s of detalle?.sesiones || []) {
    const numSemana = microMap.get(s.microciclo_id) || s.microciclo_id;
    if (!s.ejercicios || s.ejercicios.length === 0) {
      filas.push([
        macroTitulo,
        numSemana,
        s.id,
        s.fecha_sesion || "",
        s.dia_semana || "",
        s.tipo_plan || "",
        s.estado || "",
        s.rpe_reportado ?? "",
        s.lugar_terreno || "",
        "Sin ejercicios",
        "",
        "",
        "",
        "",
        s.observaciones || "",
      ]);
    } else {
      for (const ej of s.ejercicios) {
        filas.push([
          macroTitulo,
          numSemana,
          s.id,
          s.fecha_sesion || "",
          s.dia_semana || "",
          s.tipo_plan || "",
          s.estado || "",
          s.rpe_reportado ?? "",
          s.lugar_terreno || "",
          ej.ejercicio_nombre,
          ej.series,
          ej.repeticiones_o_tiempo,
          ej.porcentaje_intensidad || "",
          ej.pausa_seg,
          ej.notas_tecnicas || "",
        ]);
      }
    }
  }

  return filasACSV(filas);
}

function renderizarJerarquiaCiclo(detalle) {
  const macro = detalle?.macrociclo || {};
  const mesos = Array.isArray(detalle?.mesociclos) ? detalle.mesociclos : [];
  const micros = Array.isArray(detalle?.microciclos) ? detalle.microciclos : [];
  const sesiones = Array.isArray(detalle?.sesiones) ? detalle.sesiones : [];

  const microsPorMeso = new Map();
  for (const micro of micros) {
    const lista = microsPorMeso.get(micro.mesociclo_id) || [];
    lista.push(micro);
    microsPorMeso.set(micro.mesociclo_id, lista);
  }

  const sesionesPorMicro = new Map();
  for (const sesion of sesiones) {
    const lista = sesionesPorMicro.get(sesion.microciclo_id) || [];
    lista.push(sesion);
    sesionesPorMicro.set(sesion.microciclo_id, lista);
  }

  return mesos
    .map((meso) => {
      const microsDelMeso = microsPorMeso.get(meso.id) || [];
      const microsHtml = microsDelMeso
        .map((micro) => {
          const sesionesDelMicro = sesionesPorMicro.get(micro.id) || [];
          const sesionesHtml = sesionesDelMicro
            .map((ses) => {
              const rpeTexto =
                ses.rpe_reportado !== null && ses.rpe_reportado !== undefined
                  ? ` · RPE ${ses.rpe_reportado}`
                  : "";
              const ejerciciosTexto =
                Array.isArray(ses.ejercicios) && ses.ejercicios.length > 0
                  ? html`<div class="sesion-ejercicios-mini">${ses.ejercicios
                      .map(
                        (e) =>
                          html`<span>${e.ejercicio_nombre} (${e.series}×${e.repeticiones_o_tiempo})</span>`
                      )}</div>`
                  : "";

              return html`
                <li class="sesion-item" data-tipo-plan="${ses.tipo_plan || ""}" data-estado="${ses.estado || ""}">
                  <a href="./sesion-detalle.html?sesionId=${ses.id}" class="enlace-sesion">
                    <strong>${ses.dia_semana}</strong> (${ses.fecha_sesion}) ·
                    <span>${ses.tipo_plan}</span> ·
                    <span>${ses.estado}</span>${rpeTexto}
                  </a>
                  ${ejerciciosTexto}
                </li>
              `;
            });

          const descargaTag = micro.es_descarga ? " · [Descarga]" : "";

          return html`
            <article class="micro-card">
              <div class="micro-header">
                <strong>Semana ${micro.numero_semana} (${micro.tipo_microciclo}${descargaTag})</strong>
                <span>Lunes: ${micro.fecha_lunes} · Vol: ${micro.volumen_carga}% · Int: ${micro.intensidad_carga}%</span>
              </div>
              <ul class="sesiones-lista">
                ${sesionesHtml.length > 0 ? sesionesHtml : html`<li class="vacio">Sin sesiones en esta semana.</li>`}
              </ul>
            </article>
          `;
        });

      return html`
        <section class="meso-card">
          <div class="meso-header">
            <h4>#${meso.numero_meso} · ${meso.nombre}</h4>
            <p>
              Período: <strong>${meso.periodo}</strong> ·
              Semanas: ${meso.semanas_duracion} ·
              Volumen obj.: ${meso.volumen_objetivo}% ·
              Intensidad obj.: ${meso.intensidad_objetivo}%
            </p>
            <p class="enfoques-meso">
              Fuerza: ${meso.enfoque_fuerza || "-"} |
              Resistencia: ${meso.enfoque_resistencia || "-"} |
              Velocidad: ${meso.enfoque_velocidad || "-"} |
              Técnica: ${meso.enfoque_tecnico || "-"}
            </p>
          </div>
          <div class="micros-lista">
            ${microsHtml.length > 0 ? microsHtml : html`<p class="vacio">Sin microciclos en este mesociclo.</p>`}
          </div>
        </section>
      `;
    })
    .join("");
}

async function verDetalleMacrociclo(macrocicloId) {
  const caja = document.getElementById("resultado-macrociclo");
  if (!caja) return;

  try {
    const detalle = await peticionAPI(`/macrociclos/${macrocicloId}/detalle`);
    ultimoCicloCargado = detalle;

    const macro = detalle?.macrociclo || {};
    const mesos = Array.isArray(detalle?.mesociclos) ? detalle.mesociclos : [];
    const micros = Array.isArray(detalle?.microciclos) ? detalle.microciclos : [];
    const sesiones = Array.isArray(detalle?.sesiones) ? detalle.sesiones : [];

    const jerarquiaHtml = renderizarJerarquiaCiclo(detalle);

    caja.innerHTML = html`
      <div class="macro-cabecera">
        <div><strong>Macrociclo:</strong> ${macro.titulo || "Sin título"}</div>
        <div>
          <strong>Modelo:</strong> ${macro.modelo_periodizacion || "atr"} ·
          <strong>Granularidad:</strong> ${macro.granularidad_generacion || "mes"} ·
          <strong>Modalidad:</strong> ${macro.modalidad || "mixto"}
        </div>
        <div>
          <strong>Mesociclos:</strong> ${mesos.length} ·
          <strong>Semanas (Microciclos):</strong> ${micros.length} ·
          <strong>Sesiones:</strong> ${sesiones.length}
        </div>
        <div style="margin-top:0.6rem; display:flex; gap:0.5rem; flex-wrap:wrap;">
          <button type="button" id="btnDescargarJSON" class="btn-secundario">Descargar JSON</button>
          <button type="button" id="btnDescargarCSV" class="btn-secundario">Descargar CSV (Excel)</button>
        </div>
      </div>
      <div class="jerarquia-ciclo" style="margin-top:0.9rem;">
        ${new HtmlSeguro(jerarquiaHtml || "<p>Sin mesociclos generados.</p>")}
      </div>
    `;

    document.getElementById("btnDescargarJSON")?.addEventListener("click", () => {
      descargarArchivo(
        // El motivo de una inasistencia puede ser personal: no se exporta.
        JSON.stringify(ultimoCicloCargado, (k, v) => (k === "motivo_inasistencia" ? undefined : v), 2),
        `macrociclo_${macro.id ?? macrocicloId}.json`,
        "application/json"
      );
    });

    document.getElementById("btnDescargarCSV")?.addEventListener("click", () => {
      descargarArchivo(
        cicloACSV(ultimoCicloCargado),
        `macrociclo_${macro.id ?? macrocicloId}.csv`,
        "text/csv;charset=utf-8;"
      );
    });
  } catch (err) {
    caja.textContent = `No se pudo cargar el plan: ${err.message}`;
  }
}

function obtenerDiasActivosFormulario() {
  const checks = Array.from(
    document.querySelectorAll('input[name="diasActivos"]:checked, input[name="dias"]:checked')
  );
  if (checks.length > 0) {
    return checks.map((el) => el.value);
  }
  return ["lunes", "martes", "miercoles", "jueves", "viernes"];
}

const formMacrociclo = document.getElementById("form-macrociclo");
if (formMacrociclo) {
  formMacrociclo.addEventListener("submit", async (e) => {
    e.preventDefault();
    const usuario =
      exigirSesionActiva();
    if (!usuario) return;

    const cajaResultado = document.getElementById("resultado-macrociclo");
    if (cajaResultado) {
      cajaResultado.textContent =
        "Creando el plan…";
    }

    const modeloVal =
      document.getElementById("modeloPeriodizacion")?.value ||
      document.getElementById("periodo")?.value ||
      "atr";
    const granularidadVal =
      document.getElementById("granularidadGeneracion")?.value || "mes";

    const payload = {
      practicante_id: document.getElementById("practicanteId").value || null,
      datos_confirmados: document.getElementById("datosConfirmados")?.checked,
      titulo: document.getElementById("titulo").value.trim(),
      modelo_periodizacion: modeloVal,
      granularidad_generacion: granularidadVal,
      fecha_inicio: document.getElementById("fechaInicio").value,
      fecha_fin: document.getElementById("fechaFin")?.value || null,
      objetivo_principal: document.getElementById("objetivoPrincipal").value.trim(),
      modalidad: document.getElementById("modalidad").value,
      dias_entrenamiento: obtenerDiasActivosFormulario(),
      duracion_min: document.getElementById("duracionMin").value,
    };

    try {
      const data = await peticionAPI("/macrociclos/generar", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      sessionStorage.setItem("masciwondo_plan_nuevo", JSON.stringify(data.avisos));
      window.location.href = `./plan.html?id=${data.macrociclo_id}`;
    } catch (err) {
      if (cajaResultado) {
        cajaResultado.textContent = `Error: ${err.message}`;
      }
    }
  });
}

// El deportista confirma sus respuestas antes de cada plan; el servidor también lo exige.
function pintarConfirmacion(usuario) {
  const caja = document.getElementById("confirmar-datos");
  const faltan = usuario.necesita_cuestionario ? usuario.datos_faltantes : [];
  const lesionado = usuario.lesion === "lesion";
  caja.hidden = !usuario.necesita_cuestionario && !usuario.dias_disponibles;
  if (caja.hidden) return;
  if (faltan.length > 0) {
    caja.innerHTML = html`<p class="aviso">Antes de generar completa en <a href="./perfil.html">tu perfil</a>: ${faltan.join(", ")}.</p>`;
    return;
  }
  caja.innerHTML = html`
    <h3>Confirma que esto sigue vigente</h3>
    <ul class="lista-vinetas">
      <li>Tiempo sin entrenar: ${PAUSAS[usuario.pausa_entrenamiento]}</li>
      <li>Lesión o molestia: ${LESIONES[usuario.lesion]} ${usuario.lesion_zona && `(${usuario.lesion_zona})`}</li>
      <li>Días disponibles por semana: ${usuario.dias_disponibles}</li>
      <li>Próximo torneo: ${usuario.proximo_torneo ? fechaCorta(usuario.proximo_torneo) : "ninguno"}</li>
    </ul>
    ${lesionado && html`<p class="aviso">Con una lesión no se generan entrenamientos. Lo recomendable es consultar a un profesional de salud.</p>`}
    <label class="opcion"><input type="checkbox" id="datosConfirmados" required /> Sí, mis datos están al día</label>
    <p class="ayuda-corta">Si algo cambió, corrígelo primero en <a href="./perfil.html">tu perfil</a>.</p>`;
}

function prepararFormularioPlan(usuario) {
  const esEntrenador = usuario.rol === "entrenador";
  document.getElementById("campo-deportista").hidden = !esEntrenador;
  document.getElementById("modalidad").value = usuario.modalidad;
  if (esEntrenador) {
    document.getElementById("panel-macrociclo").hidden = !esHabilitado(usuario);
    return;
  }
  pintarConfirmacion(usuario);
  if (usuario.dias_disponibles) {
    document.querySelectorAll('input[name="diasActivos"]:checked').forEach((dia, i) => {
      dia.checked = i < usuario.dias_disponibles;
    });
  }
  if (usuario.proximo_torneo >= hoyLocal()) {
    document.getElementById("fechaFin").value = usuario.proximo_torneo;
  }
}

if (document.getElementById("form-macrociclo")) {
  iniciarPagina(async (usuario) => prepararFormularioPlan(usuario));
}
