// El contacto sale de la configuración del servidor. Si no responde, queda el texto de la página.
peticionAPI("/auth/privacidad").then(
  ({ contacto }) => {
    if (contacto) document.getElementById("contacto").textContent = `Para preguntas o reclamos, escribe a ${contacto}.`;
  },
  () => {}
);
