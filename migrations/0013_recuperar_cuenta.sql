-- Código de recuperación: permite poner una contraseña nueva sin saber la anterior. Solo se guarda su huella.
ALTER TABLE users ADD COLUMN recovery_hash TEXT;
