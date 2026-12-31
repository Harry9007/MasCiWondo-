const { errorHttp } = require("./sesionEjerciciosService");

/**
 * Quita los metadatos (ubicación, cámara, textos) de una imagen sin volver a comprimirla:
 * copia solo las partes necesarias para verla. Si el archivo no tiene la estructura de un
 * JPG, PNG o WebP, lo rechaza.
 */
const invalida = () => errorHttp(400, "La foto debe ser una imagen JPG, PNG o WebP válida");

function limpiarJpeg(datos) {
  const partes = [datos.subarray(0, 2)];
  let i = 2;
  let hayImagen = false;
  while (i + 1 < datos.length) {
    if (datos[i] !== 0xff) throw invalida();
    const marca = datos[i + 1];
    if (marca === 0xff) {
      i++; // relleno
      continue;
    }
    if (marca === 0xd9) {
      if (!hayImagen) throw invalida();
      partes.push(datos.subarray(i, i + 2)); // lo que venga después se descarta
      return Buffer.concat(partes);
    }
    if (i + 4 > datos.length) throw invalida();
    let fin = i + 2 + datos.readUInt16BE(i + 2);
    if (fin < i + 4 || fin > datos.length) throw invalida();
    // APP0 (JFIF) y APP14 (color) hacen falta para verla; los demás APP y COM son metadatos.
    const esMetadato = (marca >= 0xe1 && marca <= 0xef && marca !== 0xee) || marca === 0xfe;
    if (marca === 0xda) {
      hayImagen = true;
      while (
        fin + 1 < datos.length &&
        !(datos[fin] === 0xff && datos[fin + 1] !== 0 && !(datos[fin + 1] >= 0xd0 && datos[fin + 1] <= 0xd7))
      ) fin++;
    }
    if (!esMetadato) partes.push(datos.subarray(i, fin));
    i = fin;
  }
  throw invalida();
}

const PARTES_PNG = ["IHDR", "PLTE", "tRNS", "gAMA", "cHRM", "sRGB", "IDAT", "IEND"];

function limpiarPng(datos) {
  const partes = [datos.subarray(0, 8)];
  let hayImagen = false;
  for (let i = 8; i + 12 <= datos.length; ) {
    const fin = i + 12 + datos.readUInt32BE(i);
    if (fin > datos.length) break;
    const tipo = datos.toString("latin1", i + 4, i + 8);
    if (PARTES_PNG.includes(tipo)) partes.push(datos.subarray(i, fin));
    if (tipo === "IDAT") hayImagen = true;
    if (tipo === "IEND" && hayImagen) return Buffer.concat(partes);
    i = fin;
  }
  throw invalida();
}

function limpiarWebp(datos) {
  const partes = [];
  const final = Math.min(datos.length, 8 + datos.readUInt32LE(4));
  for (let i = 12; i + 8 <= final; ) {
    const tipo = datos.toString("latin1", i, i + 4);
    const largo = datos.readUInt32LE(i + 4);
    const fin = i + 8 + largo + (largo % 2);
    if (i + 8 + largo > datos.length) throw invalida();
    if (["VP8 ", "VP8L", "VP8X", "ALPH"].includes(tipo)) {
      const parte = Buffer.from(datos.subarray(i, fin));
      if (tipo === "VP8X") parte[8] &= 0x10; // sin perfil, EXIF, XMP ni animación
      partes.push(parte);
    }
    i = fin;
  }
  if (!partes.some((p) => ["VP8 ", "VP8L"].includes(p.toString("latin1", 0, 4)))) throw invalida();
  const cuerpo = Buffer.concat(partes);
  const cabecera = Buffer.from("RIFF\0\0\0\0WEBP", "latin1");
  cabecera.writeUInt32LE(cuerpo.length + 4, 4);
  return Buffer.concat([cabecera, cuerpo]);
}

const LIMPIADORES = { "image/jpeg": limpiarJpeg, "image/png": limpiarPng, "image/webp": limpiarWebp };

// Tipo real según los primeros bytes, sin confiar en el nombre ni en lo que diga el navegador.
function tipoDeImagen(datos) {
  if (!Buffer.isBuffer(datos) || datos.length < 16) return null;
  const empieza = (hex) => datos.subarray(0, hex.length / 2).toString("hex") === hex;
  if (empieza("89504e470d0a1a0a") && datos.toString("latin1", 12, 16) === "IHDR") return "image/png";
  if (empieza("ffd8ff")) return "image/jpeg";
  if (datos.toString("latin1", 0, 4) === "RIFF" && datos.toString("latin1", 8, 12) === "WEBP") {
    return "image/webp";
  }
  return null;
}

function limpiarImagen(datos) {
  const tipo = tipoDeImagen(datos);
  if (!tipo) throw invalida();
  return { tipo, imagen: LIMPIADORES[tipo](datos) };
}

module.exports = { tipoDeImagen, limpiarImagen };
