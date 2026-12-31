CREATE DATABASE IF NOT EXISTS taekwondo_periodizacion
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE taekwondo_periodizacion;

-- 1. Usuarios (Entrenadores y Practicantes)
CREATE TABLE IF NOT EXISTS usuarios (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nombre VARCHAR(120) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  rol ENUM('entrenador', 'practicante') NOT NULL DEFAULT 'practicante',
  modalidad ENUM('kyorugi', 'poomsae', 'mixto') NOT NULL DEFAULT 'kyorugi',
  nivel ENUM('iniciacion', 'intermedio', 'competitivo') NOT NULL DEFAULT 'intermedio',
  entrenador_id INT NULL,
  fecha_nacimiento DATE NULL,
  grado VARCHAR(10) NULL,
  club_id INT NULL,
  club_estado ENUM('aprobado', 'pendiente') NULL,
  pausa_entrenamiento ENUM('activo', 'menos_3m', '3_12m', 'mas_1a') NULL,
  dias_disponibles TINYINT UNSIGNED NULL,
  lesion ENUM('no', 'molestia', 'lesion') NULL,
  lesion_zona VARCHAR(120) NULL,
  institucion VARCHAR(120) NULL,
  proximo_torneo DATE NULL,
  cuestionario_pendiente BOOLEAN NOT NULL DEFAULT FALSE,
  club_desde DATE NULL,
  comparte_historial BOOLEAN NOT NULL DEFAULT FALSE,
  deporte VARCHAR(20) NOT NULL DEFAULT 'taekwondo',
  lesion_en TIMESTAMP NULL,
  privacidad_version VARCHAR(20) NULL, -- versión del aviso de privacidad que aceptó
  privacidad_en TIMESTAMP NULL,
  acudiente_nombre VARCHAR(120) NULL, -- adulto que dio permiso, si es menor de edad
  acudiente_en TIMESTAMP NULL,
  correo_confirmado_en TIMESTAMP NULL,
  ultimo_perfil ENUM('entrenador', 'practicante') NULL, -- si tiene los dos perfiles, con cuál entra
  creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_usuarios_entrenador (entrenador_id)
);

-- 2. Macrociclos
CREATE TABLE IF NOT EXISTS macrociclos (
  id INT AUTO_INCREMENT PRIMARY KEY,
  creador_id INT NOT NULL,
  practicante_id INT NULL,
  titulo VARCHAR(160) NOT NULL,
  modelo_periodizacion ENUM('atr', 'preparatorio_competitivo') NOT NULL DEFAULT 'atr',
  granularidad_generacion ENUM('anio', 'mes', 'semana', 'dia') NOT NULL DEFAULT 'mes',
  modalidad ENUM('kyorugi', 'poomsae', 'mixto') NOT NULL DEFAULT 'mixto',
  fecha_inicio DATE NOT NULL,
  fecha_fin DATE NOT NULL,
  objetivo_principal VARCHAR(160) NOT NULL,
  creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_macro_creador (creador_id),
  INDEX idx_macro_practicante (practicante_id),
  CONSTRAINT fk_macro_creador FOREIGN KEY (creador_id) REFERENCES usuarios(id) ON DELETE CASCADE,
  CONSTRAINT fk_macro_practicante FOREIGN KEY (practicante_id) REFERENCES usuarios(id) ON DELETE SET NULL
);

-- 3. Mesociclos
CREATE TABLE IF NOT EXISTS mesociclos (
  id INT AUTO_INCREMENT PRIMARY KEY,
  macrociclo_id INT NOT NULL,
  numero_meso INT NOT NULL,
  nombre VARCHAR(140) NOT NULL,
  periodo ENUM(
    'acumulacion',
    'transformacion',
    'realizacion',
    'preparacion_general',
    'preparacion_especial',
    'competitivo',
    'descarga'
  ) NOT NULL,
  enfoque_fuerza VARCHAR(120) NOT NULL,
  enfoque_resistencia VARCHAR(120) NOT NULL,
  enfoque_velocidad VARCHAR(120) NOT NULL,
  enfoque_tecnico VARCHAR(140) NOT NULL,
  semanas_duracion INT NOT NULL DEFAULT 4,
  volumen_objetivo TINYINT UNSIGNED NOT NULL DEFAULT 70,
  intensidad_objetivo TINYINT UNSIGNED NOT NULL DEFAULT 70,
  INDEX idx_meso_macro (macrociclo_id),
  CONSTRAINT fk_meso_macro FOREIGN KEY (macrociclo_id) REFERENCES macrociclos(id) ON DELETE CASCADE
);

