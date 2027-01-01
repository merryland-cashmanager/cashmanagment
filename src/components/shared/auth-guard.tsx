"use client";

import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import { useDataRefresh } from "@/hooks/use-data-refresh";
import { authService } from "@/services";
import { RevisionPoller } from "@/components/shared/revision-poller";
import { AccessDenied } from "@/components/shared/access-denied";
import { ShellSkeleton } from "@/components/shared/page-skeleton";
import { getDefaultRouteForUser } from "@/lib/permissions";
import { useSessionStore } from "@/stores";
import type { UserRole } from "@shared/types/auth";

export interface AuthGuardProps {
  requiredRole: UserRole;
  children: React.ReactNode;
}

/** Decides what to show. The server checks every request on its own. */
export function AuthGuard({ requiredRole, children }: AuthGuardProps) {
  const logged = React.useRef("");
  const router = useRouter();
  const pathname = usePathname();
  const session = useSessionStore((state) => state.session);
  const hydrated = useSessionStore((state) => state.hydrated);
  const hydrateSession = useSessionStore((state) => state.hydrateSession);
  const syncSession = useSessionStore((state) => state.syncSession);

  React.useEffect(() => {
    void hydrateSession();
  }, [hydrateSession]);

  const sync = React.useCallback(() => void syncSession(), [syncSession]);
  useDataRefresh(sync);
  React.useEffect(() => {
    window.addEventListener("pageshow", sync);
    window.addEventListener("focus", sync);
    return () => {
      window.removeEventListener("pageshow", sync);
      window.removeEventListener("focus", sync);
    };
  }, [sync]);

  React.useEffect(() => {
    if (!hydrated) return;
    if (!session) {
      router.replace("/login");
      return;
    }
    if (session.user.role !== requiredRole && logged.current !== session.signedInAt) {
      logged.current = session.signedInAt;
      void authService.denied(requiredRole);
    }
    if (session.user.role === "admin" && requiredRole === "staff") {
      router.replace("/admin");
    }
  }, [hydrated, session, requiredRole, router]);

  if (!hydrated || !session) {
    return <ShellSkeleton role={requiredRole} pathname={pathname} />;
  }

  if (session.user.role !== requiredRole) {
    if (session.user.role === "admin" && requiredRole === "staff") {
      return <ShellSkeleton role="admin" pathname="/admin" />;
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

  return (
    <React.Fragment key={[session.user.id, session.signedInAt, session.sessionVersion].join(":")}>
      <RevisionPoller />
      {children}
    </React.Fragment>
  );
}
