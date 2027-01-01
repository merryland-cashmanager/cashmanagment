-- CashTrack schema DRAFT for review. Not a migration: the real ones come from Drizzle after approval.
-- Every table has: id bigint (primary key, used only for joins inside the database layer) and public_id uuid
-- (v7, made by the app; the only id that services, APIs and the browser use).
-- Money is integer paise. Business dates are IST dates. Foreign keys point one way only, so no table or
-- schema file depends on another in a circle.

-- clock_timestamp(), not now(): now() is when the transaction STARTED, before it waited for the lock.

-- ───────────── People and categories ─────────────
CREATE TABLE departments (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  public_id   uuid NOT NULL UNIQUE,
  code        text NOT NULL UNIQUE CHECK (code IN ('wellness', 'pharmacy')),
  name        text NOT NULL,
  description text NOT NULL DEFAULT '',
  is_active   boolean NOT NULL DEFAULT true
);

CREATE TABLE categories (
  id                    bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  public_id             uuid NOT NULL UNIQUE,
  department_id         bigint NOT NULL REFERENCES departments ON DELETE RESTRICT,
  name                  text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 80),
  name_key              text NOT NULL GENERATED ALWAYS AS (lower(btrim(name))) STORED,
  allows_cash_in        boolean NOT NULL,
  allows_expense        boolean NOT NULL,
  supports_consolidated boolean NOT NULL DEFAULT false,
  is_provisional        boolean NOT NULL DEFAULT false,
  is_active             boolean NOT NULL DEFAULT true,
  created_at            timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_at            timestamptz NOT NULL DEFAULT clock_timestamp(),
  CHECK (allows_cash_in OR allows_expense),
  CHECK (allows_cash_in OR NOT supports_consolidated),
  UNIQUE (department_id, name_key),
  UNIQUE (id, department_id)
);

CREATE TABLE users (
  id                 bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  public_id          uuid NOT NULL UNIQUE,
  username           text NOT NULL CHECK (username ~ '^[A-Za-z0-9._-]{3,32}$'),
  username_key       text NOT NULL GENERATED ALWAYS AS (lower(username)) STORED UNIQUE,
  full_name          text NOT NULL CHECK (length(btrim(full_name)) BETWEEN 2 AND 80),
  role               text NOT NULL CHECK (role IN ('admin', 'staff')),
  department_id      bigint REFERENCES departments ON DELETE RESTRICT,
  password_hash      text NOT NULL,
  is_active          boolean NOT NULL DEFAULT true,
  version            integer NOT NULL DEFAULT 1, -- +1 when username, department, password or active state changes
  last_sign_in_at    timestamptz,
  created_by_user_id bigint REFERENCES users ON DELETE RESTRICT,
  created_at         timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_at         timestamptz NOT NULL DEFAULT clock_timestamp(),
  CHECK ((role = 'admin') = (department_id IS NULL)),
  UNIQUE (id, department_id)
);
CREATE UNIQUE INDEX users_single_admin_uq ON users (role) WHERE role = 'admin';
CREATE INDEX users_department_idx ON users (department_id);
CREATE INDEX users_created_by_idx ON users (created_by_user_id);

-- The two composite foreign keys make it impossible to grant a category from another department.
CREATE TABLE user_category_permissions (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  public_id     uuid NOT NULL UNIQUE,
  user_id       bigint NOT NULL,
  category_id   bigint NOT NULL,
  department_id bigint NOT NULL,
  can_cash_in   boolean NOT NULL,
  can_expense   boolean NOT NULL,
  UNIQUE (user_id, category_id),
  FOREIGN KEY (user_id, department_id) REFERENCES users (id, department_id) ON DELETE RESTRICT,
  FOREIGN KEY (category_id, department_id) REFERENCES categories (id, department_id) ON DELETE RESTRICT,
  CHECK (can_cash_in OR can_expense)
);
CREATE INDEX user_category_permissions_category_idx ON user_category_permissions (category_id, department_id);

