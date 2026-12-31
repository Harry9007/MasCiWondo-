-- Edad y grado, acceso con token, clubes, disponibilidad del deportista,
-- cambios del entrenador en las sesiones y rutinas independientes.
-- Se aplica después de la 001. Se puede ejecutar varias veces y no borra datos.
-- La forma normal de aplicarla es `npm run migrar` en backend/, que también carga la biblioteca.

SET @falta := (SELECT COUNT(*) = 0 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'usuarios' AND column_name = 'fecha_nacimiento');
SET @cambio := IF(@falta, 'ALTER TABLE usuarios ADD COLUMN fecha_nacimiento DATE NULL', 'SELECT 1');
PREPARE cambio FROM @cambio;
EXECUTE cambio;
DEALLOCATE PREPARE cambio;

SET @falta := (SELECT COUNT(*) = 0 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'usuarios' AND column_name = 'grado');
SET @cambio := IF(@falta, 'ALTER TABLE usuarios ADD COLUMN grado VARCHAR(10) NULL', 'SELECT 1');
PREPARE cambio FROM @cambio;
EXECUTE cambio;
DEALLOCATE PREPARE cambio;

-- Cuestionario del deportista y qué ve su club (club_desde, comparte_historial)
SET @falta := (SELECT COUNT(*) = 0 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'usuarios' AND column_name = 'pausa_entrenamiento');
SET @cambio := IF(@falta, 'ALTER TABLE usuarios ADD COLUMN pausa_entrenamiento ENUM(''activo'', ''menos_3m'', ''3_12m'', ''mas_1a'') NULL', 'SELECT 1');
PREPARE cambio FROM @cambio;
EXECUTE cambio;
DEALLOCATE PREPARE cambio;

SET @falta := (SELECT COUNT(*) = 0 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'usuarios' AND column_name = 'dias_disponibles');
SET @cambio := IF(@falta, 'ALTER TABLE usuarios ADD COLUMN dias_disponibles TINYINT UNSIGNED NULL', 'SELECT 1');
PREPARE cambio FROM @cambio;
EXECUTE cambio;
DEALLOCATE PREPARE cambio;

SET @falta := (SELECT COUNT(*) = 0 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'usuarios' AND column_name = 'lesion');
SET @cambio := IF(@falta, 'ALTER TABLE usuarios ADD COLUMN lesion ENUM(''no'', ''molestia'', ''lesion'') NULL', 'SELECT 1');
PREPARE cambio FROM @cambio;
EXECUTE cambio;
DEALLOCATE PREPARE cambio;

SET @falta := (SELECT COUNT(*) = 0 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'usuarios' AND column_name = 'lesion_zona');
SET @cambio := IF(@falta, 'ALTER TABLE usuarios ADD COLUMN lesion_zona VARCHAR(120) NULL', 'SELECT 1');
PREPARE cambio FROM @cambio;
EXECUTE cambio;
DEALLOCATE PREPARE cambio;

SET @falta := (SELECT COUNT(*) = 0 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'usuarios' AND column_name = 'institucion');
SET @cambio := IF(@falta, 'ALTER TABLE usuarios ADD COLUMN institucion VARCHAR(120) NULL', 'SELECT 1');
PREPARE cambio FROM @cambio;
EXECUTE cambio;
DEALLOCATE PREPARE cambio;

SET @falta := (SELECT COUNT(*) = 0 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'usuarios' AND column_name = 'proximo_torneo');
SET @cambio := IF(@falta, 'ALTER TABLE usuarios ADD COLUMN proximo_torneo DATE NULL', 'SELECT 1');
PREPARE cambio FROM @cambio;
EXECUTE cambio;
DEALLOCATE PREPARE cambio;

SET @falta := (SELECT COUNT(*) = 0 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'usuarios' AND column_name = 'cuestionario_pendiente');
SET @cambio := IF(@falta, 'ALTER TABLE usuarios ADD COLUMN cuestionario_pendiente BOOLEAN NOT NULL DEFAULT FALSE', 'SELECT 1');
PREPARE cambio FROM @cambio;
EXECUTE cambio;
DEALLOCATE PREPARE cambio;

