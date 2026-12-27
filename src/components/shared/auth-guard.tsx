"use client";

import { authRepository } from "@/repositories";
import * as React from "react";
import { useRouter } from "next/navigation";
import { AccessDenied } from "@/components/shared/access-denied";
import { LoadingState } from "@/components/shared/loading-state";
import { ResponsiveContainer } from "@/components/shared/responsive-container";
import { getDefaultRouteForUser } from "@/lib/permissions";
import { useSessionStore } from "@/stores";
import { DEMO_LEDGER_EVENT, DEMO_LEDGER_STORAGE_KEY } from "@/stores/ledger-storage";
import type { UserRole } from "@/types";

export interface AuthGuardProps {
  requiredRole: UserRole;
  children: React.ReactNode;
}

/**
 * Client-side mock route guard for the frontend-only phase.
 * Production security and role enforcement will move server-side during Supabase integration.
 */
export function AuthGuard({ requiredRole, children }: AuthGuardProps) {
  const logged = React.useRef("");
  const router = useRouter();
  const session = useSessionStore((state) => state.session);
  const hydrated = useSessionStore((state) => state.hydrated);
  const hydrateSession = useSessionStore((state) => state.hydrateSession);
  const syncSession = useSessionStore((state) => state.syncSession);

  React.useEffect(() => {
    void hydrateSession();
  }, [hydrateSession]);

  React.useEffect(() => {
    const handleSync = () => {
      void syncSession();
    };
    const handleStorage = (event: StorageEvent) => {
      if (
        event.key === null ||
        event.key === DEMO_LEDGER_STORAGE_KEY ||
        event.key === "cashtrack:demo:session:v1"
      ) {
        void syncSession();
      }
    };
    window.addEventListener(DEMO_LEDGER_EVENT, handleSync);
    window.addEventListener("storage", handleStorage);
    window.addEventListener("pageshow", handleSync);
    window.addEventListener("focus", handleSync);
    return () => {
      window.removeEventListener(DEMO_LEDGER_EVENT, handleSync);
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener("pageshow", handleSync);
      window.removeEventListener("focus", handleSync);
    };
  }, [syncSession]);

  React.useEffect(() => {
    if (!hydrated) return;
    if (!session) {
      router.replace("/login");
      return;
    }
    if (session.user.role !== requiredRole && logged.current !== session.signedInAt) {
      logged.current = session.signedInAt;
      void authRepository.denied(requiredRole).catch(() => console.warn("Access audit unavailable"));
    }
    if (session.user.role === "admin" && requiredRole === "staff") {
      router.replace("/admin");
    }
  }, [hydrated, session, requiredRole, router]);

  if (!hydrated || !session) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-[var(--background)] py-12">
        <ResponsiveContainer maxWidth="sm">
          <LoadingState label="Verifying demo session..." rows={3} />
        </ResponsiveContainer>
      </main>
    );
  }

  if (session.user.role !== requiredRole) {
    if (session.user.role === "admin" && requiredRole === "staff") {
      return (
        <main className="flex min-h-dvh items-center justify-center bg-[var(--background)] py-12">
          <ResponsiveContainer maxWidth="sm">
            <LoadingState label="Redirecting to Admin workspace..." rows={2} />
          </ResponsiveContainer>
        </main>
      );
    }

    const fallback = getDefaultRouteForUser(session.user);
    return (
      <AccessDenied
        title="Admin access required"
        description="Staff accounts cannot open Admin routes, history, reports, or settings."
        returnHref={fallback}
        returnLabel="Return to Staff Workspace"
      />
    );
  }

  return <React.Fragment key={[session.user.id, session.signedInAt, session.sessionVersion].join(":")}>{children}</React.Fragment>;
}
