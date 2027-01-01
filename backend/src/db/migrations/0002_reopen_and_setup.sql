-- A recount reopens the day, so entries and corrections are possible before the next count.
CREATE OR REPLACE FUNCTION daily_closings_guard() RETURNS trigger LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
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
  IF OLD.status = 'locked' OR NEW.business_date <> OLD.business_date OR (OLD.status = 'open' AND NEW.status = 'locked') THEN
    RAISE EXCEPTION 'daily_closing_change_refused';
  END IF;
  -- Only a recount the owner asked for, with its reason on record, may reopen a counted day.
  IF OLD.status = 'submitted' AND NEW.status = 'open' AND (
    SELECT s.recount_requested_at FROM closing_submissions s WHERE s.daily_closing_id = NEW.id ORDER BY s.revision_number DESC LIMIT 1) IS NULL THEN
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
--> statement-breakpoint
-- Days already waiting for a recount when this was introduced.
UPDATE daily_closings d SET status = 'open', version = version + 1
WHERE d.status = 'submitted' AND (
  SELECT s.recount_requested_at FROM closing_submissions s WHERE s.daily_closing_id = d.id ORDER BY s.revision_number DESC LIMIT 1) IS NOT NULL;
--> statement-breakpoint
-- The owner sets the opening cash on a screen. cash_counter can hold only one row, and nothing lets the app change or delete it.
GRANT INSERT ON cash_counter, departments, document_sequences TO cashtrack_app;
