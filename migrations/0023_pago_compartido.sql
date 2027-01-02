-- Pago compartido: lo que te devuelven. amount_cents sigue siendo lo que pagas al final (lo que cuenta en todas las sumas);
-- lo que se pagó es amount_cents + shared_cents.
ALTER TABLE charges ADD COLUMN shared_cents INTEGER NOT NULL DEFAULT 0;
ALTER TABLE fixed_expenses ADD COLUMN shared_cents INTEGER NOT NULL DEFAULT 0;
