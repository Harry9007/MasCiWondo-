-- Archivo generado desde shared/catalogoEjercicios.js (npm run generar-sql). No editar a mano.
-- Agrega codigo, correccion_tecnica, transferencia y video_url a ejercicios_catalogo y carga la biblioteca.
-- Se puede ejecutar varias veces. Seleccionar antes la base de datos del proyecto.

SET @falta := (SELECT COUNT(*) = 0 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'ejercicios_catalogo' AND column_name = 'codigo');
SET @cambio := IF(@falta, 'ALTER TABLE ejercicios_catalogo ADD COLUMN codigo VARCHAR(60) NULL', 'SELECT 1');
PREPARE cambio FROM @cambio;
EXECUTE cambio;
DEALLOCATE PREPARE cambio;

SET @falta := (SELECT COUNT(*) = 0 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'ejercicios_catalogo' AND column_name = 'correccion_tecnica');
SET @cambio := IF(@falta, 'ALTER TABLE ejercicios_catalogo ADD COLUMN correccion_tecnica VARCHAR(255) NULL', 'SELECT 1');
PREPARE cambio FROM @cambio;
EXECUTE cambio;
DEALLOCATE PREPARE cambio;

SET @falta := (SELECT COUNT(*) = 0 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'ejercicios_catalogo' AND column_name = 'transferencia');
SET @cambio := IF(@falta, 'ALTER TABLE ejercicios_catalogo ADD COLUMN transferencia VARCHAR(255) NULL', 'SELECT 1');
PREPARE cambio FROM @cambio;
EXECUTE cambio;
DEALLOCATE PREPARE cambio;

SET @falta := (SELECT COUNT(*) = 0 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'ejercicios_catalogo' AND column_name = 'video_url');
SET @cambio := IF(@falta, 'ALTER TABLE ejercicios_catalogo ADD COLUMN video_url VARCHAR(255) NULL', 'SELECT 1');
PREPARE cambio FROM @cambio;
EXECUTE cambio;
DEALLOCATE PREPARE cambio;

SET @falta := (SELECT COUNT(*) = 0 FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'ejercicios_catalogo' AND index_name = 'uq_ejercicio_codigo');
SET @cambio := IF(@falta, 'ALTER TABLE ejercicios_catalogo ADD UNIQUE INDEX uq_ejercicio_codigo (codigo)', 'SELECT 1');
PREPARE cambio FROM @cambio;
EXECUTE cambio;
DEALLOCATE PREPARE cambio;

-- Ejercicios: si ya existe una fila con el mismo nombre se reutiliza; nunca se borra ni se duplica.
SET @existe := (SELECT COUNT(*) FROM ejercicios_catalogo WHERE codigo = 'calentamiento_movilidad');
UPDATE ejercicios_catalogo SET codigo = 'calentamiento_movilidad' WHERE @existe = 0 AND codigo IS NULL AND nombre = 'Calentamiento dinamico + movilidad articular' ORDER BY id LIMIT 1;
INSERT INTO ejercicios_catalogo (codigo, nombre, categoria, impacto, equipamiento, correccion_tecnica, transferencia, video_url)
VALUES ('calentamiento_movilidad', 'Calentamiento dinamico + movilidad articular', 'movilidad_recuperacion', 'bajo', 'ninguno', NULL, NULL, NULL)
ON DUPLICATE KEY UPDATE correccion_tecnica = VALUES(correccion_tecnica), transferencia = VALUES(transferencia), video_url = VALUES(video_url);

SET @existe := (SELECT COUNT(*) FROM ejercicios_catalogo WHERE codigo = 'sentadilla_carga');
UPDATE ejercicios_catalogo SET codigo = 'sentadilla_carga' WHERE @existe = 0 AND codigo IS NULL AND nombre = 'Sentadilla con carga (%RM)' ORDER BY id LIMIT 1;
INSERT INTO ejercicios_catalogo (codigo, nombre, categoria, impacto, equipamiento, correccion_tecnica, transferencia, video_url)
VALUES ('sentadilla_carga', 'Sentadilla con carga (%RM)', 'fuerza_adaptacion', 'medio', 'gimnasio', NULL, NULL, NULL)
ON DUPLICATE KEY UPDATE correccion_tecnica = VALUES(correccion_tecnica), transferencia = VALUES(transferencia), video_url = VALUES(video_url);

