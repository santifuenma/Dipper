-- Lo que se ha apartado de cada nómina para ahorrar, confirmado por la persona. month es el mes que se vive con esa nómina.
-- La cantidad prevista va por meses en budgets con category_id -2; planned_cents la recuerda, por si se deshace.
-- users.payday admite también el 32: el último día hábil del mes.
CREATE TABLE savings (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  month TEXT NOT NULL,
  cents INTEGER NOT NULL,
  planned_cents INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, month)
);
