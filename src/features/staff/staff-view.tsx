"use client";

import * as React from "react";
import { ChevronRight, Plus } from "lucide-react";
import { EmptyState, ErrorState, PageHeader, PageSkeleton } from "@/components/shared";
import { Avatar, AvatarFallback, Badge, Button, Card, CardContent, SearchInput } from "@/components/ui";
import { useLiveData } from "@/hooks/use-live-data";
import { staffManagementService } from "@/services";
import type { StaffDirectoryEntry } from "@shared/types/catalog";
import { ResetPasswordDialog, StaffDialog, SwitchStaffDialog } from "./staff-dialogs";

type Opened = { kind: "add" } | { kind: "edit" | "password" | "switch"; staff: StaffDirectoryEntry };

export function StaffView() {
  const { data, error, reload } = useLiveData("staff", () => staffManagementService.getWorkspaceData());
  const [query, setQuery] = React.useState("");
  const [opened, setOpened] = React.useState<Opened | null>(null);

  if (!data) {
    if (!error) return <PageSkeleton kind="list" label="Loading staff" />;
    return <ErrorState title="Unable to open Staff" description={error} onRetry={() => void reload()} />;
  }
  const wanted = query.trim().toLowerCase();
  const shown = data.staffEntries
    .filter((staff) => `${staff.name} ${staff.username} ${staff.departmentName}`.toLowerCase().includes(wanted))
    .toSorted((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name));
  const add = (
    <Button onClick={() => setOpened({ kind: "add" })}>
      <Plus aria-hidden="true" />
      <span>Add staff</span>
    </Button>
  );
  return (
    <div className="space-y-6">
      <PageHeader title="Staff" description="Who can sign in, and what they can record." actions={data.staffEntries.length > 0 ? add : undefined} />
      {data.staffEntries.length === 0 ? (
        <EmptyState title="No staff yet" description="Add the people who take and pay cash at the counter." action={add} />
      ) : (
        <>
          {data.staffEntries.length > 6 ? <SearchInput aria-label="Search staff" placeholder="Name or username" value={query} onChange={(event) => setQuery(event.target.value)} onClear={() => setQuery("")} /> : null}
          {shown.length === 0 ? <EmptyState title="Nobody matches" description="Try another name." /> : null}
          {shown.length > 0 ? (
            <Card>
              <CardContent className="divide-y divide-[var(--hairline)] p-2 sm:p-3">
                {shown.map((staff) => {
                  const categories = staff.assignedCategories.filter((item) => item.active).map((item) => item.name);
                  return (
                    <button
                      key={staff.id}
                      type="button"
                      onClick={() => setOpened({ kind: "edit", staff })}
                      className="flex min-h-16 w-full cursor-pointer items-center gap-3 rounded-[12px] px-3 py-3 text-left transition-colors duration-150 hover:bg-[var(--surface-subtle)] active:bg-[var(--surface-recessed)] focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:outline-none"
                    >
                      <Avatar>
                        <AvatarFallback>{staff.avatarInitials}</AvatarFallback>
                      </Avatar>
                      <span className="min-w-0 flex-1 space-y-0.5">
                        <span className="flex flex-wrap items-center gap-2">
                          <span className="min-w-0 text-sm font-semibold break-words text-[var(--foreground)]">{staff.name}</span>
                          {staff.active ? null : <Badge variant="outline">Account off</Badge>}
                          {staff.active && categories.length === 0 ? <Badge variant="warning">Can&apos;t record anything</Badge> : null}
                        </span>
                        <span className="block text-sm break-words text-[var(--foreground-secondary)]">
                          {staff.username} · {staff.departmentName}
                        </span>
                        {categories.length > 0 ? <span className="block text-xs break-words text-[var(--muted-foreground)]">{categories.join(", ")}</span> : null}
                      </span>
                      <ChevronRight className="size-4 shrink-0 text-[var(--muted-foreground)]" aria-hidden="true" />
                    </button>
                  );
                })}
              </CardContent>
            </Card>
          ) : null}
        </>
      )}
      {opened?.kind === "add" ? <StaffDialog workspace={data} onClose={() => setOpened(null)} /> : null}
      {opened?.kind === "edit" ? (
        <StaffDialog
          workspace={data}
          staff={opened.staff}
          onClose={() => setOpened(null)}
          onResetPassword={() => setOpened({ kind: "password", staff: opened.staff })}
          onSwitch={() => setOpened({ kind: "switch", staff: opened.staff })}
        />
      ) : null}
      {opened?.kind === "password" ? <ResetPasswordDialog staff={opened.staff} catalogRevision={data.catalogRevision} onClose={() => setOpened(null)} /> : null}
      {opened?.kind === "switch" ? <SwitchStaffDialog staff={opened.staff} catalogRevision={data.catalogRevision} onClose={() => setOpened(null)} /> : null}
    </div>
  );
}
