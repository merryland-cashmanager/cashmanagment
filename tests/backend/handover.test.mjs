import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { handoverWorkspaceRoute } from "@backend/routes/handover";
import { setStaffActivationRoute } from "@backend/routes/staff";
import { createClinic, TODAY } from "./helpers/clinic.mjs";
import { code, entryHelpers } from "./helpers/entries.mjs";

const setup = async (t, options) => {
  const clinic = await createClinic(t, options);
  return { ...clinic, ...entryHelpers(clinic) };
};

test("F9 the owner takes cash out twice and the rest stays at the counter", async (t) => {
  const { handover, call, ids, count, audits } = await setup(t, { openingPaise: 6000000 });
  const first = (await handover("50,000", { sourceKey: `staff:${ids.aarav}`, remarks: "Bank" })).body.data;
  assert.deepEqual(
    [first.transaction.type, first.transaction.referenceCode, first.transaction.sourceReference, first.transaction.handoverSourceUserId, first.transaction.receivedByName, first.transaction.physicalReceiptConfirmed],
    ["handover", "CT-HO-001", "Aarav Menon (Wellness & Treatment)", ids.aarav, "Meera Nair", true],
  );
  const second = (await handover(3000)).body.data;
  assert.equal(second.sharedCounter.sharedCashBalancePaise, 700000);
  assert.equal(second.transaction.sourceReference, "Shared Counter / All Staff");
  const { data } = (await call(handoverWorkspaceRoute)).body;
  assert.deepEqual([data.todayHandoverCount, data.todayHandoverTotalPaise, data.sharedCounter.sharedCashBalancePaise], [2, 5300000, 700000]);
  assert.deepEqual(data.sourceOptions.map((option) => option.key), [`staff:${ids.aarav}`, `staff:${ids.priya}`, "shared_counter"]);
  assert.equal(await count("notifications"), 0, "the owner did this, so no alert");
  assert.equal((await audits("handover_created")).length, 2);
});

test("E031 E035 a handover is checked against the live balance", async (t) => {
  const { handover, call, ids, balance, count, cashIn } = await setup(t);
  assert.equal(code(await handover("10000.01")), "insufficient_balance");
  assert.equal(code(await handover(100, { reviewedBalancePaise: 999900 })), "conflict");
  assert.equal(code(await handover(100, { physicalReceiptConfirmed: false })), "invalid_input");
  assert.equal(code(await handover(100, { sourceKey: "missing" })), "invalid_input");
  assert.equal(code(await handover(100, { sourceKey: `staff:${randomUUID()}` })), "invalid_input");
  assert.equal(code(await handover(100, { sourceKey: `staff:${ids.admin}` })), "invalid_input");
  assert.equal(code(await handover(100, { businessDate: "2026-12-28" })), "date_rollover");
  assert.equal(code(await handover(100, { openedBusinessDate: "2026-12-28" })), "date_rollover");
  assert.equal(code(await handover(100, {}, { person: "aarav" })), "forbidden");
  await call(setStaffActivationRoute, { method: "POST", params: { id: ids.priya }, body: { active: false, confirmed: true } });
  assert.equal(code(await handover(100, { sourceKey: `staff:${ids.priya}` })), "conflict");
  assert.equal(await count("cash_transactions"), 0);

  const key = randomUUID();
  assert.equal(code(await handover(10000, { reviewedBalancePaise: 1000000 }, { key })), "ok");
  await cashIn(5);
  const retry = await handover(10000, { reviewedBalancePaise: 1000000 }, { key });
  assert.equal(retry.body.data.wasIdempotentReplay, true, "a retry still works though the balance changed");
  assert.equal(await balance(), 500);
});

test("no handover once the day's cash is counted", async (t) => {
  const { handover, addDay } = await setup(t);
  await addDay(TODAY, "submitted");
  assert.equal(code(await handover(1)), "closed_day");
});
