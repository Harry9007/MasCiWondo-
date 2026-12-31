-- Planes modelo del entrenador (sin deportista) y textos de sus informes. Se aplica después de la 005.
-- Se puede ejecutar varias veces y no borra ni cambia datos: los planes que ya existen siguen igual.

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
