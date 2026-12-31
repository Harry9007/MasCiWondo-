-- Archivo generado desde shared/catalogoEjercicios.js (npm run generar-sql). No editar a mano.
-- Datos de la biblioteca. Requiere schema.sql o las migraciones. Se puede repetir.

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

SET @existe := (SELECT COUNT(*) FROM ejercicios_catalogo WHERE codigo = 'movilidad_unilateral_sin_peso');
UPDATE ejercicios_catalogo SET codigo = 'movilidad_unilateral_sin_peso' WHERE @existe = 0 AND codigo IS NULL AND nombre = 'Movilidad unilateral sin peso + apertura de cadera y tronco' ORDER BY id LIMIT 1;
INSERT INTO ejercicios_catalogo (codigo, nombre, categoria, impacto, equipamiento, correccion_tecnica, transferencia, video_url)
VALUES ('movilidad_unilateral_sin_peso', 'Movilidad unilateral sin peso + apertura de cadera y tronco', 'movilidad_recuperacion', 'bajo', 'ninguno', 'No compensar con la zona lumbar.', 'Rotación de cadera para dollyo chagi y yop chagi.', 'https://www.facebook.com/reel/1084289924122062')
ON DUPLICATE KEY UPDATE correccion_tecnica = VALUES(correccion_tecnica), transferencia = VALUES(transferencia), video_url = VALUES(video_url);

SET @existe := (SELECT COUNT(*) FROM ejercicios_catalogo WHERE codigo = 'equilibrio_unilateral_sin_peso');
UPDATE ejercicios_catalogo SET codigo = 'equilibrio_unilateral_sin_peso' WHERE @existe = 0 AND codigo IS NULL AND nombre = 'Equilibrio en apoyo unilateral con brazos arriba, sin disco' ORDER BY id LIMIT 1;
INSERT INTO ejercicios_catalogo (codigo, nombre, categoria, impacto, equipamiento, correccion_tecnica, transferencia, video_url)
VALUES ('equilibrio_unilateral_sin_peso', 'Equilibrio en apoyo unilateral con brazos arriba, sin disco', 'fuerza_adaptacion', 'bajo', 'ninguno', 'Core firme y eje alineado.', 'Equilibrio en guardias altas y pivotes.', 'https://www.facebook.com/reel/1084289924122062')
ON DUPLICATE KEY UPDATE correccion_tecnica = VALUES(correccion_tecnica), transferencia = VALUES(transferencia), video_url = VALUES(video_url);

SET @existe := (SELECT COUNT(*) FROM ejercicios_catalogo WHERE codigo = 'sentadilla_bulgara_sin_peso');
UPDATE ejercicios_catalogo SET codigo = 'sentadilla_bulgara_sin_peso' WHERE @existe = 0 AND codigo IS NULL AND nombre = 'Sentadilla búlgara con peso corporal' ORDER BY id LIMIT 1;
INSERT INTO ejercicios_catalogo (codigo, nombre, categoria, impacto, equipamiento, correccion_tecnica, transferencia, video_url)
VALUES ('sentadilla_bulgara_sin_peso', 'Sentadilla búlgara con peso corporal', 'fuerza_adaptacion', 'medio', 'banco', 'Bajar con control y empujar con el pie delantero.', 'Desplazamientos y frenadas.', 'https://www.facebook.com/reel/1084289924122062')
ON DUPLICATE KEY UPDATE correccion_tecnica = VALUES(correccion_tecnica), transferencia = VALUES(transferencia), video_url = VALUES(video_url);

