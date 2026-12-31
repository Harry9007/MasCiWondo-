// web/js/api.js
const RENDER_API_URL = "https://masciwondo.onrender.com/api";
const LOCAL_API_URL = "http://localhost:3000/api";

const esLocalhost =
  window.location.hostname === "localhost" ||
  window.location.hostname === "127.0.0.1";

const API_BASE_URL = esLocalhost ? LOCAL_API_URL : RENDER_API_URL;
const SESSION_KEY = "masciwondo_usuario";
const TOKEN_KEY = "masciwondo_token";
const LETRA_KEY = "masciwondo_letra";

// "Letra más grande": se elige en el perfil y queda guardada en este equipo.
const aplicarLetra = () =>
  document.documentElement.classList.toggle("letra-grande", localStorage.getItem(LETRA_KEY) === "grande");
aplicarLetra();

function guardarSesionUsuario(usuario, token) {
  if (!usuario) return;
  localStorage.setItem(SESSION_KEY, JSON.stringify(usuario));
  if (token) localStorage.setItem(TOKEN_KEY, token);
}

const obtenerToken = () => localStorage.getItem(TOKEN_KEY);

function obtenerSesionUsuario() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    // Las sesiones guardadas antes de usar token ya no sirven: hay que entrar de nuevo.
    if (!raw || !obtenerToken()) return null;
    return JSON.parse(raw);
  } catch (error) {
    console.error("Error al leer la sesión desde localStorage:", error);
    localStorage.removeItem(SESSION_KEY);
    return null;
  }
}

function cerrarSesionUsuario() {
  localStorage.removeItem(SESSION_KEY);
  localStorage.removeItem(TOKEN_KEY);
}

const cabeceraAcceso = () => {
  const token = obtenerToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
};

async function peticionAPI(endpoint, opciones = {}) {
  const rutaNormalizada = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;
  const headersCombinados = {
    "Content-Type": "application/json",
    ...cabeceraAcceso(),
    ...(opciones.headers || {}),
  };

  const res = await fetch(`${API_BASE_URL}${rutaNormalizada}`, {
    ...opciones,
    headers: headersCombinados,
  }).catch(() => {
    throw new Error("No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.");
  });

  const textoRespuesta = await res.text();
  let data = {};

  if (textoRespuesta) {
    try {
      data = JSON.parse(textoRespuesta);
    } catch {
      throw new Error(
        `Respuesta no JSON del servidor (HTTP ${res.status})`
      );
    }
  }

  // El acceso venció o se cerró: se vuelve a la pantalla de inicio.
  if (res.status === 401 && obtenerToken()) {
    cerrarSesionUsuario();
    window.location.replace("./index.html?vencida=1");
  }

  if (!res.ok) {
    throw new Error(data.error || `Error en la petición a la API (HTTP ${res.status})`);
  }

  return data;
}

const enviarAPI = (metodo, ruta, datos = {}) =>
  peticionAPI(ruta, { method: metodo, body: JSON.stringify(datos) });

// Pide un archivo con el acceso del usuario. Devuelve { archivo, nombre }.
async function descargarAPI(ruta) {
  const res = await fetch(`${API_BASE_URL}${ruta}`, { headers: cabeceraAcceso() }).catch(() => {
    throw new Error("No se pudo conectar con el servidor. Necesitas internet para descargar.");
  });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "No se pudo crear el archivo.");
  const nombre = /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") ?? "")?.[1] ?? "MasCiWondo-Plan";
  return { archivo: await res.blob(), nombre };
}
