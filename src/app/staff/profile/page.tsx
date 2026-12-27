"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { LogOut, UserCheck } from "lucide-react";
import {
  ErrorState,
  LoadingState,
  PageHeader,
  StatusBadge,
} from "@/components/shared";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { catalogService, type UserCatalogContext } from "@/services";
import { toast, useSessionStore } from "@/stores";

export default function StaffProfilePage() {
  const router = useRouter();
  const session = useSessionStore((state) => state.session);
  const signOut = useSessionStore((state) => state.signOut);

  const user = session?.user;
  const [contextState, setContextState] = React.useState<{
    userId: string;
    context: UserCatalogContext | null;
    error: string | null;
  } | null>(null);

  React.useEffect(() => {
    if (!user) return;
    let cancelled = false;
    void catalogService.getUserCatalogContext(user).then((result) => {
      if (cancelled) return;
      if (result.ok) {
        setContextState({ userId: user.id, context: result.data, error: null });
      } else {
        setContextState({
          userId: user.id,
          context: null,
          error: result.error.message,
        });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [user]);

  const activeContext =
    user && contextState?.userId === user.id ? contextState.context : null;
  const loadError =
    user && contextState?.userId === user.id ? contextState.error : null;

  async function handleSignOut() {
    if (!(await signOut())) {
      toast({
        title: "Sign out incomplete",
        description: "Browser storage is blocked. Close this profile and restore storage access before retrying.",
        variant: "destructive",
      });
      return;
    }
    toast({
      title: "Signed out",
      description: "You have been signed out of CashTrack.",
    });
    router.replace("/login");
  }

  if (!user || (!activeContext && !loadError)) {
    return <LoadingState label="Loading your profile..." rows={3} />;
  }

  if (loadError) {
    return (
      <ErrorState
        title="Unable to load profile"
        description={loadError}
      />
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Staff Profile"
        description="Your authenticated counter identity, assigned department, and category permissions."
        badge={<StatusBadge status="active" label="Staff Account" />}
      />

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <Avatar className="size-12">
                <AvatarFallback>{user.avatarInitials}</AvatarFallback>
              </Avatar>
              <div>
                <CardTitle>{user.name}</CardTitle>
                <p className="text-sm text-[var(--foreground-secondary)]">
                  {user.displayLabel} · @{user.username}
                </p>
              </div>
            </div>
            <StatusBadge
              status="active"
              label={activeContext?.department?.name ?? "Assigned Department"}
            />
          </div>
        </CardHeader>

        <CardContent className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-[12px] bg-[var(--surface)] px-3.5 py-2.5 shadow-[var(--shadow-recessed-sm)]">
              <p className="text-xs font-medium text-[var(--muted-foreground)]">
                Username
              </p>
              <p className="mt-0.5 font-mono text-sm font-semibold text-[var(--foreground)]">
                {user.username}
              </p>
            </div>
            <div className="rounded-[12px] bg-[var(--surface)] px-3.5 py-2.5 shadow-[var(--shadow-recessed-sm)]">
              <p className="text-xs font-medium text-[var(--muted-foreground)]">
                Role
              </p>
              <p className="mt-0.5 text-sm font-semibold capitalize text-[var(--foreground)]">
                {user.role}
              </p>
            </div>
            <div className="rounded-[12px] bg-[var(--surface)] px-3.5 py-2.5 shadow-[var(--shadow-recessed-sm)]">
              <p className="text-xs font-medium text-[var(--muted-foreground)]">
                Department
              </p>
              <p className="mt-0.5 text-sm font-semibold text-[var(--foreground)]">
                {activeContext?.department?.name ?? "Unassigned"}
              </p>
            </div>
          </div>

          <Separator />

          <div>
            <p className="mb-2.5 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
              <UserCheck className="size-3.5" aria-hidden="true" />
              <span>Assigned Categories</span>
            </p>
            <div className="flex flex-wrap gap-2">
              {activeContext?.categories.map((category) => (
                <Badge
                  key={category.id}
                  variant={category.isProvisional ? "warning" : "neutral"}
                >
                  {category.name}
                  {category.isProvisional ? " (Provisional)" : ""}
                </Badge>
              ))}
            </div>
          </div>

          <Separator />

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-[var(--foreground-secondary)]">
              Account permissions, department assignments, and password resets are
              managed exclusively by the Owner / Admin.
            </p>
            <Button
              variant="destructive"
              size="sm"
              onClick={() => void handleSignOut()}
            >
              <LogOut className="size-4" aria-hidden="true" />
              <span>Sign Out</span>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
