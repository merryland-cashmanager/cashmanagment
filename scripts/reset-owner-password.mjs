// Replaces the owner's password when it is lost or leaked. Needs the same settings as create-owner.
import { withOwner } from "./connect.mjs";
import { ask } from "./prompt.mjs";
import { resetOwnerPassword } from "./setup-data.mjs";

const password = await ask("New owner password (not shown): ", { secret: true });
if (password !== (await ask("Type it again: ", { secret: true }))) throw new Error("The two passwords don't match.");
await withOwner((client) => resetOwnerPassword(client, password));
console.log("Password replaced. The owner is signed out everywhere.");
