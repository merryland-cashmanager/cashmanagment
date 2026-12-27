import { authRepository, catalogRepository, transactionRepository } from "@/repositories";
import { getCurrentBusinessDateIST } from "@/lib/dates";
import { entryImpact, resolveEntryDate, type EntryDraft } from "@/lib/entry-impact";

export async function entryOptions() {
  const session = await authRepository.getSession();
  if (session?.user.role !== "admin") throw new Error("Admin access required.");
  const [ledger, departments, categories] = await Promise.all([
    transactionRepository.getReportLedgerSnapshot(), catalogRepository.listDepartments(),
    catalogRepository.listCategories(),
  ]);
  const today = getCurrentBusinessDateIST();
  const dates = Object.keys(ledger.openingBalanceByDate)
    .filter(day => day <= today && ledger.closingsByDate[day]?.status === "open" && !ledger.closingsByDate[day]?.recountRequested).sort().reverse();
  return { today, dates, departments:departments.filter(d=>d.active), categories:categories.filter(c=>c.active) };
}

export async function reviewEntry(input:EntryDraft, type:"cash_in"|"expense") {
  const session = await authRepository.getSession();
  if (session?.user.role !== "admin") throw new Error("Admin access required.");
  const ledger = await transactionRepository.getReportLedgerSnapshot();
  const today = getCurrentBusinessDateIST();
  resolveEntryDate(session.user,input,today);
  const confirmed = await authRepository.getSession();
  if (confirmed?.user.id !== session.user.id || confirmed.signedInAt !== session.signedInAt)
    throw new Error("Session changed. Reopen the form.");
  return entryImpact(ledger,input,type,today);
}
