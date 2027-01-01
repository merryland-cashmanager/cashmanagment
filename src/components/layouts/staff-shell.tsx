"use client";

import * as React from "react";
import { CalendarCheck2, Clock3, Home, User } from "lucide-react";
import { AuthGuard } from "@/components/shared/auth-guard";
import { AppShell } from "@/components/layouts/app-shell";

const MAIN = [
  { label: "Home", href: "/staff", icon: Home },
  { label: "Today", href: "/staff/today", icon: Clock3 },
  { label: "Closing", href: "/staff/closing", icon: CalendarCheck2 },
  { label: "Profile", href: "/staff/profile", icon: User },
];

export function StaffShell({ children }: { children: React.ReactNode }) {
  return (
    <AuthGuard requiredRole="staff">
      <AppShell main={MAIN}>{children}</AppShell>
    </AuthGuard>
  );
}
