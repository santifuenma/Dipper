-- Gastos fijos: se apuntan solos cada mes en su día. last_month = último mes ya apuntado ("2026-12").
CREATE TABLE fixed_expenses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  merchant_key TEXT NOT NULL,
  concept TEXT,
  amount_cents INTEGER NOT NULL,
  category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  card_id INTEGER REFERENCES cards(id) ON DELETE SET NULL,
  day INTEGER NOT NULL,
  last_month TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_fixed_user ON fixed_expenses(user_id, last_month);
