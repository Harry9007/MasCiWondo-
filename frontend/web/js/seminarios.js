// Seminarios del entrenador y foto del certificado. Los usan el registro, el perfil y las revisiones.
const TIPOS_SEMINARIO = { entrenador: "Entrenador", juez: "Juez" };
const NIVELES_SEMINARIO = { departamental: "Departamental", nacional: "Nacional" };
const LADO_MAXIMO_FOTO = 1600;
const PESO_MAXIMO_FOTO = 1.5 * 1024 * 1024;
// Con estos tipos el iPhone entrega sus fotos HEIC ya convertidas a JPG.
const TIPOS_FOTO = "image/jpeg,image/png,image/webp";

const requisitosEntrenador = (clubesActivos) => html`
  <strong>Para ser entrenador necesitas:</strong>
  <ul class="lista-vinetas">
    <li>18 años cumplidos.</li>
    <li>${clubesActivos
      ? "Cinturón rojo o superior. Con cinturón azul necesitas, además, la autorización de un club."
      : "Cinturón negro, desde 1.er dan. Si tienes poom, primero convierte tu grado a dan."}</li>
    <li>Al menos un seminario departamental o nacional, de entrenador o juez. Ten a mano la fecha,
      la liga o ente que lo dio y una foto del certificado.</li>
  </ul>
  <span>El seminario y la foto puedes agregarlos ahora o después, en tu perfil. Cuando completes todo, el
    administrador revisa tus datos; hasta que los apruebe no verás deportistas.</span>`;

const textoSeminario = (s) =>
  [
    `${TIPOS_SEMINARIO[s.tipo]} ${NIVELES_SEMINARIO[s.nivel].toLowerCase()}`,
    s.entidad,
    fechaCorta(s.fecha),
    s.certificado && `certificado ${s.certificado}`,
    s.foto && `foto ${s.foto}`,
  ]
    .filter(Boolean)
    .join(", ");

const htmlSeminario = (s = {}) => html`
  <div class="fatiga-form" data-seminario="${s.id}">
    <div class="grid-form">
      <label>Tipo<select data-campo="tipo" required>${opcionesHtml(TIPOS_SEMINARIO, s.tipo, "Elige una opción")}</select></label>
      <label>Nivel<select data-campo="nivel" required>${opcionesHtml(NIVELES_SEMINARIO, s.nivel, "Elige una opción")}</select></label>
      <label>Liga o ente que lo dio<input data-campo="entidad" maxlength="160" value="${s.entidad}" required /></label>
      <label>Fecha<input type="date" data-campo="fecha" max="${hoyLocal()}" value="${s.fecha}" required /></label>
      <label>Número de certificado (opcional)<input data-campo="certificado" maxlength="60" value="${s.certificado}" /></label>
    </div>
    <p class="ayuda-corta" data-estado-foto aria-live="polite">${s.con_foto ? "Foto del certificado guardada." : "Falta la foto del certificado."}</p>
    <div class="grid-form">
      <label>${s.con_foto ? "Cambiar la foto" : "Elegir la foto del certificado"}<input type="file" data-foto accept="${TIPOS_FOTO}" /></label>
      <label>O tomarla con la cámara<input type="file" data-foto accept="${TIPOS_FOTO}" capture="environment" /></label>
    </div>
    <div data-vista-foto></div>
    <div class="acciones">
      ${s.con_foto && html`<button type="button" class="btn-mini" data-ver-foto="${s.id}">Ver foto</button>
        <button type="button" class="btn-mini" data-borrar-foto="${s.id}">Borrar foto</button>`}
      <button type="button" class="btn-mini" data-quitar-seminario>Quitar seminario</button>
    </div>
  </div>`;

/** Reduce la foto y la vuelve a codificar en JPEG: así también pierde la ubicación y otros datos. */
async function prepararFoto(archivo) {
  let imagen;
  try {
    imagen = await createImageBitmap(archivo);
  } catch {
    throw new Error(
      /\.hei[cf]$/i.test(archivo.name) || /hei[cf]/i.test(archivo.type)
        ? "Tu navegador no puede abrir fotos HEIC. Conviértela a JPG o tómala aquí con «O tomarla con la cámara»."
        : "Ese archivo no se puede leer como imagen. Usa JPG, PNG o WebP."
    );
  }
  const escala = Math.min(1, LADO_MAXIMO_FOTO / Math.max(imagen.width, imagen.height));
  const lienzo = document.createElement("canvas");
  lienzo.width = Math.round(imagen.width * escala);
  lienzo.height = Math.round(imagen.height * escala);
  const dibujo = lienzo.getContext("2d");
  dibujo.fillStyle = "#fff";
  dibujo.fillRect(0, 0, lienzo.width, lienzo.height);
  dibujo.drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
  for (const calidad of [0.85, 0.7, 0.5]) {
    const foto = await new Promise((listo) => lienzo.toBlob(listo, "image/jpeg", calidad));
    if (foto && foto.size <= PESO_MAXIMO_FOTO) return foto;
  }
  throw new Error("La foto es demasiado grande. Prueba con otra.");
}

