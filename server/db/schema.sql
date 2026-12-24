-- MCMS On-Premises PostgreSQL Relational Schema
-- Automatically applied at startup when PostgreSQL is configured,
-- or run manually on your on-premises PostgreSQL database.

CREATE TABLE IF NOT EXISTS mcms_system_settings (
  id TEXT PRIMARY KEY,
  installed BOOLEAN NOT NULL DEFAULT FALSE,
  installed_at TEXT,
  primary_branch_id TEXT NOT NULL DEFAULT '',
  branding JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS mcms_branches (
  id TEXT PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  amharic_name TEXT,
  region TEXT NOT NULL,
  parent_branch_id TEXT,
  address TEXT NOT NULL,
  phone TEXT NOT NULL,
  fax TEXT,
  email TEXT NOT NULL,
  adjuster_desk TEXT,
  hours TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS mcms_roles (
  role TEXT PRIMARY KEY,
  user_group TEXT NOT NULL,
  can_view BOOLEAN NOT NULL DEFAULT TRUE,
  can_create_edit BOOLEAN NOT NULL DEFAULT FALSE,
  can_assign BOOLEAN NOT NULL DEFAULT FALSE,
  can_approve BOOLEAN NOT NULL DEFAULT FALSE,
  accept_sealed_bids BOOLEAN NOT NULL DEFAULT FALSE,
  is_custom BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS mcms_users (
  id TEXT PRIMARY KEY,
  employee_id TEXT NOT NULL,
  title TEXT,
  full_name TEXT NOT NULL,
  username TEXT UNIQUE NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  department TEXT NOT NULL,
  user_group TEXT NOT NULL,
  roles JSONB NOT NULL,
  branch_id TEXT,
  cross_branch_access BOOLEAN NOT NULL DEFAULT FALSE,
  reporting_manager TEXT,
  status TEXT NOT NULL,
  portal_type TEXT NOT NULL,
  garage_id TEXT,
  garage_name TEXT,
  trade_license_no TEXT,
  vehicle_type_serviced TEXT,
  garage_location TEXT,
  garage_address TEXT,
  created_at TEXT NOT NULL,
  last_login_at TEXT,
  password_hash TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_mcms_users_portal_status
  ON mcms_users (portal_type, status);

CREATE INDEX IF NOT EXISTS idx_mcms_users_branch
  ON mcms_users (branch_id);

CREATE TABLE IF NOT EXISTS mcms_claims (
  reference_number TEXT PRIMARY KEY,
  claim_number TEXT UNIQUE,
  submitted_at TEXT NOT NULL,
  status TEXT NOT NULL,
  branch_id TEXT NOT NULL,
  branch_name TEXT NOT NULL,
  branch_code TEXT NOT NULL,
  plate_number TEXT NOT NULL,
  policy_no TEXT NOT NULL,
  insured_name TEXT NOT NULL,
  policy_verification_status TEXT NOT NULL,
  assessment_request_status TEXT NOT NULL,
  bid_invitation_status TEXT NOT NULL,
  assigned_surveyor_id TEXT,
  winning_garage_id TEXT,
  payload JSONB NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_mcms_claims_branch
  ON mcms_claims (branch_id);

CREATE INDEX IF NOT EXISTS idx_mcms_claims_status
  ON mcms_claims (status);

CREATE INDEX IF NOT EXISTS idx_mcms_claims_plate
  ON mcms_claims (plate_number);

CREATE TABLE IF NOT EXISTS mcms_client_keys (
  reference_number_upper TEXT PRIMARY KEY,
  key_hash TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS mcms_branch_transfers (
  id TEXT PRIMARY KEY,
  transfer_number TEXT UNIQUE NOT NULL,
  from_branch_id TEXT NOT NULL,
  target_branch_id TEXT NOT NULL,
  status TEXT NOT NULL,
  sent_by_user_id TEXT NOT NULL,
  sent_at TEXT NOT NULL,
  payload JSONB NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_mcms_transfers_branches
  ON mcms_branch_transfers (from_branch_id, target_branch_id);

CREATE TABLE IF NOT EXISTS mcms_audit_logs (
  id TEXT PRIMARY KEY,
  timestamp TEXT NOT NULL,
  actor_username TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  branch_id TEXT NOT NULL,
  action TEXT NOT NULL,
  target_ref TEXT NOT NULL,
  detail TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS mcms_login_history (
  id TEXT PRIMARY KEY,
  timestamp TEXT NOT NULL,
  username TEXT NOT NULL,
  portal_type TEXT NOT NULL,
  outcome TEXT NOT NULL,
  reason TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);