SET @existe := (SELECT COUNT(*) FROM ejercicios_catalogo WHERE codigo = 'flexiones_tecnica');
UPDATE ejercicios_catalogo SET codigo = 'flexiones_tecnica' WHERE @existe = 0 AND codigo IS NULL AND nombre = 'Flexiones de brazos con buena técnica' ORDER BY id LIMIT 1;
INSERT INTO ejercicios_catalogo (codigo, nombre, categoria, impacto, equipamiento, correccion_tecnica, transferencia, video_url)
VALUES ('flexiones_tecnica', 'Flexiones de brazos con buena técnica', 'fuerza_resistencia', 'bajo', 'ninguno', 'Cuerpo recto. Con las rodillas apoyadas si se pierde la postura.', 'Guardia firme y empuje en el cuerpo a cuerpo.', '')
ON DUPLICATE KEY UPDATE correccion_tecnica = VALUES(correccion_tecnica), transferencia = VALUES(transferencia), video_url = VALUES(video_url);

SET @existe := (SELECT COUNT(*) FROM ejercicios_catalogo WHERE codigo = 'plancha_frontal');
UPDATE ejercicios_catalogo SET codigo = 'plancha_frontal' WHERE @existe = 0 AND codigo IS NULL AND nombre = 'Plancha frontal con antebrazos' ORDER BY id LIMIT 1;
INSERT INTO ejercicios_catalogo (codigo, nombre, categoria, impacto, equipamiento, correccion_tecnica, transferencia, video_url)
VALUES ('plancha_frontal', 'Plancha frontal con antebrazos', 'fuerza_resistencia', 'bajo', 'ninguno', 'Cadera alineada con hombros y tobillos; respirar normal.', 'Estabilidad del tronco al patear.', '')
ON DUPLICATE KEY UPDATE correccion_tecnica = VALUES(correccion_tecnica), transferencia = VALUES(transferencia), video_url = VALUES(video_url);

SET @existe := (SELECT COUNT(*) FROM ejercicios_catalogo WHERE codigo = 'tecnica_pateo_control');
UPDATE ejercicios_catalogo SET codigo = 'tecnica_pateo_control' WHERE @existe = 0 AND codigo IS NULL AND nombre = 'Técnica de pateo con control: ap chagi, dollyo chagi y yop chagi' ORDER BY id LIMIT 1;
INSERT INTO ejercicios_catalogo (codigo, nombre, categoria, impacto, equipamiento, correccion_tecnica, transferencia, video_url)
VALUES ('tecnica_pateo_control', 'Técnica de pateo con control: ap chagi, dollyo chagi y yop chagi', 'tecnica_kyorugi', 'bajo', 'ninguno', 'Rodilla arriba antes de extender; volver a la guardia sin perder el eje.', 'Patadas limpias cuando sube el ritmo.', '')
ON DUPLICATE KEY UPDATE correccion_tecnica = VALUES(correccion_tecnica), transferencia = VALUES(transferencia), video_url = VALUES(video_url);

SET @existe := (SELECT COUNT(*) FROM ejercicios_catalogo WHERE codigo = 'desplazamientos_guardia');
UPDATE ejercicios_catalogo SET codigo = 'desplazamientos_guardia' WHERE @existe = 0 AND codigo IS NULL AND nombre = 'Desplazamientos en guardia: avanzar, retroceder y salir en ángulo' ORDER BY id LIMIT 1;
INSERT INTO ejercicios_catalogo (codigo, nombre, categoria, impacto, equipamiento, correccion_tecnica, transferencia, video_url)
VALUES ('desplazamientos_guardia', 'Desplazamientos en guardia: avanzar, retroceder y salir en ángulo', 'tecnica_kyorugi', 'bajo', 'ninguno', 'Pasos cortos sin saltar, sin juntar ni cruzar los pies.', 'Entrar y salir de la distancia.', '')
ON DUPLICATE KEY UPDATE correccion_tecnica = VALUES(correccion_tecnica), transferencia = VALUES(transferencia), video_url = VALUES(video_url);

