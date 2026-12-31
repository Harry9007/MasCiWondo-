-- Enlaces para poner una contraseña nueva. Se aplica después de la 006.
-- Se puede ejecutar varias veces y no borra ni cambia datos.

-- Del enlace solo se guarda su hash. `enviado_en` y `fallo` dicen cómo fue el correo; `fallo` lleva
-- una explicación general, nunca nombres ni direcciones.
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
