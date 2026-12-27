import * as React from "react";
import { Layers3 } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export interface PhasePlaceholderProps {
  title: string;
  description: string;
  scheduledPhase: string;
  scopeNote?: string;
  badge?: React.ReactNode;
  details?: readonly { label: string; value: string }[];
}

export function PhasePlaceholder({
  title,
  description,
  scheduledPhase,
  scopeNote = "Frontend foundation placeholder. Financial transactions, ledger calculations, and backend integration are not implemented in Phase 02.",
  badge,
  details,
}: PhasePlaceholderProps) {
  return (
    <div className="space-y-6">
      <PageHeader
        title={title}
        description={description}
        badge={badge ?? <StatusBadge status="demo" label={scheduledPhase} />}
      />

      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-[12px] bg-[var(--surface)] text-[var(--primary)] shadow-[var(--shadow-raised-sm)]">
              <Layers3 className="size-5" aria-hidden="true" />
            </div>
            <CardTitle>Module Foundation Ready</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm leading-relaxed text-[var(--foreground-secondary)]">
            {scopeNote}
          </p>

          {details && details.length > 0 ? (
            <div className="grid gap-3 pt-1 sm:grid-cols-2 lg:grid-cols-3">
              {details.map((item) => (
                <div
                  key={item.label}
                  className="rounded-[12px] bg-[var(--surface)] px-4 py-3 shadow-[var(--shadow-recessed-sm)]"
                >
                  <p className="text-xs font-medium text-[var(--muted-foreground)]">
                    {item.label}
                  </p>
                  <p className="mt-1 text-sm font-semibold text-[var(--foreground)]">
                    {item.value}
                  </p>
                </div>
              ))}
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
