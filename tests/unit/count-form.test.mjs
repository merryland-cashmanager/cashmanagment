import assert from "node:assert/strict";
import test from "node:test";
import { checkCount } from "../../src/features/closing/check-count.ts";

const check = (input) => checkCount({ cash: "100", reason: "", expectedPaise: 10_000, ...input });

test("a matching count needs no reason, and zero is a count", () => {
  assert.deepEqual(check({}), { countedPaise: 10_000, differencePaise: 0, errors: {} });
  assert.deepEqual(check({ cash: "0", expectedPaise: 0 }).errors, {});
});
test("a blank or unclear amount is refused", () => {
  assert.match(check({ cash: "" }).errors.cash, /Enter the cash/);
  assert.ok(check({ cash: "1x" }).errors.cash);
});
test("a difference must be explained", () => {
  assert.deepEqual([check({ cash: "90" }).differencePaise, Boolean(check({ cash: "90" }).errors.reason)], [-1_000, true]);
  assert.deepEqual(check({ cash: "90", reason: "Change given" }).errors, {});
});
test("changing someone else's count must be explained even when it now matches", () => {
  assert.ok(check({ submittedPaise: 9_000 }).errors.reason);
  assert.equal(check({ submittedPaise: 10_000 }).errors.reason, undefined);
});