CREATE TABLE user_sessions (
  id                  bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  public_id           uuid NOT NULL UNIQUE,
  user_id             bigint NOT NULL REFERENCES users ON DELETE RESTRICT,
  token_hash          bytea NOT NULL UNIQUE, -- SHA-256 of the cookie; the cookie itself is never stored
  signed_in_at        timestamptz NOT NULL DEFAULT clock_timestamp(),
  last_seen_at        timestamptz NOT NULL DEFAULT clock_timestamp(),
  idle_expires_at     timestamptz NOT NULL,
  absolute_expires_at timestamptz NOT NULL,
  revoked_at          timestamptz,
  ip_address          text,
  user_agent          text
);
CREATE INDEX user_sessions_user_idx ON user_sessions (user_id, last_seen_at DESC);

CREATE TABLE sign_in_attempts (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  public_id     uuid NOT NULL UNIQUE,
  username_key    text NOT NULL,
  ip_address      text NOT NULL,
  failed_count    integer NOT NULL DEFAULT 0,
  next_allowed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  last_failed_at  timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (username_key, ip_address)
);
CREATE INDEX sign_in_attempts_last_failed_idx ON sign_in_attempts (last_failed_at);

-- ───────────── The cash counter ─────────────
-- One row. Every write locks it first, so two saves can never use the same cash.
CREATE TABLE cash_counter (
  id                    bigint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  public_id             uuid NOT NULL UNIQUE,
  opening_business_date date NOT NULL,
  opening_balance_paise bigint NOT NULL CHECK (opening_balance_paise >= 0),
  ledger_revision       bigint NOT NULL DEFAULT 0, -- +1 per ledger write; what open screens poll
  catalog_revision      bigint NOT NULL DEFAULT 1  -- +1 per staff or category write
);

CREATE TABLE document_sequences (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  public_id   uuid NOT NULL UNIQUE,
  prefix      text NOT NULL UNIQUE, -- CT-IN, CT-EX, CT-HO, CT-ADJ, CT-REV, CT-RP, CT-CR, CT-COR
  next_number bigint NOT NULL DEFAULT 1 CHECK (next_number > 0)
);

-- One row per day with activity. Quiet days have no row and need no closing.
CREATE TABLE daily_closings (
  id                        bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  public_id                 uuid NOT NULL UNIQUE,
  business_date             date NOT NULL UNIQUE,
  status                    text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'submitted', 'locked')),
  version                   integer NOT NULL DEFAULT 1,
  -- Everything below is written once, when the day is locked.
  opening_paise             bigint CHECK (opening_paise >= 0),
  expected_paise            bigint CHECK (expected_paise >= 0),
  verified_count_paise      bigint CHECK (verified_count_paise >= 0),
  adjustment_paise          bigint,
  adjustment_reason         text,
  count_override_reason     text,
  verified_by_user_id       bigint REFERENCES users ON DELETE RESTRICT,
  verified_by_name          text,
  verified_at               timestamptz,
  created_at                timestamptz NOT NULL DEFAULT clock_timestamp(),
  CONSTRAINT daily_closings_locked_shape CHECK (
    (status = 'locked') = (num_nonnulls(opening_paise, expected_paise, verified_count_paise, adjustment_paise,
                                        verified_by_user_id, verified_by_name, verified_at) = 7)
    AND (status = 'locked' OR num_nonnulls(opening_paise, expected_paise, verified_count_paise, adjustment_paise,
                                           verified_by_user_id, verified_at) = 0)),
  CONSTRAINT daily_closings_adjustment_adds_up CHECK (
    status <> 'locked' OR (
      verified_count_paise = expected_paise + adjustment_paise
      AND (adjustment_paise = 0 OR adjustment_reason IS NOT NULL)))
);
CREATE INDEX daily_closings_not_locked_idx ON daily_closings (business_date) WHERE status <> 'locked';
CREATE INDEX daily_closings_verified_by_idx ON daily_closings (verified_by_user_id);

