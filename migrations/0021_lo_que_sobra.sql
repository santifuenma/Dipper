-- Qué ha elegido la persona hacer con lo que le sobró de un mes (month): 'ahorro', 'sumar' (al mes siguiente) o 'nada'.
-- Lo sumado va también en budgets con category_id -3, solo en el mes que lo recibe.
CREATE TABLE leftovers (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  month TEXT NOT NULL,
  choice TEXT NOT NULL CHECK (choice IN ('ahorro', 'sumar', 'nada')),
  cents INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, month)
);
