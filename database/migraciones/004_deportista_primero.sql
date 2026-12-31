-- El deportista primero: test inicial, planes sin club y compartir con un entrenador por código.
-- Se aplica después de la 003. Se puede ejecutar varias veces y no borra datos.
-- No toca las tablas de clubes. La forma normal de aplicarla es `npm run migrar` en backend/.

-- Deporte de cada persona. Por ahora solo hay uno (shared/deportes.js).
SET @falta := (SELECT COUNT(*) = 0 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'usuarios' AND column_name = 'deporte');
SET @cambio := IF(@falta, 'ALTER TABLE usuarios ADD COLUMN deporte VARCHAR(20) NOT NULL DEFAULT ''taekwondo''', 'SELECT 1');
PREPARE cambio FROM @cambio;
EXECUTE cambio;
DEALLOCATE PREPARE cambio;

-- Cuándo respondió por última vez si tiene una lesión
SET @falta := (SELECT COUNT(*) = 0 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'usuarios' AND column_name = 'lesion_en');
SET @cambio := IF(@falta, 'ALTER TABLE usuarios ADD COLUMN lesion_en TIMESTAMP NULL', 'SELECT 1');
PREPARE cambio FROM @cambio;
EXECUTE cambio;
DEALLOCATE PREPARE cambio;

-- Test inicial: usa la tabla de evaluaciones que ya existía. `flexiones` ya estaba.
SET @falta := (SELECT COUNT(*) = 0 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'evaluaciones_fisicas' AND column_name = 'deporte');
SET @cambio := IF(@falta, 'ALTER TABLE evaluaciones_fisicas ADD COLUMN deporte VARCHAR(20) NOT NULL DEFAULT ''taekwondo''', 'SELECT 1');
PREPARE cambio FROM @cambio;
EXECUTE cambio;
DEALLOCATE PREPARE cambio;

SET @falta := (SELECT COUNT(*) = 0 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'evaluaciones_fisicas' AND column_name = 'sentadillas');
SET @cambio := IF(@falta, 'ALTER TABLE evaluaciones_fisicas ADD COLUMN sentadillas SMALLINT UNSIGNED NULL', 'SELECT 1');
PREPARE cambio FROM @cambio;
EXECUTE cambio;
DEALLOCATE PREPARE cambio;

SET @falta := (SELECT COUNT(*) = 0 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'evaluaciones_fisicas' AND column_name = 'plancha_seg');
SET @cambio := IF(@falta, 'ALTER TABLE evaluaciones_fisicas ADD COLUMN plancha_seg SMALLINT UNSIGNED NULL', 'SELECT 1');
PREPARE cambio FROM @cambio;
EXECUTE cambio;
DEALLOCATE PREPARE cambio;

SET @falta := (SELECT COUNT(*) = 0 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'evaluaciones_fisicas' AND column_name = 'flexibilidad_cm');
SET @cambio := IF(@falta, 'ALTER TABLE evaluaciones_fisicas ADD COLUMN flexibilidad_cm SMALLINT NULL', 'SELECT 1');
PREPARE cambio FROM @cambio;
EXECUTE cambio;
DEALLOCATE PREPARE cambio;

SET @falta := (SELECT COUNT(*) = 0 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'evaluaciones_fisicas' AND column_name = 'patadas_izq');
SET @cambio := IF(@falta, 'ALTER TABLE evaluaciones_fisicas ADD COLUMN patadas_izq SMALLINT UNSIGNED NULL', 'SELECT 1');
PREPARE cambio FROM @cambio;
EXECUTE cambio;
DEALLOCATE PREPARE cambio;

SET @falta := (SELECT COUNT(*) = 0 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'evaluaciones_fisicas' AND column_name = 'patadas_der');
SET @cambio := IF(@falta, 'ALTER TABLE evaluaciones_fisicas ADD COLUMN patadas_der SMALLINT UNSIGNED NULL', 'SELECT 1');
PREPARE cambio FROM @cambio;
EXECUTE cambio;
DEALLOCATE PREPARE cambio;

SET @falta := (SELECT COUNT(*) = 0 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'evaluaciones_fisicas' AND column_name = 'salto_cm');
SET @cambio := IF(@falta, 'ALTER TABLE evaluaciones_fisicas ADD COLUMN salto_cm SMALLINT UNSIGNED NULL', 'SELECT 1');
PREPARE cambio FROM @cambio;
EXECUTE cambio;
DEALLOCATE PREPARE cambio;

-- Con qué test se hizo un plan y cómo influyó, en una frase
CREATE TABLE IF NOT EXISTS plan_evaluacion (
  macrociclo_id INT PRIMARY KEY,
  evaluacion_id INT NULL,
  explicacion VARCHAR(500) NOT NULL,
  INDEX idx_plan_evaluacion (evaluacion_id),
  CONSTRAINT fk_plan_evaluacion_macro FOREIGN KEY (macrociclo_id) REFERENCES macrociclos(id) ON DELETE CASCADE,
  CONSTRAINT fk_plan_evaluacion_test FOREIGN KEY (evaluacion_id) REFERENCES evaluaciones_fisicas(id) ON DELETE SET NULL
);

