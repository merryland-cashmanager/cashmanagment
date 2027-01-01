"use client";

import * as React from "react";
import {
  Pie,
  PieChart,
  ResponsiveContainer,
  Sector,
  type PieSectorShapeProps,
} from "recharts";
import { formatINR } from "@shared/utils/money";

export interface CategoryShare {
  id: string;
  name: string;
  paise: number;
  color: string;
}

export function formatShare(paise: number, totalPaise: number): string {
  const percent = (paise / totalPaise) * 100;
  return percent > 0 && percent < 1 ? "<1%" : `${Math.round(percent)}%`;
}

/**
 * Ring of today's categories. The middle shows the total, or the slice being pointed at.
 * Hidden from screen readers because the list beside it carries every figure.
 */
export function CategoryShareChart({
  shares,
  label,
}: {
  shares: readonly CategoryShare[];
  label: string;
}) {
  const [activeId, setActiveId] = React.useState<string | null>(null);
  const totalPaise = shares.reduce((sum, share) => sum + share.paise, 0);
  const active = shares.find((share) => share.id === activeId);

  return (
    <div
      aria-hidden="true"
      className="relative mx-auto size-60 rounded-full shadow-[var(--shadow-raised)]"
      onMouseLeave={() => setActiveId(null)}
    >
      <div className="pointer-events-none absolute inset-13 grid place-content-center gap-0.5 rounded-full px-4 text-center shadow-[var(--shadow-recessed-sm)]">
        <span className="line-clamp-2 text-xs text-[var(--foreground-secondary)]">
          {active?.name ?? label}
        </span>
        <span className="tabular-nums-inr text-base font-semibold text-[var(--foreground)]">
          {formatINR(active?.paise ?? totalPaise, { fractionDigits: 0 })}
        </span>
        {active ? (
          <span className="text-xs text-[var(--foreground-secondary)]">
            {formatShare(active.paise, totalPaise)}
          </span>
        ) : null}
      </div>
      <ResponsiveContainer
        width="100%"
        height="100%"
        initialDimension={{ width: 240, height: 240 }}
      >
        <PieChart accessibilityLayer={false}>
          <Pie
            data={[...shares]}
            dataKey="paise"
            nameKey="name"
            innerRadius={76}
            outerRadius={104}
            paddingAngle={shares.length > 1 ? 2.5 : 0}
            cornerRadius={6}
            startAngle={90}
            endAngle={-270}
            stroke="none"
            rootTabIndex={-1}
            onMouseEnter={(_, index) => setActiveId(shares[index]?.id ?? null)}
            onClick={(_, index) => setActiveId(shares[index]?.id ?? null)}
            shape={(props: PieSectorShapeProps) => {
              const share = props.payload as CategoryShare;
              return (
                <Sector
                  {...props}
                  fill={share.color}
                  outerRadius={props.outerRadius + (share.id === activeId ? 5 : 0)}
                />
              );
            }}
          />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}