CREATE TABLE closing_submissions ( -- each physical count; a recount adds a row, never edits one
  id                           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  public_id                    uuid NOT NULL UNIQUE,
  daily_closing_id             bigint NOT NULL REFERENCES daily_closings ON DELETE RESTRICT,
  revision_number              integer NOT NULL CHECK (revision_number > 0),
  submitted_by_user_id         bigint NOT NULL REFERENCES users ON DELETE RESTRICT,
  submitted_by_name            text NOT NULL,
  submitted_by_role            text NOT NULL,
  submitted_at                 timestamptz NOT NULL DEFAULT clock_timestamp(),
  opening_paise                bigint NOT NULL,
  cash_in_paise                bigint NOT NULL,
  expense_paise                bigint NOT NULL,
  handover_paise               bigint NOT NULL,
  expected_paise               bigint NOT NULL,
  counted_paise                bigint NOT NULL CHECK (counted_paise >= 0),
  remarks                      text CHECK (length(remarks) <= 300),
  recount_requested_by_user_id bigint REFERENCES users ON DELETE RESTRICT,
  recount_requested_at         timestamptz,
  recount_reason               text,
  UNIQUE (daily_closing_id, revision_number),
  CHECK (expected_paise = opening_paise + cash_in_paise - expense_paise - handover_paise),
  CHECK (counted_paise = expected_paise OR remarks IS NOT NULL),
  CHECK (num_nonnulls(recount_requested_by_user_id, recount_requested_at, recount_reason) IN (0, 3))
);
CREATE INDEX closing_submissions_submitted_by_idx ON closing_submissions (submitted_by_user_id);
CREATE INDEX closing_submissions_recount_by_idx ON closing_submissions (recount_requested_by_user_id);