-- 4. Microciclos
CREATE TABLE IF NOT EXISTS microciclos (
  id INT AUTO_INCREMENT PRIMARY KEY,
  mesociclo_id INT NOT NULL,
  numero_semana INT NOT NULL,
  fecha_lunes DATE NOT NULL,
  tipo_microciclo ENUM(
    'ajuste',
    'corriente',
    'choque',
    'recuperacion',
    'competitivo',
    'transitorio'
  ) NOT NULL DEFAULT 'corriente',
  es_descarga BOOLEAN NOT NULL DEFAULT FALSE,
  volumen_carga TINYINT UNSIGNED NOT NULL DEFAULT 70,
  intensidad_carga TINYINT UNSIGNED NOT NULL DEFAULT 70,
  observaciones TEXT NULL,
  INDEX idx_micro_meso (mesociclo_id),
  CONSTRAINT fk_micro_meso FOREIGN KEY (mesociclo_id) REFERENCES mesociclos(id) ON DELETE CASCADE
);

-- 5. Catálogo de ejercicios
CREATE TABLE IF NOT EXISTS ejercicios_catalogo (
  id INT AUTO_INCREMENT PRIMARY KEY,
  codigo VARCHAR(60) NULL,
  nombre VARCHAR(160) NOT NULL,
  categoria ENUM(
    'fuerza_adaptacion',
    'fuerza_maxima',
    'fuerza_potencia',
    'fuerza_resistencia',
    'capacidad_aerobica',
    'potencia_aerobica',
    'velocidad_agilidad',
    'tecnica_kyorugi',
    'poomsae',
    'movilidad_recuperacion'
  ) NOT NULL,
  impacto ENUM('bajo', 'medio', 'alto') NOT NULL DEFAULT 'medio',
  equipamiento VARCHAR(120) NOT NULL DEFAULT 'ninguno',
  ejercicio_alternativo_id INT NULL,
  correccion_tecnica VARCHAR(255) NULL,
  transferencia VARCHAR(255) NULL,
  video_url VARCHAR(255) NULL,
  UNIQUE INDEX uq_ejercicio_codigo (codigo),
  INDEX idx_ej_alternativo (ejercicio_alternativo_id)
);