SET @existe := (SELECT COUNT(*) FROM ejercicios_catalogo WHERE codigo = 'saltos_cajon');
UPDATE ejercicios_catalogo SET codigo = 'saltos_cajon' WHERE @existe = 0 AND codigo IS NULL AND nombre = 'Saltos al cajon / pliometria de tren inferior' ORDER BY id LIMIT 1;
INSERT INTO ejercicios_catalogo (codigo, nombre, categoria, impacto, equipamiento, correccion_tecnica, transferencia, video_url)
VALUES ('saltos_cajon', 'Saltos al cajon / pliometria de tren inferior', 'fuerza_potencia', 'alto', 'conos_vallas', NULL, NULL, NULL)
ON DUPLICATE KEY UPDATE correccion_tecnica = VALUES(correccion_tecnica), transferencia = VALUES(transferencia), video_url = VALUES(video_url);

SET @existe := (SELECT COUNT(*) FROM ejercicios_catalogo WHERE codigo = 'intermitente_peto_escudo');
UPDATE ejercicios_catalogo SET codigo = 'intermitente_peto_escudo' WHERE @existe = 0 AND codigo IS NULL AND nombre = 'Trabajo intermitente en peto/escudo (rondas 20s x 20s)' ORDER BY id LIMIT 1;
INSERT INTO ejercicios_catalogo (codigo, nombre, categoria, impacto, equipamiento, correccion_tecnica, transferencia, video_url)
VALUES ('intermitente_peto_escudo', 'Trabajo intermitente en peto/escudo (rondas 20s x 20s)', 'potencia_aerobica', 'alto', 'peto_escudo', NULL, NULL, NULL)
ON DUPLICATE KEY UPDATE correccion_tecnica = VALUES(correccion_tecnica), transferencia = VALUES(transferencia), video_url = VALUES(video_url);

SET @existe := (SELECT COUNT(*) FROM ejercicios_catalogo WHERE codigo = 'sombra_tecnica');
UPDATE ejercicios_catalogo SET codigo = 'sombra_tecnica' WHERE @existe = 0 AND codigo IS NULL AND nombre = 'Sombra tecnica de pateo y desplazamientos (ritmo controlado)' ORDER BY id LIMIT 1;
INSERT INTO ejercicios_catalogo (codigo, nombre, categoria, impacto, equipamiento, correccion_tecnica, transferencia, video_url)
VALUES ('sombra_tecnica', 'Sombra tecnica de pateo y desplazamientos (ritmo controlado)', 'tecnica_kyorugi', 'bajo', 'ninguno', NULL, NULL, NULL)
ON DUPLICATE KEY UPDATE correccion_tecnica = VALUES(correccion_tecnica), transferencia = VALUES(transferencia), video_url = VALUES(video_url);

SET @existe := (SELECT COUNT(*) FROM ejercicios_catalogo WHERE codigo = 'poomsae_control');
UPDATE ejercicios_catalogo SET codigo = 'poomsae_control' WHERE @existe = 0 AND codigo IS NULL AND nombre = 'Ejecucion de Poomsae con control postural y respiracion' ORDER BY id LIMIT 1;
INSERT INTO ejercicios_catalogo (codigo, nombre, categoria, impacto, equipamiento, correccion_tecnica, transferencia, video_url)
VALUES ('poomsae_control', 'Ejecucion de Poomsae con control postural y respiracion', 'poomsae', 'bajo', 'ninguno', NULL, NULL, NULL)
ON DUPLICATE KEY UPDATE correccion_tecnica = VALUES(correccion_tecnica), transferencia = VALUES(transferencia), video_url = VALUES(video_url);

SET @existe := (SELECT COUNT(*) FROM ejercicios_catalogo WHERE codigo = 'sprint_reaccion');
UPDATE ejercicios_catalogo SET codigo = 'sprint_reaccion' WHERE @existe = 0 AND codigo IS NULL AND nombre = 'Sprint corto / reaccion visual a estimulo' ORDER BY id LIMIT 1;
INSERT INTO ejercicios_catalogo (codigo, nombre, categoria, impacto, equipamiento, correccion_tecnica, transferencia, video_url)
VALUES ('sprint_reaccion', 'Sprint corto / reaccion visual a estimulo', 'velocidad_agilidad', 'alto', 'conos_vallas', NULL, NULL, NULL)
ON DUPLICATE KEY UPDATE correccion_tecnica = VALUES(correccion_tecnica), transferencia = VALUES(transferencia), video_url = VALUES(video_url);

