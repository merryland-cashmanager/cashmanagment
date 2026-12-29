import { randomUUID } from "node:crypto";
import { hashPassword } from "@backend/core/password";
import { setRuntime } from "@backend/core/runtime";
import { createSession, loadActor } from "@backend/core/session";
import { createMemoryStorage } from "@backend/core/receipt-storage";
import { createTestDatabase } from "./database.mjs";

export const ORIGIN = "http://localhost:3000";
export const TODAY = "2026-12-29";
export const PASSWORD = "correct horse battery";

const pepper = Buffer.alloc(32, 7).toString("base64");
Object.assign(process.env, {
  APP_ORIGIN: ORIGIN,
  PASSWORD_PEPPER_V1: pepper,
  PASSWORD_PEPPER_CURRENT_VERSION: "1",
  PASSWORD_PBKDF2_ROUNDS: "1000",
  CRON_SECRET: "test-cron-secret-0123456789",
  CLIENT_IP_HEADER: "x-real-ip",
});

/** An IST wall-clock moment, e.g. ist("2026-12-29", "09:30"). */
export const ist = (day, time = "10:00") => new Date(`${day}T${time.length === 5 ? `${time}:00` : time}+05:30`);

function createClock(start) {
  let now = start;
  const clock = () => new Date(now);
  clock.set = (value) => void (now = value);
  clock.advance = (ms) => void (now = new Date(now.getTime() + ms));
  return clock;
}

/**
 * A migrated clinic with one owner, two staff and the usual categories. `as(person)` signs someone in and returns
 * the context a service needs; `call` runs a real route handler.
 */
export async function createClinic(t, { openingPaise = 1000000, openingDate = TODAY, now = ist(TODAY) } = {}) {
  const testDb = await createTestDatabase(t);
  const { db, ownerQuery } = testDb;
  const clock = createClock(now);
  const storage = createMemoryStorage();
  setRuntime({ db, clock, storage });

  const ids = Object.fromEntries(
    ["wellness", "pharmacy", "yoga", "food", "ip", "op", "supplies", "admin", "aarav", "priya", "counter"].map((name) => [name, randomUUID()]),
  );
  const passwordHash = await hashPassword(PASSWORD);
  await ownerQuery(
    `insert into departments (public_id, code, name, description) values ($1, 'wellness', 'Wellness & Treatment', ''), ($2, 'pharmacy', 'Pharmacy', '')`,
    [ids.wellness, ids.pharmacy],
  );
  await ownerQuery(
    `insert into categories (public_id, department_id, name, allows_cash_in, allows_expense, supports_consolidated) values
       ($1, 1, 'Yoga', true, true, false), ($2, 1, 'Food', true, true, false),
       ($3, 2, 'IP', true, false, true), ($4, 2, 'OP', true, false, true), ($5, 2, 'Medicines & Stock', false, true, false)`,
    [ids.yoga, ids.food, ids.ip, ids.op, ids.supplies],
  );
  await ownerQuery(
    `insert into users (public_id, username, full_name, role, department_id, password_hash) values
       ($1, 'owner', 'Meera Nair', 'admin', null, $4), ($2, 'staff01', 'Aarav Menon', 'staff', 1, $4), ($3, 'staff02', 'Priya Pillai', 'staff', 2, $4)`,
    [ids.admin, ids.aarav, ids.priya, passwordHash],
  );
  await ownerQuery(
    `insert into user_category_permissions (public_id, user_id, category_id, department_id, can_cash_in, can_expense) values
       (gen_random_uuid(), 2, 1, 1, true, true), (gen_random_uuid(), 2, 2, 1, true, true),
       (gen_random_uuid(), 3, 3, 2, true, false), (gen_random_uuid(), 3, 4, 2, true, false), (gen_random_uuid(), 3, 5, 2, false, true)`,
  );
  await ownerQuery("insert into cash_counter (public_id, opening_business_date, opening_balance_paise) values ($1, $2, $3)", [
    ids.counter, openingDate, openingPaise,
  ]);
  await ownerQuery(`insert into document_sequences (public_id, prefix, next_number)
    select gen_random_uuid(), prefix, first from (values ('CT-IN', 101), ('CT-EX', 101), ('CT-HO', 1), ('CT-ADJ', 1), ('CT-REV', 1), ('CT-RP', 1), ('CT-CR', 1), ('CT-COR', 1)) s (prefix, first)`);

  const people = { admin: ids.admin, aarav: ids.aarav, priya: ids.priya };
  const signedIn = new Map();
  async function signInAs(person) {
    const session = await db.transaction((tx) => createSession(tx, { userId: people[person] ?? person, now: clock(), ip: "127.0.0.1", userAgent: "test" }));
    signedIn.set(person, session.token);
    return session.token;
  }
  /** The context a service gets, for a person signed in once per test. */
  async function as(person) {
    const token = signedIn.get(person) ?? (await signInAs(person));
    const actor = await loadActor(db, token, clock());
    if (!actor) throw new Error(`${person} is no longer signed in`);
    return { db, clock, storage, ip: "127.0.0.1", actor };
  }
  /** Runs a route handler as a person (or signed out with `null`) and returns { status, body, headers }. */
  async function call(handler, { person = "admin", token, method = "GET", path = "/api/test", params, body, raw, headers = {}, origin = ORIGIN, key } = {}) {
    const cookie = token ?? (person ? (signedIn.get(person) ?? (await signInAs(person))) : null);
    const request = new Request(`${ORIGIN}${path}`, {
      method,
      headers: {
        ...(cookie ? { cookie: `__Host-cashtrack_session=${cookie}` } : {}),
        ...(method !== "GET" && origin ? { origin } : {}),
        ...(key ? { "idempotency-key": key } : {}),
        "x-real-ip": "127.0.0.1",
        ...headers,
      },
      body: raw ?? (body === undefined ? undefined : JSON.stringify(body)),
    });
    const response = await handler(request, { params: Promise.resolve(params ?? {}) });
    const isJson = response.headers.get("content-type")?.includes("application/json");
    return { status: response.status, headers: response.headers, body: isJson ? await response.json() : await response.arrayBuffer() };
  }
  const audits = (action) => ownerQuery(`select * from audit_logs where action = $1 order by id`, [action]);
  const count = async (table, where = "true") => Number((await ownerQuery(`select count(*) as n from ${table} where ${where}`))[0].n);
  return { ...testDb, clock, storage, ids, as, call, signInAs, signedIn, audits, count };
}

/** Runs an action and returns the typed error it was refused with. */
export async function refusal(promise) {
  try {
    await promise;
  } catch (error) {
    if (error.code && error.status) return error.code;
    throw error;
  }
  throw new Error("Expected a refusal, but it succeeded.");
}