function mostrarFoto(contenedor, foto) {
  const url = URL.createObjectURL(foto);
  const imagen = new Image();
  imagen.onload = imagen.onerror = () => URL.revokeObjectURL(url);
  imagen.src = url;
  imagen.alt = "Foto del certificado";
  imagen.className = "foto-certificado";
  contenedor.replaceChildren(imagen);
}

async function verFotoGuardada(id, contenedor) {
  const respuesta = await fetch(`${API_BASE_URL}/certificados/${id}`, { headers: cabeceraAcceso(), cache: "no-store" });
  if (!respuesta.ok) throw new Error("La foto no está disponible.");
  mostrarFoto(contenedor, await respuesta.blob());
}

/**
 * Dibuja la lista editable. Devuelve una función que lee lo escrito: `datos` para el
 * servidor y `fotos`, en el mismo orden, con las nuevas que hay que subir (o null).
 */
function montarSeminarios(contenedor, seminarios = [], alBorrarFoto) {
  const fotos = new WeakMap();
  contenedor.innerHTML = html`
    <h3>Seminarios de entrenador o juez</h3>
    <p class="ayuda-corta">La foto del certificado la ve solo quien revisa tu cuenta. Si aparece tu número de documento de
      identidad, tápalo antes de tomarla.</p>
    <div class="stack" data-lista>${seminarios.map(htmlSeminario)}</div>
    <button type="button" class="btn-secundario" data-agregar-seminario>Agregar un seminario</button>`;
  const lista = contenedor.querySelector("[data-lista]");
  // Se asignan, no se suman: el perfil vuelve a dibujar la lista en el mismo contenedor.
  contenedor.onclick = async ({ target }) => {
    const fila = target.closest("[data-seminario]");
    if (target.matches("[data-agregar-seminario]")) lista.insertAdjacentHTML("beforeend", htmlSeminario());
    if (target.matches("[data-quitar-seminario]")) fila.remove();
    try {
      if (target.matches("[data-ver-foto]")) {
        await verFotoGuardada(target.dataset.verFoto, fila.querySelector("[data-vista-foto]"));
      }
      if (target.matches("[data-borrar-foto]") && confirm("¿Borrar la foto? Sin ella este seminario no cuenta y, si tu perfil estaba aprobado, vuelve a revisión.")) {
        await enviarAPI("DELETE", `/certificados/${target.dataset.borrarFoto}`);
        await alBorrarFoto?.();
      }
    } catch (error) {
      alert(error.message);
    }
  };
  contenedor.onchange = async ({ target }) => {
    if (!target.matches("[data-foto]") || !target.files[0]) return;
    const fila = target.closest("[data-seminario]");
    const estado = fila.querySelector("[data-estado-foto]");
    mostrarMensaje(estado, "Preparando la foto...");
    try {
      const foto = await prepararFoto(target.files[0]);
      fotos.set(fila, foto);
      mostrarFoto(fila.querySelector("[data-vista-foto]"), foto);
      mostrarMensaje(estado, "Así se verá. Revisa que se pueda leer; se envía al guardar.");
    } catch (error) {
      mostrarMensaje(estado, error.message, true);
    }
    target.value = "";
  };
  return () => {
    const filas = [...lista.querySelectorAll("[data-seminario]")];
    return {
      datos: filas.map((fila) => ({
        id: fila.dataset.seminario || null,
        ...Object.fromEntries([...fila.querySelectorAll("[data-campo]")].map((c) => [c.dataset.campo, c.value])),
      })),
      fotos: filas.map((fila) => fotos.get(fila) ?? null),
    };
  };
}

// `guardados`: los seminarios que devolvió el servidor, en el mismo orden del formulario.
async function subirFotos(guardados, fotos) {
  for (const [i, foto] of fotos.entries()) {
    if (!foto) continue;
    await peticionAPI(`/certificados/${guardados[i].id}`, {
      method: "PUT",
      headers: { "Content-Type": "image/jpeg" },
      body: foto,
    });
  }
}

// Para quien revisa: datos declarados y botón para ver cada foto.
const htmlSeminariosDeclarados = (seminarios, conFotos) =>
  seminarios.length === 0
    ? html`<br /><small>Sin seminarios registrados</small>`
    : html`${seminarios.map(
        (s) => html`<br /><small>Seminario: ${textoSeminario(s)}${!s.con_foto && " (sin foto)"}</small>
          ${conFotos && s.con_foto && html`<button type="button" class="btn-mini" data-ver-certificado="${s.id}">Ver certificado</button>
            <span data-vista-certificado="${s.id}"></span>`}`
      )}<br /><small>Declarado, verifícalo con el certificado</small>`;

const htmlEdadYGrado = (p) => html`
  <br /><small>${p.edad === null ? "Edad sin registrar" : `${p.edad} años`} · ${p.grado_nombre ?? "Grado sin registrar"} ·
    grado declarado, verifícalo${p.grado_poco_habitual && " (poco habitual a su edad)"}</small>`;

const activarVerCertificados = (panel) =>
  alPulsar(panel, "[data-ver-certificado]", (boton) =>
    verFotoGuardada(
      boton.dataset.verCertificado,
      panel.querySelector(`[data-vista-certificado="${boton.dataset.verCertificado}"]`)
    )
  );
