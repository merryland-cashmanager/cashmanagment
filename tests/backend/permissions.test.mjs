// Every API route file must be listed here with who may use it. A new route with no entry fails the test.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { createClinic } from "./helpers/clinic.mjs";

const OWNER = "owner";
const STAFF = "staff";
const ANYONE = "signed in";
const PUBLIC = "public";
const SECRET = "scheduler secret";

const ROUTES = {
  "admin/dashboard": { GET: OWNER },
  "admin/today": { GET: OWNER },
  "auth/access-denied": { POST: ANYONE },
  "auth/session": { GET: PUBLIC },
  "auth/sign-in": { POST: PUBLIC },
  "auth/sign-out": { POST: PUBLIC },
  "cash-in": { POST: ANYONE },
  catalog: { GET: ANYONE },
  categories: { GET: OWNER, POST: OWNER },
  "categories/[id]": { PATCH: OWNER },
  "categories/[id]/activation": { PATCH: OWNER },
  closings: { GET: OWNER, POST: ANYONE },
  "closings/[id]/lock": { POST: OWNER },
  "closings/[id]/recount": { POST: OWNER },
  "closings/staff": { GET: STAFF },
  "correction-requests": { GET: OWNER, POST: STAFF },
  "correction-requests/[id]/reject": { POST: OWNER },
  corrections: { POST: OWNER },
  "corrections/preview": { POST: OWNER },
  "entries/options": { GET: OWNER },
  "entries/preview": { POST: OWNER },
  expenses: { POST: ANYONE },
  handovers: { GET: OWNER, POST: OWNER },
  "history/audit": { POST: OWNER },
  "history/closings": { GET: OWNER },
  "history/transactions": { POST: OWNER },
  "maintenance/daily": { GET: SECRET },
  notifications: { GET: OWNER },
  "notifications/[id]": { GET: OWNER },
  "notifications/read": { POST: OWNER },
  receipts: { POST: ANYONE },
  reports: { POST: OWNER },
  "reports/options": { GET: OWNER },
  revision: { GET: ANYONE },
  staff: { GET: OWNER, POST: OWNER },
  "staff/[id]": { PATCH: OWNER },
  "staff/[id]/activation": { PATCH: OWNER },
  "staff/[id]/password": { POST: OWNER },
  "staff-screens/dashboard": { GET: STAFF },
  "staff-screens/today": { GET: STAFF },
  "transactions/[id]": { GET: ANYONE },
  "transactions/[id]/receipt": { GET: ANYONE },
};

const api = new URL("../../src/app/api/", import.meta.url);
const found = readdirSync(fileURLToPath(api), { recursive: true })
  .filter((file) => file.endsWith("route.ts"))
  .map((file) => file.replace(/\/route\.ts$/, ""))
  .sort();

test("every route turns away people who may not use it", async (t) => {
  assert.deepEqual(found, Object.keys(ROUTES).sort());
  const { call } = await createClinic(t);
  for (const [path, methods] of Object.entries(ROUTES)) {
    const handlers = await import(new URL(`${path}/route.ts`, api).href);
    assert.deepEqual(Object.keys(handlers).sort(), Object.keys(methods).sort(), path);
    for (const [method, access] of Object.entries(methods)) {
      const name = `${method} ${path}`;
      const send = (person, extra) => call(handlers[method], { method, person, params: { id: randomUUID() }, body: method === "GET" ? undefined : {}, ...extra });
      if (access !== PUBLIC) assert.equal((await send(null)).status, 401, `${name} signed out`);
      if (access === OWNER) for (const person of ["aarav", "priya"]) assert.equal((await send(person)).status, 403, `${name} as ${person}`);
      if (access === STAFF) assert.equal((await send("admin")).status, 403, `${name} as owner`);
      if (access === SECRET) assert.equal((await send("admin")).status, 401, `${name} with only a session`);
      if (method !== "GET") assert.equal((await send("admin", { origin: "https://elsewhere.example" })).status, 403, `${name} from another site`);
    }
  }
});
