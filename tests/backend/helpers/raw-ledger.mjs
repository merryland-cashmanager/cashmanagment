import { randomUUID } from "node:crypto";
import pg from "pg";

/** Raw SQL as the app's limited role: checks what the database itself refuses, without any app code. */
export async function createRawLedger(t, testDb, openingPaise = 500000) {
  const app = new pg.Pool({ connectionString: testDb.appUrl, max: 25 });
  app.on("error", () => {});
  t.after(() => app.end());
  await testDb.ownerQuery(`
    insert into departments (public_id, code, name) values (gen_random_uuid(), 'wellness', 'W'), (gen_random_uuid(), 'pharmacy', 'P');
    insert into categories (public_id, department_id, name, allows_cash_in, allows_expense, supports_consolidated)
      values (gen_random_uuid(), 1, 'Yoga', true, true, false), (gen_random_uuid(), 2, 'IP', true, false, true);
    insert into users (public_id, username, full_name, role, department_id, password_hash) values
      (gen_random_uuid(), 'owner', 'Owner One', 'admin', null, 'x'),
      (gen_random_uuid(), 'staff01', 'Staff One', 'staff', 1, 'x'),
      (gen_random_uuid(), 'staff02', 'Staff Two', 'staff', 2, 'x');
    insert into cash_counter (public_id, opening_business_date, opening_balance_paise) values (gen_random_uuid(), '2026-12-28', ${openingPaise});
    insert into daily_closings (public_id, business_date) values (gen_random_uuid(), '2026-12-28');`);

  const query = async (sql, params, client = app) => (await client.query(sql, params)).rows;
  const insert = async (table, values, client) => {
    const names = Object.keys(values);
    const [row] = await query(
      `insert into ${table} (public_id, ${names.join(", ")}) values (gen_random_uuid(), ${names.map((_, i) => `$${i + 1}`).join(", ")}) returning id`,
      Object.values(values),
      client,
    );
    return row.id;
  };
  const entry = (values, client) =>
    insert("cash_transactions", { reference_code: randomUUID(), actor_user_id: 2, recorded_by_user_id: 2, actor_name: "S", ...values }, client);

  const ledger = {
    app,
    query,
    insert,
    cashIn: (day, department, paise, { reference, role = "standard", corrects = null } = {}, client) =>
      entry(
        {
          business_date: day, transaction_type: "cash_in", entry_role: role, corrects_transaction_id: corrects, amount_paise: paise,
          department_id: department, department_name: "D", category_id: department, category_name: "C",
          collection_mode: reference ? "consolidated" : "individual",
          customer_name: reference ? null : "Customer", consolidated_reference: reference ?? null,
        },
        client,
      ),
    expense: (day, paise, client) =>
      entry(
        {
          business_date: day, transaction_type: "expense", amount_paise: paise,
          department_id: 1, department_name: "D", category_id: 1, category_name: "C", purpose: "P",
        },
        client,
      ),
    handover: (day, paise) =>
      entry({
        business_date: day, transaction_type: "handover", amount_paise: paise, actor_user_id: 1, recorded_by_user_id: 1,
        handover_source_type: "shared_counter", handover_source_name: "Counter", received_by_user_id: 1,
        physical_receipt_confirmed_at: new Date(),
      }),
    adjustment: (day, paise) =>
      entry({ business_date: day, transaction_type: "adjustment", amount_paise: paise, actor_user_id: 1, recorded_by_user_id: 1 }),
    addDay: (day) => insert("daily_closings", { business_date: day }),
    submitDay: (day) => query("update daily_closings set status = 'submitted' where business_date = $1", [day]),
    lockDay: (day, { opening, expected, counted }) =>
      query(
        `update daily_closings set status = 'locked', opening_paise = $2, expected_paise = $3, verified_count_paise = $4, adjustment_paise = $4::bigint - $3::bigint,
           adjustment_reason = 'counted', verified_by_user_id = 1, verified_by_name = 'Owner', verified_at = clock_timestamp() where business_date = $1`,
        [day, opening, expected, counted],
      ),
    balances: async () =>
      (await query("select business_date::text as day, opening_paise, expected_paise from open_day_balances order by business_date")).map((row) => [
        row.day, Number(row.opening_paise), Number(row.expected_paise),
      ]),
  };
  return ledger;
}
