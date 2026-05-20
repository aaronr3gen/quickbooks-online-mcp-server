CREATE TABLE IF NOT EXISTS journal_drafts (
  draft_id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  version INTEGER NOT NULL,
  status TEXT NOT NULL,
  input_json TEXT NOT NULL,
  validation_json TEXT NOT NULL,
  qbo_payload_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  original_qbo_journal_entry_id TEXT,
  original_snapshot_json TEXT,
  edit_reason TEXT
);

CREATE TABLE IF NOT EXISTS journal_draft_versions (
  id INTEGER PRIMARY KEY,
  draft_id TEXT NOT NULL,
  version INTEGER NOT NULL,
  diff_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS journal_approvals (
  draft_id TEXT PRIMARY KEY,
  approved_by TEXT NOT NULL,
  approval_note TEXT,
  approved_at TEXT NOT NULL,
  draft_version INTEGER NOT NULL,
  payload_hash TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS journal_postings (
  id INTEGER PRIMARY KEY,
  draft_id TEXT,
  qbo_journal_entry_id TEXT,
  sync_token TEXT,
  request_payload_json TEXT NOT NULL,
  response_payload_json TEXT NOT NULL,
  posted_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS journal_api_logs (
  id INTEGER PRIMARY KEY,
  operation TEXT NOT NULL,
  request_json TEXT NOT NULL,
  response_json TEXT,
  error TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS qbo_connections (
  realm_id TEXT PRIMARY KEY,
  environment TEXT NOT NULL,
  token_ciphertext TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_events (
  id INTEGER PRIMARY KEY,
  event_type TEXT NOT NULL,
  actor TEXT,
  payload_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);