SET @existe := (SELECT COUNT(*) FROM ejercicios_catalogo WHERE codigo = 'estiramiento_descarga');
UPDATE ejercicios_catalogo SET codigo = 'estiramiento_descarga' WHERE @existe = 0 AND codigo IS NULL AND nombre = 'Estiramiento guiado y descarga respiratoria' ORDER BY id LIMIT 1;
INSERT INTO ejercicios_catalogo (codigo, nombre, categoria, impacto, equipamiento, correccion_tecnica, transferencia, video_url)
VALUES ('estiramiento_descarga', 'Estiramiento guiado y descarga respiratoria', 'movilidad_recuperacion', 'bajo', 'ninguno', NULL, NULL, NULL)
ON DUPLICATE KEY UPDATE correccion_tecnica = VALUES(correccion_tecnica), transferencia = VALUES(transferencia), video_url = VALUES(video_url);

SET @existe := (SELECT COUNT(*) FROM ejercicios_catalogo WHERE codigo = 'pies_aro_ap_chagi');
UPDATE ejercicios_catalogo SET codigo = 'pies_aro_ap_chagi' WHERE @existe = 0 AND codigo IS NULL AND nombre = 'Juego de pies alrededor de un aro + ap chagi al escudo' ORDER BY id LIMIT 1;
INSERT INTO ejercicios_catalogo (codigo, nombre, categoria, impacto, equipamiento, correccion_tecnica, transferencia, video_url)
VALUES ('pies_aro_ap_chagi', 'Juego de pies alrededor de un aro + ap chagi al escudo', 'tecnica_kyorugi', 'medio', 'aro, escudo', 'Guardia alta, cadera neutra al pivotar y no cruzar los pies al cambiar de ángulo.', 'Control de distancia.', 'https://www.facebook.com/reel/1572426600842115')
ON DUPLICATE KEY UPDATE correccion_tecnica = VALUES(correccion_tecnica), transferencia = VALUES(transferencia), video_url = VALUES(video_url);

SET @existe := (SELECT COUNT(*) FROM ejercicios_catalogo WHERE codigo = 'pliometria_cajon');
UPDATE ejercicios_catalogo SET codigo = 'pliometria_cajon' WHERE @existe = 0 AND codigo IS NULL AND nombre = 'Pliometría en cajón (toques alternos, saltos verticales, rebotes entre cajones y zancada estable)' ORDER BY id LIMIT 1;
INSERT INTO ejercicios_catalogo (codigo, nombre, categoria, impacto, equipamiento, correccion_tecnica, transferencia, video_url)
VALUES ('pliometria_cajon', 'Pliometría en cajón (toques alternos, saltos verticales, rebotes entre cajones y zancada estable)', 'fuerza_potencia', 'alto', 'cajones', 'Amortiguar sobre el metatarso, extender cadera y rodilla sin hiperextender y frenar el centro de gravedad en la zancada.', NULL, 'https://www.facebook.com/reel/4613078255639462')
ON DUPLICATE KEY UPDATE correccion_tecnica = VALUES(correccion_tecnica), transferencia = VALUES(transferencia), video_url = VALUES(video_url);

SET @existe := (SELECT COUNT(*) FROM ejercicios_catalogo WHERE codigo = 'tactica_linea_escudo');
UPDATE ejercicios_catalogo SET codigo = 'tactica_linea_escudo' WHERE @existe = 0 AND codigo IS NULL AND nombre = 'Táctica en línea e intercambio con escudo en pareja' ORDER BY id LIMIT 1;
INSERT INTO ejercicios_catalogo (codigo, nombre, categoria, impacto, equipamiento, correccion_tecnica, transferencia, video_url)
VALUES ('tactica_linea_escudo', 'Táctica en línea e intercambio con escudo en pareja', 'tecnica_kyorugi', 'medio', 'escudo', 'Respetar la línea al entrar y salir, y recomponer la guardia tras el impacto.', NULL, 'https://www.facebook.com/reel/1180922488217653')
ON DUPLICATE KEY UPDATE correccion_tecnica = VALUES(correccion_tecnica), transferencia = VALUES(transferencia), video_url = VALUES(video_url);

