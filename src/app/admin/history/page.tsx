import * as React from "react";
import { LoadingState } from "@/components/shared";
import { AdminHistoryView } from "@/features/history";

export const metadata = { title: "Admin History · CashTrack" };

export default function AdminHistoryPage() {
  return (
    <React.Suspense
      fallback={<LoadingState label="Loading Admin history workspace..." rows={4} />}
    >
      <AdminHistoryView />
    </React.Suspense>
  );
}