SET @existe := (SELECT COUNT(*) FROM ejercicios_catalogo WHERE codigo = 'tactica_distancia');
UPDATE ejercicios_catalogo SET codigo = 'tactica_distancia' WHERE @existe = 0 AND codigo IS NULL AND nombre = 'Táctica sin contacto: distancia, finta y respuesta' ORDER BY id LIMIT 1;
INSERT INTO ejercicios_catalogo (codigo, nombre, categoria, impacto, equipamiento, correccion_tecnica, transferencia, video_url)
VALUES ('tactica_distancia', 'Táctica sin contacto: distancia, finta y respuesta', 'tecnica_kyorugi', 'bajo', 'ninguno', 'En pareja o imaginando al rival, a ritmo cómodo.', 'Elegir el momento de atacar.', '')
ON DUPLICATE KEY UPDATE correccion_tecnica = VALUES(correccion_tecnica), transferencia = VALUES(transferencia), video_url = VALUES(video_url);

SET @existe := (SELECT COUNT(*) FROM ejercicios_catalogo WHERE codigo = 'defensa_contraataque');
UPDATE ejercicios_catalogo SET codigo = 'defensa_contraataque' WHERE @existe = 0 AND codigo IS NULL AND nombre = 'Bloqueos, esquivas y contraataque lento, sin contacto' ORDER BY id LIMIT 1;
INSERT INTO ejercicios_catalogo (codigo, nombre, categoria, impacto, equipamiento, correccion_tecnica, transferencia, video_url)
VALUES ('defensa_contraataque', 'Bloqueos, esquivas y contraataque lento, sin contacto', 'tecnica_kyorugi', 'bajo', 'ninguno', 'Guardia alta y mirada al frente todo el tiempo.', 'Responder sin perder la postura.', '')
ON DUPLICATE KEY UPDATE correccion_tecnica = VALUES(correccion_tecnica), transferencia = VALUES(transferencia), video_url = VALUES(video_url);

SET @existe := (SELECT COUNT(*) FROM ejercicios_catalogo WHERE codigo = 'poomsae_por_partes');
UPDATE ejercicios_catalogo SET codigo = 'poomsae_por_partes' WHERE @existe = 0 AND codigo IS NULL AND nombre = 'Poomsae por partes: giros, miradas y transiciones' ORDER BY id LIMIT 1;
INSERT INTO ejercicios_catalogo (codigo, nombre, categoria, impacto, equipamiento, correccion_tecnica, transferencia, video_url)
VALUES ('poomsae_por_partes', 'Poomsae por partes: giros, miradas y transiciones', 'poomsae', 'bajo', 'ninguno', 'Repetir despacio cada tramo hasta que salga limpio.', 'Precisión en el poomsae completo.', '')
ON DUPLICATE KEY UPDATE correccion_tecnica = VALUES(correccion_tecnica), transferencia = VALUES(transferencia), video_url = VALUES(video_url);

SET @existe := (SELECT COUNT(*) FROM ejercicios_catalogo WHERE codigo = 'posiciones_basicas');
UPDATE ejercicios_catalogo SET codigo = 'posiciones_basicas' WHERE @existe = 0 AND codigo IS NULL AND nombre = 'Posiciones y bloqueos básicos en línea' ORDER BY id LIMIT 1;
INSERT INTO ejercicios_catalogo (codigo, nombre, categoria, impacto, equipamiento, correccion_tecnica, transferencia, video_url)
VALUES ('posiciones_basicas', 'Posiciones y bloqueos básicos en línea', 'poomsae', 'bajo', 'ninguno', 'Altura constante de la cadera y talones firmes.', 'Base estable en cada movimiento.', '')
ON DUPLICATE KEY UPDATE correccion_tecnica = VALUES(correccion_tecnica), transferencia = VALUES(transferencia), video_url = VALUES(video_url);