SET @falta := (SELECT COUNT(*) = 0 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'usuarios' AND column_name = 'club_desde');
SET @cambio := IF(@falta, 'ALTER TABLE usuarios ADD COLUMN club_desde DATE NULL', 'SELECT 1');
PREPARE cambio FROM @cambio;
EXECUTE cambio;
DEALLOCATE PREPARE cambio;

SET @falta := (SELECT COUNT(*) = 0 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'usuarios' AND column_name = 'comparte_historial');
SET @cambio := IF(@falta, 'ALTER TABLE usuarios ADD COLUMN comparte_historial BOOLEAN NOT NULL DEFAULT FALSE', 'SELECT 1');
PREPARE cambio FROM @cambio;
EXECUTE cambio;
DEALLOCATE PREPARE cambio;

SET @falta := (SELECT COUNT(*) = 0 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'sesiones' AND column_name = 'duracion_min');
SET @cambio := IF(@falta, 'ALTER TABLE sesiones ADD COLUMN duracion_min SMALLINT UNSIGNED NULL', 'SELECT 1');
PREPARE cambio FROM @cambio;
EXECUTE cambio;
DEALLOCATE PREPARE cambio;

SET @falta := (SELECT COUNT(*) = 0 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'sesiones' AND column_name = 'motivo_inasistencia');
SET @cambio := IF(@falta, 'ALTER TABLE sesiones ADD COLUMN motivo_inasistencia VARCHAR(255) NULL', 'SELECT 1');
PREPARE cambio FROM @cambio;
EXECUTE cambio;
DEALLOCATE PREPARE cambio;

SET @falta := (SELECT COUNT(*) = 0 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'sesiones' AND column_name = 'version');
SET @cambio := IF(@falta, 'ALTER TABLE sesiones ADD COLUMN version INT NOT NULL DEFAULT 1', 'SELECT 1');
PREPARE cambio FROM @cambio;
EXECUTE cambio;
DEALLOCATE PREPARE cambio;

SET @falta := (SELECT COUNT(*) = 0 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'sesiones' AND column_name = 'suspendida');
SET @cambio := IF(@falta, 'ALTER TABLE sesiones ADD COLUMN suspendida BOOLEAN NOT NULL DEFAULT FALSE', 'SELECT 1');
PREPARE cambio FROM @cambio;
EXECUTE cambio;
DEALLOCATE PREPARE cambio;

SET @falta := (SELECT COUNT(*) = 0 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'sesiones' AND column_name = 'aligerada');
SET @cambio := IF(@falta, 'ALTER TABLE sesiones ADD COLUMN aligerada BOOLEAN NOT NULL DEFAULT FALSE', 'SELECT 1');
PREPARE cambio FROM @cambio;
EXECUTE cambio;
DEALLOCATE PREPARE cambio;

SET @falta := (SELECT COUNT(*) = 0 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'sesiones' AND column_name = 'nota_entrenador');
SET @cambio := IF(@falta, 'ALTER TABLE sesiones ADD COLUMN nota_entrenador VARCHAR(500) NULL', 'SELECT 1');
PREPARE cambio FROM @cambio;
EXECUTE cambio;
DEALLOCATE PREPARE cambio;

SET @falta := (SELECT COUNT(*) = 0 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'sesiones' AND column_name = 'modificada_en');
SET @cambio := IF(@falta, 'ALTER TABLE sesiones ADD COLUMN modificada_en TIMESTAMP NULL', 'SELECT 1');
PREPARE cambio FROM @cambio;
EXECUTE cambio;
DEALLOCATE PREPARE cambio;

SET @falta := (SELECT COUNT(*) = 0 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'sesiones' AND column_name = 'modificada_por');
SET @cambio := IF(@falta, 'ALTER TABLE sesiones ADD COLUMN modificada_por INT NULL', 'SELECT 1');
PREPARE cambio FROM @cambio;
EXECUTE cambio;
DEALLOCATE PREPARE cambio;

