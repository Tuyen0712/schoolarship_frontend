-- Existing databases only. New databases already have this in schema.sql. Safe to run more than once.
CREATE TABLE IF NOT EXISTS scholarship_submissions (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id      UUID NOT NULL REFERENCES student_profiles(id) ON DELETE CASCADE,
  title           VARCHAR(255) NOT NULL,
  source_url      TEXT,
  storage_path    TEXT,
  source_key      CHAR(64) NOT NULL, -- Hash of the link or file, to find duplicates
  draft_id        VARCHAR(80) NOT NULL UNIQUE, -- Draft in the agents project
  status          VARCHAR(20) NOT NULL DEFAULT 'queued' CHECK (status IN
                    ('queued', 'processing', 'awaiting_review', 'needs_admin', 'failed', 'approved', 'rejected', 'published')),
  message         TEXT NOT NULL DEFAULT '',
  scholarship_id  UUID REFERENCES scholarships(id) ON DELETE SET NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (source_url IS NOT NULL OR storage_path IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS idx_submissions_profile ON scholarship_submissions(profile_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_submissions_source ON scholarship_submissions(source_key);
