// Las celdas que empiezan con = + - @ se protegen: Excel las ejecutaría como fórmula.
function celdaCSV(valor) {
  const texto = String(valor ?? "");
  const protegido = /^\s*[=+\-@]/.test(texto) || /^[\t\r\n]/.test(texto) ? `'${texto}` : texto;
  return `"${protegido.replace(/"/g, '""')}"`;
}

const filasACSV = (filas) =>
  `\uFEFF${filas.map((fila) => fila.map(celdaCSV).join(",")).join("\n")}`;

function descargarArchivo(contenido, nombreArchivo, tipoMime) {
  const url = URL.createObjectURL(new Blob([contenido], { type: tipoMime }));
  const enlace = document.createElement("a");
  enlace.href = url;
  enlace.download = nombreArchivo;
  enlace.click();
  // Algunos celulares empiezan a guardar un poco después.
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
