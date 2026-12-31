const test = require("node:test");
const assert = require("node:assert/strict");
const { limpiarImagen } = require("../src/services/imagenService");

const partePng = (tipo, datos) => {
  const largo = Buffer.alloc(4);
  largo.writeUInt32BE(datos.length);
  return Buffer.concat([largo, Buffer.from(tipo + datos, "latin1"), Buffer.alloc(4)]);
};
const parteWebp = (tipo, datos) => {
  const largo = Buffer.alloc(4);
  largo.writeUInt32LE(datos.length);
  return Buffer.concat([Buffer.from(tipo), largo, Buffer.from(datos, "latin1"), Buffer.alloc(datos.length % 2)]);
};

test("imagen: PNG y WebP pierden los metadatos y conservan la imagen", () => {
  const png = Buffer.concat([
    Buffer.from("89504e470d0a1a0a", "hex"), partePng("IHDR", "x".repeat(13)), partePng("eXIf", "SECRETO"),
    partePng("tEXt", "SECRETO"), partePng("IDAT", "pixeles"), partePng("IEND", ""), Buffer.from("SECRETO"),
  ]);
  const limpio = limpiarImagen(png);
  assert.equal(limpio.tipo, "image/png");
  assert.ok(limpio.imagen.includes("pixeles") && !limpio.imagen.includes("SECRETO"));

  const cuerpo = Buffer.concat([
    parteWebp("VP8X", "\x2c" + "\0".repeat(9)), parteWebp("VP8 ", "pixeles"), parteWebp("EXIF", "SECRETO"), parteWebp("XMP ", "SECRETO"),
  ]);
  const cabecera = Buffer.from("RIFF\0\0\0\0WEBP", "latin1");
  cabecera.writeUInt32LE(cuerpo.length + 4, 4);
  const webp = limpiarImagen(Buffer.concat([cabecera, cuerpo])).imagen;
  assert.ok(webp.includes("pixeles") && !webp.includes("SECRETO"));
  assert.equal(webp.readUInt32LE(4), webp.length - 8);
  assert.equal(webp[20], 0);
});

test("imagen: lo cortado o disfrazado se rechaza", () => {
  for (const mala of [null, {}, Buffer.alloc(0), Buffer.from("<svg></svg>".repeat(3)), Buffer.from("89504e470d0a1a0a", "hex")]) {
    assert.throws(() => limpiarImagen(mala), /JPG, PNG o WebP/);
  }
  const cortado = Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), partePng("IHDR", "x".repeat(13))]);
  assert.throws(() => limpiarImagen(cortado), /JPG, PNG o WebP/);
});
