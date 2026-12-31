-- Aviso de privacidad, permiso del adulto responsable y confirmación del correo. Se aplica después de la 007.
-- Se puede ejecutar varias veces y no borra datos: las cuentas que ya existen quedan sin aceptar el
-- aviso, y se les pide la próxima vez que entren.

SET @falta := (SELECT COUNT(*) = 0 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'usuarios' AND column_name = 'privacidad_version');
SET @cambio := IF(@falta, 'ALTER TABLE usuarios ADD COLUMN privacidad_version VARCHAR(20) NULL', 'SELECT 1');
PREPARE cambio FROM @cambio;
EXECUTE cambio;
DEALLOCATE PREPARE cambio;

SET @falta := (SELECT COUNT(*) = 0 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'usuarios' AND column_name = 'privacidad_en');
SET @cambio := IF(@falta, 'ALTER TABLE usuarios ADD COLUMN privacidad_en TIMESTAMP NULL', 'SELECT 1');
PREPARE cambio FROM @cambio;
EXECUTE cambio;
DEALLOCATE PREPARE cambio;

SET @falta := (SELECT COUNT(*) = 0 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'usuarios' AND column_name = 'acudiente_nombre');
SET @cambio := IF(@falta, 'ALTER TABLE usuarios ADD COLUMN acudiente_nombre VARCHAR(120) NULL', 'SELECT 1');
PREPARE cambio FROM @cambio;
EXECUTE cambio;
DEALLOCATE PREPARE cambio;

SET @falta := (SELECT COUNT(*) = 0 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'usuarios' AND column_name = 'acudiente_en');
SET @cambio := IF(@falta, 'ALTER TABLE usuarios ADD COLUMN acudiente_en TIMESTAMP NULL', 'SELECT 1');
PREPARE cambio FROM @cambio;
EXECUTE cambio;
DEALLOCATE PREPARE cambio;

SET @falta := (SELECT COUNT(*) = 0 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'usuarios' AND column_name = 'correo_confirmado_en');
SET @cambio := IF(@falta, 'ALTER TABLE usuarios ADD COLUMN correo_confirmado_en TIMESTAMP NULL', 'SELECT 1');
PREPARE cambio FROM @cambio;
EXECUTE cambio;
DEALLOCATE PREPARE cambio;

-- Enlaces para confirmar el correo: solo su hash. Uno nuevo reemplaza al anterior.
CREATE TABLE IF NOT EXISTS enlaces_correo (
  usuario_id INT PRIMARY KEY,
  token_hash CHAR(64) NOT NULL,
  expira_en DATETIME NOT NULL,
  UNIQUE INDEX uq_enlace_correo (token_hash),
  CONSTRAINT fk_enlace_correo_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
);