CREATE TABLE receipts (
  id                  bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  public_id           uuid NOT NULL UNIQUE,
  uploaded_by_user_id bigint NOT NULL REFERENCES users ON DELETE RESTRICT,
  object_key          text NOT NULL UNIQUE, -- random; never the user's file name
  file_name           text NOT NULL,
  mime_type           text NOT NULL CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp')),
  size_bytes          integer NOT NULL CHECK (size_bytes BETWEEN 1 AND 4194304),
  sha256              bytea NOT NULL,
  created_at          timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX receipts_uploaded_by_idx ON receipts (uploaded_by_user_id);
CREATE INDEX receipts_created_idx ON receipts (created_at);

CREATE TABLE cash_transactions (
  id                         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  public_id                  uuid NOT NULL UNIQUE,
  reference_code             text NOT NULL UNIQUE,
  business_date              date NOT NULL REFERENCES daily_closings (business_date) ON DELETE RESTRICT,
  recorded_at                timestamptz NOT NULL DEFAULT clock_timestamp(),
  transaction_type           text NOT NULL CHECK (transaction_type IN ('cash_in', 'expense', 'handover', 'adjustment')),
  entry_role                 text NOT NULL DEFAULT 'standard' CHECK (entry_role IN ('standard', 'reversal', 'replacement')),
  amount_paise               bigint NOT NULL,
  is_superseded              boolean NOT NULL DEFAULT false, -- the only column that may ever change
  corrects_transaction_id    bigint REFERENCES cash_transactions ON DELETE RESTRICT, -- the original, on a reversal or replacement
  -- Who and what, with names as they were at the time.
  actor_user_id              bigint NOT NULL REFERENCES users ON DELETE RESTRICT,
  recorded_by_user_id        bigint NOT NULL REFERENCES users ON DELETE RESTRICT,
  actor_name                 text NOT NULL,
  department_id              bigint REFERENCES departments ON DELETE RESTRICT,
  department_name            text,
  category_id                bigint,
  category_name              text,
  -- Cash in
  collection_mode            text CHECK (collection_mode IN ('individual', 'consolidated')),
  customer_name              text CHECK (length(customer_name) BETWEEN 1 AND 120),
  consolidated_reference     text CHECK (length(consolidated_reference) BETWEEN 1 AND 64),
  sales_count                integer CHECK (sales_count BETWEEN 1 AND 100000),
  -- Expense
  purpose                    text CHECK (length(purpose) BETWEEN 1 AND 160),
  recipient                  text CHECK (length(recipient) <= 120),
  receipt_id                 bigint REFERENCES receipts ON DELETE RESTRICT,
  -- Handover
  handover_source_type       text CHECK (handover_source_type IN ('staff', 'shared_counter')),
  handover_source_user_id    bigint REFERENCES users ON DELETE RESTRICT,
  handover_source_name       text,
  received_by_user_id        bigint REFERENCES users ON DELETE RESTRICT,
  physical_receipt_confirmed_at timestamptz,
  remarks                    text CHECK (length(remarks) <= 300),
  backdate_reason            text,
  FOREIGN KEY (category_id, department_id) REFERENCES categories (id, department_id) ON DELETE RESTRICT,
  CONSTRAINT cash_transactions_amount CHECK (CASE
    WHEN transaction_type = 'adjustment' THEN entry_role = 'standard' AND amount_paise <> 0
    WHEN entry_role = 'reversal' THEN amount_paise BETWEEN -99999999999 AND -1
    ELSE amount_paise BETWEEN 1 AND 99999999999 END),
  CONSTRAINT cash_transactions_correction_link CHECK ((entry_role = 'standard') = (corrects_transaction_id IS NULL)),
  CONSTRAINT cash_transactions_reversal_final CHECK (NOT (entry_role = 'reversal' AND is_superseded)),
  CONSTRAINT cash_transactions_shape CHECK (CASE transaction_type
    WHEN 'cash_in' THEN num_nonnulls(category_id, department_id, category_name, department_name, collection_mode) = 5
      AND num_nonnulls(purpose, recipient, receipt_id, handover_source_type, received_by_user_id) = 0
      AND CASE collection_mode
        WHEN 'individual' THEN customer_name IS NOT NULL AND consolidated_reference IS NULL AND sales_count IS NULL
        ELSE customer_name IS NULL AND consolidated_reference IS NOT NULL END
    WHEN 'expense' THEN num_nonnulls(category_id, department_id, category_name, department_name, purpose) = 5
      AND num_nonnulls(collection_mode, customer_name, consolidated_reference, sales_count, handover_source_type, received_by_user_id) = 0
    WHEN 'handover' THEN num_nonnulls(handover_source_type, handover_source_name, received_by_user_id, physical_receipt_confirmed_at) = 4
      AND (handover_source_type = 'staff') = (handover_source_user_id IS NOT NULL)
      AND num_nonnulls(category_id, department_id, collection_mode, customer_name, consolidated_reference, sales_count, purpose, recipient, receipt_id) = 0
    ELSE num_nonnulls(category_id, department_id, collection_mode, customer_name, consolidated_reference, sales_count, purpose, recipient,
                      receipt_id, handover_source_type, received_by_user_id) = 0 END)
);
-- Balances read only this index.
CREATE INDEX cash_transactions_balance_idx ON cash_transactions (business_date) INCLUDE (transaction_type, amount_paise);
CREATE INDEX cash_transactions_day_list_idx ON cash_transactions (business_date DESC, recorded_at DESC, id DESC);
CREATE INDEX cash_transactions_actor_idx ON cash_transactions (actor_user_id, business_date DESC);
CREATE INDEX cash_transactions_category_idx ON cash_transactions (category_id, department_id, business_date DESC);
CREATE INDEX cash_transactions_department_idx ON cash_transactions (department_id, business_date DESC);
CREATE INDEX cash_transactions_recorded_by_idx ON cash_transactions (recorded_by_user_id);
CREATE INDEX cash_transactions_receipt_idx ON cash_transactions (receipt_id) WHERE receipt_id IS NOT NULL;
CREATE INDEX cash_transactions_source_user_idx ON cash_transactions (handover_source_user_id) WHERE handover_source_user_id IS NOT NULL;
CREATE INDEX cash_transactions_received_by_idx ON cash_transactions (received_by_user_id) WHERE received_by_user_id IS NOT NULL;
-- One receipt belongs to one expense (its corrections may carry it on).
CREATE UNIQUE INDEX cash_transactions_receipt_once_uq ON cash_transactions (receipt_id) WHERE receipt_id IS NOT NULL AND entry_role = 'standard';
-- A pharmacy batch reference counts once per day and department; corrected entries release it.
CREATE UNIQUE INDEX cash_transactions_batch_ref_uq ON cash_transactions (business_date, department_id, upper(btrim(consolidated_reference)))
  WHERE consolidated_reference IS NOT NULL AND entry_role <> 'reversal' AND NOT is_superseded;

-- At most one closing adjustment per day; this is how a closing finds its adjustment.
CREATE UNIQUE INDEX cash_transactions_one_adjustment_uq ON cash_transactions (business_date) WHERE transaction_type = 'adjustment';
-- An entry is reversed once and replaced at most once.
CREATE UNIQUE INDEX cash_transactions_correction_uq ON cash_transactions (corrects_transaction_id, entry_role) WHERE corrects_transaction_id IS NOT NULL;

-- ───────────── Corrections ─────────────
CREATE TABLE correction_requests (
  id                   bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  public_id            uuid NOT NULL UNIQUE,
  reference_code       text NOT NULL UNIQUE,
  transaction_id       bigint NOT NULL REFERENCES cash_transactions ON DELETE RESTRICT,
  requested_by_user_id bigint NOT NULL REFERENCES users ON DELETE RESTRICT,
  kind                 text NOT NULL CHECK (kind IN ('reversal_and_replacement', 'reversal_only')),
  proposed_changes     jsonb NOT NULL DEFAULT '{}',
  reason               text NOT NULL,
  status               text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'corrected', 'rejected')),
  requested_at         timestamptz NOT NULL DEFAULT clock_timestamp(),
  resolved_by_user_id  bigint REFERENCES users ON DELETE RESTRICT,
  resolved_at          timestamptz,
  resolution_reason    text,
  CHECK ((status = 'pending') = (resolved_at IS NULL) AND (status = 'pending') = (resolved_by_user_id IS NULL)),
  CHECK (status <> 'rejected' OR resolution_reason IS NOT NULL)
);
CREATE UNIQUE INDEX correction_requests_one_pending_uq ON correction_requests (transaction_id) WHERE status = 'pending';
CREATE INDEX correction_requests_transaction_idx ON correction_requests (transaction_id);
CREATE INDEX correction_requests_queue_idx ON correction_requests (status, requested_at DESC);
CREATE INDEX correction_requests_requested_by_idx ON correction_requests (requested_by_user_id);
CREATE INDEX correction_requests_resolved_by_idx ON correction_requests (resolved_by_user_id);

