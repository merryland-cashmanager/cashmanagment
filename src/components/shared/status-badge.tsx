import * as React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Lock,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export type SemanticStatus =
  | "neutral"
  | "active"
  | "open"
  | "submitted"
  | "recount"
  | "locked"
  | "warning"
  | "error"
  | "demo";

const STATUS_CONFIG: Record<
  SemanticStatus,
  {
    variant: "neutral" | "primary" | "success" | "warning" | "destructive";
    icon: React.ComponentType<{ className?: string }>;
    defaultLabel: string;
  }
> = {
  neutral: {
    variant: "neutral",
    icon: Clock,
    defaultLabel: "Pending",
  },
  active: {
    variant: "success",
    icon: CheckCircle2,
    defaultLabel: "Active",
  },
  open: {
    variant: "primary",
    icon: Clock,
    defaultLabel: "Open",
  },
  submitted: {
    variant: "warning",
    icon: AlertTriangle,
    defaultLabel: "Submitted",
  },
  recount: {
    variant: "warning",
    icon: AlertTriangle,
    defaultLabel: "Recount Required",
  },
  locked: {
    variant: "success",
    icon: Lock,
    defaultLabel: "Locked",
  },
  warning: {
    variant: "warning",
    icon: AlertTriangle,
    defaultLabel: "Attention",
  },
  error: {
    variant: "destructive",
    icon: XCircle,
    defaultLabel: "Error",
  },
  demo: {
    variant: "primary",
    icon: ShieldAlert,
    defaultLabel: "Demo Mode",
  },
};

export interface StatusBadgeProps {
  status: SemanticStatus;
  label?: string;
  className?: string;
}

export function StatusBadge({ status, label, className }: StatusBadgeProps) {
  const config = STATUS_CONFIG[status];
  const Icon = config.icon;

  return (
    <Badge variant={config.variant} className={cn(className)}>
      <Icon className="size-3.5 shrink-0" aria-hidden="true" />
      <span>{label ?? config.defaultLabel}</span>
    </Badge>
  );
}
