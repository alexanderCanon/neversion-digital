ALTER TABLE clients ADD COLUMN phone TEXT NOT NULL DEFAULT '';
ALTER TABLE clients ADD COLUMN email TEXT NOT NULL DEFAULT '';
ALTER TABLE clients ADD COLUMN notes TEXT NOT NULL DEFAULT '';

ALTER TABLE services ADD COLUMN category TEXT NOT NULL DEFAULT '';
ALTER TABLE services ADD COLUMN max_profiles INTEGER NOT NULL DEFAULT 1 CHECK (max_profiles >= 1);
ALTER TABLE services ADD COLUMN price_full_cents INTEGER CHECK (price_full_cents IS NULL OR price_full_cents >= 0);
ALTER TABLE services ADD COLUMN duration_days INTEGER NOT NULL DEFAULT 30 CHECK (duration_days >= 1);
