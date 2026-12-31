-- Entrenadores: autorización por grado, seminarios con foto y registro de cambios.
-- Clubes: administrador, revisión de cada club y avisos.
-- Se aplica después de la 002. Solo crea tablas nuevas: se puede ejecutar varias veces,
-- no cambia las tablas que ya existen y no borra datos.
-- La forma normal de aplicarla es `npm run migrar` en backend/.

-- Quién autorizó a un entrenador que lo necesita, en qué club y con qué grado declarado.
-- Vale solo para ese club y mientras `retirada_en` esté vacía.
CREATE TABLE IF NOT EXISTS autorizaciones_entrenador (
  id INT AUTO_INCREMENT PRIMARY KEY,
  entrenador_id INT NOT NULL,
  club_id INT NOT NULL,
  grado VARCHAR(10) NOT NULL,
  autorizado_por INT NULL,
  creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  retirada_en TIMESTAMP NULL,
  retirada_por INT NULL,
  INDEX idx_autorizacion_entrenador (entrenador_id, club_id),
  INDEX idx_autorizacion_club (club_id),
  INDEX idx_autorizacion_por (autorizado_por),
  INDEX idx_autorizacion_retirada_por (retirada_por),
  CONSTRAINT fk_autorizacion_entrenador FOREIGN KEY (entrenador_id) REFERENCES usuarios(id) ON DELETE CASCADE,
  CONSTRAINT fk_autorizacion_club FOREIGN KEY (club_id) REFERENCES clubes(id) ON DELETE CASCADE,
  CONSTRAINT fk_autorizacion_por FOREIGN KEY (autorizado_por) REFERENCES usuarios(id) ON DELETE SET NULL,
  CONSTRAINT fk_autorizacion_retirada_por FOREIGN KEY (retirada_por) REFERENCES usuarios(id) ON DELETE SET NULL
);

-- Cambios del grado que declara cada entrenador
CREATE TABLE IF NOT EXISTS cambios_grado (
  id INT AUTO_INCREMENT PRIMARY KEY,
  usuario_id INT NOT NULL,
  grado_anterior VARCHAR(10) NULL,
  grado_nuevo VARCHAR(10) NOT NULL,
  creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_cambio_grado_usuario (usuario_id, id),
  CONSTRAINT fk_cambio_grado_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
);

-- Seminarios de entrenador o juez que declara cada entrenador. El programa no los verifica.
CREATE TABLE IF NOT EXISTS seminarios_entrenador (
  id INT AUTO_INCREMENT PRIMARY KEY,
  usuario_id INT NOT NULL,
  tipo ENUM('entrenador', 'juez') NOT NULL,
  nivel ENUM('departamental', 'nacional') NOT NULL,
  entidad VARCHAR(160) NOT NULL,
  fecha DATE NOT NULL,
  certificado VARCHAR(60) NULL,
  creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_seminario_usuario (usuario_id),
  CONSTRAINT fk_seminario_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
);

-- Cambios de esos seminarios: la lista anterior y la nueva, en JSON
CREATE TABLE IF NOT EXISTS cambios_seminarios (
  id INT AUTO_INCREMENT PRIMARY KEY,
  usuario_id INT NOT NULL,
  anteriores TEXT NOT NULL,
  nuevos TEXT NOT NULL,
  creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_cambio_seminario_usuario (usuario_id, id),
  CONSTRAINT fk_cambio_seminario_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
);

-- Foto del certificado de cada seminario, aparte para que los listados nunca la carguen.
CREATE TABLE IF NOT EXISTS certificados_foto (
  seminario_id INT PRIMARY KEY,
  imagen MEDIUMBLOB NOT NULL,
  tipo VARCHAR(20) NOT NULL,
  actualizada_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_certificado_seminario FOREIGN KEY (seminario_id) REFERENCES seminarios_entrenador(id) ON DELETE CASCADE
);

-- Quién revisa los clubes nuevos. Solo se llena con `npm run hacer-admin -- correo`.
CREATE TABLE IF NOT EXISTS administradores (
  usuario_id INT PRIMARY KEY,
  creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_administrador_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
);

-- Revisión de cada club. Un club funciona solo si tiene una solicitud aprobada.
CREATE TABLE IF NOT EXISTS solicitudes_club (
  id INT AUTO_INCREMENT PRIMARY KEY,
  solicitante_id INT NOT NULL,
  club_id INT NULL,
  nombre VARCHAR(120) NOT NULL,
  ciudad VARCHAR(80) NULL,
  estado ENUM('pendiente', 'aprobada', 'rechazada', 'cancelada') NOT NULL DEFAULT 'pendiente',
  motivo VARCHAR(500) NULL,
  decidido_por INT NULL,
  decidido_en TIMESTAMP NULL,
  correo_en TIMESTAMP NULL,
  creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_solicitud_solicitante (solicitante_id, id),
  INDEX idx_solicitud_club (club_id, estado),
  INDEX idx_solicitud_estado (estado),
  INDEX idx_solicitud_decidido (decidido_por),
  CONSTRAINT fk_solicitud_solicitante FOREIGN KEY (solicitante_id) REFERENCES usuarios(id) ON DELETE CASCADE,
  CONSTRAINT fk_solicitud_club FOREIGN KEY (club_id) REFERENCES clubes(id) ON DELETE CASCADE,
  CONSTRAINT fk_solicitud_decidido FOREIGN KEY (decidido_por) REFERENCES usuarios(id) ON DELETE SET NULL
);

-- Avisos dentro del programa para una persona, hasta que los marca como leídos
CREATE TABLE IF NOT EXISTS avisos_usuario (
  id INT AUTO_INCREMENT PRIMARY KEY,
  usuario_id INT NOT NULL,
  mensaje VARCHAR(800) NOT NULL,
  creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  leido_en TIMESTAMP NULL,
  INDEX idx_aviso_usuario (usuario_id, leido_en),
  CONSTRAINT fk_aviso_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
);

-- Los clubes que ya existían quedan pendientes de revisión, con toda su información.
INSERT INTO solicitudes_club (solicitante_id, club_id, nombre, ciudad)
SELECT c.responsable_id, c.id, c.nombre, c.ciudad FROM clubes c
WHERE c.responsable_id IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM solicitudes_club s WHERE s.club_id = c.id);