CREATE TABLE corrections (
  id                      bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  public_id               uuid NOT NULL UNIQUE,
  reference_code          text NOT NULL UNIQUE,
  original_transaction_id bigint NOT NULL UNIQUE REFERENCES cash_transactions ON DELETE RESTRICT, -- corrected once only
  correction_request_id   bigint UNIQUE REFERENCES correction_requests ON DELETE RESTRICT,
  kind                    text NOT NULL CHECK (kind IN ('reversal_and_replacement', 'reversal_only')),
  reason                  text NOT NULL,
  corrected_by_user_id    bigint NOT NULL REFERENCES users ON DELETE RESTRICT,
  corrected_at            timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX corrections_corrected_by_idx ON corrections (corrected_by_user_id);

-- ───────────── Alerts, history, retries ─────────────
CREATE TABLE notifications (
  id                    bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  public_id             uuid NOT NULL UNIQUE,
  recipient_user_id     bigint NOT NULL REFERENCES users ON DELETE RESTRICT,
  event_key             text NOT NULL, -- e.g. closing_overdue:2026-12-29; stops duplicates
  notification_type     text NOT NULL CHECK (notification_type IN ('expense_recorded', 'closing_submitted', 'closing_overdue', 'correction_requested')),
  transaction_id        bigint REFERENCES cash_transactions ON DELETE RESTRICT,
  daily_closing_id      bigint REFERENCES daily_closings ON DELETE RESTRICT,
  correction_request_id bigint REFERENCES correction_requests ON DELETE RESTRICT,
  details               jsonb NOT NULL, -- the facts shown, as they were at the time
  created_at            timestamptz NOT NULL DEFAULT clock_timestamp(),
  read_at               timestamptz,
  UNIQUE (recipient_user_id, event_key)
);
CREATE INDEX notifications_inbox_idx ON notifications (recipient_user_id, created_at DESC, id DESC);
CREATE INDEX notifications_unread_idx ON notifications (recipient_user_id) WHERE read_at IS NULL;
CREATE INDEX notifications_transaction_idx ON notifications (transaction_id);
CREATE INDEX notifications_closing_idx ON notifications (daily_closing_id);
CREATE INDEX notifications_request_idx ON notifications (correction_request_id);

CREATE TABLE audit_logs (
  id               bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  public_id        uuid NOT NULL UNIQUE,
  occurred_at      timestamptz NOT NULL DEFAULT clock_timestamp(),
  business_date    date NOT NULL,
  actor_user_id    bigint REFERENCES users ON DELETE RESTRICT, -- NULL = the system
  actor_name       text NOT NULL,
  action           text NOT NULL, -- the app's AuditEventType values
  entity_type      text NOT NULL,
  entity_public_id uuid,
  entity_label     text,
  before_values    jsonb,
  after_values     jsonb,
  reason           text,
  correlation_id   uuid, -- one save can write several rows
  ip_address       text
);
CREATE INDEX audit_logs_time_idx ON audit_logs (occurred_at DESC, id DESC);
CREATE INDEX audit_logs_day_idx ON audit_logs (business_date DESC, id DESC);
CREATE INDEX audit_logs_entity_idx ON audit_logs (entity_type, entity_public_id, occurred_at DESC);
CREATE INDEX audit_logs_actor_idx ON audit_logs (actor_user_id, occurred_at DESC);

CREATE TABLE idempotency_keys (
  id               bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  public_id        uuid NOT NULL UNIQUE,
  actor_user_id    bigint NOT NULL REFERENCES users ON DELETE RESTRICT,
  key              text NOT NULL CHECK (length(key) BETWEEN 8 AND 100),
  action           text NOT NULL,
  request_hash     bytea NOT NULL,
  result_public_id uuid NOT NULL,
  created_at       timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (actor_user_id, key)
);
CREATE INDEX idempotency_keys_created_idx ON idempotency_keys (created_at);

-- ───────────── Opening and expected cash for every day that isn't locked ─────────────
CREATE VIEW open_day_balances WITH (security_invoker = true) AS
WITH base AS (
  SELECT coalesce(l.verified_count_paise, c.opening_balance_paise) AS paise
  FROM cash_counter c LEFT JOIN LATERAL (
    SELECT business_date, verified_count_paise FROM daily_closings WHERE status = 'locked' ORDER BY business_date DESC LIMIT 1) l ON true
), days AS (
  SELECT d.business_date, d.status,
    coalesce(sum(t.amount_paise) FILTER (WHERE t.transaction_type = 'cash_in'), 0)::bigint  AS cash_in_paise,
    coalesce(sum(t.amount_paise) FILTER (WHERE t.transaction_type = 'expense'), 0)::bigint  AS expense_paise,
    coalesce(sum(t.amount_paise) FILTER (WHERE t.transaction_type = 'handover'), 0)::bigint AS handover_paise
  FROM daily_closings d LEFT JOIN cash_transactions t ON t.business_date = d.business_date
  WHERE d.status <> 'locked' -- always the newest days: the guard below only locks the oldest open day
  GROUP BY d.business_date, d.status
), running AS (
  SELECT days.*, (base.paise + sum(cash_in_paise - expense_paise - handover_paise) OVER (ORDER BY business_date))::bigint AS expected_paise
  FROM days CROSS JOIN base
)
SELECT business_date, status, (expected_paise - cash_in_paise + expense_paise + handover_paise)::bigint AS opening_paise,
       cash_in_paise, expense_paise, handover_paise, expected_paise
FROM running;

-- ───────────── Last line of defence, even if app code forgets a rule or the lock ─────────────
CREATE FUNCTION cash_transactions_guard() RETURNS trigger LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE day_status text; original_paise bigint;
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'cash_transactions_append_only'; END IF;
  IF TG_OP = 'UPDATE' AND (OLD.is_superseded OR NOT NEW.is_superseded
     OR (to_jsonb(NEW) - 'is_superseded') IS DISTINCT FROM (to_jsonb(OLD) - 'is_superseded')) THEN
    RAISE EXCEPTION 'cash_transactions_append_only';
  END IF;
  PERFORM 1 FROM cash_counter FOR UPDATE; -- no cost when the app already holds it
  SELECT status INTO day_status FROM daily_closings WHERE business_date = NEW.business_date;
  -- The closing adjustment is the one entry allowed on a submitted day, just before it locks.
  IF day_status <> (CASE WHEN NEW.transaction_type = 'adjustment' THEN 'submitted' ELSE 'open' END) THEN
    RAISE EXCEPTION 'business_day_closed';
  END IF;
  IF TG_OP = 'INSERT' AND NEW.entry_role <> 'standard' THEN
    SELECT amount_paise INTO original_paise FROM cash_transactions
     WHERE id = NEW.corrects_transaction_id AND is_superseded AND business_date = NEW.business_date
       AND transaction_type = NEW.transaction_type AND actor_user_id = NEW.actor_user_id;
    IF original_paise IS NULL OR (NEW.entry_role = 'reversal' AND NEW.amount_paise <> -original_paise) THEN
      RAISE EXCEPTION 'correction_does_not_match_original';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER cash_transactions_guard BEFORE INSERT OR UPDATE OR DELETE ON cash_transactions
  FOR EACH ROW EXECUTE FUNCTION cash_transactions_guard();

-- Runs at commit, so the steps of a correction or a lock may pass through odd states on the way.
CREATE FUNCTION cash_never_negative() RETURNS trigger LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM open_day_balances WHERE opening_paise < 0 OR expected_paise < 0) THEN
    RAISE EXCEPTION 'insufficient_cash';
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER cash_never_negative AFTER INSERT ON cash_transactions
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION cash_never_negative();