SET @existe := (SELECT COUNT(*) FROM ejercicios_catalogo WHERE codigo = 'pateo_salto_reactivo');
UPDATE ejercicios_catalogo SET codigo = 'pateo_salto_reactivo' WHERE @existe = 0 AND codigo IS NULL AND nombre = 'Reactividad y pateo en salto a estímulo' ORDER BY id LIMIT 1;
INSERT INTO ejercicios_catalogo (codigo, nombre, categoria, impacto, equipamiento, correccion_tecnica, transferencia, video_url)
VALUES ('pateo_salto_reactivo', 'Reactividad y pateo en salto a estímulo', 'velocidad_agilidad', 'alto', 'ninguno', 'Sincronizar el cambio de apoyo con la señal y controlar el aterrizaje.', NULL, 'https://www.facebook.com/reel/1844434216831449')
ON DUPLICATE KEY UPDATE correccion_tecnica = VALUES(correccion_tecnica), transferencia = VALUES(transferencia), video_url = VALUES(video_url);

SET @existe := (SELECT COUNT(*) FROM ejercicios_catalogo WHERE codigo = 'movilidad_unilateral');
UPDATE ejercicios_catalogo SET codigo = 'movilidad_unilateral' WHERE @existe = 0 AND codigo IS NULL AND nombre = 'Movilidad unilateral con mancuerna + apertura de cadera y tronco' ORDER BY id LIMIT 1;
INSERT INTO ejercicios_catalogo (codigo, nombre, categoria, impacto, equipamiento, correccion_tecnica, transferencia, video_url)
VALUES ('movilidad_unilateral', 'Movilidad unilateral con mancuerna + apertura de cadera y tronco', 'movilidad_recuperacion', 'bajo', 'mancuerna', 'No compensar con la zona lumbar.', 'Rotación de cadera para dollyo chagi y yop chagi.', 'https://www.facebook.com/reel/1084289924122062')
ON DUPLICATE KEY UPDATE correccion_tecnica = VALUES(correccion_tecnica), transferencia = VALUES(transferencia), video_url = VALUES(video_url);

SET @existe := (SELECT COUNT(*) FROM ejercicios_catalogo WHERE codigo = 'disco_apoyo_unilateral');
UPDATE ejercicios_catalogo SET codigo = 'disco_apoyo_unilateral' WHERE @existe = 0 AND codigo IS NULL AND nombre = 'Sujeción de disco sobre la cabeza en apoyo unilateral' ORDER BY id LIMIT 1;
INSERT INTO ejercicios_catalogo (codigo, nombre, categoria, impacto, equipamiento, correccion_tecnica, transferencia, video_url)
VALUES ('disco_apoyo_unilateral', 'Sujeción de disco sobre la cabeza en apoyo unilateral', 'fuerza_adaptacion', 'bajo', 'disco', 'Core firme y eje alineado.', 'Equilibrio en guardias altas y pivotes.', 'https://www.facebook.com/reel/1084289924122062')
ON DUPLICATE KEY UPDATE correccion_tecnica = VALUES(correccion_tecnica), transferencia = VALUES(transferencia), video_url = VALUES(video_url);

SET @existe := (SELECT COUNT(*) FROM ejercicios_catalogo WHERE codigo = 'sentadilla_bulgara');
UPDATE ejercicios_catalogo SET codigo = 'sentadilla_bulgara' WHERE @existe = 0 AND codigo IS NULL AND nombre = 'Sentadilla búlgara con mancuernas' ORDER BY id LIMIT 1;
INSERT INTO ejercicios_catalogo (codigo, nombre, categoria, impacto, equipamiento, correccion_tecnica, transferencia, video_url)
VALUES ('sentadilla_bulgara', 'Sentadilla búlgara con mancuernas', 'fuerza_adaptacion', 'medio', 'banco, mancuernas', 'Bajar con control y empujar con el pie delantero.', 'Desplazamientos y frenadas.', 'https://www.facebook.com/reel/1084289924122062')
ON DUPLICATE KEY UPDATE correccion_tecnica = VALUES(correccion_tecnica), transferencia = VALUES(transferencia), video_url = VALUES(video_url);

