-- Meses en que una categoría descansa: Navidad termina en diciembre y no sale desde enero, sin tocar lo ya gastado en ella.
-- from_month es el primer mes sin ella y to_month el mes en que vuelve (NULL = no ha vuelto).
CREATE TABLE category_breaks (
  category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  from_month TEXT NOT NULL,
  to_month TEXT,
  PRIMARY KEY (category_id, from_month)
);
