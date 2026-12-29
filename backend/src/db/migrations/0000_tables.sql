CREATE TABLE "categories" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "categories_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"public_id" uuid NOT NULL,
	"department_id" bigint NOT NULL,
	"name" text NOT NULL,
	"name_key" text GENERATED ALWAYS AS (lower(btrim(name))) STORED NOT NULL,
	"allows_cash_in" boolean NOT NULL,
	"allows_expense" boolean NOT NULL,
	"supports_consolidated" boolean DEFAULT false NOT NULL,
	"is_provisional" boolean DEFAULT false NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	CONSTRAINT "categories_public_id_unique" UNIQUE("public_id"),
	CONSTRAINT "categories_department_id_name_key_key" UNIQUE("department_id","name_key"),
	CONSTRAINT "categories_id_department_id_key" UNIQUE("id","department_id"),
	CONSTRAINT "categories_name_check" CHECK (length(btrim(name)) BETWEEN 1 AND 80),
	CONSTRAINT "categories_usage_check" CHECK (allows_cash_in OR allows_expense),
	CONSTRAINT "categories_consolidated_check" CHECK (allows_cash_in OR NOT supports_consolidated)
);
--> statement-breakpoint
CREATE TABLE "departments" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "departments_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"public_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "departments_public_id_unique" UNIQUE("public_id"),
	CONSTRAINT "departments_code_unique" UNIQUE("code"),
	CONSTRAINT "departments_code_check" CHECK (code IN ('wellness', 'pharmacy'))
);
--> statement-breakpoint
CREATE TABLE "sign_in_attempts" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "sign_in_attempts_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"public_id" uuid NOT NULL,
	"username_key" text NOT NULL,
	"ip_address" text NOT NULL,
	"failed_count" integer DEFAULT 0 NOT NULL,
	"next_allowed_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	"last_failed_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	CONSTRAINT "sign_in_attempts_public_id_unique" UNIQUE("public_id"),
	CONSTRAINT "sign_in_attempts_username_key_ip_address_key" UNIQUE("username_key","ip_address")
);
--> statement-breakpoint
CREATE TABLE "user_category_permissions" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "user_category_permissions_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"public_id" uuid NOT NULL,
	"user_id" bigint NOT NULL,
	"category_id" bigint NOT NULL,
	"department_id" bigint NOT NULL,
	"can_cash_in" boolean NOT NULL,
	"can_expense" boolean NOT NULL,
	CONSTRAINT "user_category_permissions_public_id_unique" UNIQUE("public_id"),
	CONSTRAINT "user_category_permissions_user_id_category_id_key" UNIQUE("user_id","category_id"),
	CONSTRAINT "user_category_permissions_any_check" CHECK (can_cash_in OR can_expense)
);
--> statement-breakpoint
CREATE TABLE "user_sessions" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "user_sessions_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"public_id" uuid NOT NULL,
	"user_id" bigint NOT NULL,
	"token_hash" "bytea" NOT NULL,
	"signed_in_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	"idle_expires_at" timestamp with time zone NOT NULL,
	"absolute_expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"ip_address" text,
	"user_agent" text,
	CONSTRAINT "user_sessions_public_id_unique" UNIQUE("public_id"),
	CONSTRAINT "user_sessions_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "users_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"public_id" uuid NOT NULL,
	"username" text NOT NULL,
	"username_key" text GENERATED ALWAYS AS (lower(username)) STORED NOT NULL,
	"full_name" text NOT NULL,
	"role" text NOT NULL,
	"department_id" bigint,
	"password_hash" text NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"last_sign_in_at" timestamp with time zone,
	"created_by_user_id" bigint,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	CONSTRAINT "users_public_id_unique" UNIQUE("public_id"),
	CONSTRAINT "users_username_key_key" UNIQUE("username_key"),
	CONSTRAINT "users_id_department_id_key" UNIQUE("id","department_id"),
	CONSTRAINT "users_username_check" CHECK (username ~ '^[A-Za-z0-9._-]{3,32}$'),
	CONSTRAINT "users_full_name_check" CHECK (length(btrim(full_name)) BETWEEN 2 AND 80),
	CONSTRAINT "users_role_check" CHECK (role IN ('admin', 'staff')),
	CONSTRAINT "users_department_check" CHECK ((role = 'admin') = (department_id IS NULL))
);
--> statement-breakpoint
CREATE TABLE "closing_submissions" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "closing_submissions_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"public_id" uuid NOT NULL,
	"daily_closing_id" bigint NOT NULL,
	"revision_number" integer NOT NULL,
	"submitted_by_user_id" bigint NOT NULL,
	"submitted_by_name" text NOT NULL,
	"submitted_by_role" text NOT NULL,
	"submitted_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	"opening_paise" bigint NOT NULL,
	"cash_in_paise" bigint NOT NULL,
	"expense_paise" bigint NOT NULL,
	"handover_paise" bigint NOT NULL,
	"expected_paise" bigint NOT NULL,
	"counted_paise" bigint NOT NULL,
	"remarks" text,
	"recount_requested_by_user_id" bigint,
	"recount_requested_at" timestamp with time zone,
	"recount_reason" text,
	CONSTRAINT "closing_submissions_public_id_unique" UNIQUE("public_id"),
	CONSTRAINT "closing_submissions_daily_closing_id_revision_number_key" UNIQUE("daily_closing_id","revision_number"),
	CONSTRAINT "closing_submissions_revision_check" CHECK (revision_number > 0),
	CONSTRAINT "closing_submissions_counted_check" CHECK (counted_paise >= 0),
	CONSTRAINT "closing_submissions_remarks_check" CHECK (length(remarks) <= 300),
	CONSTRAINT "closing_submissions_expected_check" CHECK (expected_paise = opening_paise + cash_in_paise - expense_paise - handover_paise),
	CONSTRAINT "closing_submissions_difference_check" CHECK (counted_paise = expected_paise OR remarks IS NOT NULL),
	CONSTRAINT "closing_submissions_recount_check" CHECK (num_nonnulls(recount_requested_by_user_id, recount_requested_at, recount_reason) IN (0, 3))
);
--> statement-breakpoint
CREATE TABLE "daily_closings" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "daily_closings_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"public_id" uuid NOT NULL,
	"business_date" date NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"opening_paise" bigint,
	"expected_paise" bigint,
	"verified_count_paise" bigint,
	"adjustment_paise" bigint,
	"adjustment_reason" text,
	"count_override_reason" text,
	"verified_by_user_id" bigint,
	"verified_by_name" text,
	"verified_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	CONSTRAINT "daily_closings_public_id_unique" UNIQUE("public_id"),
	CONSTRAINT "daily_closings_business_date_unique" UNIQUE("business_date"),
	CONSTRAINT "daily_closings_status_check" CHECK (status IN ('open', 'submitted', 'locked')),
	CONSTRAINT "daily_closings_amounts_check" CHECK (opening_paise >= 0 AND expected_paise >= 0 AND verified_count_paise >= 0),
	CONSTRAINT "daily_closings_locked_shape" CHECK ((status = 'locked') = (num_nonnulls(opening_paise, expected_paise, verified_count_paise, adjustment_paise, verified_by_user_id, verified_by_name, verified_at) = 7)
    AND (status = 'locked' OR num_nonnulls(opening_paise, expected_paise, verified_count_paise, adjustment_paise, verified_by_user_id, verified_at) = 0)),
	CONSTRAINT "daily_closings_adjustment_adds_up" CHECK (status <> 'locked' OR (verified_count_paise = expected_paise + adjustment_paise AND (adjustment_paise = 0 OR adjustment_reason IS NOT NULL)))
);
--> statement-breakpoint
CREATE TABLE "cash_counter" (
	"id" bigint PRIMARY KEY DEFAULT 1 NOT NULL,
	"public_id" uuid NOT NULL,
	"opening_business_date" date NOT NULL,
	"opening_balance_paise" bigint NOT NULL,
	"ledger_revision" bigint DEFAULT 0 NOT NULL,
	"catalog_revision" bigint DEFAULT 1 NOT NULL,
	CONSTRAINT "cash_counter_public_id_unique" UNIQUE("public_id"),
	CONSTRAINT "cash_counter_single_row" CHECK (id = 1),
	CONSTRAINT "cash_counter_opening_check" CHECK (opening_balance_paise >= 0)
);
--> statement-breakpoint
CREATE TABLE "cash_transactions" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "cash_transactions_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"public_id" uuid NOT NULL,
	"reference_code" text NOT NULL,
	"business_date" date NOT NULL,
	"recorded_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	"transaction_type" text NOT NULL,
	"entry_role" text DEFAULT 'standard' NOT NULL,
	"amount_paise" bigint NOT NULL,
	"is_superseded" boolean DEFAULT false NOT NULL,
	"corrects_transaction_id" bigint,
	"actor_user_id" bigint NOT NULL,
	"recorded_by_user_id" bigint NOT NULL,
	"actor_name" text NOT NULL,
	"department_id" bigint,
	"department_name" text,
	"category_id" bigint,
	"category_name" text,
	"collection_mode" text,
	"customer_name" text,
	"consolidated_reference" text,
	"sales_count" integer,
	"purpose" text,
	"recipient" text,
	"receipt_id" bigint,
	"handover_source_type" text,
	"handover_source_user_id" bigint,
	"handover_source_name" text,
	"received_by_user_id" bigint,
	"physical_receipt_confirmed_at" timestamp with time zone,
	"remarks" text,
	"backdate_reason" text,
	CONSTRAINT "cash_transactions_public_id_unique" UNIQUE("public_id"),
	CONSTRAINT "cash_transactions_reference_code_unique" UNIQUE("reference_code"),
	CONSTRAINT "cash_transactions_type_check" CHECK (transaction_type IN ('cash_in', 'expense', 'handover', 'adjustment')),
	CONSTRAINT "cash_transactions_role_check" CHECK (entry_role IN ('standard', 'reversal', 'replacement')),
	CONSTRAINT "cash_transactions_mode_check" CHECK (collection_mode IN ('individual', 'consolidated')),
	CONSTRAINT "cash_transactions_source_check" CHECK (handover_source_type IN ('staff', 'shared_counter')),
	CONSTRAINT "cash_transactions_lengths" CHECK (length(customer_name) BETWEEN 1 AND 120 AND length(consolidated_reference) BETWEEN 1 AND 64 AND sales_count BETWEEN 1 AND 100000
    AND length(purpose) BETWEEN 1 AND 160 AND length(recipient) <= 120 AND length(remarks) <= 300),
	CONSTRAINT "cash_transactions_amount" CHECK (CASE
    WHEN transaction_type = 'adjustment' THEN entry_role = 'standard' AND amount_paise <> 0
    WHEN entry_role = 'reversal' THEN amount_paise BETWEEN -99999999999 AND -1
    ELSE amount_paise BETWEEN 1 AND 99999999999 END),
	CONSTRAINT "cash_transactions_correction_link" CHECK ((entry_role = 'standard') = (corrects_transaction_id IS NULL)),
	CONSTRAINT "cash_transactions_reversal_final" CHECK (NOT (entry_role = 'reversal' AND is_superseded)),
	CONSTRAINT "cash_transactions_shape" CHECK (CASE transaction_type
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
--> statement-breakpoint
CREATE TABLE "document_sequences" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "document_sequences_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"public_id" uuid NOT NULL,
	"prefix" text NOT NULL,
	"next_number" bigint DEFAULT 1 NOT NULL,
	CONSTRAINT "document_sequences_public_id_unique" UNIQUE("public_id"),
	CONSTRAINT "document_sequences_prefix_unique" UNIQUE("prefix"),
	CONSTRAINT "document_sequences_next_check" CHECK (next_number > 0)
);
--> statement-breakpoint
CREATE TABLE "receipts" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "receipts_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"public_id" uuid NOT NULL,
	"uploaded_by_user_id" bigint NOT NULL,
	"object_key" text NOT NULL,
	"file_name" text NOT NULL,
	"mime_type" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"sha256" "bytea" NOT NULL,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	CONSTRAINT "receipts_public_id_unique" UNIQUE("public_id"),
	CONSTRAINT "receipts_object_key_unique" UNIQUE("object_key"),
	CONSTRAINT "receipts_mime_type_check" CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp')),
	CONSTRAINT "receipts_size_check" CHECK (size_bytes BETWEEN 1 AND 4194304)
);
--> statement-breakpoint
CREATE TABLE "correction_requests" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "correction_requests_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"public_id" uuid NOT NULL,
	"reference_code" text NOT NULL,
	"transaction_id" bigint NOT NULL,
	"requested_by_user_id" bigint NOT NULL,
	"kind" text NOT NULL,
	"proposed_changes" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"reason" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"requested_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	"resolved_by_user_id" bigint,
	"resolved_at" timestamp with time zone,
	"resolution_reason" text,
	CONSTRAINT "correction_requests_public_id_unique" UNIQUE("public_id"),
	CONSTRAINT "correction_requests_reference_code_unique" UNIQUE("reference_code"),
	CONSTRAINT "correction_requests_kind_check" CHECK (kind IN ('reversal_and_replacement', 'reversal_only')),
	CONSTRAINT "correction_requests_status_check" CHECK (status IN ('pending', 'corrected', 'rejected')),
	CONSTRAINT "correction_requests_resolved_check" CHECK ((status = 'pending') = (resolved_at IS NULL) AND (status = 'pending') = (resolved_by_user_id IS NULL)),
	CONSTRAINT "correction_requests_rejected_check" CHECK (status <> 'rejected' OR resolution_reason IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE "corrections" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "corrections_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"public_id" uuid NOT NULL,
	"reference_code" text NOT NULL,
	"original_transaction_id" bigint NOT NULL,
	"correction_request_id" bigint,
	"kind" text NOT NULL,
	"reason" text NOT NULL,
	"corrected_by_user_id" bigint NOT NULL,
	"corrected_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	CONSTRAINT "corrections_public_id_unique" UNIQUE("public_id"),
	CONSTRAINT "corrections_reference_code_unique" UNIQUE("reference_code"),
	CONSTRAINT "corrections_original_transaction_id_key" UNIQUE("original_transaction_id"),
	CONSTRAINT "corrections_correction_request_id_unique" UNIQUE("correction_request_id"),
	CONSTRAINT "corrections_kind_check" CHECK (kind IN ('reversal_and_replacement', 'reversal_only'))
);
--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "audit_logs_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"public_id" uuid NOT NULL,
	"occurred_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	"business_date" date NOT NULL,
	"actor_user_id" bigint,
	"actor_name" text NOT NULL,
	"action" text NOT NULL,
	"entity_type" text NOT NULL,
	"entity_public_id" uuid,
	"entity_label" text,
	"before_values" jsonb,
	"after_values" jsonb,
	"reason" text,
	"correlation_id" uuid,
	"ip_address" text,
	CONSTRAINT "audit_logs_public_id_unique" UNIQUE("public_id")
);
--> statement-breakpoint
CREATE TABLE "idempotency_keys" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "idempotency_keys_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"public_id" uuid NOT NULL,
	"actor_user_id" bigint NOT NULL,
	"key" text NOT NULL,
	"action" text NOT NULL,
	"request_hash" "bytea" NOT NULL,
	"result_public_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	CONSTRAINT "idempotency_keys_public_id_unique" UNIQUE("public_id"),
	CONSTRAINT "idempotency_keys_actor_user_id_key_key" UNIQUE("actor_user_id","key"),
	CONSTRAINT "idempotency_keys_key_check" CHECK (length(key) BETWEEN 8 AND 100)
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "notifications_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"public_id" uuid NOT NULL,
	"recipient_user_id" bigint NOT NULL,
	"event_key" text NOT NULL,
	"notification_type" text NOT NULL,
	"transaction_id" bigint,
	"daily_closing_id" bigint,
	"correction_request_id" bigint,
	"details" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	"read_at" timestamp with time zone,
	CONSTRAINT "notifications_public_id_unique" UNIQUE("public_id"),
	CONSTRAINT "notifications_recipient_user_id_event_key_key" UNIQUE("recipient_user_id","event_key"),
	CONSTRAINT "notifications_type_check" CHECK (notification_type IN ('expense_recorded', 'closing_submitted', 'closing_overdue', 'correction_requested'))
);
--> statement-breakpoint
ALTER TABLE "categories" ADD CONSTRAINT "categories_department_id_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."departments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_category_permissions" ADD CONSTRAINT "user_category_permissions_user_fk" FOREIGN KEY ("user_id","department_id") REFERENCES "public"."users"("id","department_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_category_permissions" ADD CONSTRAINT "user_category_permissions_category_fk" FOREIGN KEY ("category_id","department_id") REFERENCES "public"."categories"("id","department_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_sessions" ADD CONSTRAINT "user_sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_department_id_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."departments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_created_by_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "closing_submissions" ADD CONSTRAINT "closing_submissions_daily_closing_id_daily_closings_id_fk" FOREIGN KEY ("daily_closing_id") REFERENCES "public"."daily_closings"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "closing_submissions" ADD CONSTRAINT "closing_submissions_submitted_by_user_id_users_id_fk" FOREIGN KEY ("submitted_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "closing_submissions" ADD CONSTRAINT "closing_submissions_recount_requested_by_user_id_users_id_fk" FOREIGN KEY ("recount_requested_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "daily_closings" ADD CONSTRAINT "daily_closings_verified_by_user_id_users_id_fk" FOREIGN KEY ("verified_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cash_transactions" ADD CONSTRAINT "cash_transactions_department_id_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."departments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cash_transactions" ADD CONSTRAINT "cash_transactions_day_fk" FOREIGN KEY ("business_date") REFERENCES "public"."daily_closings"("business_date") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cash_transactions" ADD CONSTRAINT "cash_transactions_corrects_fk" FOREIGN KEY ("corrects_transaction_id") REFERENCES "public"."cash_transactions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cash_transactions" ADD CONSTRAINT "cash_transactions_actor_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cash_transactions" ADD CONSTRAINT "cash_transactions_recorded_by_fk" FOREIGN KEY ("recorded_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cash_transactions" ADD CONSTRAINT "cash_transactions_source_user_fk" FOREIGN KEY ("handover_source_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cash_transactions" ADD CONSTRAINT "cash_transactions_received_by_fk" FOREIGN KEY ("received_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cash_transactions" ADD CONSTRAINT "cash_transactions_receipt_fk" FOREIGN KEY ("receipt_id") REFERENCES "public"."receipts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cash_transactions" ADD CONSTRAINT "cash_transactions_category_fk" FOREIGN KEY ("category_id","department_id") REFERENCES "public"."categories"("id","department_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "receipts" ADD CONSTRAINT "receipts_uploaded_by_user_id_users_id_fk" FOREIGN KEY ("uploaded_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "correction_requests" ADD CONSTRAINT "correction_requests_transaction_id_cash_transactions_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."cash_transactions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "correction_requests" ADD CONSTRAINT "correction_requests_requested_by_user_id_users_id_fk" FOREIGN KEY ("requested_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "correction_requests" ADD CONSTRAINT "correction_requests_resolved_by_user_id_users_id_fk" FOREIGN KEY ("resolved_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "corrections" ADD CONSTRAINT "corrections_original_transaction_id_cash_transactions_id_fk" FOREIGN KEY ("original_transaction_id") REFERENCES "public"."cash_transactions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "corrections" ADD CONSTRAINT "corrections_correction_request_id_correction_requests_id_fk" FOREIGN KEY ("correction_request_id") REFERENCES "public"."correction_requests"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "corrections" ADD CONSTRAINT "corrections_corrected_by_user_id_users_id_fk" FOREIGN KEY ("corrected_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "idempotency_keys" ADD CONSTRAINT "idempotency_keys_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_recipient_user_id_users_id_fk" FOREIGN KEY ("recipient_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_transaction_id_cash_transactions_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."cash_transactions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_daily_closing_id_daily_closings_id_fk" FOREIGN KEY ("daily_closing_id") REFERENCES "public"."daily_closings"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_correction_request_id_correction_requests_id_fk" FOREIGN KEY ("correction_request_id") REFERENCES "public"."correction_requests"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "sign_in_attempts_last_failed_idx" ON "sign_in_attempts" USING btree ("last_failed_at");--> statement-breakpoint
CREATE INDEX "user_category_permissions_category_idx" ON "user_category_permissions" USING btree ("category_id","department_id");--> statement-breakpoint
CREATE INDEX "user_sessions_user_idx" ON "user_sessions" USING btree ("user_id","last_seen_at" DESC NULLS LAST);--> statement-breakpoint
CREATE UNIQUE INDEX "users_single_admin_uq" ON "users" USING btree ("role") WHERE role = 'admin';--> statement-breakpoint
CREATE INDEX "users_department_idx" ON "users" USING btree ("department_id");--> statement-breakpoint
CREATE INDEX "users_created_by_idx" ON "users" USING btree ("created_by_user_id");--> statement-breakpoint
CREATE INDEX "closing_submissions_submitted_by_idx" ON "closing_submissions" USING btree ("submitted_by_user_id");--> statement-breakpoint
CREATE INDEX "closing_submissions_recount_by_idx" ON "closing_submissions" USING btree ("recount_requested_by_user_id");--> statement-breakpoint
CREATE INDEX "daily_closings_not_locked_idx" ON "daily_closings" USING btree ("business_date") WHERE status <> 'locked';--> statement-breakpoint
CREATE INDEX "daily_closings_verified_by_idx" ON "daily_closings" USING btree ("verified_by_user_id");--> statement-breakpoint
CREATE INDEX "cash_transactions_day_list_idx" ON "cash_transactions" USING btree ("business_date" DESC NULLS LAST,"recorded_at" DESC NULLS LAST,"id" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "cash_transactions_actor_idx" ON "cash_transactions" USING btree ("actor_user_id","business_date" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "cash_transactions_category_idx" ON "cash_transactions" USING btree ("category_id","department_id","business_date" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "cash_transactions_department_idx" ON "cash_transactions" USING btree ("department_id","business_date" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "cash_transactions_recorded_by_idx" ON "cash_transactions" USING btree ("recorded_by_user_id");--> statement-breakpoint
CREATE INDEX "cash_transactions_receipt_idx" ON "cash_transactions" USING btree ("receipt_id") WHERE receipt_id IS NOT NULL;--> statement-breakpoint
CREATE INDEX "cash_transactions_source_user_idx" ON "cash_transactions" USING btree ("handover_source_user_id") WHERE handover_source_user_id IS NOT NULL;--> statement-breakpoint
CREATE INDEX "cash_transactions_received_by_idx" ON "cash_transactions" USING btree ("received_by_user_id") WHERE received_by_user_id IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "cash_transactions_receipt_once_uq" ON "cash_transactions" USING btree ("receipt_id") WHERE receipt_id IS NOT NULL AND entry_role = 'standard';--> statement-breakpoint
CREATE UNIQUE INDEX "cash_transactions_batch_ref_uq" ON "cash_transactions" USING btree ("business_date","department_id",upper(btrim(consolidated_reference))) WHERE consolidated_reference IS NOT NULL AND entry_role <> 'reversal' AND NOT is_superseded;--> statement-breakpoint
CREATE UNIQUE INDEX "cash_transactions_one_adjustment_uq" ON "cash_transactions" USING btree ("business_date") WHERE transaction_type = 'adjustment';--> statement-breakpoint
CREATE UNIQUE INDEX "cash_transactions_correction_uq" ON "cash_transactions" USING btree ("corrects_transaction_id","entry_role") WHERE corrects_transaction_id IS NOT NULL;--> statement-breakpoint
CREATE INDEX "receipts_uploaded_by_idx" ON "receipts" USING btree ("uploaded_by_user_id");--> statement-breakpoint
CREATE INDEX "receipts_created_idx" ON "receipts" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "correction_requests_one_pending_uq" ON "correction_requests" USING btree ("transaction_id") WHERE status = 'pending';--> statement-breakpoint
CREATE INDEX "correction_requests_transaction_idx" ON "correction_requests" USING btree ("transaction_id");--> statement-breakpoint
CREATE INDEX "correction_requests_queue_idx" ON "correction_requests" USING btree ("status","requested_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "correction_requests_requested_by_idx" ON "correction_requests" USING btree ("requested_by_user_id");--> statement-breakpoint
CREATE INDEX "correction_requests_resolved_by_idx" ON "correction_requests" USING btree ("resolved_by_user_id");--> statement-breakpoint
CREATE INDEX "corrections_corrected_by_idx" ON "corrections" USING btree ("corrected_by_user_id");--> statement-breakpoint
CREATE INDEX "audit_logs_time_idx" ON "audit_logs" USING btree ("occurred_at" DESC NULLS LAST,"id" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "audit_logs_day_idx" ON "audit_logs" USING btree ("business_date" DESC NULLS LAST,"id" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "audit_logs_entity_idx" ON "audit_logs" USING btree ("entity_type","entity_public_id","occurred_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "audit_logs_actor_idx" ON "audit_logs" USING btree ("actor_user_id","occurred_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "idempotency_keys_created_idx" ON "idempotency_keys" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "notifications_inbox_idx" ON "notifications" USING btree ("recipient_user_id","created_at" DESC NULLS LAST,"id" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "notifications_unread_idx" ON "notifications" USING btree ("recipient_user_id") WHERE read_at IS NULL;--> statement-breakpoint
CREATE INDEX "notifications_transaction_idx" ON "notifications" USING btree ("transaction_id");--> statement-breakpoint
CREATE INDEX "notifications_closing_idx" ON "notifications" USING btree ("daily_closing_id");--> statement-breakpoint
CREATE INDEX "notifications_request_idx" ON "notifications" USING btree ("correction_request_id");