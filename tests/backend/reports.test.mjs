import assert from "node:assert/strict";
import test from "node:test";
import { buildDefaultReportConfiguration as config, REPORT_PDF_MAX_DETAIL_ROWS, REPORT_PRESETS } from "@shared/utils/report-options";
import { buildReportRoute, reportOptionsRoute } from "@backend/routes/reports";
import { updateStaffRoute } from "@backend/routes/staff";
import { createClinic, ist, TODAY } from "./helpers/clinic.mjs";
import { code, entryHelpers } from "./helpers/entries.mjs";

const YESTERDAY = "2026-12-28";
const TOTALS = ["periodOpeningBalance", "globalCashIn", "globalExpense", "globalHandover", "globalSignedAdjustments", "periodEndingBalance"];
/** In rupees. */
const totals = (report) => TOTALS.map((key) => report.globalSummary[`${key}Paise`] / 100);
const custom = (preset, fromDate, toDate = TODAY) => ({ ...config(preset), dateRange: { preset: "custom", fromDate, toDate } });
const filtered = (changes, preset = "complete_financial") => ({ ...config(preset), filters: { ...config(preset).filters, ...changes } });

async function setup(t, options) {
  const clinic = await createClinic(t, options);
  const helpers = entryHelpers(clinic);
  const send = (body, person = "admin") => clinic.call(buildReportRoute, { method: "POST", person, body });
  const report = async (body = config("complete_financial")) => {
    const response = await send(body);
    assert.equal(code(response), "ok", response.body.error?.message);
    return response.body.data.report;
  };
  const options_ = async () => (await clinic.call(reportOptionsRoute, {})).body.data;
  return { ...clinic, ...helpers, send, report, options: options_ };
}

/** Yesterday: opened 10,000, +4,000 −1,000 −2,000, counted 200 short and locked. Today: +3,000 −500 −1,000. */
async function twoDays(clinic) {
  const { cashIn, expense, handover, countCash, lock, clock } = clinic;
  clock.set(ist(YESTERDAY));
  const before = { openedBusinessDate: YESTERDAY };
  await cashIn(4000, before);
  await expense(1000, before);
  await handover(2000, before);
  clock.set(ist(TODAY));
  assert.equal(code(await countCash(10800, { day: YESTERDAY })), "ok");
  assert.equal(code(await lock(10800, { day: YESTERDAY })), "ok");
  await cashIn(3000);
  await expense(500);
  await handover(1000);
}

test("F-reports ten presets on an empty day show the opening cash and nothing else", async (t) => {
  const { report } = await setup(t);
  assert.equal(REPORT_PRESETS.length, 10);
  for (const { id } of REPORT_PRESETS) {
    const built = await report(config(id));
    assert.deepEqual(totals(built), [10000, 0, 0, 0, 0, 10000], id);
    assert.equal(built.totalDetailRowsCount, 0, id);
  }
});

test("two days reconcile across a locked shortage, and a range reads only its own days", async (t) => {
  const clinic = await setup(t, { openingDate: YESTERDAY });
  await twoDays(clinic);
  const { report } = clinic;
  for (const { id } of REPORT_PRESETS) assert.deepEqual(totals(await report(custom(id, YESTERDAY))), [10000, 7000, 1500, 3000, -200, 12300], id);
  const today = await report();
  assert.deepEqual(totals(today), [10800, 3000, 500, 1000, 0, 12300]);
  assert.equal(today.globalSummary.isProvisionalOpening, false);
  assert.deepEqual(today.cashInRows.map((row) => row.amountPaise), [300000]);
  assert.equal(today.closingRows.length, 1);
  const yesterday = await report(custom("daily_closing", YESTERDAY, YESTERDAY));
  assert.deepEqual(totals(yesterday), [10000, 4000, 1000, 2000, -200, 10800]);
  const [row] = yesterday.closingRows;
  assert.deepEqual(
    [row.lifecycle, row.expectedBeforeAdjustmentPaise, row.verifiedCountPaise, row.closingAdjustmentPaise, row.submittedByName],
    ["locked", 1100000, 1080000, -20000, "Meera Nair"],
  );
});

test("an unlocked earlier day makes the opening provisional", async (t) => {
  const { cashIn, clock, report } = await setup(t, { openingDate: YESTERDAY });
  clock.set(ist(YESTERDAY));
  await cashIn(100, { openedBusinessDate: YESTERDAY });
  clock.set(ist(TODAY));
  const built = await report();
  assert.deepEqual(totals(built), [10100, 0, 0, 0, 0, 10100]);
  assert.equal(built.globalSummary.isProvisionalOpening, true);
  assert.ok(built.warnings.some((warning) => warning.code === "provisional_opening"));
});

