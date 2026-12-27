export function counter() {
  const businessDate = "2026-12-10";
  return { businessDate, openingBalancePaise: 10000, isProvisionalOpening: false,
    transactions: [["cash_in", 5010], ["expense", 2000], ["handover", 1000], ["adjustment", -10]]
      .map(([type, amountPaise]) => ({ type, amountPaise, businessDate, createdAt: "2026-12-10T10:00:00+05:30" })) };
}