-- Clubes: cada usuario pertenece a uno como máximo (usuarios.club_id)
CREATE TABLE IF NOT EXISTS clubes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nombre VARCHAR(120) NOT NULL,
  nombre_busqueda VARCHAR(120) NOT NULL,
  ciudad VARCHAR(80) NULL,
  codigo VARCHAR(12) NOT NULL,
  responsable_id INT NULL,
  -- Ficha pública: solo se ve con publicado = 1
  publicado BOOLEAN NOT NULL DEFAULT FALSE,
  descripcion VARCHAR(1500) NULL,
  modalidades VARCHAR(200) NULL,
  horarios VARCHAR(500) NULL,
  direccion VARCHAR(200) NULL,
  telefono VARCHAR(30) NULL,
  correo_contacto VARCHAR(150) NULL,
  enlace VARCHAR(255) NULL,
  logo MEDIUMBLOB NULL,
  logo_tipo VARCHAR(20) NULL,
  creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE INDEX uq_club_codigo (codigo),
  INDEX idx_club_responsable (responsable_id),
  CONSTRAINT fk_club_responsable FOREIGN KEY (responsable_id) REFERENCES usuarios(id) ON DELETE SET NULL
);

SET @falta := (SELECT COUNT(*) = 0 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'usuarios' AND column_name = 'club_id');
SET @cambio := IF(@falta, 'ALTER TABLE usuarios ADD COLUMN club_id INT NULL', 'SELECT 1');
PREPARE cambio FROM @cambio;
EXECUTE cambio;
DEALLOCATE PREPARE cambio;

SET @falta := (SELECT COUNT(*) = 0 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'usuarios' AND column_name = 'club_estado');
SET @cambio := IF(@falta, 'ALTER TABLE usuarios ADD COLUMN club_estado ENUM(''aprobado'', ''pendiente'') NULL', 'SELECT 1');
PREPARE cambio FROM @cambio;
EXECUTE cambio;
DEALLOCATE PREPARE cambio;

SET @falta := (SELECT COUNT(*) = 0 FROM information_schema.table_constraints WHERE table_schema = DATABASE() AND table_name = 'usuarios' AND constraint_name = 'fk_usuario_club');
SET @cambio := IF(@falta, 'ALTER TABLE usuarios ADD CONSTRAINT fk_usuario_club FOREIGN KEY (club_id) REFERENCES clubes(id) ON DELETE SET NULL', 'SELECT 1');
PREPARE cambio FROM @cambio;
EXECUTE cambio;
DEALLOCATE PREPARE cambio;

SET @falta := (SELECT COUNT(*) = 0 FROM information_schema.table_constraints WHERE table_schema = DATABASE() AND table_name = 'sesiones' AND constraint_name = 'fk_sesion_modificador');
SET @cambio := IF(@falta, 'ALTER TABLE sesiones ADD CONSTRAINT fk_sesion_modificador FOREIGN KEY (modificada_por) REFERENCES usuarios(id) ON DELETE SET NULL', 'SELECT 1');
PREPARE cambio FROM @cambio;
EXECUTE cambio;
DEALLOCATE PREPARE cambio;

-- Accesos iniciados: del token solo se guarda su hash
CREATE TABLE IF NOT EXISTS accesos (
  id INT AUTO_INCREMENT PRIMARY KEY,
  usuario_id INT NOT NULL,
  token_hash CHAR(64) NOT NULL,
  creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  expira_en DATETIME NOT NULL,
  UNIQUE INDEX uq_acceso_token (token_hash),
  INDEX idx_acceso_usuario (usuario_id),
  CONSTRAINT fk_acceso_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
);