CREATE FUNCTION daily_closings_guard() RETURNS trigger LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'daily_closing_change_refused'; END IF;
  PERFORM 1 FROM cash_counter FOR UPDATE;
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'open' OR NEW.business_date < (SELECT opening_business_date FROM cash_counter)
       OR EXISTS (SELECT 1 FROM daily_closings WHERE status = 'locked' AND business_date > NEW.business_date) THEN
      RAISE EXCEPTION 'daily_closing_change_refused';
    END IF;
    RETURN NEW;
  END IF;
  IF OLD.status = 'locked' OR NEW.business_date <> OLD.business_date
     OR (OLD.status = 'submitted' AND NEW.status = 'open') OR (OLD.status = 'open' AND NEW.status = 'locked') THEN
    RAISE EXCEPTION 'daily_closing_change_refused';
  END IF;
  IF NEW.status = 'locked' THEN
    IF EXISTS (SELECT 1 FROM daily_closings WHERE status <> 'locked' AND business_date < NEW.business_date) THEN
      RAISE EXCEPTION 'earlier_day_not_locked';
    END IF;
    IF NEW.adjustment_paise <> coalesce((SELECT amount_paise FROM cash_transactions
         WHERE business_date = NEW.business_date AND transaction_type = 'adjustment'), 0) THEN
      RAISE EXCEPTION 'adjustment_entry_mismatch';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER daily_closings_guard BEFORE INSERT OR UPDATE OR DELETE ON daily_closings
  FOR EACH ROW EXECUTE FUNCTION daily_closings_guard();

