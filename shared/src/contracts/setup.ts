import { z } from "zod";
import { businessDate, rupees } from "./fields";

export const openingCashContract = z
  .object({
    openingDate: businessDate,
    amountInput: rupees({ allowZero: true }),
    confirmed: z.literal(true, { error: "Confirm that you counted the cash. It can't be changed later." }),
  })
  .transform(({ openingDate, amountInput }) => ({ openingDate, amountPaise: amountInput }));

export type OpeningCashRequest = z.output<typeof openingCashContract>;
