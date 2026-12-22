-- ============================================================================
-- ScholarLens — Modern Scholarship Intelligence Dashboard
-- PostgreSQL Database Schema (Supabase / PostgreSQL 15+ compatible)
-- ============================================================================

-- Extensions
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. ENUM TYPES
-- ============================================================================
CREATE TYPE degree_level AS ENUM ('Cử nhân', 'Thạc sĩ', 'Tiến sĩ');
CREATE TYPE funding_type AS ENUM ('Toàn phần', 'Bán phần');
CREATE TYPE funding_pref AS ENUM ('Toàn phần', 'Bán phần', 'Tất cả');
CREATE TYPE eligibility_status AS ENUM ('eligible', 'partial', 'ineligible');
CREATE TYPE criterion_category AS ENUM ('gpa', 'language', 'experience', 'degree', 'document', 'other');
CREATE TYPE criterion_status AS ENUM ('met', 'partial', 'missing');
CREATE TYPE document_category AS ENUM (
  'Bảng điểm',
  'Chứng chỉ',
  'CV / Resume',
  'SOP / Essay',
  'Thư giới thiệu',
  'Khác'
);
CREATE TYPE document_scan_status AS ENUM ('verified', 'scanning', 'needs_review');
CREATE TYPE application_stage AS ENUM ('not_started', 'preparing', 'reviewing', 'submitted');
CREATE TYPE achievement_type AS ENUM ('publication', 'award', 'leadership');
CREATE TYPE milestone_priority AS ENUM ('high', 'medium', 'low');

-- ============================================================================
-- 2. HELPER TRIGGER FOR updated_at
-- ============================================================================
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- 3. CORE TABLES
-- ============================================================================

