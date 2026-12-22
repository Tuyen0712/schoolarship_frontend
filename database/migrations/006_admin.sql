-- Admin page. Existing databases only; new databases get these from schema.sql. Safe to run more than once.
ALTER TABLE user_accounts ADD COLUMN IF NOT EXISTS is_admin BOOLEAN NOT NULL DEFAULT FALSE; -- Set with: python -m app.accounts make-admin EMAIL
ALTER TABLE scholarship_submissions ADD COLUMN IF NOT EXISTS added_by_admin BOOLEAN NOT NULL DEFAULT FALSE; -- Added from the admin page, not suggested by a student

-- Who did what on the admin page. Kept when the account is deleted, with the email it had.
CREATE TABLE IF NOT EXISTS admin_actions (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id     UUID REFERENCES user_accounts(id) ON DELETE SET NULL,
  account_email  VARCHAR(255) NOT NULL,
  draft_id       VARCHAR(80) NOT NULL,
  action         VARCHAR(30) NOT NULL,
  detail         TEXT NOT NULL DEFAULT '',
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_admin_actions_draft ON admin_actions(draft_id, created_at DESC);
