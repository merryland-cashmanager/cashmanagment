import "server-only";
import type { HistoryDatePreset } from "@shared/types/history";
import { resolveIstDateRange } from "@shared/utils/dates";
import { invalidInput } from "@backend/core/errors";

export function resolveRange(filters: { datePreset: HistoryDatePreset; fromDate?: string; toDate?: string }, today: string) {
  const range = resolveIstDateRange({ preset: filters.datePreset, currentBusinessDate: today, customFrom: filters.fromDate, customTo: filters.toDate });
  if (!range.ok) throw invalidInput(range.message);
  return { fromDate: range.fromDate, toDate: range.toDate };
}

/** The page asked for, kept inside what exists. */
export function paginate(total: number, page: number, pageSize: number) {
  const size = Math.min(50, Math.max(5, pageSize));
  const totalPages = Math.max(1, Math.ceil(total / size));
  const current = Math.min(totalPages, Math.max(1, page));
  return { page: current, pageSize: size, totalPages, offset: (current - 1) * size };
}
