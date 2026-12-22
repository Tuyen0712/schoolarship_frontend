-- Existing databases only. New databases already have these in schema.sql. Safe to run more than once.
ALTER TABLE student_profiles DROP CONSTRAINT IF EXISTS student_profiles_email_key;
ALTER TABLE student_profiles ALTER COLUMN graduation_year DROP NOT NULL;
ALTER TABLE student_profiles ADD COLUMN IF NOT EXISTS avatar_path TEXT;

CREATE TABLE IF NOT EXISTS user_accounts (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id     UUID NOT NULL UNIQUE REFERENCES student_profiles(id) ON DELETE CASCADE,
  email          VARCHAR(255) NOT NULL UNIQUE CHECK (email = lower(email)), -- For signing in; the contact email is in the profile
  password_hash  TEXT, -- NULL: signs in with Google or Facebook only
  google_id      VARCHAR(255) UNIQUE,
  facebook_id    VARCHAR(255) UNIQUE,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_sessions (
  token_hash  CHAR(64) PRIMARY KEY, -- SHA-256 of the cookie; the cookie itself is never stored
  account_id  UUID NOT NULL REFERENCES user_accounts(id) ON DELETE CASCADE,
  expires_at  TIMESTAMPTZ NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_sessions_account ON user_sessions(account_id);
