import test from "node:test";
import assert from "node:assert/strict";
import {resolveIstDateRange,getCurrentBusinessDateIST} from "@/lib/dates";
import {sanitizePdfText} from "@/lib/reports";
test("IST calendar boundaries, inclusive presets and invalid ranges",()=>{
  const range=(preset,currentBusinessDate,customFrom,customTo)=>resolveIstDateRange({preset,currentBusinessDate,customFrom,customTo});
  assert.equal(getCurrentBusinessDateIST(new Date("2024-02-29T18:29:59Z")),"2024-02-29");
  assert.equal(getCurrentBusinessDateIST(new Date("2024-02-29T18:30Z")),"2024-03-01");
  assert.equal(range("yesterday","2024-03-01").fromDate,"2024-02-29");
  assert.equal(range("last_7_days","2025-01-03").fromDate,"2024-12-28");
  assert.equal(range("this_month","2025-01-03").fromDate,"2025-01-01");
  for(const pair of [["",""],["2025-02-29","2025-03-01"],["2025-03-02","2025-03-01"],["2025-03-01","2025-03-03"]])
    assert.equal(range("custom","2025-03-02",...pair).ok,false);
});
test("E060 preserve Latin punctuation and INR, disclose substitution",()=>{
  const safe="José ₹1.01 — A & B";assert.equal(sanitizePdfText(safe).text,safe);
  assert.ok(sanitizePdfText("മീര").hadUnsupported);
});
