-- Existing databases only. New databases already have these in schema.sql. Safe to run more than once.
ALTER TYPE degree_level ADD VALUE IF NOT EXISTS 'Cử nhân' BEFORE 'Thạc sĩ';
ALTER TABLE student_profiles ALTER COLUMN gpa TYPE NUMERIC(5,2);
ALTER TABLE student_profiles ALTER COLUMN gpa_scale TYPE NUMERIC(5,2);
ALTER TABLE student_profiles ADD COLUMN IF NOT EXISTS birth_date DATE;
ALTER TABLE student_profiles ADD COLUMN IF NOT EXISTS extra_facts JSONB NOT NULL DEFAULT '{}'::jsonb;
CREATE TABLE IF NOT EXISTS student_answers (
  profile_id      UUID NOT NULL REFERENCES student_profiles(id) ON DELETE CASCADE,
  scholarship_id  UUID NOT NULL REFERENCES scholarships(id) ON DELETE CASCADE,
  rule_hash       CHAR(32) NOT NULL, -- Fingerprint of the rule; an answer is dropped when the rule itself changes
  satisfied       BOOLEAN NOT NULL,
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (profile_id, scholarship_id, rule_hash)
);