CREATE FUNCTION audit_logs_append_only() RETURNS trigger LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN RAISE EXCEPTION 'audit_logs_append_only'; END $$;
CREATE TRIGGER audit_logs_append_only BEFORE UPDATE OR DELETE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION audit_logs_append_only();

-- ───────────── Access: the app's role can do only what the app needs ─────────────
CREATE ROLE cashtrack_app NOLOGIN;
ALTER ROLE cashtrack_app SET statement_timeout = '10s';
ALTER ROLE cashtrack_app SET lock_timeout = '5s';
ALTER ROLE cashtrack_app SET idle_in_transaction_session_timeout = '10s';
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO cashtrack_app;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO cashtrack_app;
GRANT INSERT ON categories, users, user_category_permissions, user_sessions, sign_in_attempts, daily_closings, closing_submissions,
  receipts, cash_transactions, correction_requests, corrections, notifications, audit_logs, idempotency_keys TO cashtrack_app;
GRANT UPDATE ON categories, users, user_category_permissions, user_sessions, sign_in_attempts, daily_closings, correction_requests,
  document_sequences TO cashtrack_app;
GRANT UPDATE (ledger_revision, catalog_revision) ON cash_counter TO cashtrack_app;
GRANT UPDATE (is_superseded) ON cash_transactions TO cashtrack_app;
GRANT UPDATE (recount_requested_by_user_id, recount_requested_at, recount_reason) ON closing_submissions TO cashtrack_app;
GRANT UPDATE (read_at) ON notifications TO cashtrack_app;
GRANT DELETE ON user_category_permissions, user_sessions, sign_in_attempts, receipts, idempotency_keys TO cashtrack_app;

DO $$ DECLARE t text; BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY %I ON %I TO cashtrack_app USING (true) WITH CHECK (true)', t || '_app', t);
  END LOOP;
  -- Close Supabase's public Data API, now and for future tables. These roles exist only on Supabase.
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
    REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated;
  END IF;
END $$;
