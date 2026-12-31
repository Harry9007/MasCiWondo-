const { CONFIG_ENTRENAMIENTO } = require("./configEntrenamiento");

// Reduce una sesión guardada. `catalogo` debe traer los ids reales de la base:
// [{ id, nombre, categoria, impacto, alternativaId, trabajo? }]
function generarPlanAlternativoLigero(
  sesionBase,
  {
    nivelAjuste = "ligero",
    motivoAjuste = "sobrecarga",
    rpeReportado = 8,
    catalogo = [],
    factorVolumen = nivelAjuste === "recuperacion" ? 0.6 : 0.75,
    factorPausa = 1.25
  } = {}
) {
  const sustituirAltoImpacto =
    nivelAjuste === "recuperacion" || rpeReportado >= CONFIG_ENTRENAMIENTO.rpeFatigaAlta;
  const porId = new Map(catalogo.map((e) => [e.id, e]));
  const idsUsados = new Set(
    sesionBase.ejercicios
      .filter((item) => !(sustituirAltoImpacto && porId.get(item.ejercicioId)?.impacto === "alto"))
      .map((item) => item.ejercicioId)
  );

  const ejerciciosAjustados = [];
  for (const item of sesionBase.ejercicios) {
    const info = porId.get(item.ejercicioId);
    const cambios = {};
    let notaExtra = "Ajuste por sobrecarga";

    if (sustituirAltoImpacto && info?.impacto === "alto") {
      const alternativa = porId.get(info.alternativaId);
      if (alternativa && alternativa.impacto !== "alto") {
        // Si la alternativa ya está en la sesión, basta con quitar el de alto impacto.
        if (idsUsados.has(alternativa.id)) continue;
        idsUsados.add(alternativa.id);
        cambios.ejercicioId = alternativa.id;
        if (alternativa.trabajo) cambios.repeticionesOTiempo = alternativa.trabajo;
        notaExtra = `Reemplaza a "${info.nombre}" para reducir el impacto`;
      }
    }

    const esRecuperacion = info?.categoria === "movilidad_recuperacion";
    ejerciciosAjustados.push({
      ...item,
      ...cambios,
      series: Math.max(1, Math.round(item.series * factorVolumen)),
      pausaSeg: item.pausaSeg > 0 ? Math.round(item.pausaSeg * factorPausa) : 0,
      porcentajeIntensidad: esRecuperacion
        ? item.porcentajeIntensidad
        : nivelAjuste === "recuperacion"
          ? "Suave / control (RPE 5-6)"
          : "Moderada (RPE 6-7)",
      notasTecnicas: [item.notasTecnicas, notaExtra].filter(Boolean).join(" · ").slice(0, 255)
    });
  }

  return {
    ...sesionBase,
    tipoPlan: "alternativa_ligera",
    sesionOrigenId: sesionBase.id ?? null,
    motivoAjuste,
    rpeReportado,
    ejercicios: ejerciciosAjustados
  };
}

module.exports = { generarPlanAlternativoLigero };
