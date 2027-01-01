"use client";

import * as React from "react";
import { KeyRound, LogOut } from "lucide-react";
import { Details, ErrorState, PageHeader, PageSkeleton } from "@/components/shared";
import { Button, Card, CardContent } from "@/components/ui";
import { useLiveData } from "@/hooks/use-live-data";
import { catalogService } from "@/services";
import { useSessionStore } from "@/stores";
import { ChangePasswordDialog } from "./change-password-dialog";
import { useSignOut } from "./use-sign-out";

/** Who is signed in, and what they can record. */
export function ProfileView() {
  const user = useSessionStore((state) => state.session?.user);
  const signOut = useSignOut();
  const { data, error, reload } = useLiveData("profile", () => catalogService.getCatalog());
  const [changing, setChanging] = React.useState(false);
  if (!user || !data) {
    if (!error) return <PageSkeleton kind="profile" label="Loading profile" />;
    return <ErrorState title="Unable to open your profile" description={error} onRetry={() => void reload()} />;
  }
  const own = (field: "canCashIn" | "canExpense") =>
    data.categories
      .filter((category) => data.permissions.some((item) => item.userId === user.id && item.categoryId === category.id && item[field]))
      .map((category) => category.name)
      .join(", ") || "Nothing yet";
  return (
    <div className="mx-auto w-full max-w-2xl space-y-6">
      <PageHeader title={user.name} description="Ask the owner to change your details or what you can record." />
      <Card>
        <CardContent className="p-3 sm:p-4">
      <Details
        rows={[
          ["Username", user.username],
          ["Department", data.department?.name],
          ["Cash In for", own("canCashIn")],
          ["Expenses for", own("canExpense")],
        ]}
      />
        </CardContent>
      </Card>
      <div className="flex flex-wrap gap-3">
        <Button variant="secondary" onClick={() => setChanging(true)}>
          <KeyRound aria-hidden="true" />
          <span>Change password</span>
        </Button>
        <Button variant="secondary" onClick={() => void signOut()}>
          <LogOut aria-hidden="true" />
          <span>Sign out</span>
        </Button>
      </div>
      {changing ? <ChangePasswordDialog onClose={() => setChanging(false)} /> : null}
    </div>
  );
}