test("dates before the books began have no invented balance", async (t) => {
  const { report } = await setup(t);
  const built = await report(custom("complete_financial", "2026-12-23"));
  assert.equal(built.globalSummary.periodOpeningAvailable, false);
  assert.equal(built.globalSummary.periodOpeningBalancePaise, null);
  assert.ok(built.warnings.some((warning) => warning.code === "coverage_unavailable"));
  assert.equal(built.missingClosingDatesCount, 7);
});

test("E056 E062 filters keep original attribution and the whole counter", async (t) => {
  const clinic = await setup(t);
  const { cashIn, expense, handover, post, report, options, ids } = clinic;
  await cashIn(5000, {}, { person: "aarav" });
  await cashIn(2000, { departmentId: ids.pharmacy, categoryId: ids.op }, { person: "priya" });
  await cashIn(1000);
  await expense(1500, {}, { person: "aarav" });
  await handover(5000);
  assert.equal(
    code(await post(updateStaffRoute, { name: "Renamed Person", username: "staff01", departmentId: ids.pharmacy, categoryAssignments: [], confirmDepartmentChange: true }, { method: "PATCH", params: { id: ids.aarav } })),
    "ok",
  );
  for (const [changes, net] of [[{ departmentId: ids.wellness }, 4500], [{ departmentId: ids.pharmacy }, 2000], [{ categoryId: ids.yoga }, 4500], [{ actorUserId: ids.aarav, departmentId: ids.wellness }, 3500]]) {
    const built = await report(filtered(changes));
    assert.equal(built.filteredSummary.netActivityPaise, net * 100, JSON.stringify(changes));
    assert.equal(totals(built)[5], 11500);
    assert.equal(built.handoverRows.length, 0);
  }
  const built = await report(filtered({ actorUserId: ids.aarav }));
  assert.equal(built.cashInRows[0].actorName, "Aarav Menon");
  assert.equal(built.staffSummaries.find((row) => row.userId === ids.aarav).departmentId, ids.wellness);
  const listed = await options();
  assert.ok(listed.staffMembers.find((person) => person.id === ids.aarav).historicalDepartmentIds.includes(ids.wellness));
  assert.ok(!(await report(config("staff"))).staffSummaries.some((row) => row.userId === ids.admin));
});

test("E057 corrections are counted once, and requests never change totals", async (t) => {
  const clinic = await setup(t);
  const { cashIn, correct, requestCorrection, report, ids } = clinic;
  const first = (await cashIn(500, {}, { person: "aarav" })).body.data.transaction;
  const second = (await cashIn(200, {}, { person: "aarav" })).body.data.transaction;
  await requestCorrection(second.id, { kind: "reversal_only" });
  let built = await report();
  assert.equal(totals(built)[5], 10700);
  assert.equal(built.uncommittedCorrectionRequests[0].status, "pending");
  assert.equal(code(await correct(first.id, { amountInput: "150" })), "ok");
  built = await report(filtered({}, "complete_financial"));
  assert.equal(totals(built)[5], 10350);
  assert.deepEqual(built.cashInRows.map((row) => row.amountPaise).sort((a, b) => a - b), [15000, 20000]);
  const [row] = built.correctionRows;
  assert.deepEqual([row.originalAmountPaise, row.correctedAmountPaise, row.netBalanceDeltaPaise, row.originalActorName], [50000, 15000, -35000, "Aarav Menon"]);
  assert.equal((await report(filtered({ categoryId: ids.food }))).correctionRows.length, 0);
});

test("batch sales, receipts and handover sources are reported", async (t) => {
  const clinic = await setup(t);
  const { cashIn, expense, handover, batch, report, ids } = clinic;
  await cashIn(300, { ...batch, salesCountInput: "9" }, { person: "priya" });
  await cashIn(500, {}, { person: "aarav" });
  await handover(200, { sourceKey: `staff:${ids.aarav}` });
  await expense(5);
  const built = await report();
  assert.equal(built.globalSummary.globalConsolidatedSalesCount, 9);
  assert.equal(built.handoverRows[0].receivedByName, "Meera Nair");
  assert.match(built.handoverRows[0].sourceReference, /Aarav Menon/);
  assert.equal(built.expenseRows[0].hasReceipt, false);
  assert.equal((await report(filtered({ actorUserId: ids.aarav }, "handover"))).filteredSummary.handoverTotalPaise, 20000);
});

