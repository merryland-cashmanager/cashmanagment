"use client";

import * as React from "react";
import { Pencil, Plus, Power, Tag } from "lucide-react";
import {
  EmptyState,
  ErrorState,
  PageHeader,
  SkeletonRows,
} from "@/components/shared";
import {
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
import type { CategoryDirectoryEntry, CategoryUsageFilter } from "@shared/types/catalog";
import { useCategoryManagement } from "../hooks/use-category-management";
import {
  CategoryActivationDialog,
  CreateCategoryDialog,
  EditCategoryDialog,
} from "./category-dialogs";

export function CategoryManagementView() {
  const {
    workspace,
    isLoading,
    error,
    isMutating,
    reload,
    createCategory,
    updateCategory,
    setCategoryActivation,
  } = useCategoryManagement();

  const [searchQuery, setSearchQuery] = React.useState("");
  const [departmentFilter, setDepartmentFilter] = React.useState("all");
  const [usageFilter, setUsageFilter] = React.useState<CategoryUsageFilter>("all");
  const [statusFilter, setStatusFilter] = React.useState<"all" | "active" | "inactive">("all");

  const [createOpen, setCreateOpen] = React.useState(false);
  const [editCategory, setEditCategory] = React.useState<CategoryDirectoryEntry | null>(null);
  const [toggleCategory, setToggleCategory] = React.useState<CategoryDirectoryEntry | null>(null);

  const filteredCategories = React.useMemo(() => {
    if (!workspace) return [];
    const query = searchQuery.trim().toLowerCase();
    return workspace.categories.filter((cat) => {
      if (departmentFilter !== "all" && cat.departmentId !== departmentFilter) {
        return false;
      }
      if (usageFilter !== "all" && cat.usage !== usageFilter) {
        return false;
      }
      if (statusFilter === "active" && !cat.active) return false;
      if (statusFilter === "inactive" && cat.active) return false;
      if (query) {
        const hay = `${cat.name} ${cat.departmentName}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });
  }, [workspace, searchQuery, departmentFilter, usageFilter, statusFilter]);

  return (
      <div className="space-y-6">
        <PageHeader
          title="Category Management"
          description={`What money comes in for and goes out on, by department.${
            workspace
              ? ` ${workspace.totalCategoryCount} categories: ${workspace.activeCategoryCount} active, ${workspace.inactiveCategoryCount} inactive.`
              : ""
          }`}
          actions={
            <Button
              type="button"
              variant="primary"
              className="min-h-11 gap-2"
              onClick={() => setCreateOpen(true)}
              disabled={!workspace || isMutating}
            >
              <Plus className="size-4" aria-hidden="true" />
              <span>Add Category</span>
            </Button>
          }
        />

        {isLoading ? (
          <Card role="status" aria-label="Loading categories"><CardContent className="p-2 sm:p-3"><SkeletonRows rows={6} /></CardContent></Card>
        ) : error ? (
          <ErrorState
            title="Unable to load Category directory"
            description={error}
            onRetry={reload}
          />
        ) : workspace ? (
          <>
            <Card>
              <CardContent className="space-y-4 p-4 sm:p-5">
                <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
                  <div className="md:col-span-4">
                    <SearchInput
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      onClear={() => setSearchQuery("")}
                      placeholder="Search categories"
                      aria-label="Search categories"
                    />
                  </div>

                  <div className="md:col-span-3">
                    <Select
                      value={departmentFilter}
                      onValueChange={setDepartmentFilter}
                    >
                      <SelectTrigger
                        className="min-h-11"
                        aria-label="Filter categories by department"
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
                      value={usageFilter}
                      onValueChange={(val) =>
                        setUsageFilter(val as CategoryUsageFilter)
                      }
                    >
                      <SelectTrigger
                        className="min-h-11"
                        aria-label="Filter categories by transaction usage"
                      >
                        <SelectValue placeholder="All Usages" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Usages</SelectItem>
                        <SelectItem value="cash_in">Cash In only</SelectItem>
                        <SelectItem value="expense">Expense only</SelectItem>
                        <SelectItem value="both">Cash In &amp; Expense</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="md:col-span-2">
                    <Select
                      value={statusFilter}
                      onValueChange={(val) =>
                        setStatusFilter(val as "all" | "active" | "inactive")
                      }
                    >
                      <SelectTrigger
                        className="min-h-11"
                        aria-label="Filter categories by active status"
                      >
                        <SelectValue placeholder="All Statuses" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All</SelectItem>
                        <SelectItem value="active">Active</SelectItem>
                        <SelectItem value="inactive">Inactive</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {filteredCategories.length === 0 ? (
                  <EmptyState
                    icon={<Tag className="size-6" aria-hidden="true" />}
                    title="No matching categories"
                    description="Adjust search or filters, or create a new category for an active department."
                    action={
                      <Button
                        type="button"
                        variant="secondary"
                        className="min-h-11"
                        onClick={() => {
                          setSearchQuery("");
                          setDepartmentFilter("all");
                          setUsageFilter("all");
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
                      {filteredCategories.map((cat) => (
                        <div
                          key={cat.id}
                          className="rounded-[20px] border border-white/60 bg-[var(--surface)] p-4 shadow-[var(--shadow-raised-sm)]"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <p className="text-sm font-semibold text-[var(--foreground)]">
                                  {cat.name}
                                </p>
                                {cat.isProvisional ? (
                                  <Badge variant="warning">Provisional</Badge>
                                ) : null}
                              </div>
                              <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">
                                {cat.departmentName}
                              </p>
                            </div>
                            <Badge variant={cat.active ? "success" : "destructive"}>
                              {cat.active ? "Active" : "Inactive"}
                            </Badge>
                          </div>

                          <div className="mt-3 flex flex-wrap gap-1.5">
                            <Badge
                              variant={
                                cat.allowedTransactionTypes.includes("cash_in")
                                  ? "success"
                                  : "outline"
                              }
                            >
                              {cat.allowedTransactionTypes.includes("cash_in")
                                ? "Cash In Enabled"
                                : "No Cash In"}
                            </Badge>
                            <Badge
                              variant={
                                cat.allowedTransactionTypes.includes("expense")
                                  ? "primary"
                                  : "outline"
                              }
                            >
                              {cat.allowedTransactionTypes.includes("expense")
                                ? "Expense Enabled"
                                : "No Expense"}
                            </Badge>
                          </div>

                          <p className="mt-2.5 text-xs text-[var(--muted-foreground)]">
                            Assigned Staff: <strong>{cat.assignedStaffCount}</strong> · Entries:{" "}
                            <strong>{cat.historicalTransactionCount}</strong>
                          </p>

                          <div className="mt-3 grid grid-cols-2 gap-2">
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              className="min-h-11 gap-1.5"
                              onClick={() => setEditCategory(cat)}
                            >
                              <Pencil className="size-3.5" aria-hidden="true" />
                              <span>Edit</span>
                            </Button>
                            <Button
                              type="button"
                              variant={cat.active ? "destructive" : "primary"}
                              size="sm"
                              className="min-h-11 gap-1.5"
                              onClick={() => setToggleCategory(cat)}
                            >
                              <Power className="size-3.5" aria-hidden="true" />
                              <span>{cat.active ? "Deactivate" : "Reactivate"}</span>
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Desktop Table */}
                    <div className="hidden lg:block">
                      <table className="w-full table-fixed border-separate border-spacing-y-2 text-left text-sm">
                        <thead>
                          <tr className="text-xs font-semibold text-[var(--muted-foreground)]">
                            <th className="w-[24%] px-2.5 py-2">Category</th>
                            <th className="w-[16%] px-2.5 py-2">Department</th>
                            <th className="w-[18%] px-2.5 py-2">Usage</th>
                            <th className="w-[14%] px-2.5 py-2">Used by</th>
                            <th className="w-[10%] px-2.5 py-2">Status</th>
                            <th className="w-[18%] px-2.5 py-2 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredCategories.map((cat) => (
                            <tr
                              key={cat.id}
                              className="rounded-[18px] bg-[var(--surface)] shadow-[var(--shadow-raised-sm)]"
                            >
                              <td className="rounded-l-[18px] px-2.5 py-3 align-middle">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="break-words font-semibold text-[var(--foreground)]">
                                    {cat.name}
                                  </span>
                                  {cat.isProvisional ? (
                                    <Badge variant="warning">Provisional</Badge>
                                  ) : null}
                                </div>
                              </td>
                              <td className="px-2.5 py-3 align-middle text-xs font-medium text-[var(--foreground)]">
                                {cat.departmentName}
                              </td>
                              <td className="px-2.5 py-3 align-middle">
                                <div className="flex flex-wrap gap-1.5">
                                  <Badge
                                    variant={
                                      cat.allowedTransactionTypes.includes("cash_in")
                                        ? "success"
                                        : "outline"
                                    }
                                  >
                                    {cat.allowedTransactionTypes.includes("cash_in")
                                      ? "Cash In"
                                      : "No Cash In"}
                                  </Badge>
                                  <Badge
                                    variant={
                                      cat.allowedTransactionTypes.includes("expense")
                                        ? "primary"
                                        : "outline"
                                    }
                                  >
                                    {cat.allowedTransactionTypes.includes("expense")
                                      ? "Expense"
                                      : "No Expense"}
                                  </Badge>
                                </div>
                              </td>
                              <td className="px-2.5 py-3 align-middle text-xs text-[var(--muted-foreground)]">
                                <p>
                                  <strong className="text-[var(--foreground)]">
                                    {cat.assignedStaffCount}
                                  </strong>{" "}
                                  Staff
                                </p>
                                <p>
                                  {cat.historicalTransactionCount}{" "}
                                  {cat.historicalTransactionCount === 1 ? "entry" : "entries"}
                                </p>
                              </td>
                              <td className="px-2.5 py-3 align-middle">
                                <Badge variant={cat.active ? "success" : "destructive"}>
                                  {cat.active ? "Active" : "Inactive"}
                                </Badge>
                              </td>
                              <td className="rounded-r-[18px] px-2.5 py-3 text-right align-middle">
                                <div className="flex flex-wrap justify-end gap-1.5">
                                  <Button
                                    type="button"
                                    variant="secondary"
                                    size="sm"
                                    className="min-h-11 gap-1 px-2.5"
                                    onClick={() => setEditCategory(cat)}
                                  >
                                    <Pencil className="size-3.5 shrink-0" aria-hidden="true" />
                                    <span>Edit</span>
                                  </Button>
                                  <Button
                                    type="button"
                                    variant={cat.active ? "destructive" : "primary"}
                                    size="sm"
                                    className="min-h-11 gap-1 px-2.5"
                                    onClick={() => setToggleCategory(cat)}
                                  >
                                    <Power className="size-3.5 shrink-0" aria-hidden="true" />
                                    <span>
                                      {cat.active ? "Deactivate" : "Reactivate"}
                                    </span>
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

            <CreateCategoryDialog
              open={createOpen}
              onOpenChange={setCreateOpen}
              departments={workspace.departments}
              isSubmitting={isMutating}
              onSubmit={createCategory}
            />

            <EditCategoryDialog
              key={`edit-cat-${editCategory?.id ?? "none"}-${workspace.catalogRevision}`}
              category={editCategory}
              open={Boolean(editCategory)}
              onOpenChange={(open) => {
                if (!open) setEditCategory(null);
              }}
              catalogRevision={workspace.catalogRevision}
              isSubmitting={isMutating}
              onSubmit={updateCategory}
            />

            <CategoryActivationDialog
              key={`toggle-cat-${toggleCategory?.id ?? "none"}-${workspace.catalogRevision}`}
              category={toggleCategory}
              open={Boolean(toggleCategory)}
              onOpenChange={(open) => {
                if (!open) setToggleCategory(null);
              }}
              catalogRevision={workspace.catalogRevision}
              isSubmitting={isMutating}
              onConfirm={setCategoryActivation}
            />
          </>
        ) : null}
      </div>
  );
}
