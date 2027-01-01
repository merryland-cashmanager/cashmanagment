import * as React from "react";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export interface MessagePageProps {
  icon: React.ReactNode;
  tone?: "neutral" | "destructive";
  title: string;
  description: string;
  /** Buttons or links, stacked full width. */
  children: React.ReactNode;
}

/** A whole page that says one thing and offers a way on: no access, not found, or a crash. */
export function MessagePage({ icon, tone = "neutral", title, description, children }: MessagePageProps) {
  return (
    <main className="flex min-h-dvh w-full items-center justify-center bg-[var(--background)] px-4 py-12">
      <Card className="w-full max-w-md text-center">
        <CardContent className="flex flex-col items-center p-6 sm:p-8">
          <div
            className={cn(
              "mb-4 flex size-14 items-center justify-center rounded-full shadow-[var(--shadow-raised-sm)]",
              tone === "destructive"
                ? "bg-[#B64336]/12 text-[var(--destructive)]"
                : "bg-[#287653]/10 text-[var(--primary)]"
            )}
          >
            {icon}
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--foreground)]">
            {title}
          </h1>
          <p className="mt-2 text-sm text-[var(--foreground-secondary)]">
            {description}
          </p>
          <div className="mt-6 flex w-full flex-col gap-3">{children}</div>
        </CardContent>
      </Card>
    </main>
  );
}
