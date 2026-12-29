-- What the table definitions can't express: a covering index, the balance view, guards and access rules.

-- Balances read only this index.
CREATE INDEX cash_transactions_balance_idx ON cash_transactions (business_date) INCLUDE (transaction_type, amount_paise);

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
-- Roles are shared by every database on a server, so it may already exist. The go-live script gives it a password.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'cashtrack_app') THEN CREATE ROLE cashtrack_app NOLOGIN; END IF;
END $$;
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
