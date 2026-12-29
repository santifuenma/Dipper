-- Las últimas novedades que ha visto cada persona (NEWS.id en src/news.js). Las cuentas que ya existían empiezan en 0 y las ven al entrar.
ALTER TABLE users ADD COLUMN news_seen INTEGER NOT NULL DEFAULT 0;