SET @existe := (SELECT COUNT(*) FROM ejercicios_catalogo WHERE codigo = 'patadas_lentas_equilibrio');
UPDATE ejercicios_catalogo SET codigo = 'patadas_lentas_equilibrio' WHERE @existe = 0 AND codigo IS NULL AND nombre = 'Patadas lentas de poomsae y equilibrio' ORDER BY id LIMIT 1;
INSERT INTO ejercicios_catalogo (codigo, nombre, categoria, impacto, equipamiento, correccion_tecnica, transferencia, video_url)
VALUES ('patadas_lentas_equilibrio', 'Patadas lentas de poomsae y equilibrio', 'poomsae', 'bajo', 'ninguno', 'Subir y bajar la pierna sin prisa; apoyo firme.', 'Control de altura en las patadas.', '')
ON DUPLICATE KEY UPDATE correccion_tecnica = VALUES(correccion_tecnica), transferencia = VALUES(transferencia), video_url = VALUES(video_url);

SET @existe := (SELECT COUNT(*) FROM ejercicios_catalogo WHERE codigo = 'poomsae_ritmo');
UPDATE ejercicios_catalogo SET codigo = 'poomsae_ritmo' WHERE @existe = 0 AND codigo IS NULL AND nombre = 'Repaso caminado del poomsae: orden, ritmo y respiración' ORDER BY id LIMIT 1;
INSERT INTO ejercicios_catalogo (codigo, nombre, categoria, impacto, equipamiento, correccion_tecnica, transferencia, video_url)
VALUES ('poomsae_ritmo', 'Repaso caminado del poomsae: orden, ritmo y respiración', 'poomsae', 'bajo', 'ninguno', 'Sin fuerza: solo recorrido, tiempos y respiración.', 'Memoria y ritmo de competencia.', '')
ON DUPLICATE KEY UPDATE correccion_tecnica = VALUES(correccion_tecnica), transferencia = VALUES(transferencia), video_url = VALUES(video_url);

SET @existe := (SELECT COUNT(*) FROM ejercicios_catalogo WHERE codigo = 'movilidad_general');
UPDATE ejercicios_catalogo SET codigo = 'movilidad_general' WHERE @existe = 0 AND codigo IS NULL AND nombre = 'Movilidad de cadera, tobillo y espalda, sin peso' ORDER BY id LIMIT 1;
INSERT INTO ejercicios_catalogo (codigo, nombre, categoria, impacto, equipamiento, correccion_tecnica, transferencia, video_url)
VALUES ('movilidad_general', 'Movilidad de cadera, tobillo y espalda, sin peso', 'movilidad_recuperacion', 'bajo', 'ninguno', 'Movimiento lento y sin dolor.', 'Patear más alto con menos esfuerzo.', '')
ON DUPLICATE KEY UPDATE correccion_tecnica = VALUES(correccion_tecnica), transferencia = VALUES(transferencia), video_url = VALUES(video_url);

