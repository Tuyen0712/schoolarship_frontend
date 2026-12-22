-- Existing databases only. New databases already have these in schema.sql. Safe to run more than once.
ALTER TYPE criterion_category ADD VALUE IF NOT EXISTS 'other';
ALTER TABLE scholarships ADD COLUMN IF NOT EXISTS rule_set JSONB;
