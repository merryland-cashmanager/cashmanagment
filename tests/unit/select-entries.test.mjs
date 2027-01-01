import assert from "node:assert/strict";
import test from "node:test";
import { cashEffect, entryState } from "../../src/features/transactions/entry-meta.ts";
import { NO_FILTER, selectEntries, sumEntries } from "../../src/features/transactions/select-entries.ts";

const entry = (changes) => ({ id: "1", referenceCode: "CT-IN-1", categoryName: "Consultation", departmentName: "Clinic", actorName: "Asha", actorUserId: "a", type: "cash_in", amountPaise: 100, effectiveStatus: "effective", ...changes });
const entries = [
  entry({ customerName: "Ravi" }),
  entry({ id: "2", type: "expense", purpose: "Milk", amountPaise: 30 }),
  entry({ id: "3", type: "handover", actorUserId: "o", handoverSourceUserId: "a", amountPaise: 20 }),
  entry({ id: "4", effectiveStatus: "superseded", amountPaise: 999 }),
];
const ids = (filter) => selectEntries(entries, { ...NO_FILTER, ...filter }).map((item) => item.id);

test("search, kind and person each narrow the list", () => {
  assert.deepEqual(ids({}), ["1", "2", "3", "4"]);
  assert.deepEqual(ids({ query: " MILK " }), ["2"]);
  assert.deepEqual(ids({ type: "handover" }), ["3"]);
  assert.deepEqual(ids({ person: "o" }), ["3"]);
  assert.deepEqual(ids({ person: "a", type: "handover" }), ["3"]);
});

test("totals leave out entries that no longer count", () => {
  assert.deepEqual(sumEntries(entries), { cash_in: 100, expense: 30, handover: 20, adjustment: 0 });
});

test("money out is shown as leaving the counter, and undoing it as coming back", () => {
  assert.equal(cashEffect(entry({ type: "expense", amountPaise: 30 })), -30);
  assert.equal(cashEffect(entry({ type: "expense", entryRole: "reversal", amountPaise: -30 })), 30);
  assert.equal(cashEffect(entry({ type: "adjustment", amountPaise: -5 })), -5);
});

test("a replaced entry and a cancelled one are told apart", () => {
  assert.equal(entryState(entry({ effectiveStatus: "superseded", replacedByTransactionId: "9" })).label, "Replaced");
  assert.equal(entryState(entry({ effectiveStatus: "superseded" })).label, "Cancelled");
  assert.equal(entryState(entry({})), null);
});
