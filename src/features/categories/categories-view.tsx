"use client";

import * as React from "react";
import { ChevronRight, Plus } from "lucide-react";
import { EmptyState, ErrorState, PageHeader, PageSkeleton } from "@/components/shared";
import { Badge, Button, Card, CardContent, SearchInput } from "@/components/ui";
import { useLiveData } from "@/hooks/use-live-data";
import { categoryManagementService } from "@/services";
import type { CategoryDirectoryEntry } from "@shared/types/catalog";
import { CategoryDialog, SwitchCategoryDialog, USAGE_LABEL } from "./category-dialogs";

type Opened = { kind: "add" } | { kind: "edit" | "switch"; category: CategoryDirectoryEntry };

export function CategoriesView() {
  const { data, error, reload } = useLiveData("categories", () => categoryManagementService.getWorkspaceData());
  const [query, setQuery] = React.useState("");
  const [opened, setOpened] = React.useState<Opened | null>(null);

  if (!data) {
    if (!error) return <PageSkeleton kind="list" label="Loading categories" />;
    return <ErrorState title="Unable to open Categories" description={error} onRetry={() => void reload()} />;
  }
  const wanted = query.trim().toLowerCase();
  const groups = data.departments
    .map((department) => ({
      ...department,
      categories: data.categories
        .filter((item) => item.departmentId === department.id && item.name.toLowerCase().includes(wanted))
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
      {data.categories.length > 12 ? <SearchInput aria-label="Search categories" placeholder="Search categories" value={query} onChange={(event) => setQuery(event.target.value)} onClear={() => setQuery("")} /> : null}
      {groups.length === 0 ? <EmptyState title={wanted ? "Nothing matches" : "No categories yet"} description={wanted ? "Try another word." : "Add the first one to start recording cash."} /> : null}
      {groups.map((department) => (
        <section key={department.id} aria-label={department.name} className="space-y-2">
          <h2 className="px-1 text-sm font-semibold text-[var(--foreground)]">{department.name}</h2>
          <Card>
            <CardContent className="divide-y divide-[var(--hairline)] p-2 sm:p-3">
              {department.categories.map((category) => (
                <button
                  key={category.id}
                  type="button"
                  onClick={() => setOpened({ kind: "edit", category })}
                  className="flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-[12px] px-3 py-2.5 text-left transition-colors duration-150 hover:bg-[var(--surface-subtle)] active:bg-[var(--surface-recessed)] focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:outline-none"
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
