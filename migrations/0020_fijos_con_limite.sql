-- Límite de un gasto fijo: último mes en que se cobra ("2027-03"). NULL = sin límite.
ALTER TABLE fixed_expenses ADD COLUMN end_month TEXT;
