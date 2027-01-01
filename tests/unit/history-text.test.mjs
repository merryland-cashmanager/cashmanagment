import assert from "node:assert/strict";
import test from "node:test";
import { auditFacts, auditSubject } from "../../src/features/history/audit-text.ts";
import { groupByDay } from "../../src/features/history/group-by-day.ts";

test("recorded changes read as amounts, days and words, with the old value only when it differs", () => {
  assert.deepEqual(auditFacts({ beforeValues: { openingPaise: 100 }, afterValues: { openingPaise: 250, sourceDate: "2026-12-30", revisionNumber: 2 } }), [
    { label: "Opening cash", from: "₹1.00", to: "₹2.50" },
    { label: "Because of a change on", from: "", to: "30 Dec 2026" },
  ]);
  assert.deepEqual(auditFacts({ beforeValues: { active: true, usage: "both" }, afterValues: { active: false, usage: "both" } }), [
    { label: "Used for", from: "", to: "Cash In and Expense" },
    { label: "Account or category", from: "On", to: "Off" },
  ]);
  assert.deepEqual(auditFacts({}), []);
});

test("a day shows as a date and a reference as it is", () => {
  assert.equal(auditSubject("2027-01-01"), "01 Jan 2027");
  assert.equal(auditSubject("CT-IN-1"), "CT-IN-1");
});

test("entries of one day sit under one heading", () => {
  assert.deepEqual(groupByDay(["a1", "a2", "b1"], (item) => item[0]), [{ day: "a", items: ["a1", "a2"] }, { day: "b", items: ["b1"] }]);
});
