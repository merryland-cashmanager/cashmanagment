import type { MoneyAmount } from "./money";
import type { Category, Department } from "./catalog";

export interface EntryImpactRow {
  day: string;
  status: "open" | "submitted";
  opening: MoneyAmount;
  nextOpening: MoneyAmount;
  before: MoneyAmount;
  after: MoneyAmount;
}

/** What the owner checks before saving an entry. `issue` is empty when it can be saved. */
export interface EntryPreview {
  rows: readonly EntryImpactRow[];
  issue: string;
  /** Sent back with the save, which is refused if anything changed since. */
  revision: string;
}

export interface EntryOptions {
  today: string;
  /** Days that can take entries, newest first. */
  dates: readonly string[];
  departments: readonly Department[];
  categories: readonly Category[];
}