SET @existe := (SELECT COUNT(*) FROM ejercicios_catalogo WHERE codigo = 'impulso_banco_unilateral');
UPDATE ejercicios_catalogo SET codigo = 'impulso_banco_unilateral' WHERE @existe = 0 AND codigo IS NULL AND nombre = 'Impulso explosivo a una pierna en banco' ORDER BY id LIMIT 1;
INSERT INTO ejercicios_catalogo (codigo, nombre, categoria, impacto, equipamiento, correccion_tecnica, transferencia, video_url)
VALUES ('impulso_banco_unilateral', 'Impulso explosivo a una pierna en banco', 'fuerza_potencia', 'medio', 'banco', 'Priorizar la velocidad antes que la carga.', 'Salida rápida.', 'https://www.facebook.com/reel/1084289924122062')
ON DUPLICATE KEY UPDATE correccion_tecnica = VALUES(correccion_tecnica), transferencia = VALUES(transferencia), video_url = VALUES(video_url);

SET @existe := (SELECT COUNT(*) FROM ejercicios_catalogo WHERE codigo = 'saltos_balon_medicinal');
UPDATE ejercicios_catalogo SET codigo = 'saltos_balon_medicinal' WHERE @existe = 0 AND codigo IS NULL AND nombre = 'Saltos explosivos con balón medicinal' ORDER BY id LIMIT 1;
INSERT INTO ejercicios_catalogo (codigo, nombre, categoria, impacto, equipamiento, correccion_tecnica, transferencia, video_url)
VALUES ('saltos_balon_medicinal', 'Saltos explosivos con balón medicinal', 'fuerza_potencia', 'alto', 'balón medicinal', 'Aterrizar suave con las rodillas alineadas.', 'Sincronización (timing) del salto.', 'https://www.facebook.com/reel/1084289924122062')
ON DUPLICATE KEY UPDATE correccion_tecnica = VALUES(correccion_tecnica), transferencia = VALUES(transferencia), video_url = VALUES(video_url);

SET @existe := (SELECT COUNT(*) FROM ejercicios_catalogo WHERE codigo = 'desplazamiento_lateral_reactivo');
UPDATE ejercicios_catalogo SET codigo = 'desplazamiento_lateral_reactivo' WHERE @existe = 0 AND codigo IS NULL AND nombre = 'Desplazamientos laterales reactivos con cambio de apoyo' ORDER BY id LIMIT 1;
INSERT INTO ejercicios_catalogo (codigo, nombre, categoria, impacto, equipamiento, correccion_tecnica, transferencia, video_url)
VALUES ('desplazamiento_lateral_reactivo', 'Desplazamientos laterales reactivos con cambio de apoyo', 'velocidad_agilidad', 'medio', 'ninguno', 'Reaccionar rápido y recuperar la postura neutra.', 'Esquivas, ángulos y rearme.', 'https://www.facebook.com/reel/1084289924122062')
ON DUPLICATE KEY UPDATE correccion_tecnica = VALUES(correccion_tecnica), transferencia = VALUES(transferencia), video_url = VALUES(video_url);

SET @existe := (SELECT COUNT(*) FROM ejercicios_catalogo WHERE codigo = 'pliometria_discos');
UPDATE ejercicios_catalogo SET codigo = 'pliometria_discos' WHERE @existe = 0 AND codigo IS NULL AND nombre = 'Pliometría con discos (split stance hops, skater hops, in and out)' ORDER BY id LIMIT 1;
INSERT INTO ejercicios_catalogo (codigo, nombre, categoria, impacto, equipamiento, correccion_tecnica, transferencia, video_url)
VALUES ('pliometria_discos', 'Pliometría con discos (split stance hops, skater hops, in and out)', 'velocidad_agilidad', 'alto', 'discos', NULL, 'Reactividad de tobillo y cambio de dirección.', 'https://www.facebook.com/reel/1815775626094636')
ON DUPLICATE KEY UPDATE correccion_tecnica = VALUES(correccion_tecnica), transferencia = VALUES(transferencia), video_url = VALUES(video_url);

