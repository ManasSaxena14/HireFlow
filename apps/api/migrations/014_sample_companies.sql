-- Up Migration
-- Marks the sample companies, so their jobs are never mistaken for real ones.
ALTER TABLE companies ADD COLUMN sample boolean NOT NULL DEFAULT false;

-- Down Migration
ALTER TABLE companies DROP COLUMN sample;
