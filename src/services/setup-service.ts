import { callApi } from "@/services/http-client";

export const setupService = {
  setOpeningCash: (body: { openingDate: string; amountInput: string; confirmed: true }) => callApi<void>("POST", "/api/setup/opening-cash", { body }),
};
