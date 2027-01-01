import { randomUUID } from "node:crypto";
import pg from "pg";
import { createCashInRoute } from "@backend/routes/cash-in";
import { closingWorkspaceRoute, lockClosingRoute, recountRoute, submitCountRoute } from "@backend/routes/closing";
import { commitCorrectionRoute, createRequestRoute, listRequestsRoute, previewCorrectionRoute, rejectRequestRoute } from "@backend/routes/corrections";
import { createExpenseRoute } from "@backend/routes/expense";
import { createHandoverRoute } from "@backend/routes/handover";
import { TODAY } from "./clinic.mjs";

/** "ok" or the refusal's code. */
export const code = (response) => response.body.error?.code ?? "ok";

/** Short ways to record entries through the real routes. */
export function entryHelpers(clinic) {
  const { ids, call, ownerQuery } = clinic;
  const cashInBody = (amount, changes = {}) => ({
    departmentId: ids.wellness, categoryId: ids.yoga, collectionMode: "individual", amountInput: String(amount), customerName: "Guest",
    openedBusinessDate: TODAY, ...changes,
  });
  const batch = { departmentId: ids.pharmacy, categoryId: ids.ip, collectionMode: "consolidated", consolidatedReference: "ABC-1", confirmNoOverlap: true };
  const post = (route, body, { person = "admin", key = randomUUID(), ...options } = {}) => call(route, { method: "POST", person, key, body, ...options });
  const closingOn = async (day) => (await call(closingWorkspaceRoute, { path: `/api/closings?date=${day}` })).body.data.selectedRecord;
  const expectedOn = async (day) => (await closingOn(day)).counterSnapshot.sharedCashBalancePaise;
  const lockBody = async (amount, { day = TODAY, ...changes } = {}) => {
      const { closing, counterSnapshot } = await closingOn(day);
      return {
        id: closing.id,
        body: {
          verifiedCashInput: String(amount), physicalCashVerified: true, adjustmentReason: "Counted difference", verifiedDiffersReason: "Owner recount",
          reviewedExpectedPaise: counterSnapshot.sharedCashBalancePaise, reviewedRevisionNumber: closing.currentRevisionNumber ?? 1, ...changes,
        },
      };
    };
  return {
    closingOn,
    /** Counts the cash. The amount is in rupees; the expected cash is whatever the screen shows now. */
    countCash: async (amount, { day = TODAY, ...changes } = {}, options) =>
      post(submitCountRoute, {
        targetBusinessDate: day, actualCashInput: String(amount), remarks: "Counted twice", physicalCountConfirmed: true,
        reviewedExpectedPaise: await expectedOn(day), openedBusinessDate: TODAY, ...changes,
      }, options),
    recount: async (day = TODAY, changes = {}, options) => {
      const { closing } = await closingOn(day);
      return post(recountRoute, { reason: "Count again", expectedRevisionNumber: closing.currentRevisionNumber, ...changes }, { params: { id: closing.id }, ...options });
    },
    lockBody,
    lock: async (amount, changes, options) => {
      const { id, body } = await lockBody(amount, changes);
      return post(lockClosingRoute, body, { params: { id }, ...options });
    },
    requestCorrection: (transactionId, changes = {}, options) =>
      post(createRequestRoute, { transactionId, kind: "reversal_and_replacement", reason: "Typed wrongly", openedBusinessDate: TODAY, ...changes }, { person: "aarav", ...options }),
    reject: (id, reason = "Original is right", options) => post(rejectRequestRoute, { reason }, { params: { id }, ...options }),
    requests: async (options) => (await call(listRequestsRoute, options)).body,
    preview: (originalTransactionId, changes = {}, options) =>
      post(previewCorrectionRoute, { originalTransactionId, kind: "reversal_and_replacement", ...changes }, options),
    /** Reviews and then commits, like the screen does. */
    async correct(originalTransactionId, changes = {}, options) {
      const draft = { originalTransactionId, kind: "reversal_and_replacement", ...changes };
      const { reason = "Fix", requestId, ...fields } = draft;
      const review = await post(previewCorrectionRoute, fields);
      return post(commitCorrectionRoute, { ...fields, reason, requestId, reviewRevision: review.body.data?.reviewRevision }, options);
    },
    batch,
    cashInBody,
    post,
    cashIn: (amount, changes, options) => post(createCashInRoute, cashInBody(amount, changes), options),
    expense: (amount, changes, options) =>
      post(createExpenseRoute, { departmentId: ids.wellness, categoryId: ids.yoga, amountInput: String(amount), purpose: "Supplies", openedBusinessDate: TODAY, ...changes }, options),
    handover: (amount, changes, options) =>
      post(createHandoverRoute, { amountInput: String(amount), sourceKey: "shared_counter", physicalReceiptConfirmed: true, openedBusinessDate: TODAY, ...changes }, options),
    /** Every day that isn't locked, as { day: [opening, expected] }. */
    days: async () =>
      Object.fromEntries(
        (await ownerQuery("select business_date::text as day, opening_paise, expected_paise from open_day_balances order by 1")).map((row) => [row.day, [row.opening_paise, row.expected_paise]]),
      ),
    balance: async (day = TODAY) => (await ownerQuery("select expected_paise from open_day_balances where business_date = $1", [day]))[0]?.expected_paise,
    addDay: (day, status = "open") => ownerQuery("insert into daily_closings (public_id, business_date) values (gen_random_uuid(), $1)", [day])
      .then(() => status === "submitted" && ownerQuery("update daily_closings set status = 'submitted' where business_date = $1", [day])),
  };
}

/** Holds the counter lock, so the next save has to wait until `release()`. */
export async function holdCounter(ownerUrl) {
  const client = new pg.Client(ownerUrl);
  await client.connect();
  await client.query("begin");
  await client.query("select 1 from cash_counter for update");
  return {
    query: (sql, params) => client.query(sql, params),
    waitForQueue: async () => {
      for (let i = 0; i < 100; i++) {
        const { rows } = await client.query("select 1 from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'");
        if (rows.length) return;
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      throw new Error("Nothing is waiting for the counter.");
    },
    release: async () => {
      await client.query("commit");
      await client.end();
    },
  };
}