-- 3.1 Student Profile (My Profile view)
CREATE TABLE student_profiles (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name              VARCHAR(150) NOT NULL,
  email                  VARCHAR(255) NOT NULL,
  nationality            VARCHAR(100) NOT NULL DEFAULT 'Việt Nam',
  university             VARCHAR(255) NOT NULL,
  major                  VARCHAR(255) NOT NULL,
  graduation_year        SMALLINT CHECK (graduation_year BETWEEN 1990 AND 2100),
  target_degree          degree_level NOT NULL DEFAULT 'Thạc sĩ',
  birth_date             DATE,
  gpa                    NUMERIC(5,2) NOT NULL CHECK (gpa >= 0),
  gpa_scale              NUMERIC(5,2) NOT NULL DEFAULT 4.00 CHECK (gpa_scale > 0),
  ielts                  NUMERIC(2,1) CHECK (ielts BETWEEN 0 AND 9.0),
  toefl                  SMALLINT CHECK (toefl BETWEEN 0 AND 120),
  gre                    SMALLINT CHECK (gre BETWEEN 260 AND 340),
  work_experience_years  NUMERIC(4,1) NOT NULL DEFAULT 0 CHECK (work_experience_years >= 0),
  research_months        SMALLINT NOT NULL DEFAULT 0 CHECK (research_months >= 0),
  funding_preference     funding_pref NOT NULL DEFAULT 'Toàn phần',
  target_fields          TEXT[] NOT NULL DEFAULT '{}',
  preferred_countries    TEXT[] NOT NULL DEFAULT '{}',
  research_keywords      TEXT[] NOT NULL DEFAULT '{}',
  bio                    TEXT NOT NULL DEFAULT '',
  avatar_path            TEXT,
  extra_facts            JSONB NOT NULL DEFAULT '{}'::jsonb, -- Optional facts used by the rules, see ExtraFacts in schemas.py
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_student_profiles_updated_at
  BEFORE UPDATE ON student_profiles
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 3.1b Accounts and sign-in sessions
CREATE TABLE user_accounts (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id     UUID NOT NULL UNIQUE REFERENCES student_profiles(id) ON DELETE CASCADE,
  email          VARCHAR(255) NOT NULL UNIQUE CHECK (email = lower(email)), -- For signing in; the contact email is in the profile
  password_hash  TEXT, -- NULL: signs in with Google or Facebook only
  google_id      VARCHAR(255) UNIQUE,
  facebook_id    VARCHAR(255) UNIQUE,
  is_admin       BOOLEAN NOT NULL DEFAULT FALSE, -- Set with: python -m app.accounts make-admin EMAIL
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE user_sessions (
  token_hash  CHAR(64) PRIMARY KEY, -- SHA-256 of the cookie; the cookie itself is never stored
  account_id  UUID NOT NULL REFERENCES user_accounts(id) ON DELETE CASCADE,
  expires_at  TIMESTAMPTZ NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_sessions_account ON user_sessions(account_id);

-- 3.2 Academic Achievements (My Profile -> Thành tích, công bố, lãnh đạo)
CREATE TABLE academic_achievements (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id    UUID NOT NULL REFERENCES student_profiles(id) ON DELETE CASCADE,
  type          achievement_type NOT NULL,
  title         VARCHAR(300) NOT NULL,
  organization  VARCHAR(255) NOT NULL,
  year          VARCHAR(20) NOT NULL,
  note          TEXT NOT NULL DEFAULT '',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_achievements_profile ON academic_achievements(profile_id);

-- 3.3 Scholarships Catalog (Scholarships & Dashboard views)
CREATE TABLE scholarships (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code              VARCHAR(16) NOT NULL UNIQUE,
  name              VARCHAR(255) NOT NULL,
  organization      VARCHAR(255) NOT NULL,
  country           VARCHAR(100) NOT NULL,
  region            VARCHAR(100) NOT NULL,
  degree_levels     degree_level[] NOT NULL DEFAULT '{}',
  funding_type      funding_type NOT NULL,
  funding_value     VARCHAR(100) NOT NULL,
  stipend_monthly   VARCHAR(100),
  deadline          DATE NOT NULL,
  cycle             VARCHAR(30) NOT NULL,
  fields            TEXT[] NOT NULL DEFAULT '{}',
  required_docs     document_category[] NOT NULL DEFAULT '{}',
  summary           TEXT NOT NULL,
  official_url      TEXT,
  acceptance_rate   VARCHAR(20),
  median_gpa        NUMERIC(3,2),
  median_ielts      NUMERIC(2,1),
  agent_confidence  SMALLINT NOT NULL DEFAULT 90 CHECK (agent_confidence BETWEEN 0 AND 100),
  rule_set          JSONB, -- AND/OR rules approved by an admin; NULL for hand-made criteria
  last_scanned_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_scholarships_country ON scholarships(country);
CREATE INDEX idx_scholarships_funding ON scholarships(funding_type);
CREATE INDEX idx_scholarships_deadline ON scholarships(deadline);

CREATE TRIGGER trg_scholarships_updated_at
  BEFORE UPDATE ON scholarships
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 3.4 Scholarship Criteria & Evidence Quotes (Assessment Detail view)
CREATE TABLE scholarship_criteria (
  id                         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  scholarship_id             UUID NOT NULL REFERENCES scholarships(id) ON DELETE CASCADE,
  criterion_key              VARCHAR(64) NOT NULL,
  label                      VARCHAR(255) NOT NULL,
  category                   criterion_category NOT NULL,
  weight                     SMALLINT NOT NULL CHECK (weight > 0 AND weight <= 100),
  required_summary           TEXT NOT NULL,
  required_doc_category      document_category,
  min_gpa                    NUMERIC(3,2),
  min_ielts                  NUMERIC(2,1),
  min_experience_years       NUMERIC(4,1),
  allowed_degrees            degree_level[],
  quote_text                 TEXT NOT NULL,
  quote_source               VARCHAR(255) NOT NULL,
  quote_section              VARCHAR(255) NOT NULL,
  agent_reasoning_met        TEXT NOT NULL,
  agent_reasoning_partial    TEXT NOT NULL,
  agent_reasoning_missing    TEXT NOT NULL,
  action_if_not_met          TEXT NOT NULL,
  sort_order                 SMALLINT NOT NULL DEFAULT 0,
  UNIQUE (scholarship_id, criterion_key)
);

CREATE INDEX idx_criteria_scholarship ON scholarship_criteria(scholarship_id, sort_order);

-- 3.5 Uploaded Documents (Documents view)
CREATE TABLE documents (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id         UUID NOT NULL REFERENCES student_profiles(id) ON DELETE CASCADE,
  name               VARCHAR(255) NOT NULL,
  category           document_category NOT NULL,
  storage_path       TEXT, -- S3 / Supabase Storage object key
  size_bytes         BIGINT NOT NULL CHECK (size_bytes >= 0),
  mime_type          VARCHAR(150) NOT NULL,
  scan_status        document_scan_status NOT NULL DEFAULT 'scanning',
  confidence         SMALLINT NOT NULL DEFAULT 0 CHECK (confidence BETWEEN 0 AND 100),
  extracted_summary  TEXT NOT NULL DEFAULT '',
  extracted_quote    TEXT,
  ocr_result         JSONB NOT NULL DEFAULT '{}'::jsonb,
  uploaded_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_documents_profile ON documents(profile_id);
CREATE INDEX idx_documents_category ON documents(category);
CREATE INDEX idx_documents_scan_status ON documents(scan_status);

-- 3.6 Document <-> Scholarship Links (Many-to-Many tagging)
CREATE TABLE document_scholarship_links (
  document_id     UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  scholarship_id  UUID NOT NULL REFERENCES scholarships(id) ON DELETE CASCADE,
  linked_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (document_id, scholarship_id)
);

CREATE INDEX idx_doc_links_scholarship ON document_scholarship_links(scholarship_id);

-- 3.7 Student Scholarship Tracking (Bookmark & Kanban Stage per student)
CREATE TABLE student_scholarship_tracking (
  profile_id      UUID NOT NULL REFERENCES student_profiles(id) ON DELETE CASCADE,
  scholarship_id  UUID NOT NULL REFERENCES scholarships(id) ON DELETE CASCADE,
  bookmarked      BOOLEAN NOT NULL DEFAULT FALSE,
  stage           application_stage NOT NULL DEFAULT 'not_started',
  notes           TEXT NOT NULL DEFAULT '',
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (profile_id, scholarship_id)
);

CREATE INDEX idx_tracking_stage ON student_scholarship_tracking(profile_id, stage);

CREATE TRIGGER trg_tracking_updated_at
  BEFORE UPDATE ON student_scholarship_tracking
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 3.7b Student answers to conditions the profile cannot settle (Assessment Detail view)
CREATE TABLE student_answers (
  profile_id      UUID NOT NULL REFERENCES student_profiles(id) ON DELETE CASCADE,
  scholarship_id  UUID NOT NULL REFERENCES scholarships(id) ON DELETE CASCADE,
  rule_hash       CHAR(32) NOT NULL, -- Fingerprint of the rule; an answer is dropped when the rule itself changes
  satisfied       BOOLEAN NOT NULL,
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (profile_id, scholarship_id, rule_hash)
);

-- 3.8 Milestones (Deadline Tracker view)
CREATE TABLE milestones (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id      UUID NOT NULL REFERENCES student_profiles(id) ON DELETE CASCADE,
  scholarship_id  UUID NOT NULL REFERENCES scholarships(id) ON DELETE CASCADE,
  title           VARCHAR(300) NOT NULL,
  due_date        DATE NOT NULL,
  priority        milestone_priority NOT NULL DEFAULT 'medium',
  completed       BOOLEAN NOT NULL DEFAULT FALSE,
  owner_note      TEXT NOT NULL DEFAULT '',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_milestones_profile_due ON milestones(profile_id, due_date);
CREATE INDEX idx_milestones_scholarship ON milestones(scholarship_id);

CREATE TRIGGER trg_milestones_updated_at
  BEFORE UPDATE ON milestones
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 3.9 Agent Assessments (Computed / Cached Results for Dashboard & Assessment Detail)
CREATE TABLE assessments (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id           UUID NOT NULL REFERENCES student_profiles(id) ON DELETE CASCADE,
  scholarship_id       UUID NOT NULL REFERENCES scholarships(id) ON DELETE CASCADE,
  overall_score        SMALLINT NOT NULL CHECK (overall_score BETWEEN 0 AND 100),
  status               eligibility_status NOT NULL,
  verdict_label        VARCHAR(120) NOT NULL,
  met_count            SMALLINT NOT NULL DEFAULT 0,
  partial_count        SMALLINT NOT NULL DEFAULT 0,
  missing_count        SMALLINT NOT NULL DEFAULT 0,
  verified_docs_count  SMALLINT NOT NULL DEFAULT 0,
  agent_confidence     SMALLINT NOT NULL DEFAULT 90 CHECK (agent_confidence BETWEEN 0 AND 100),
  evaluated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (profile_id, scholarship_id)
);

CREATE INDEX idx_assessments_profile_score ON assessments(profile_id, overall_score DESC);

-- 3.10 Criterion Evaluation Results (Per-criterion snapshot inside an Assessment)
CREATE TABLE assessment_criteria_results (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  assessment_id        UUID NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
  criterion_id         UUID NOT NULL REFERENCES scholarship_criteria(id) ON DELETE CASCADE,
  matched_document_id  UUID REFERENCES documents(id) ON DELETE SET NULL,
  status               criterion_status NOT NULL,
  score                SMALLINT NOT NULL CHECK (score BETWEEN 0 AND 100),
  weighted_points      NUMERIC(5,2) NOT NULL DEFAULT 0,
  student_value        VARCHAR(255) NOT NULL DEFAULT '',
  reasoning            TEXT NOT NULL,
  UNIQUE (assessment_id, criterion_id)
);

CREATE INDEX idx_acr_assessment ON assessment_criteria_results(assessment_id);

-- 3.11 Scholarships suggested by students, waiting for an admin
CREATE TABLE scholarship_submissions (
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
  added_by_admin  BOOLEAN NOT NULL DEFAULT FALSE, -- Added from the admin page, not suggested by a student
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (source_url IS NOT NULL OR storage_path IS NOT NULL)
);
CREATE INDEX idx_submissions_profile ON scholarship_submissions(profile_id, created_at DESC);
CREATE INDEX idx_submissions_source ON scholarship_submissions(source_key);

-- Who did what on the admin page. Kept when the account is deleted, with the email it had.
CREATE TABLE admin_actions (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id     UUID REFERENCES user_accounts(id) ON DELETE SET NULL,
  account_email  VARCHAR(255) NOT NULL,
  draft_id       VARCHAR(80) NOT NULL,
  action         VARCHAR(30) NOT NULL,
  detail         TEXT NOT NULL DEFAULT '',
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_admin_actions_draft ON admin_actions(draft_id, created_at DESC);

-- ============================================================================
-- 4. CONVENIENCE VIEW FOR DASHBOARD SUMMARY
-- ============================================================================
CREATE OR REPLACE VIEW v_dashboard_overview AS
SELECT
  a.profile_id,
  s.id AS scholarship_id,
  s.code,
  s.name,
  s.country,
  s.funding_type,
  s.funding_value,
  s.deadline,
  (s.deadline - CURRENT_DATE) AS days_remaining,
  COALESCE(t.bookmarked, FALSE) AS bookmarked,
  COALESCE(t.stage, 'not_started') AS stage,
  a.overall_score,
  a.status,
  a.verdict_label,
  a.met_count,
  a.partial_count,
  a.missing_count,
  a.evaluated_at
FROM assessments a
JOIN scholarships s ON s.id = a.scholarship_id
LEFT JOIN student_scholarship_tracking t
  ON t.profile_id = a.profile_id AND t.scholarship_id = a.scholarship_id;
