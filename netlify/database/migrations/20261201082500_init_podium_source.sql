-- ============================================================================
-- Podium Source · Sponsor-Facing USDM / DDF Study Definitions Repository Schema
-- ============================================================================

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'sponsor_lead', -- admin | sponsor_lead | read_only
  organization TEXT DEFAULT '',
  active BOOLEAN NOT NULL DEFAULT TRUE,
  allowed_study_ids JSONB DEFAULT NULL,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS sdr_studies (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  sponsor TEXT NOT NULL DEFAULT '',
  payload JSONB NOT NULL,
  updated_by TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
