-- Una misma cuenta como deportista y entrenador. Se aplica después de la 008 y ANTES de publicar el
-- servidor nuevo. Se puede ejecutar varias veces y no cambia ninguna cuenta: vacío es "como hasta ahora".

SET @falta := (SELECT COUNT(*) = 0 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'usuarios' AND column_name = 'ultimo_perfil');
SET @cambio := IF(@falta, 'ALTER TABLE usuarios ADD COLUMN ultimo_perfil ENUM(''entrenador'', ''practicante'') NULL', 'SELECT 1');
PREPARE cambio FROM @cambio;
EXECUTE cambio;
DEALLOCATE PREPARE cambio;

SET @falta := (SELECT COUNT(*) = 0 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'accesos' AND column_name = 'perfil');
SET @cambio := IF(@falta, 'ALTER TABLE accesos ADD COLUMN perfil ENUM(''entrenador'', ''practicante'') NULL', 'SELECT 1');
PREPARE cambio FROM @cambio;
EXECUTE cambio;
DEALLOCATE PREPARE cambio;
