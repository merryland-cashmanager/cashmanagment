import * as React from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export type PageSkeletonKind = "dashboard" | "form" | "list" | "reports" | "profile";

/** Placeholder rows matching the icon, two-line label and amount of a list entry. */
export function SkeletonRows({ rows = 5 }: { rows?: number }) {
  return (
    <div className="divide-y divide-[var(--hairline)]">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex min-h-16 items-center gap-3 px-3 py-3">
          <Skeleton className="size-9 shrink-0" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className={cn("h-4", index % 2 ? "w-28" : "w-36")} />
            <Skeleton className="h-3 w-3/5 max-w-64" />
          </div>
          <Skeleton className="h-4 w-20 shrink-0" />
        </div>
      ))}
    </div>
  );
}

function Field({ tall = false }: { tall?: boolean }) {
  return (
    <div className="space-y-2">
      <Skeleton className="h-4 w-28" />
      <Skeleton className={cn("w-full", tall ? "h-14" : "h-11")} />
    </div>
  );
}

function DashboardBody() {
  return (
    <>
      <Card>
        <CardContent className="flex flex-col gap-4 p-4 sm:p-5 xl:flex-row xl:items-center xl:gap-6">
          <Skeleton className="h-27 w-full xl:order-last xl:w-64" />
          <div className="flex flex-1 flex-col gap-3 xl:flex-row">
            {[0, 1, 2, 3].map((item) => (
              <div
                key={item}
                className="flex flex-1 items-center justify-between gap-4 xl:block xl:space-y-2"
              >
                <Skeleton className="h-4 w-20" />
                <Skeleton className="h-5 w-24" />
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
      <div className="grid grid-cols-2 gap-3 lg:hidden">
        <Skeleton className="h-11" />
        <Skeleton className="h-11" />
      </div>
      <div className="grid gap-4 xl:grid-cols-[3fr_2fr]">
        <Card>
          <CardContent className="space-y-5 p-5">
            <div className="flex justify-between gap-4">
              <Skeleton className="h-5 w-24" />
              <Skeleton className="h-10 w-48" />
            </div>
            <Skeleton className="h-64 w-full" />
          </CardContent>
        </Card>
        <Card className="hidden xl:block">
          <CardContent className="p-2 sm:p-3">
            <SkeletonRows rows={4} />
          </CardContent>
        </Card>
      </div>
      <Card>
        <CardContent className="p-2 sm:p-3">
          <SkeletonRows rows={5} />
        </CardContent>
      </Card>
    </>
  );
}

function FormBody() {
  return (
    <Card className="mx-auto w-full max-w-2xl">
      <CardContent className="space-y-6 p-5 sm:p-6">
        <Field tall />
        <div className="grid grid-cols-2 gap-3">
          <Skeleton className="h-14" />
          <Skeleton className="h-14" />
        </div>
        <Field />
        <Field />
        <Skeleton className="h-12 w-full sm:ml-auto sm:w-48" />
      </CardContent>
    </Card>
  );
}

function ListBody() {
  return (
    <>
      <Card>
        <CardContent className="space-y-4 p-4 sm:p-5">
          <Skeleton className="h-11 w-full" />
          <div className="hidden gap-3 sm:grid sm:grid-cols-3">
            <Skeleton className="h-11" />
            <Skeleton className="h-11" />
            <Skeleton className="h-11" />
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="p-2 sm:p-3">
          <SkeletonRows rows={6} />
        </CardContent>
      </Card>
    </>
  );
}

function ReportsBody() {
  return (
    <Card>
      <CardContent className="space-y-6 p-4 sm:p-6">
        <Skeleton className="h-4 w-28" />
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
          {Array.from({ length: 10 }, (_, index) => (
            <Skeleton key={index} className="h-12" />
          ))}
        </div>
        <Skeleton className="h-4 w-20" />
        <Skeleton className="h-12 w-full max-w-lg" />
        <Skeleton className="h-11 w-44" />
      </CardContent>
    </Card>
  );
}

function ProfileBody() {
  return (
    <Card>
      <CardContent className="space-y-5 p-5 sm:p-6">
        <div className="flex items-center gap-3.5">
          <Skeleton className="size-12 rounded-full" />
          <div className="space-y-2">
            <Skeleton className="h-5 w-36" />
            <Skeleton className="h-4 w-48" />
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <Skeleton className="h-14" />
          <Skeleton className="h-14" />
          <Skeleton className="h-14" />
        </div>
      </CardContent>
    </Card>
  );
}

const BODY: Record<PageSkeletonKind, () => React.ReactNode> = {
  dashboard: DashboardBody,
  form: FormBody,
  list: ListBody,
  reports: ReportsBody,
  profile: ProfileBody,
};

export interface PageSkeletonProps {
  kind: PageSkeletonKind;
  /** Announced to screen readers while the page loads. */
  label: string;
}

/** Holds the shape of a page while its data loads, so nothing jumps when it arrives. */
export function PageSkeleton({ kind, label }: PageSkeletonProps) {
  const Body = BODY[kind];
  return (
    <div role="status" aria-live="polite" aria-label={label} className="space-y-6">
      <div className={cn("space-y-2.5", kind === "form" && "mx-auto w-full max-w-2xl")}>
        <Skeleton className="h-7 w-56 max-w-full" />
        <Skeleton className="h-4 w-72 max-w-full" />
      </div>
      <Body />
    </div>
  );
}

function kindForPath(pathname: string): PageSkeletonKind {
  const page = pathname.split("/")[2] ?? "";
  if (!page) return "dashboard";
  if (["cash-in", "expense", "handover", "closing"].includes(page)) return "form";
  if (page === "reports" || page === "profile") return page;
  return "list";
}

/** Whole-screen placeholder shown while the session is checked. */
export function ShellSkeleton({
  role,
  pathname,
}: {
  role: "admin" | "staff";
  pathname: string;
}) {
  const admin = role === "admin";
  return (
    <div className="flex min-h-dvh w-full bg-[var(--background)]">
      {admin ? (
        <div className="hidden w-64 shrink-0 flex-col gap-3 border-r border-[var(--hairline)] px-5 py-6 lg:flex">
          <Skeleton className="mb-6 h-10 w-36" />
          {Array.from({ length: 10 }, (_, index) => (
            <Skeleton key={index} className="h-9 w-full" />
          ))}
        </div>
      ) : null}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="px-4 py-3 sm:px-6 lg:px-8">
          <div
            className={cn(
              "mx-auto flex min-h-16 w-full items-center justify-between rounded-[16px] border border-white/55 bg-[var(--card)] px-3.5 shadow-[var(--shadow-raised-sm)]",
              admin ? "max-w-[68rem]" : "max-w-[60rem]"
            )}
          >
            <Skeleton className="h-9 w-32" />
            <Skeleton className="size-9 rounded-full" />
          </div>
        </div>
        <main
          className={cn(
            "mx-auto w-full flex-1 px-4 pt-2 pb-24 sm:px-6 lg:px-8",
            admin ? "max-w-6xl" : "max-w-5xl"
          )}
        >
          <PageSkeleton
            kind={kindForPath(pathname)}
            label="Opening your workspace..."
          />
        </main>
      </div>
    </div>
  );
}
