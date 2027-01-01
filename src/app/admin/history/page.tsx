import { Suspense } from "react";
import { PageSkeleton } from "@/components/shared";
import { HistoryView } from "@/features/history/history-view";

export const metadata = { title: "History · CashTrack" };

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton kind="list" label="Loading history" />}>
      <HistoryView />
    </Suspense>
  );
}
