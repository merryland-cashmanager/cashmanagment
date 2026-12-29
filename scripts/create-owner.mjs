// Creates the one owner account. Needs MIGRATION_DATABASE_URL and the same password settings as the app.
import { withOwner } from "./connect.mjs";
import { ask } from "./prompt.mjs";
import { createOwner } from "./setup-data.mjs";

const username = await ask("Owner username: ");
const name = await ask("Owner full name: ");
const password = await ask("Password (not shown): ", { secret: true });
if (password !== (await ask("Type it again: ", { secret: true }))) throw new Error("The two passwords don't match.");
await withOwner((client) => createOwner(client, { username, name, password }));
console.log("Owner account created.");