-- 6. Sesiones
CREATE TABLE IF NOT EXISTS sesiones (
  id INT AUTO_INCREMENT PRIMARY KEY,
  microciclo_id INT NOT NULL,
  practicante_id INT NULL,
  fecha_sesion DATE NOT NULL,
  dia_semana ENUM('lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'domingo') NOT NULL,
  tipo_plan ENUM('base_entrenador', 'alternativa_ligera', 'plan_propio') NOT NULL DEFAULT 'base_entrenador',
  estado ENUM('planificada', 'completada', 'ajustada_fatiga', 'omitida') NOT NULL DEFAULT 'planificada',
  sesion_origen_id INT NULL,
  lugar_terreno VARCHAR(100) NOT NULL DEFAULT 'Dojang',
  rpe_reportado TINYINT UNSIGNED NULL,
  duracion_min SMALLINT UNSIGNED NULL,
  motivo_inasistencia VARCHAR(255) NULL,
  version INT NOT NULL DEFAULT 1,
  suspendida BOOLEAN NOT NULL DEFAULT FALSE,
  aligerada BOOLEAN NOT NULL DEFAULT FALSE,
  nota_entrenador VARCHAR(500) NULL,
  modificada_en TIMESTAMP NULL,
  modificada_por INT NULL,
  motivo_ajuste VARCHAR(160) NULL,
  observaciones TEXT NULL,
  creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_sesion_micro (microciclo_id),
  INDEX idx_sesion_practicante (practicante_id),
  INDEX idx_sesion_fecha (fecha_sesion),
  INDEX idx_sesion_origen (sesion_origen_id),
  CONSTRAINT fk_sesion_micro FOREIGN KEY (microciclo_id) REFERENCES microciclos(id) ON DELETE CASCADE,
  CONSTRAINT fk_sesion_practicante FOREIGN KEY (practicante_id) REFERENCES usuarios(id) ON DELETE SET NULL
);

-- 7. Detalle de ejercicios por sesión
CREATE TABLE IF NOT EXISTS sesion_ejercicios (
  id INT AUTO_INCREMENT PRIMARY KEY,
  sesion_id INT NOT NULL,
  ejercicio_id INT NOT NULL,
  orden INT NOT NULL DEFAULT 1,
  series INT NOT NULL DEFAULT 3,
  repeticiones_o_tiempo VARCHAR(80) NOT NULL,
  porcentaje_intensidad VARCHAR(60) NULL,
  pausa_seg INT NOT NULL DEFAULT 60,
  es_alternativa_ligera BOOLEAN NOT NULL DEFAULT FALSE,
  notas_tecnicas VARCHAR(255) NULL,
  INDEX idx_se_sesion (sesion_id),
  INDEX idx_se_ejercicio (ejercicio_id),
  CONSTRAINT fk_se_sesion FOREIGN KEY (sesion_id) REFERENCES sesiones(id) ON DELETE CASCADE,
  CONSTRAINT fk_se_ejercicio FOREIGN KEY (ejercicio_id) REFERENCES ejercicios_catalogo(id) ON DELETE RESTRICT
);

-- 8. Evaluaciones físicas
CREATE TABLE IF NOT EXISTS evaluaciones_fisicas (
  id INT AUTO_INCREMENT PRIMARY KEY,
  practicante_id INT NOT NULL,
  macrociclo_id INT NULL,
  fecha_evaluacion DATE NOT NULL,
  flexiones INT UNSIGNED NULL,
  abdominales INT UNSIGNED NULL,
  patadas INT UNSIGNED NULL,
  deporte VARCHAR(20) NOT NULL DEFAULT 'taekwondo',
  sentadillas SMALLINT UNSIGNED NULL,
  plancha_seg SMALLINT UNSIGNED NULL,
  flexibilidad_cm SMALLINT NULL,
  patadas_izq SMALLINT UNSIGNED NULL,
  patadas_der SMALLINT UNSIGNED NULL,
  salto_cm SMALLINT UNSIGNED NULL,
  protocolo TINYINT UNSIGNED NOT NULL DEFAULT 1, -- versión de la forma de medir (shared/testInicial.js)
  observaciones TEXT NULL,
  creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_eval_practicante_fecha (practicante_id, fecha_evaluacion),
  CONSTRAINT fk_eval_practicante FOREIGN KEY (practicante_id) REFERENCES usuarios(id) ON DELETE CASCADE,
  CONSTRAINT fk_eval_macro FOREIGN KEY (macrociclo_id) REFERENCES macrociclos(id) ON DELETE SET NULL
);

-- 9. Accesos iniciados: del token solo se guarda su hash
CREATE TABLE IF NOT EXISTS accesos (
  id INT AUTO_INCREMENT PRIMARY KEY,
  usuario_id INT NOT NULL,
  token_hash CHAR(64) NOT NULL,
  creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  expira_en DATETIME NOT NULL,
  perfil ENUM('entrenador', 'practicante') NULL, -- perfil en uso en esta sesión, si la cuenta tiene los dos
  UNIQUE INDEX uq_acceso_token (token_hash),
  INDEX idx_acceso_usuario (usuario_id),
  CONSTRAINT fk_acceso_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
);

-- Enlaces para poner una contraseña nueva: solo su hash. `fallo` no lleva nombres ni direcciones.
CREATE TABLE IF NOT EXISTS enlaces_clave (
  id INT AUTO_INCREMENT PRIMARY KEY,
  usuario_id INT NOT NULL,
  token_hash CHAR(64) NOT NULL,
  creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  expira_en DATETIME NOT NULL,
  usado_en TIMESTAMP NULL,
  anulado_en TIMESTAMP NULL,
  enviado_en TIMESTAMP NULL,
  fallo VARCHAR(255) NULL,
  UNIQUE INDEX uq_enlace_clave (token_hash),
  INDEX idx_enlace_clave_usuario (usuario_id),
  CONSTRAINT fk_enlace_clave_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
);

-- Enlaces para confirmar el correo: solo su hash. Uno nuevo reemplaza al anterior.
CREATE TABLE IF NOT EXISTS enlaces_correo (
  usuario_id INT PRIMARY KEY,
  token_hash CHAR(64) NOT NULL,
  expira_en DATETIME NOT NULL,
  UNIQUE INDEX uq_enlace_correo (token_hash),
  CONSTRAINT fk_enlace_correo_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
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

-- Si un plan está aquí, es un modelo. `perfil` guarda en JSON el perfil supuesto con el que se calculó.
CREATE TABLE IF NOT EXISTS planes_modelo (
  macrociclo_id INT PRIMARY KEY,
  perfil TEXT NOT NULL,
  creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_modelo_macro FOREIGN KEY (macrociclo_id) REFERENCES macrociclos(id) ON DELETE CASCADE
);

-- Lo que el entrenador escribe para el formato de informe.
CREATE TABLE IF NOT EXISTS informes_plan (
  macrociclo_id INT PRIMARY KEY,
  institucion VARCHAR(160) NULL,
  observaciones TEXT NULL,
  actualizado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_informe_macro FOREIGN KEY (macrociclo_id) REFERENCES macrociclos(id) ON DELETE CASCADE
);

-- 10. Claves foráneas auto-referenciadas
ALTER TABLE usuarios
  ADD CONSTRAINT fk_usuario_entrenador FOREIGN KEY (entrenador_id) REFERENCES usuarios(id) ON DELETE SET NULL;

ALTER TABLE usuarios
  ADD CONSTRAINT fk_usuario_club FOREIGN KEY (club_id) REFERENCES clubes(id) ON DELETE SET NULL;

ALTER TABLE sesiones
  ADD CONSTRAINT fk_sesion_modificador FOREIGN KEY (modificada_por) REFERENCES usuarios(id) ON DELETE SET NULL;

ALTER TABLE ejercicios_catalogo
  ADD CONSTRAINT fk_ej_alternativo FOREIGN KEY (ejercicio_alternativo_id) REFERENCES ejercicios_catalogo(id) ON DELETE SET NULL;

ALTER TABLE sesiones
  ADD CONSTRAINT fk_sesion_origen FOREIGN KEY (sesion_origen_id) REFERENCES sesiones(id) ON DELETE SET NULL;