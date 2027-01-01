// Sets the cash in the counter on the first day: --date YYYY-MM-DD --amount 15000. It can't be changed later.
import { parseArgs } from "node:util";
import { formatINR } from "@shared/utils/money";
import { withOwner } from "./connect.mjs";
import { ask } from "./prompt.mjs";
import { readOpening, setOpeningCash } from "./setup-data.mjs";

const { values } = parseArgs({ options: { date: { type: "string" }, amount: { type: "string" } } });
const input = { date: values.date ?? "", amount: values.amount ?? "" };
const { date, paise } = readOpening(input);
if ((await ask(`Start the books on ${date} with ${formatINR(paise)}? This can't be changed. Type yes: `)) !== "yes") {
  console.log("Nothing was saved.");
} else {
  await withOwner((client) => setOpeningCash(client, input));
  console.log("Opening cash saved.");
}
