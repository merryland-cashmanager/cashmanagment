import type { Entry } from "@/features/transactions/entry-meta";
import { callApi } from "@/services/http-client";

export const transactionService = {
  /** The server decides how much of the entry this person may see. */
  getEntry: (id: string) => callApi<Entry>("GET", `/api/transactions/${id}`),
};
