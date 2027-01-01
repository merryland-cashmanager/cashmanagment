import { EntryForm } from "@/features/entry/entry-form";

export const metadata = { title: "Expense · CashTrack" };

export default function Page() {
  return <EntryForm type="expense" role="staff" />;
}
