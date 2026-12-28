-- Pagos borrados: se guardan 30 días para poder deshacerlo (POST /api/charges/:id/restore). Van aparte y no con una marca
-- en charges: así ninguna suma, lista ni búsqueda tiene que acordarse de saltárselos.
CREATE TABLE deleted_charges (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  data TEXT NOT NULL,
  deleted_at INTEGER NOT NULL
);
CREATE INDEX idx_deleted_charges_user ON deleted_charges(user_id, deleted_at);

-- 1 = "Son dos": este pago se parece a otro, pero no está repetido.
ALTER TABLE charges ADD COLUMN not_repeated INTEGER NOT NULL DEFAULT 0;

-- Día del mes en que se cobra (1-31; el 31 vale por el último día). La nómina va en budgets con category_id -1.
ALTER TABLE users ADD COLUMN payday INTEGER;

-- Clave que pone la app al apuntarlo: si se reenvía (sin conexión, respuesta perdida), no se crea dos veces.
ALTER TABLE fixed_expenses ADD COLUMN client_key TEXT;
