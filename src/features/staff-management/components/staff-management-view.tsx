"use client";

import * as React from "react";
import {
  KeyRound,
  Pencil,
  Plus,
  ShieldCheck,
  UserCheck,
  Users,
  UserX,
} from "lucide-react";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
} from "@/components/shared";
import {
  Avatar,
  AvatarFallback,
  Badge,
  Button,
  Card,
  CardContent,
  SearchInput,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui";
import { formatDateTimeIST } from "@/lib/dates";
import type { StaffDirectoryEntry } from "@/types";
import { useStaffManagement } from "../hooks/use-staff-management";
import {
  CreateStaffDialog,
  EditStaffDialog,
  ResetStaffPasswordDialog,
  StaffActivationConfirmDialog,
  StaffDetailDialog,
} from "./staff-account-dialogs";

export function StaffManagementView() {
  const {
    workspace,
    isLoading,
    error,
    isMutating,
    reload,
    createStaffAccount,
    updateStaffAccount,
    resetStaffPassword,
    setStaffActivation,
  } = useStaffManagement();

  const [searchQuery, setSearchQuery] = React.useState("");
  const [departmentFilter, setDepartmentFilter] = React.useState("all");
  const [statusFilter, setStatusFilter] = React.useState<"all" | "active" | "inactive">("all");

  const [createOpen, setCreateOpen] = React.useState(false);
  const [selectedDetailStaff, setSelectedDetailStaff] = React.useState<StaffDirectoryEntry | null>(null);
  const [editStaff, setEditStaff] = React.useState<StaffDirectoryEntry | null>(null);
  const [resetStaff, setResetStaff] = React.useState<StaffDirectoryEntry | null>(null);
  const [toggleStaff, setToggleStaff] = React.useState<StaffDirectoryEntry | null>(null);

  const filteredStaff = React.useMemo(() => {
    if (!workspace) return [];
    const query = searchQuery.trim().toLowerCase();
    return workspace.staffEntries.filter((entry) => {
      if (departmentFilter !== "all" && entry.departmentId !== departmentFilter) {
        return false;
      }
      if (statusFilter === "active" && !entry.active) return false;
      if (statusFilter === "inactive" && entry.active) return false;
      if (query) {
        const hay = `${entry.name} ${entry.username} ${entry.departmentName}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });
  }, [workspace, searchQuery, departmentFilter, statusFilter]);

  return (
      <div className="space-y-6">
        <PageHeader
          title="Staff & Access Management"
          description="Admin-controlled Staff account directory, department assignments, category permissions, and mock credential resets."
          actions={
            <Button
              type="button"
              variant="primary"
              className="min-h-11 gap-2"
              onClick={() => setCreateOpen(true)}
              disabled={!workspace || isMutating}
            >
              <Plus className="size-4" aria-hidden="true" />
              <span>Create Staff</span>
            </Button>
          }
        />

        {isLoading ? (
          <LoadingState label="Loading Staff directory..." rows={4} />
        ) : error ? (
          <ErrorState
            title="Unable to load Staff directory"
            description={error}
            onRetry={reload}
          />
        ) : workspace ? (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Card>
                <CardContent className="flex items-center justify-between p-5">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.04em] text-[var(--foreground-muted)]">
                      Total Staff Accounts
                    </p>
                    <p className="mt-1 text-2xl font-bold text-[var(--foreground)]">
                      {workspace.totalStaffCount}
                    </p>
                  </div>
                  <div className="flex size-11 items-center justify-center rounded-[16px] bg-[var(--background)] text-[var(--primary)] shadow-[var(--shadow-inset-sm)]">
                    <Users className="size-5" aria-hidden="true" />
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="flex items-center justify-between p-5">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.04em] text-[var(--foreground-muted)]">
                      Active Staff
                    </p>
                    <p className="mt-1 text-2xl font-bold text-[var(--primary)]">
                      {workspace.activeStaffCount}
                    </p>
                  </div>
                  <div className="flex size-11 items-center justify-center rounded-[16px] bg-[var(--background)] text-[var(--primary)] shadow-[var(--shadow-inset-sm)]">
                    <UserCheck className="size-5" aria-hidden="true" />
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="flex items-center justify-between p-5">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.04em] text-[var(--foreground-muted)]">
                      Inactive Staff
                    </p>
                    <p className="mt-1 text-2xl font-bold text-[var(--foreground)]">
                      {workspace.inactiveStaffCount}
                    </p>
                  </div>
                  <div className="flex size-11 items-center justify-center rounded-[16px] bg-[var(--background)] text-[var(--foreground-muted)] shadow-[var(--shadow-inset-sm)]">
                    <UserX className="size-5" aria-hidden="true" />
                  </div>
                </CardContent>
              </Card>
            </div>

            <div className="flex items-start gap-3 rounded-[20px] border border-white/60 bg-[var(--surface)] px-4 py-3 text-xs text-[var(--foreground-muted)] shadow-[var(--shadow-raised-sm)]">
              <ShieldCheck
                className="mt-0.5 size-4 shrink-0 text-[var(--primary)]"
                aria-hidden="true"
              />
              <div>
                <p className="font-semibold text-[var(--foreground)]">
                  Closed Admin-Managed Access Policy (Provisional Scale Note)
                </p>
                <p className="mt-0.5 leading-relaxed">
                  {workspace.provisionalAccountScaleLimitNote} Single Owner / Admin access cannot be granted or modified here, and passwords are never displayed or logged.
                </p>
              </div>
            </div>

            <Card>
              <CardContent className="space-y-4 p-4 sm:p-5">
                <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
                  <div className="md:col-span-5">
                    <SearchInput
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      onClear={() => setSearchQuery("")}
                      placeholder="Search Staff name or @username..."
                      aria-label="Search Staff accounts"
                    />
                  </div>

                  <div className="md:col-span-4">
                    <Select
                      value={departmentFilter}
                      onValueChange={setDepartmentFilter}
                    >
                      <SelectTrigger
                        className="min-h-11"
                        aria-label="Filter Staff by department"
                      >
                        <SelectValue placeholder="All Departments" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Departments</SelectItem>
                        {workspace.departments.map((dept) => (
                          <SelectItem key={dept.id} value={dept.id}>
                            {dept.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="md:col-span-3">
                    <Select
                      value={statusFilter}
                      onValueChange={(val) =>
                        setStatusFilter(val as "all" | "active" | "inactive")
                      }
                    >
                      <SelectTrigger
                        className="min-h-11"
                        aria-label="Filter Staff by status"
                      >
                        <SelectValue placeholder="All Statuses" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Statuses</SelectItem>
                        <SelectItem value="active">Active Only</SelectItem>
                        <SelectItem value="inactive">Inactive Only</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {filteredStaff.length === 0 ? (
                  <EmptyState
                    icon={<Users className="size-6" aria-hidden="true" />}
                    title="No matching Staff accounts"
                    description="Adjust search or department/status filters to view configured Staff accounts."
                    action={
                      <Button
                        type="button"
                        variant="secondary"
                        className="min-h-11"
                        onClick={() => {
                          setSearchQuery("");
                          setDepartmentFilter("all");
                          setStatusFilter("all");
                        }}
                      >
                        Reset Filters
                      </Button>
                    }
                  />
                ) : (
                  <>
                    {/* Mobile / Tablet Stacked Cards */}
                    <div className="space-y-3 lg:hidden">
                      {filteredStaff.map((staff) => (
                        <div
                          key={staff.id}
                          className="rounded-[20px] border border-white/60 bg-[var(--surface)] p-4 shadow-[var(--shadow-raised-sm)]"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex min-w-0 items-center gap-3">
                              <Avatar>
                                <AvatarFallback>{staff.avatarInitials}</AvatarFallback>
                              </Avatar>
                              <div className="min-w-0">
                                <p className="truncate text-sm font-semibold text-[var(--foreground)]">
                                  {staff.name}
                                </p>
                                <p className="truncate text-xs text-[var(--foreground-muted)]">
                                  @{staff.username} · {staff.departmentName}
                                </p>
                              </div>
                            </div>
                            <Badge variant={staff.active ? "success" : "destructive"}>
                              {staff.active ? "Active" : "Inactive"}
                            </Badge>
                          </div>

                          <div className="mt-3 flex flex-wrap gap-1.5">
                            {staff.assignedCategories.length === 0 ? (
                              <Badge variant="warning">No categories assigned</Badge>
                            ) : (
                              staff.assignedCategories.map((cat) => (
                                <Badge
                                  key={cat.id}
                                  variant={cat.active ? "outline" : "warning"}
                                >
                                  {cat.name}
                                  {!cat.active ? " (Inactive)" : ""}
                                </Badge>
                              ))
                            )}
                          </div>

                          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--foreground-muted)]">
                            <span>
                              {staff.historicalTransactionCount} historical transaction(s)
                            </span>
                            {staff.updatedAt ? (
                              <span>Updated {formatDateTimeIST(staff.updatedAt)}</span>
                            ) : staff.createdAt ? (
                              <span>Created {formatDateTimeIST(staff.createdAt)}</span>
                            ) : null}
                          </div>

                          <div className="mt-3 grid grid-cols-1 gap-2 min-[380px]:grid-cols-2">
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              className="min-h-11 px-3"
                              onClick={() => setSelectedDetailStaff(staff)}
                            >
                              Details
                            </Button>
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              className="min-h-11 gap-1.5 px-3"
                              onClick={() => setEditStaff(staff)}
                            >
                              <Pencil className="size-3.5" aria-hidden="true" />
                              <span>Edit</span>
                            </Button>
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              className="min-h-11 gap-1.5 px-3"
                              onClick={() => setResetStaff(staff)}
                            >
                              <KeyRound className="size-3.5 shrink-0" aria-hidden="true" />
                              <span>Reset Password</span>
                            </Button>
                            <Button
                              type="button"
                              variant={staff.active ? "destructive" : "primary"}
                              size="sm"
                              className="min-h-11 px-3"
                              onClick={() => setToggleStaff(staff)}
                            >
                              {staff.active ? "Deactivate" : "Reactivate"}
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Desktop Table */}
                    <div className="hidden overflow-x-auto lg:block">
                      <table className="w-full border-separate border-spacing-y-2 text-left text-sm">
                        <thead>
                          <tr className="text-xs font-semibold uppercase tracking-[0.04em] text-[var(--foreground-muted)]">
                            <th className="px-3 py-2">Staff Member</th>
                            <th className="px-3 py-2">Department</th>
                            <th className="px-3 py-2">Assigned Categories</th>
                            <th className="px-3 py-2">Status &amp; Audit</th>
                            <th className="px-3 py-2 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredStaff.map((staff) => (
                            <tr
                              key={staff.id}
                              className="rounded-[18px] bg-[var(--surface)] shadow-[var(--shadow-raised-sm)]"
                            >
                              <td className="rounded-l-[18px] px-3 py-3 align-top">
                                <div className="flex items-center gap-3">
                                  <Avatar>
                                    <AvatarFallback>
                                      {staff.avatarInitials}
                                    </AvatarFallback>
                                  </Avatar>
                                  <div className="min-w-0">
                                    <p className="font-semibold text-[var(--foreground)]">
                                      {staff.name}
                                    </p>
                                    <p className="text-xs text-[var(--foreground-muted)]">
                                      @{staff.username}
                                    </p>
                                  </div>
                                </div>
                              </td>
                              <td className="px-3 py-3 align-top">
                                <span className="font-medium text-[var(--foreground)]">
                                  {staff.departmentName}
                                </span>
                                <p className="mt-0.5 text-xs text-[var(--foreground-muted)]">
                                  {staff.historicalTransactionCount} historical entries
                                </p>
                              </td>
                              <td className="px-3 py-3 align-top">
                                <div className="flex max-w-[300px] flex-wrap gap-1.5">
                                  {staff.assignedCategories.length === 0 ? (
                                    <Badge variant="warning">
                                      No usable categories
                                    </Badge>
                                  ) : (
                                    staff.assignedCategories.map((cat) => (
                                      <Badge
                                        key={cat.id}
                                        variant={cat.active ? "outline" : "warning"}
                                      >
                                        {cat.name}
                                        {!cat.active ? " (Inactive)" : ""}
                                      </Badge>
                                    ))
                                  )}
                                </div>
                              </td>
                              <td className="px-3 py-3 align-top">
                                <Badge variant={staff.active ? "success" : "destructive"}>
                                  {staff.active ? "Active" : "Inactive"}
                                </Badge>
                                <p className="mt-1 text-[11px] text-[var(--foreground-muted)]">
                                  {staff.updatedAt
                                    ? `Updated ${formatDateTimeIST(staff.updatedAt)}`
                                    : staff.createdAt
                                      ? `Created ${formatDateTimeIST(staff.createdAt)}`
                                      : "Initial seed account"}
                                </p>
                              </td>
                              <td className="rounded-r-[18px] px-3 py-3 text-right align-top">
                                <div className="inline-flex flex-wrap justify-end gap-2">
                                  <Button
                                    type="button"
                                    variant="secondary"
                                    size="sm"
                                    className="min-h-11"
                                    onClick={() => setSelectedDetailStaff(staff)}
                                  >
                                    Details
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="secondary"
                                    size="sm"
                                    className="min-h-11 gap-1.5"
                                    onClick={() => setEditStaff(staff)}
                                  >
                                    <Pencil className="size-3.5" aria-hidden="true" />
                                    <span>Edit</span>
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="secondary"
                                    size="sm"
                                    className="min-h-11 gap-1.5"
                                    onClick={() => setResetStaff(staff)}
                                  >
                                    <KeyRound className="size-3.5" aria-hidden="true" />
                                    <span>Reset Password</span>
                                  </Button>
                                  <Button
                                    type="button"
                                    variant={staff.active ? "destructive" : "primary"}
                                    size="sm"
                                    className="min-h-11"
                                    onClick={() => setToggleStaff(staff)}
                                  >
                                    {staff.active ? "Deactivate" : "Reactivate"}
                                  </Button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </CardContent>
            </Card>

            <CreateStaffDialog
              open={createOpen}
              onOpenChange={setCreateOpen}
              departments={workspace.departments}
              categories={workspace.categories}
              isSubmitting={isMutating}
              onSubmit={createStaffAccount}
            />

            <EditStaffDialog
              key={`edit-${editStaff?.id ?? "none"}-${workspace.catalogRevision}`}
              staff={editStaff}
              open={Boolean(editStaff)}
              onOpenChange={(open) => {
                if (!open) setEditStaff(null);
              }}
              departments={workspace.departments}
              categories={workspace.categories}
              catalogRevision={workspace.catalogRevision}
              isSubmitting={isMutating}
              onSubmit={updateStaffAccount}
            />

            <ResetStaffPasswordDialog
              key={`reset-${resetStaff?.id ?? "none"}-${Boolean(resetStaff)}`}
              staff={resetStaff}
              open={Boolean(resetStaff)}
              onOpenChange={(open) => {
                if (!open) setResetStaff(null);
              }}
              catalogRevision={workspace.catalogRevision}
              isSubmitting={isMutating}
              onSubmit={resetStaffPassword}
            />

            <StaffDetailDialog
              staff={selectedDetailStaff}
              open={Boolean(selectedDetailStaff)}
              onOpenChange={(open) => {
                if (!open) setSelectedDetailStaff(null);
              }}
              onEdit={setEditStaff}
              onResetPassword={setResetStaff}
              onToggleActivation={setToggleStaff}
            />

            <StaffActivationConfirmDialog
              staff={toggleStaff}
              open={Boolean(toggleStaff)}
              onOpenChange={(open) => {
                if (!open) setToggleStaff(null);
              }}
              catalogRevision={workspace.catalogRevision}
              onConfirm={setStaffActivation}
            />
          </>
        ) : null}
      </div>
  );
}
