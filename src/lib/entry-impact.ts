import { isValidBusinessDate } from "./dates";
import { computeSharedCounterSnapshot } from "./ledger";
import { MAX_SAFE_PAISE_LIMIT } from "./money";
import type { ReportLedgerSnapshot, User } from "@/types";
import type { PersistedLedgerState } from "@/stores/ledger-storage";

type Ledger = Pick<ReportLedgerSnapshot,"transactions" | "openingBalanceByDate" | "closingsByDate">;
export type EntryDraft = {
  businessDate: string;
  departmentId: string;
  categoryId: string;
  amountPaise: number;
  backdateReason?: string;
  openedBusinessDate: string;
};
export function resolveEntryDate(user: User, input: {
  businessDate?: string; departmentId?: string; backdateReason?: string;
  openedBusinessDate: string;
}, today: string) {
  const date = input.businessDate ?? today;
  if (input.openedBusinessDate !== today) throw new Error("The IST day changed. Reopen the form.");
  if (!isValidBusinessDate(date) || date > today) throw new Error("Select a valid business date through today.");
  if (user.role === "staff" && (date !== today || (input.departmentId && input.departmentId !== user.departmentId))) {
    throw new Error("Staff can only enter today's activity for their own department.");
  }
  if (date < today && !input.backdateReason?.trim()) throw new Error("Enter the reason for the earlier date.");
  return date;
}

// Both the preview and the locked write use this exact calculation. Only
// established dates are traversed. No transaction or closing is invented.
export function entryImpact(state: Ledger, input: EntryDraft, type: "expense" | "cash_in", today: string) {
  const date = input.businessDate;
  const dates = Object.keys(state.openingBalanceByDate).filter(d => d >= date).sort();
  if (!isValidBusinessDate(date) || date > today || dates[0] !== date ||
      dates.at(-1) !== today || state.closingsByDate[date]?.recountRequested || state.closingsByDate[date]?.status !== "open") {
    throw new Error("Select an existing open business day. Submitted, recount and locked dates are frozen.");
  }
  const amount = input.amountPaise;
  if (!Number.isSafeInteger(amount) || amount <= 0 || amount > MAX_SAFE_PAISE_LIMIT) throw new Error("Invalid entry amount.");
  const delta = type === "cash_in" ? amount : -amount;
  const rows = dates.map(day => {
    const closing = state.closingsByDate[day];
    const opening = state.openingBalanceByDate[day];
    if (!closing || closing.openingBalancePaise !== opening) throw new Error("Opening records disagree. Review the ledger.");
    const before = computeSharedCounterSnapshot({
      businessDate: day, openingBalancePaise: opening,
      transactions: state.transactions, isProvisionalOpening: day !== date,
    }).sharedCashBalancePaise;
    const after = before + delta;
    const nextOpening = day === date ? opening : opening + delta;
    if (![after,nextOpening].every(Number.isSafeInteger)) throw new Error("Unsafe aggregate amount.");
    return {day,opening,nextOpening,before,after,status:closing.status,version:closing.version,recount:!!closing.recountRequested,stale:!!closing.staleExpectedBalanceFlag};
  });
  for (let i=1;i<rows.length;i++) {
    if (rows[i].opening !== rows[i-1].before) throw new Error("Earlier balances require reconciliation first.");
  }
  const blocked = rows.find(r => r.status === "locked" || r.after < 0 || r.nextOpening < 0);
  const issue = blocked ? (blocked.status === "locked"
    ? "Locked closing depends on this opening: " : "Insufficient cash on ") + blocked.day : "";
  const revision = JSON.stringify([type,input.departmentId,input.categoryId,amount,input.backdateReason?.trim(),
    rows,state.transactions.length,state.transactions.at(-1)?.id]);
  return {rows,issue,revision};
}

export function reconcileEntry(state: PersistedLedgerState, input: EntryDraft & { previewRevision?: string },
  type: "cash_in" | "expense", today: string, actor: User) {
  resolveEntryDate(actor,input,today);
  const impact = entryImpact(state,input,type,today);
  if (impact.issue) throw new Error(impact.issue);
  if (input.businessDate === today) return;
  if (actor.role !== "admin" || input.previewRevision !== impact.revision) {
    throw new Error("Impact changed. Review and confirm the earlier entry again.");
  }
  const source = state.closingsByDate[input.businessDate];
  state.closingsByDate[input.businessDate] = {...source,expectedClosingPaise:impact.rows[0].after};
  const now = new Date().toISOString();
  for (const row of impact.rows.slice(1)) {
    const previous = state.closingsByDate[row.day];
    const submitted = row.status === "submitted";
    const reason = "Earlier entry changed the opening. Recount before verification.";
    state.openingBalanceByDate[row.day] = row.nextOpening;
    state.closingsByDate[row.day] = {
      ...previous, openingBalancePaise: row.nextOpening, expectedClosingPaise: row.after,
      openingReconciliation: {
        reconciledAt: now, sourceClosingDate: source.businessDate, sourceClosingId: source.id,
        previousOpeningPaise: row.opening, reconciledOpeningPaise: row.nextOpening,
        deltaPaise: row.nextOpening-row.opening, reason: input.backdateReason!.trim(),
        staleLaterSubmissionFlagged: submitted,
      },
      ...(submitted ? {
        staleExpectedBalanceFlag:true, staleReason:reason, recountRequested:true,
        recountRequest:{requestedByUserId:actor.id,requestedByName:actor.name,requestedAt:now,reason},
      } : {}),
    };
  }
}