-- Alternativas de menor impacto (respeta las que ya estén definidas).
UPDATE ejercicios_catalogo e JOIN ejercicios_catalogo a ON a.codigo = 'calentamiento_movilidad' SET e.ejercicio_alternativo_id = a.id WHERE e.codigo = 'sentadilla_carga' AND e.ejercicio_alternativo_id IS NULL;
UPDATE ejercicios_catalogo e JOIN ejercicios_catalogo a ON a.codigo = 'calentamiento_movilidad' SET e.ejercicio_alternativo_id = a.id WHERE e.codigo = 'saltos_cajon' AND e.ejercicio_alternativo_id IS NULL;
UPDATE ejercicios_catalogo e JOIN ejercicios_catalogo a ON a.codigo = 'sombra_tecnica' SET e.ejercicio_alternativo_id = a.id WHERE e.codigo = 'intermitente_peto_escudo' AND e.ejercicio_alternativo_id IS NULL;
UPDATE ejercicios_catalogo e JOIN ejercicios_catalogo a ON a.codigo = 'calentamiento_movilidad' SET e.ejercicio_alternativo_id = a.id WHERE e.codigo = 'sombra_tecnica' AND e.ejercicio_alternativo_id IS NULL;
UPDATE ejercicios_catalogo e JOIN ejercicios_catalogo a ON a.codigo = 'calentamiento_movilidad' SET e.ejercicio_alternativo_id = a.id WHERE e.codigo = 'poomsae_control' AND e.ejercicio_alternativo_id IS NULL;
UPDATE ejercicios_catalogo e JOIN ejercicios_catalogo a ON a.codigo = 'sombra_tecnica' SET e.ejercicio_alternativo_id = a.id WHERE e.codigo = 'sprint_reaccion' AND e.ejercicio_alternativo_id IS NULL;
UPDATE ejercicios_catalogo e JOIN ejercicios_catalogo a ON a.codigo = 'sombra_tecnica' SET e.ejercicio_alternativo_id = a.id WHERE e.codigo = 'pies_aro_ap_chagi' AND e.ejercicio_alternativo_id IS NULL;
UPDATE ejercicios_catalogo e JOIN ejercicios_catalogo a ON a.codigo = 'disco_apoyo_unilateral' SET e.ejercicio_alternativo_id = a.id WHERE e.codigo = 'pliometria_cajon' AND e.ejercicio_alternativo_id IS NULL;
UPDATE ejercicios_catalogo e JOIN ejercicios_catalogo a ON a.codigo = 'sombra_tecnica' SET e.ejercicio_alternativo_id = a.id WHERE e.codigo = 'tactica_linea_escudo' AND e.ejercicio_alternativo_id IS NULL;
UPDATE ejercicios_catalogo e JOIN ejercicios_catalogo a ON a.codigo = 'sombra_tecnica' SET e.ejercicio_alternativo_id = a.id WHERE e.codigo = 'pateo_salto_reactivo' AND e.ejercicio_alternativo_id IS NULL;
UPDATE ejercicios_catalogo e JOIN ejercicios_catalogo a ON a.codigo = 'calentamiento_movilidad' SET e.ejercicio_alternativo_id = a.id WHERE e.codigo = 'movilidad_unilateral' AND e.ejercicio_alternativo_id IS NULL;
UPDATE ejercicios_catalogo e JOIN ejercicios_catalogo a ON a.codigo = 'calentamiento_movilidad' SET e.ejercicio_alternativo_id = a.id WHERE e.codigo = 'disco_apoyo_unilateral' AND e.ejercicio_alternativo_id IS NULL;
UPDATE ejercicios_catalogo e JOIN ejercicios_catalogo a ON a.codigo = 'movilidad_unilateral' SET e.ejercicio_alternativo_id = a.id WHERE e.codigo = 'sentadilla_bulgara' AND e.ejercicio_alternativo_id IS NULL;
UPDATE ejercicios_catalogo e JOIN ejercicios_catalogo a ON a.codigo = 'movilidad_unilateral' SET e.ejercicio_alternativo_id = a.id WHERE e.codigo = 'impulso_banco_unilateral' AND e.ejercicio_alternativo_id IS NULL;
UPDATE ejercicios_catalogo e JOIN ejercicios_catalogo a ON a.codigo = 'sombra_tecnica' SET e.ejercicio_alternativo_id = a.id WHERE e.codigo = 'saltos_balon_medicinal' AND e.ejercicio_alternativo_id IS NULL;
UPDATE ejercicios_catalogo e JOIN ejercicios_catalogo a ON a.codigo = 'sombra_tecnica' SET e.ejercicio_alternativo_id = a.id WHERE e.codigo = 'desplazamiento_lateral_reactivo' AND e.ejercicio_alternativo_id IS NULL;
UPDATE ejercicios_catalogo e JOIN ejercicios_catalogo a ON a.codigo = 'sombra_tecnica' SET e.ejercicio_alternativo_id = a.id WHERE e.codigo = 'pliometria_discos' AND e.ejercicio_alternativo_id IS NULL;