-- Códigos que genera el deportista para compartir con un entrenador. Del código solo se
-- guarda su hash. Sirve una vez, mientras no venza ni se anule.
CREATE TABLE IF NOT EXISTS codigos_compartir (
  id INT AUTO_INCREMENT PRIMARY KEY,
  deportista_id INT NOT NULL,
  codigo_hash CHAR(64) NOT NULL,
  permiso ENUM('ver', 'ajustar') NOT NULL,
  historial BOOLEAN NOT NULL DEFAULT FALSE,
  expira_en DATETIME NOT NULL,
  usado_en TIMESTAMP NULL,
  anulado_en TIMESTAMP NULL,
  creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE INDEX uq_codigo_compartir (codigo_hash),
  INDEX idx_codigo_compartir_deportista (deportista_id),
  CONSTRAINT fk_codigo_compartir_deportista FOREIGN KEY (deportista_id) REFERENCES usuarios(id) ON DELETE CASCADE
);

-- Entrenadores a quienes el deportista les dio acceso con un código. Vale mientras
-- retirado_en esté vacía. Sin historial, ven solo lo que tenga fecha desde el día `desde`.
CREATE TABLE IF NOT EXISTS accesos_entrenador (
  id INT AUTO_INCREMENT PRIMARY KEY,
  deportista_id INT NOT NULL,
  entrenador_id INT NOT NULL,
  permiso ENUM('ver', 'ajustar') NOT NULL,
  historial BOOLEAN NOT NULL DEFAULT FALSE,
  desde DATE NOT NULL,
  creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  retirado_en TIMESTAMP NULL,
  INDEX idx_acceso_entrenador (entrenador_id, deportista_id),
  INDEX idx_acceso_deportista (deportista_id),
  CONSTRAINT fk_acceso_entrenador FOREIGN KEY (entrenador_id) REFERENCES usuarios(id) ON DELETE CASCADE,
  CONSTRAINT fk_acceso_deportista FOREIGN KEY (deportista_id) REFERENCES usuarios(id) ON DELETE CASCADE
);

-- Comentarios de esos entrenadores, sobre una sesión o generales
CREATE TABLE IF NOT EXISTS comentarios_entrenador (
  id INT AUTO_INCREMENT PRIMARY KEY,
  deportista_id INT NOT NULL,
  entrenador_id INT NOT NULL,
  sesion_id INT NULL,
  texto VARCHAR(1000) NOT NULL,
  creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_comentario_deportista (deportista_id, id),
  INDEX idx_comentario_entrenador (entrenador_id),
  INDEX idx_comentario_sesion (sesion_id),
  CONSTRAINT fk_comentario_deportista FOREIGN KEY (deportista_id) REFERENCES usuarios(id) ON DELETE CASCADE,
  CONSTRAINT fk_comentario_entrenador FOREIGN KEY (entrenador_id) REFERENCES usuarios(id) ON DELETE CASCADE,
  CONSTRAINT fk_comentario_sesion FOREIGN KEY (sesion_id) REFERENCES sesiones(id) ON DELETE CASCADE
);

-- Disponibilidad que pone un entrenador con acceso por código. De cada acceso vale la fila más
-- reciente, y solo mientras siga vigente y con permiso de ajustar.
CREATE TABLE IF NOT EXISTS estados_entrenador (
  id INT AUTO_INCREMENT PRIMARY KEY,
  acceso_id INT NOT NULL,
  estado ENUM('disponible', 'con_restriccion', 'bloqueado') NOT NULL,
  motivo VARCHAR(500) NULL,
  fecha_inicio DATE NOT NULL,
  fecha_revision DATE NULL,
  creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_estado_acceso (acceso_id, id),
  CONSTRAINT fk_estado_acceso FOREIGN KEY (acceso_id) REFERENCES accesos_entrenador(id) ON DELETE CASCADE
);

-- Revisión de cada entrenador antes de poder usar códigos. La fila más reciente es la vigente.
-- Si cambia su grado, su edad o su certificado queda 'anulada' y se crea otra pendiente.
CREATE TABLE IF NOT EXISTS revisiones_entrenador (
  id INT AUTO_INCREMENT PRIMARY KEY,
  entrenador_id INT NOT NULL,
  estado ENUM('pendiente', 'aprobada', 'rechazada', 'anulada') NOT NULL DEFAULT 'pendiente',
  metodo VARCHAR(20) NULL,
  motivo VARCHAR(500) NULL,
  decidido_por INT NULL,
  decidido_en TIMESTAMP NULL,
  correo_en TIMESTAMP NULL,
  creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_revision_entrenador (entrenador_id, id),
  INDEX idx_revision_estado (estado),
  INDEX idx_revision_decidido (decidido_por),
  CONSTRAINT fk_revision_entrenador FOREIGN KEY (entrenador_id) REFERENCES usuarios(id) ON DELETE CASCADE,
  CONSTRAINT fk_revision_decidido FOREIGN KEY (decidido_por) REFERENCES usuarios(id) ON DELETE SET NULL
);
