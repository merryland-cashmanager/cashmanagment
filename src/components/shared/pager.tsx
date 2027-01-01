import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface PagerProps {
  page: number;
  totalPages: number;
  totalCount: number;
  /** What is counted, for example "events". */
  noun: string;
  onPageChange: (page: number) => void;
  className?: string;
}

export function Pager({ page, totalPages, totalCount, noun, onPageChange, className }: PagerProps) {
  /** The buttons sit under a long list, so a new page starts from its top. */
  function goTo(next: number) {
    onPageChange(next);
    window.scrollTo({ top: 0 });
  }

  return (
    <div className={cn("flex flex-wrap items-center justify-between gap-3 text-xs", className)}>
      <span className="text-[var(--foreground-secondary)]">
        Page {page} of {totalPages} ({totalCount} {noun})
      </span>
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={page <= 1}
          onClick={() => goTo(page - 1)}
          className="min-h-11 gap-1"
        >
          <ChevronLeft className="size-4" aria-hidden="true" />
          <span>Previous</span>
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={page >= totalPages}
          onClick={() => goTo(page + 1)}
          className="min-h-11 gap-1"
        >
          <span>Next</span>
          <ChevronRight className="size-4" aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}
