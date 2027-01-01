"use client";

import * as React from "react";
import { ChevronRight, Pencil, Plus } from "lucide-react";
import { EmptyState, ErrorState, PageHeader, PageSkeleton, Pick } from "@/components/shared";
import { Badge, Button, Card, CardContent, SearchInput } from "@/components/ui";
import { useLiveData } from "@/hooks/use-live-data";
import { categoryManagementService } from "@/services";
import type { CategoryDirectoryEntry, CategoryUsageOption } from "@shared/types/catalog";
import { CategoryDialog, SwitchCategoryDialog, USAGE_LABEL } from "./category-dialogs";

type Opened = { kind: "add" } | { kind: "edit" | "switch"; category: CategoryDirectoryEntry };

const USAGES = (Object.keys(USAGE_LABEL) as CategoryUsageOption[]).map((usage) => ({ id: usage, name: usage === "both" ? USAGE_LABEL.both : `${USAGE_LABEL[usage]} only` }));
const STATUSES = [
  { id: "on", name: "Only on" },
  { id: "off", name: "Only off" },
];

/** Every category in columns, with the actions on each row. For a computer. */
function CategoryTable({ categories, onOpen }: { categories: readonly CategoryDirectoryEntry[]; onOpen: (opened: Opened) => void }) {
  return (
    <table className="w-full border-collapse text-left text-sm">
      <thead>
        <tr className="border-b border-[var(--border)] text-xs text-[var(--muted-foreground)]">
          <th scope="col" className="py-2.5 pr-3 font-semibold">Category</th>
          <th scope="col" className="px-3 py-2.5 font-semibold">Department</th>
          <th scope="col" className="px-3 py-2.5 font-semibold">Used for</th>
          <th scope="col" className="px-3 py-2.5 font-semibold">Used by</th>
          <th scope="col" className="px-3 py-2.5 font-semibold">Status</th>
          <th scope="col" className="py-2.5 pl-3">
            <span className="sr-only">Actions</span>
          </th>
        </tr>
      </thead>
      <tbody className="divide-y divide-[var(--hairline)]">
        {categories.map((category) => (
          <tr key={category.id} className="align-middle">
            <td className="py-3 pr-3 font-semibold break-words text-[var(--foreground)]">{category.name}</td>
            <td className="px-3 py-3 text-[var(--foreground)]">{category.departmentName}</td>
            <td className="px-3 py-3 text-[var(--foreground)]">{USAGE_LABEL[category.usage]}</td>
            <td className="px-3 py-3 whitespace-nowrap">
              <p className="text-[var(--foreground)]">{category.assignedStaffCount} staff</p>
              <p className="text-xs text-[var(--muted-foreground)]">
                {category.historicalTransactionCount} {category.historicalTransactionCount === 1 ? "entry" : "entries"}
              </p>
            </td>
            <td className="px-3 py-3">
              <Badge variant={category.active ? "success" : "destructive"}>{category.active ? "On" : "Off"}</Badge>
            </td>
            <td className="py-3 pl-3">
              <div className="flex justify-end gap-2">
                <Button variant="secondary" size="sm" onClick={() => onOpen({ kind: "edit", category })}>
                  <Pencil aria-hidden="true" />
                  <span>Edit</span>
                </Button>
                <Button variant={category.active ? "destructive" : "primary"} size="sm" onClick={() => onOpen({ kind: "switch", category })}>
                  {category.active ? "Turn off" : "Turn on"}
                </Button>
              </div>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function CategoriesView() {
  const { data, error, reload } = useLiveData("categories", () => categoryManagementService.getWorkspaceData());
  const [query, setQuery] = React.useState("");
  const [departmentId, setDepartmentId] = React.useState("all");
  const [usage, setUsage] = React.useState("all");
  const [status, setStatus] = React.useState("all");
  const [opened, setOpened] = React.useState<Opened | null>(null);

  if (!data) {
    if (!error) return <PageSkeleton kind="list" label="Loading categories" />;
    return <ErrorState title="Unable to open Categories" description={error} onRetry={() => void reload()} />;
  }
  const wanted = query.trim().toLowerCase();
  const matches = (item: CategoryDirectoryEntry) =>
    (departmentId === "all" || item.departmentId === departmentId) &&
    (usage === "all" || item.usage === usage) &&
    (status === "all" || item.active === (status === "on")) &&
    item.name.toLowerCase().includes(wanted);
  const groups = data.departments
    .map((department) => ({
      ...department,
      categories: data.categories
        .filter((item) => item.departmentId === department.id && matches(item))
        .toSorted((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name)),
    }))
    .filter((department) => department.categories.length > 0);
  return (
    <div className="space-y-6">
      <PageHeader
        title="Categories"
        description="What cash comes in for and goes out on."
        actions={
          <Button onClick={() => setOpened({ kind: "add" })}>
            <Plus aria-hidden="true" />
            <span>Add category</span>
          </Button>
        }
      />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr]">
        <SearchInput aria-label="Search categories" placeholder="Search categories" value={query} onChange={(event) => setQuery(event.target.value)} onClear={() => setQuery("")} />
        <Pick label="Department" all="All departments" value={departmentId} options={data.departments} onChange={setDepartmentId} />
        <Pick label="Used for" all="Any use" value={usage} options={USAGES} onChange={setUsage} />
        <Pick label="Status" all="On and off" value={status} options={STATUSES} onChange={setStatus} />
      </div>
      {groups.length === 0 ? (
        data.categories.length > 0 ? <EmptyState title="Nothing matches" description="Try another word or fewer filters." /> : <EmptyState title="No categories yet" description="Add the first one to start recording cash." />
      ) : null}
      {groups.length > 0 ? (
        <Card className="max-lg:hidden">
          <CardContent className="overflow-x-auto p-5">
            <CategoryTable categories={groups.flatMap((department) => department.categories)} onOpen={setOpened} />
          </CardContent>
        </Card>
      ) : null}
      {groups.map((department) => (
        <section key={department.id} aria-label={department.name} className="space-y-2 lg:hidden">
          <h2 className="px-1 text-sm font-semibold text-[var(--foreground)]">{department.name}</h2>
          <Card>
            <CardContent className="divide-y divide-[var(--hairline)] p-2 sm:p-3">
              {department.categories.map((category) => (
                <button
                  key={category.id}
                  type="button"
                  onClick={() => setOpened({ kind: "edit", category })}
                  className="flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-[12px] px-3 py-2.5 text-left transition-colors duration-150 hover:bg-white/45 active:bg-white/60 focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:outline-none"
                >
                  <span className="min-w-0 flex-1 space-y-0.5">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="min-w-0 text-sm font-semibold break-words text-[var(--foreground)]">{category.name}</span>
                      {category.active ? null : <Badge variant="outline">Off</Badge>}
                    </span>
                    <span className="block text-sm text-[var(--foreground-secondary)]">
                      {USAGE_LABEL[category.usage]} · {category.assignedStaffCount} staff
                    </span>
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-[var(--muted-foreground)]" aria-hidden="true" />
                </button>
              ))}
            </CardContent>
          </Card>
        </section>
      ))}
      {opened?.kind === "add" ? <CategoryDialog workspace={data} onClose={() => setOpened(null)} /> : null}
      {opened?.kind === "edit" ? <CategoryDialog workspace={data} category={opened.category} onClose={() => setOpened(null)} onSwitch={() => setOpened({ kind: "switch", category: opened.category })} /> : null}
      {opened?.kind === "switch" ? <SwitchCategoryDialog category={opened.category} catalogRevision={data.catalogRevision} onClose={() => setOpened(null)} /> : null}
    </div>
  );
}
