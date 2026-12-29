import { callApi, unwrap } from "@/services/http-client";
import type { EntryOptions, EntryPreview } from "@shared/types/entry-preview";

export interface EntryDraft {
  businessDate: string;
  departmentId: string;
  categoryId: string;
  amountInput: string;
  backdateReason?: string;
  openedBusinessDate: string;
}

export async function entryOptions() {
  return unwrap(await callApi<EntryOptions>("GET", "/api/entries/options"));
}

export async function reviewEntry(input: EntryDraft, type: "cash_in" | "expense") {
  return unwrap(await callApi<EntryPreview>("POST", "/api/entries/preview", { body: { ...input, type }, read: true }));
}
