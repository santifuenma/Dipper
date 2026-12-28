-- Avisos que salen solos (src/notices.js): el parón de Apple Pay y el resumen de la semana.
-- Cada uno se guarda antes de enviarse: así no se repite (kind + ref) y el service worker puede pedir su texto.
CREATE TABLE notices (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  ref TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  path TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, kind, ref)
);
ALTER TABLE users ADD COLUMN weekly_off INTEGER NOT NULL DEFAULT 0;
