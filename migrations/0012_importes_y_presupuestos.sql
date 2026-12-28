-- Importe tal como llegó de Apple Pay cuando hay que revisarlo: en otra moneda ("$50.00") o ilegible (amount_cents = 0).
-- NULL = importe en euros leído sin dudas, o ya corregido a mano.
ALTER TABLE charges ADD COLUMN amount_raw TEXT;

-- Gastos a mano sin comercio: antes compartían clave (el nombre de su categoría) y cambiar el nombre de uno los
-- cambiaba todos. Clave vacía = no pertenece a ningún comercio.
UPDATE charges SET merchant_key = ''
WHERE source = 'manual'
  AND (merchant_key = 'MANUAL' OR merchant_raw = (SELECT name FROM categories c WHERE c.id = charges.category_id));

-- Presupuesto por meses: cada fila vale desde from_month hasta la siguiente. category_id 0 = total del mes.
-- from_month '0000-00' = lo que había antes del primer cambio, para que los meses pasados no se muevan.
CREATE TABLE budgets (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category_id INTEGER NOT NULL,
  from_month TEXT NOT NULL,
  cents INTEGER NOT NULL,
  PRIMARY KEY (user_id, category_id, from_month)
);
