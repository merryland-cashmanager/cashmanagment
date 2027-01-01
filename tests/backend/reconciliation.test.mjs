// 500 random actions by three people, with a fixed seed so a failure can be replayed. After each one the books must add up.
import assert from "node:assert/strict";
import test from "node:test";
import { addDaysToBusinessDate } from "@shared/utils/dates";
import { createClinic, ist, TODAY } from "./helpers/clinic.mjs";
import { code, entryHelpers } from "./helpers/entries.mjs";

const OPENING = 1_000_000;

function seeded(seed) {
  let state = seed;
  return (n) => {
    state = (state * 48271) % 2147483647;
    return state % n;
  };
}

test("500 random actions never break the balance, go below zero or lose a locked count", async (t) => {
  const clinic = await createClinic(t);
  const { cashIn, expense, handover, correct, countCash, lock, ownerQuery, clock, ids, signedIn } = { ...clinic, ...entryHelpers(clinic) };
  const random = seeded(20261229);
  const outcomes = {};
  let today = TODAY;

  const openDays = async () => ownerQuery("select business_date::text as day, status, opening_paise, expected_paise from open_day_balances order by business_date");
  const rupees = (limit) => (1 + random(limit * 100)) / 100;
  const stamp = () => ({ openedBusinessDate: today });
  const pick = (list) => list[random(list.length)];

  const actions = [
    [30, () => cashIn(rupees(5000), stamp(), { person: "aarav" })],
    [8, () => cashIn(rupees(3000), { ...stamp(), departmentId: ids.pharmacy, categoryId: ids.op }, { person: "priya" })],
    [22, () => expense(rupees(6000), stamp(), { person: "aarav" })],
    [10, () => handover(rupees(8000), stamp())],
    [10, async () => {
      const rows = await ownerQuery("select public_id from cash_transactions where transaction_type = 'cash_in' and not is_superseded order by id desc limit 20");
      if (!rows.length) return null;
      return correct(pick(rows).public_id, random(2) ? { amountInput: String(rupees(5000)) } : { kind: "reversal_only" }, undefined);
    }],
    [8, async () => {
      const day = (await openDays()).find((row) => row.status === "open");
      if (!day) return null;
      return countCash(Math.max(0, day.expected_paise / 100 + (random(3) - 1) * 5), { day: day.day, ...stamp() });
    }],
    [8, async () => {
      const [first] = await openDays();
      if (first?.status !== "submitted") return null;
      return lock(Math.max(0, first.expected_paise / 100 + (random(3) - 1) * 10), { day: first.day });
    }],
    [4, async () => {
      today = addDaysToBusinessDate(today, 1);
      clock.set(ist(today));
      signedIn.clear();
      return null;
    }],
  ];
  const total = actions.reduce((sum, [weight]) => sum + weight, 0);

  for (let step = 1; step <= 500; step++) {
    let roll = random(total);
    const [, act] = actions.find(([weight]) => (roll -= weight) < 0);
    const response = await act();
    if (response) {
      assert.ok(response.status < 500, `step ${step}: ${JSON.stringify(response.body)}`);
      outcomes[code(response)] = (outcomes[code(response)] ?? 0) + 1;
    }
    const [{ sum }] = await ownerQuery(
      "select coalesce(sum(case when transaction_type in ('cash_in', 'adjustment') then amount_paise else -amount_paise end), 0)::bigint as sum from cash_transactions",
    );
    const locked = await ownerQuery(
      "select opening_paise::bigint as opening, verified_count_paise::bigint as verified from daily_closings where status = 'locked' order by business_date",
    );
    const open = await openDays();
    const latest = open.length ? Number(open.at(-1).expected_paise) : Number(locked.at(-1)?.verified ?? OPENING);
    assert.equal(latest, OPENING + Number(sum), `step ${step}: balance`);
    assert.ok(open.every((day) => day.opening_paise >= 0 && day.expected_paise >= 0), `step ${step}: below zero`);
    const openings = [...locked.map((day) => Number(day.opening)), ...(open.length ? [Number(open[0].opening_paise)] : [])];
    for (const [index, day] of locked.entries()) {
      if (index + 1 < openings.length) assert.equal(openings[index + 1], Number(day.verified), `step ${step}: carry after locked day ${index + 1}`);
    }
  }
  t.diagnostic(JSON.stringify(outcomes));
  assert.ok((await ownerQuery("select 1 from daily_closings where status = 'locked'")).length >= 3, "several days were locked");
});