SET @existe := (SELECT COUNT(*) FROM ejercicios_catalogo WHERE codigo = 'estabilidad_tronco');
UPDATE ejercicios_catalogo SET codigo = 'estabilidad_tronco' WHERE @existe = 0 AND codigo IS NULL AND nombre = 'Estabilidad del tronco: puente, apoyos alternos y equilibrio' ORDER BY id LIMIT 1;
INSERT INTO ejercicios_catalogo (codigo, nombre, categoria, impacto, equipamiento, correccion_tecnica, transferencia, video_url)
VALUES ('estabilidad_tronco', 'Estabilidad del tronco: puente, apoyos alternos y equilibrio', 'fuerza_resistencia', 'bajo', 'ninguno', 'Cambiar de ejercicio cada 30 s, respirando normal.', 'Mantener la postura al patear.', '')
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
UPDATE ejercicios_catalogo e JOIN ejercicios_catalogo a ON a.codigo = 'calentamiento_movilidad' SET e.ejercicio_alternativo_id = a.id WHERE e.codigo = 'movilidad_unilateral_sin_peso' AND e.ejercicio_alternativo_id IS NULL;
UPDATE ejercicios_catalogo e JOIN ejercicios_catalogo a ON a.codigo = 'calentamiento_movilidad' SET e.ejercicio_alternativo_id = a.id WHERE e.codigo = 'equilibrio_unilateral_sin_peso' AND e.ejercicio_alternativo_id IS NULL;
UPDATE ejercicios_catalogo e JOIN ejercicios_catalogo a ON a.codigo = 'movilidad_unilateral_sin_peso' SET e.ejercicio_alternativo_id = a.id WHERE e.codigo = 'sentadilla_bulgara_sin_peso' AND e.ejercicio_alternativo_id IS NULL;
UPDATE ejercicios_catalogo e JOIN ejercicios_catalogo a ON a.codigo = 'calentamiento_movilidad' SET e.ejercicio_alternativo_id = a.id WHERE e.codigo = 'flexiones_tecnica' AND e.ejercicio_alternativo_id IS NULL;
UPDATE ejercicios_catalogo e JOIN ejercicios_catalogo a ON a.codigo = 'calentamiento_movilidad' SET e.ejercicio_alternativo_id = a.id WHERE e.codigo = 'plancha_frontal' AND e.ejercicio_alternativo_id IS NULL;
UPDATE ejercicios_catalogo e JOIN ejercicios_catalogo a ON a.codigo = 'calentamiento_movilidad' SET e.ejercicio_alternativo_id = a.id WHERE e.codigo = 'tecnica_pateo_control' AND e.ejercicio_alternativo_id IS NULL;
UPDATE ejercicios_catalogo e JOIN ejercicios_catalogo a ON a.codigo = 'calentamiento_movilidad' SET e.ejercicio_alternativo_id = a.id WHERE e.codigo = 'desplazamientos_guardia' AND e.ejercicio_alternativo_id IS NULL;
UPDATE ejercicios_catalogo e JOIN ejercicios_catalogo a ON a.codigo = 'calentamiento_movilidad' SET e.ejercicio_alternativo_id = a.id WHERE e.codigo = 'tactica_distancia' AND e.ejercicio_alternativo_id IS NULL;
UPDATE ejercicios_catalogo e JOIN ejercicios_catalogo a ON a.codigo = 'calentamiento_movilidad' SET e.ejercicio_alternativo_id = a.id WHERE e.codigo = 'defensa_contraataque' AND e.ejercicio_alternativo_id IS NULL;
UPDATE ejercicios_catalogo e JOIN ejercicios_catalogo a ON a.codigo = 'calentamiento_movilidad' SET e.ejercicio_alternativo_id = a.id WHERE e.codigo = 'poomsae_por_partes' AND e.ejercicio_alternativo_id IS NULL;
UPDATE ejercicios_catalogo e JOIN ejercicios_catalogo a ON a.codigo = 'calentamiento_movilidad' SET e.ejercicio_alternativo_id = a.id WHERE e.codigo = 'posiciones_basicas' AND e.ejercicio_alternativo_id IS NULL;
UPDATE ejercicios_catalogo e JOIN ejercicios_catalogo a ON a.codigo = 'calentamiento_movilidad' SET e.ejercicio_alternativo_id = a.id WHERE e.codigo = 'patadas_lentas_equilibrio' AND e.ejercicio_alternativo_id IS NULL;
UPDATE ejercicios_catalogo e JOIN ejercicios_catalogo a ON a.codigo = 'calentamiento_movilidad' SET e.ejercicio_alternativo_id = a.id WHERE e.codigo = 'poomsae_ritmo' AND e.ejercicio_alternativo_id IS NULL;
UPDATE ejercicios_catalogo e JOIN ejercicios_catalogo a ON a.codigo = 'calentamiento_movilidad' SET e.ejercicio_alternativo_id = a.id WHERE e.codigo = 'movilidad_general' AND e.ejercicio_alternativo_id IS NULL;
UPDATE ejercicios_catalogo e JOIN ejercicios_catalogo a ON a.codigo = 'calentamiento_movilidad' SET e.ejercicio_alternativo_id = a.id WHERE e.codigo = 'estabilidad_tronco' AND e.ejercicio_alternativo_id IS NULL;
