"use client";

import Link from "next/link";
import { ShieldOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export interface AccessDeniedProps {
  title?: string;
  description?: string;
  returnHref: string;
  returnLabel: string;
}

export function AccessDenied({
  title = "Access restricted",
  description = "Your account does not have permission to open this area.",
  returnHref,
  returnLabel,
}: AccessDeniedProps) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-[var(--background)] px-4 py-12">
      <Card className="w-full max-w-md text-center">
        <CardContent className="flex flex-col items-center p-6 sm:p-8">
          <div className="mb-4 flex size-14 items-center justify-center rounded-full bg-[#B64336]/12 text-[var(--destructive)] shadow-[var(--shadow-raised-sm)]">
            <ShieldOff className="size-6" aria-hidden="true" />
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--foreground)]">
            {title}
          </h1>
          <p className="mt-2 text-sm text-[var(--foreground-secondary)]">
            {description}
          </p>
          <Button asChild className="mt-6 w-full">
            <Link href={returnHref}>{returnLabel}</Link>
          </Button>
        </CardContent>
      </Card>
    </main>
  );
}
