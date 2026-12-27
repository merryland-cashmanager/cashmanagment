import test from "node:test";
import assert from "node:assert/strict";
import { parseRupeesToPaise } from "@/lib/money";
import { getCurrentBusinessDateIST } from "@/lib/dates";
import { computeSharedCounterSnapshot } from "@/lib/ledger";
import { counter } from "../fixtures/counter.mjs";

test("exact fractional rupee conversion", () => {
  assert.deepEqual(parseRupeesToPaise("12.05"), {ok: true, paise: 1205});
});
test("fixed UTC evening belongs to the next IST date", () => {
  assert.equal(getCurrentBusinessDateIST(new Date("2026-12-09T20:00:00Z")), "2026-12-10");
});
test("shared balance includes signed adjustment and both outflows", () => {
  assert.equal(computeSharedCounterSnapshot(counter()).sharedCashBalancePaise, 12000);
});
