import assert from "node:assert/strict";
import test from "node:test";
import { EMPTY_ENTRY, checkEntry, hasTyped } from "../../src/features/entry/entry-values.ts";
import { LARGE_AMOUNT_PAISE } from "../../shared/src/utils/limits.ts";

const TODAY = "2027-01-01";
const filled = { ...EMPTY_ENTRY, departmentId: "d", categoryId: "c", date: TODAY, amount: "500", customer: "Asha" };
const check = (changes, type = "cash_in") => checkEntry({ ...filled, ...changes }, type, TODAY);

test("a complete cash in has nothing to fix", () => {
  assert.deepEqual(check({}), { amountPaise: 50_000, errors: {} });
});

test("an empty form names every missing field, and no category is assumed", () => {
  const { errors } = checkEntry(EMPTY_ENTRY, "cash_in", TODAY);
  assert.deepEqual(Object.keys(errors), ["amount", "departmentId", "categoryId", "customer", "date"]);
});

test("a batch needs its reference, a usable count and the overlap tick", () => {
  assert.deepEqual(Object.keys(check({ batch: true, count: "1.5" }).errors), ["reference", "count", "confirmed"]);
  assert.deepEqual(check({ batch: true, customer: "", reference: "P-1", count: "12", confirmed: true }).errors, {});
});

test("an expense needs to say what it was for, and nothing about customers", () => {
  assert.deepEqual(Object.keys(check({ customer: "" }, "expense").errors), ["purpose"]);
});

test("an earlier day needs a reason", () => {
  assert.deepEqual(Object.keys(check({ date: "2026-12-30" }).errors), ["reason"]);
});

test("choosing a category isn't typing, but any text is", () => {
  assert.equal(hasTyped({ ...EMPTY_ENTRY, categoryId: "c", date: TODAY }), false);
  assert.equal(hasTyped({ ...EMPTY_ENTRY, remarks: "x" }), true);
});

test("amounts from one lakh are asked about again", () => {
  assert.equal(LARGE_AMOUNT_PAISE, 1_00_000_00);
});
