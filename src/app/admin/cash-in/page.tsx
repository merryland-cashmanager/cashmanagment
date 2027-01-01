import { EntryForm } from "@/features/entry/entry-form";

export const metadata = { title: "Cash In · CashTrack" };

export default function Page() {
  return <EntryForm type="cash_in" role="admin" />;
}
