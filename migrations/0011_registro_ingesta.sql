-- Un renglón por cada intento de enviar pagos desde Atajos: qué resultado tuvo y por qué.
-- Sin importes ni comercios: solo nombres de campo, para poder diagnosticar un atajo mal montado.
CREATE TABLE ingest_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at INTEGER NOT NULL,
  user_id INTEGER,
  via TEXT NOT NULL,
  status INTEGER NOT NULL,
  reason TEXT,
  objects INTEGER NOT NULL DEFAULT 0,
  received INTEGER NOT NULL DEFAULT 0,
  added INTEGER NOT NULL DEFAULT 0,
  fields TEXT,
  content_type TEXT,
  user_agent TEXT,
  token_hint TEXT
);
CREATE INDEX idx_ingest_log_at ON ingest_log(at);
