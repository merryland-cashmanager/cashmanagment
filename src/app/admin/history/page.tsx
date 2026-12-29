import * as React from "react";
import { PageSkeleton } from "@/components/shared";
import { AdminHistoryView } from "@/features/history";

export const metadata = { title: "Admin History · CashTrack" };

export default function AdminHistoryPage() {
  return (
    <React.Suspense
      fallback={<PageSkeleton kind="list" label="Loading history" />}
    >
      <AdminHistoryView />
    </React.Suspense>
  );
}
