import assert from "node:assert/strict";
import test from "node:test";
import { getCurrentBusinessDateIST, resolveIstDateRange } from "@shared/utils/dates";
import { MAX_SAFE_PAISE_LIMIT, parseRupeesToPaise } from "@shared/utils/money";
import { sanitizePdfText } from "@shared/utils/report-options";

test("rupees are read exactly and anything unclear is refused", () => {
  for (const bad of ["", "0", "-0.01", "1.999", "1e3", "1,2", "1 0", "1000000000.00", "NaN", "Infinity"]) {
    assert.equal(parseRupeesToPaise(bad).ok, false, bad);
  }
  assert.deepEqual(["0.01", "0.50", " 100 ", "100.1", "1,23,456.78"].map((text) => parseRupeesToPaise(text).paise), [1, 50, 10000, 10010, 12345678]);
  assert.equal(parseRupeesToPaise("999999999.99").paise, MAX_SAFE_PAISE_LIMIT);
});

test("IST calendar boundaries, presets and refused ranges", () => {
  const range = (preset, currentBusinessDate, customFrom, customTo) => resolveIstDateRange({ preset, currentBusinessDate, customFrom, customTo });
  assert.equal(getCurrentBusinessDateIST(new Date("2024-02-29T18:29:59Z")), "2024-02-29");
  assert.equal(getCurrentBusinessDateIST(new Date("2024-02-29T18:30Z")), "2024-03-01");
  assert.equal(range("yesterday", "2024-03-01").fromDate, "2024-02-29");
  assert.equal(range("last_7_days", "2025-01-03").fromDate, "2024-12-28");
  assert.equal(range("this_month", "2025-01-03").fromDate, "2025-01-01");
  for (const pair of [["", ""], ["2025-02-29", "2025-03-01"], ["2025-03-02", "2025-03-01"], ["2025-03-01", "2025-03-03"]]) {
    assert.equal(range("custom", "2025-03-02", ...pair).ok, false, pair.join());
  }
});

test("E060 the PDF keeps Latin text and the rupee sign, and says when it had to substitute", () => {
  const safe = "José ₹1.01 — A & B";
  assert.equal(sanitizePdfText(safe).text, safe);
  assert.ok(sanitizePdfText("മീര").hadUnsupported);
});
