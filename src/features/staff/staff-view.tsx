"use client";

import * as React from "react";
import { ChevronRight, KeyRound, Pencil, Plus } from "lucide-react";
import { EmptyState, ErrorState, PageHeader, PageSkeleton, Pick } from "@/components/shared";
import { Avatar, AvatarFallback, Badge, Button, Card, CardContent, SearchInput } from "@/components/ui";
import { useLiveData } from "@/hooks/use-live-data";
import { staffManagementService } from "@/services";
import type { StaffDirectoryEntry } from "@shared/types/catalog";
import { formatBusinessDate, getCurrentBusinessDateIST } from "@shared/utils/dates";
import { ResetPasswordDialog, StaffDialog, SwitchStaffDialog } from "./staff-dialogs";

type Opened = { kind: "add" } | { kind: "edit" | "password" | "switch"; staff: StaffDirectoryEntry };

const STATUSES = [
  { id: "on", name: "Accounts on" },
  { id: "off", name: "Accounts off" },
];

/** Everyone in columns, with the actions on each row. For a computer. */
function StaffTable({ staff, onOpen }: { staff: readonly StaffDirectoryEntry[]; onOpen: (opened: Opened) => void }) {
  return (
    <table className="w-full border-collapse text-left text-sm">
      <thead>
        <tr className="border-b border-[var(--border)] text-xs text-[var(--muted-foreground)]">
          <th scope="col" className="py-2.5 pr-3 font-semibold">Name</th>
          <th scope="col" className="px-3 py-2.5 font-semibold">Department</th>
          <th scope="col" className="px-3 py-2.5 font-semibold">Can record</th>
          <th scope="col" className="px-3 py-2.5 font-semibold">Account</th>
          <th scope="col" className="py-2.5 pl-3">
            <span className="sr-only">Actions</span>
          </th>
        </tr>
      </thead>
      <tbody className="divide-y divide-[var(--hairline)]">
        {staff.map((person) => {
          const changed = person.updatedAt ?? person.createdAt;
          return (
            <tr key={person.id} className="align-middle">
              <td className="py-3 pr-3">
                <div className="flex items-center gap-3">
                  <Avatar>
                    <AvatarFallback>{person.avatarInitials}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0">
                    <p className="font-semibold break-words text-[var(--foreground)]">{person.name}</p>
                    <p className="text-xs text-[var(--muted-foreground)]">{person.username}</p>
                  </div>
                </div>
              </td>
              <td className="px-3 py-3">
                <p className="text-[var(--foreground)]">{person.departmentName}</p>
                <p className="text-xs text-[var(--muted-foreground)]">{person.historicalTransactionCount} entries</p>
              </td>
              <td className="px-3 py-3">
                <div className="flex max-w-72 flex-wrap gap-1.5">
                  {person.assignedCategories.map((category) => (
                    <Badge key={category.id} variant="outline">
                      {category.name}
                      {category.active ? "" : " (off)"}
                    </Badge>
                  ))}
                  {person.assignedCategories.length === 0 ? <Badge variant="warning">Nothing yet</Badge> : null}
                </div>
              </td>
              <td className="px-3 py-3">
                <Badge variant={person.active ? "success" : "destructive"}>{person.active ? "On" : "Off"}</Badge>
                {changed ? (
                  <p className="mt-1 text-xs whitespace-nowrap text-[var(--muted-foreground)]">
                    {person.updatedAt ? "Changed" : "Added"} {formatBusinessDate(getCurrentBusinessDateIST(new Date(changed)))}
                  </p>
                ) : null}
              </td>
              <td className="py-3 pl-3">
                <div className="flex justify-end gap-2">
                  <Button variant="secondary" size="sm" onClick={() => onOpen({ kind: "edit", staff: person })}>
                    <Pencil aria-hidden="true" />
                    <span>Edit</span>
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => onOpen({ kind: "password", staff: person })}>
                    <KeyRound aria-hidden="true" />
                    <span>Reset password</span>
                  </Button>
                  <Button variant={person.active ? "destructive" : "primary"} size="sm" onClick={() => onOpen({ kind: "switch", staff: person })}>
                    {person.active ? "Turn off" : "Turn on"}
                  </Button>
                </div>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export function StaffView() {
  const { data, error, reload } = useLiveData("staff", () => staffManagementService.getWorkspaceData());
  const [query, setQuery] = React.useState("");
  const [departmentId, setDepartmentId] = React.useState("all");
  const [status, setStatus] = React.useState("all");
  const [opened, setOpened] = React.useState<Opened | null>(null);

  if (!data) {
    if (!error) return <PageSkeleton kind="list" label="Loading staff" />;
    return <ErrorState title="Unable to open Staff" description={error} onRetry={() => void reload()} />;
  }
  const wanted = query.trim().toLowerCase();
  const shown = data.staffEntries
    .filter((staff) => departmentId === "all" || staff.departmentId === departmentId)
    .filter((staff) => status === "all" || staff.active === (status === "on"))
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
          <div className="grid gap-3 sm:grid-cols-[2fr_1fr_1fr]">
            <SearchInput aria-label="Search staff" placeholder="Name or username" value={query} onChange={(event) => setQuery(event.target.value)} onClear={() => setQuery("")} />
            <Pick label="Department" all="All departments" value={departmentId} options={data.departments} onChange={setDepartmentId} />
            <Pick label="Account" all="On and off" value={status} options={STATUSES} onChange={setStatus} />
          </div>
          {shown.length === 0 ? <EmptyState title="Nobody matches" description="Try another name, department or status." /> : null}
          {shown.length > 0 ? (
            <Card className="max-xl:hidden">
              <CardContent className="overflow-x-auto p-5">
                <StaffTable staff={shown} onOpen={setOpened} />
              </CardContent>
            </Card>
          ) : null}
          {shown.length > 0 ? (
            <Card className="xl:hidden">
              <CardContent className="divide-y divide-[var(--hairline)] p-2 sm:p-3">
                {shown.map((staff) => {
                  const categories = staff.assignedCategories.filter((item) => item.active).map((item) => item.name);
                  return (
                    <button
                      key={staff.id}
                      type="button"
                      onClick={() => setOpened({ kind: "edit", staff })}
                      className="flex min-h-16 w-full cursor-pointer items-center gap-3 rounded-[12px] px-3 py-3 text-left transition-colors duration-150 hover:bg-white/45 active:bg-white/60 focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:outline-none"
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
