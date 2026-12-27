"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { LoadingState } from "@/components/shared/loading-state";
import { ResponsiveContainer } from "@/components/shared/responsive-container";
import { getDefaultRouteForUser } from "@/lib/permissions";
import { useSessionStore } from "@/stores";

export default function RootEntryPage() {
  const router = useRouter();
  const session = useSessionStore((state) => state.session);
  const hydrated = useSessionStore((state) => state.hydrated);
  const hydrateSession = useSessionStore((state) => state.hydrateSession);

  React.useEffect(() => {
    void hydrateSession();
  }, [hydrateSession]);

  React.useEffect(() => {
    if (!hydrated) return;
    if (!session) {
      router.replace("/login");
      return;
    }
    router.replace(getDefaultRouteForUser(session.user));
  }, [hydrated, session, router]);

  return (
    <main className="flex min-h-dvh items-center justify-center bg-[var(--background)] py-12">
      <ResponsiveContainer maxWidth="sm">
        <LoadingState label="Opening CashTrack..." rows={2} />
      </ResponsiveContainer>
    </main>
  );
}
