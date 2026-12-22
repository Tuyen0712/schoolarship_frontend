-- Existing databases only. New databases already have this column in schema.sql.
BEGIN;
ALTER TABLE documents ADD COLUMN IF NOT EXISTS ocr_result JSONB NOT NULL DEFAULT '{}'::jsonb;
COMMIT;
