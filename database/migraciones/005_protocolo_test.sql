-- Con qué forma de medir se hizo cada test. Se aplica después de la 004.
-- Se puede ejecutar varias veces y no borra datos: los tests que ya existen quedan como versión 1.
-- El total de patadas alternadas usa la columna `patadas`, que ya existía.
SET @falta := (SELECT COUNT(*) = 0 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'evaluaciones_fisicas' AND column_name = 'protocolo');
SET @cambio := IF(@falta, 'ALTER TABLE evaluaciones_fisicas ADD COLUMN protocolo TINYINT UNSIGNED NOT NULL DEFAULT 1', 'SELECT 1');
PREPARE cambio FROM @cambio;
EXECUTE cambio;
DEALLOCATE PREPARE cambio;