-- Rutinas que el deportista hace por su cuenta
CREATE TABLE IF NOT EXISTS rutinas_independientes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  practicante_id INT NOT NULL,
  fecha DATE NOT NULL,
  motivo ENUM('fuera_dojang', 'no_pude_asistir', 'extra') NOT NULL,
  sesion_reemplazada_id INT NULL,
  duracion_min SMALLINT UNSIGNED NOT NULL,
  rpe TINYINT UNSIGNED NOT NULL,
  notas VARCHAR(1000) NULL,
  revisada_en TIMESTAMP NULL,
  revisada_por INT NULL,
  comentario_entrenador VARCHAR(1000) NULL,
  creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE INDEX uq_rutina_sesion (sesion_reemplazada_id),
  INDEX idx_rutina_practicante_fecha (practicante_id, fecha),
  INDEX idx_rutina_revisor (revisada_por),
  CONSTRAINT fk_rutina_practicante FOREIGN KEY (practicante_id) REFERENCES usuarios(id) ON DELETE CASCADE,
  CONSTRAINT fk_rutina_sesion FOREIGN KEY (sesion_reemplazada_id) REFERENCES sesiones(id) ON DELETE SET NULL,
  CONSTRAINT fk_rutina_revisor FOREIGN KEY (revisada_por) REFERENCES usuarios(id) ON DELETE SET NULL
);

-- Cada ejercicio es de la biblioteca (ejercicio_id) o escrito a mano (nombre_libre)
CREATE TABLE IF NOT EXISTS rutina_ejercicios (
  id INT AUTO_INCREMENT PRIMARY KEY,
  rutina_id INT NOT NULL,
  orden INT NOT NULL,
  ejercicio_id INT NULL,
  nombre_libre VARCHAR(160) NULL,
  series TINYINT UNSIGNED NULL,
  repeticiones_o_tiempo VARCHAR(80) NULL,
  INDEX idx_re_rutina (rutina_id),
  INDEX idx_re_ejercicio (ejercicio_id),
  CONSTRAINT fk_re_rutina FOREIGN KEY (rutina_id) REFERENCES rutinas_independientes(id) ON DELETE CASCADE,
  CONSTRAINT fk_re_ejercicio FOREIGN KEY (ejercicio_id) REFERENCES ejercicios_catalogo(id) ON DELETE RESTRICT
);

-- Disponibilidad del deportista en un club. La fila más reciente es la vigente.
CREATE TABLE IF NOT EXISTS estados_deportista (
  id INT AUTO_INCREMENT PRIMARY KEY,
  practicante_id INT NOT NULL,
  club_id INT NOT NULL,
  entrenador_id INT NULL,
  estado ENUM('disponible', 'con_restriccion', 'bloqueado') NOT NULL,
  motivo VARCHAR(500) NULL,
  fecha_inicio DATE NOT NULL,
  fecha_revision DATE NULL,
  creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_estado_practicante (practicante_id, club_id, id),
  INDEX idx_estado_club (club_id),
  INDEX idx_estado_entrenador (entrenador_id),
  CONSTRAINT fk_estado_practicante FOREIGN KEY (practicante_id) REFERENCES usuarios(id) ON DELETE CASCADE,
  CONSTRAINT fk_estado_club FOREIGN KEY (club_id) REFERENCES clubes(id) ON DELETE CASCADE,
  CONSTRAINT fk_estado_entrenador FOREIGN KEY (entrenador_id) REFERENCES usuarios(id) ON DELETE SET NULL
);

-- Historial de cambios del entrenador en una sesión (valores_anteriores en JSON)
CREATE TABLE IF NOT EXISTS sesion_cambios (
  id INT AUTO_INCREMENT PRIMARY KEY,
  sesion_id INT NOT NULL,
  usuario_id INT NULL,
  accion ENUM('modificada', 'suspendida', 'reactivada') NOT NULL,
  nota VARCHAR(500) NULL,
  valores_anteriores TEXT NULL,
  creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_cambio_sesion (sesion_id, id),
  INDEX idx_cambio_usuario (usuario_id),
  CONSTRAINT fk_cambio_sesion FOREIGN KEY (sesion_id) REFERENCES sesiones(id) ON DELETE CASCADE,
  CONSTRAINT fk_cambio_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE SET NULL
);