test("E063 E065 the detail row count is never cut short", async (t) => {
  const { ownerQuery, report } = await setup(t);
  assert.equal(REPORT_PDF_MAX_DETAIL_ROWS, 500);
  await ownerQuery(`set session_replication_role = replica;
    insert into daily_closings (public_id, business_date) values (gen_random_uuid(), '${TODAY}');
    insert into cash_transactions (public_id, reference_code, business_date, transaction_type, amount_paise, actor_user_id, recorded_by_user_id, actor_name,
        department_id, department_name, category_id, category_name, collection_mode, customer_name)
      select gen_random_uuid(), 'P-' || n, '${TODAY}', 'cash_in', 101, 2, 2, 'A', 1, 'W', 1, 'Yoga', 'individual', 'G' from generate_series(1, 501) n;
    set session_replication_role = origin`);
  const built = await report();
  assert.deepEqual([built.totalDetailRowsCount, built.cashInRows.length], [501, 501]);
});

test("the report carries the revision, which any save changes", async (t) => {
  const { cashIn, report, options } = await setup(t);
  const before = await report();
  assert.equal(before.snapshotRevisionId, (await options()).currentLedgerRevisionId);
  await cashIn(1);
  assert.notEqual((await report()).snapshotRevisionId, before.snapshotRevisionId);
});

test("E059 E068 invalid choices and staff are refused", async (t) => {
  const { send, call, ids } = await setup(t);
  const base = config("custom");
  for (const change of [
    { selectedSections: [] }, { selectedSections: ["invalid"] }, { detailLevel: "unknown" }, { reportType: "unknown" },
    ...[{ departmentId: ids.pharmacy, categoryId: ids.yoga }, { categoryId: "unknown" }, { transactionType: "handover", departmentId: ids.wellness }, { actorUserId: ids.admin }]
      .map((filters) => ({ filters: { ...base.filters, ...filters } })),
  ]) {
    assert.equal(code(await send({ ...base, ...change })), "invalid_input", JSON.stringify(change));
  }
  assert.equal(code(await send(base, "aarav")), "forbidden");
  assert.equal(code(await call(reportOptionsRoute, { person: "aarav" })), "forbidden");
});

test("a report may start on a day the clinic was shut, even before a locked day", async (t) => {
  const clinic = await setup(t, { openingDate: "2026-12-25" });
  const { addDay, countCash, lock, report, send, clock, cashIn } = clinic;
  // Only the 26th and the 28th have records; both are locked. The 28th is counted 100 over.
  clock.set(ist("2026-12-26"));
  await cashIn(500, { openedBusinessDate: "2026-12-26" });
  clock.set(ist(TODAY));
  await countCash(10500, { day: "2026-12-26" });
  assert.equal(code(await lock(10500, { day: "2026-12-26" })), "ok");
  await addDay("2026-12-28");
  await countCash(10600, { day: "2026-12-28" });
  assert.equal(code(await lock(10600, { day: "2026-12-28" })), "ok");
  assert.deepEqual(totals(await report(custom("complete_financial", "2026-12-27"))), [10500, 0, 0, 0, 100, 10600], "from the shut 27th");
  assert.deepEqual(totals(await report(custom("complete_financial", "2026-12-25"))), [10000, 500, 0, 0, 100, 10600], "from the first, quiet day");
  assert.deepEqual(totals(await report(custom("complete_financial", "2026-12-27", "2026-12-27"))), [10500, 0, 0, 0, 0, 10500], "the shut day alone");
  assert.equal(code(await send(custom("complete_financial", "2026-12-20"))), "ok", "before the books");
});

test("only the chosen sections carry their rows, and a report too long to send is refused clearly", async (t) => {
  const { report, send, expense, cashIn, ownerQuery } = await setup(t);
  await cashIn(500);
  await expense(100);
  const summary = await report({ ...config("complete_financial"), detailLevel: "summary_only", selectedSections: ["global_financial_summary", "expense_summary"] });
  assert.deepEqual([summary.cashInRows, summary.expenseRows, summary.handoverRows, summary.adjustmentRows], [[], [], [], []]);
  assert.deepEqual([summary.filteredSummary.cashInCount, summary.filteredSummary.expenseCount, summary.filteredSummary.expenseReceiptCount], [1, 1, 0]);

  await ownerQuery("alter table cash_transactions disable trigger user");
  await ownerQuery(`insert into cash_transactions (public_id, reference_code, business_date, transaction_type, amount_paise, actor_user_id, recorded_by_user_id,
      actor_name, department_id, department_name, category_id, category_name, collection_mode, customer_name)
    select gen_random_uuid(), 'X-' || n, $1, 'cash_in', 100, 2, 2, 'Aarav Menon', 1, 'Wellness & Treatment', 1, 'Yoga', 'individual', 'Guest' from generate_series(1, 5000) n`, [TODAY]);
  const refused = await send(config("complete_financial"));
  assert.equal(code(refused), "invalid_input");
  assert.match(refused.body.error.message, /fewer days/);
  assert.equal((await report({ ...config("complete_financial"), detailLevel: "summary_only", selectedSections: ["global_financial_summary"] })).filteredSummary.cashInCount, 5001);
});
