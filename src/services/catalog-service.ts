import { callApi } from "@/services/http-client";
import type { CatalogContext } from "@shared/types/catalog";

export const catalogService = {
  /** The server sends staff only their own department and categories. */
  getCatalog: () => callApi<CatalogContext>("GET", "/api/catalog"),
};
