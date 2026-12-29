// What a new clinic needs before anyone can use the app. Used by the go-live scripts and the local seed.
import { randomUUID } from "node:crypto";
import { hashPassword } from "@backend/core/password";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, USERNAME_ALLOWED_REGEX, USERNAME_MAX_LENGTH, USERNAME_MIN_LENGTH } from "@shared/utils/access-rules";
import { getCurrentBusinessDateIST, isValidBusinessDate } from "@shared/utils/dates";
import { parseRupeesToPaise } from "@shared/utils/money";

const DEPARTMENTS = [
  { code: "wellness", name: "Wellness & Treatment", description: "Yoga, Food, and Ayurvedic Treatment counter operations" },
  { code: "pharmacy", name: "Pharmacy", description: "IP, OP, and Counter Sale pharmacy cash operations" },
];

// name, department, cash in, expense, combined collections
const CATEGORIES = [
  ["Yoga", "wellness", true, true, false],
  ["Food", "wellness", true, true, false],
  ["Treatment", "wellness", true, true, false],
  ["IP", "pharmacy", true, false, true],
  ["OP", "pharmacy", true, false, true],
  ["Counter Sale", "pharmacy", true, false, true],
  ["Medicines & Stock", "pharmacy", false, true, false],
  ["Packaging & Consumables", "pharmacy", false, true, false],
];

const PREFIXES = ["CT-IN", "CT-EX", "CT-HO", "CT-ADJ", "CT-REV", "CT-RP", "CT-CR", "CT-COR"];

async function inTransaction(client, work) {
  await client.query("begin");
  try {
    const result = await work();
    await client.query("commit");
    return result;
  } catch (error) {
    await client.query("rollback");
    throw error;
  }
}

export function checkUsername(username) {
  if (username.length < USERNAME_MIN_LENGTH || username.length > USERNAME_MAX_LENGTH || !USERNAME_ALLOWED_REGEX.test(username)) {
    throw new Error(`The username needs ${USERNAME_MIN_LENGTH} to ${USERNAME_MAX_LENGTH} letters, numbers, dots, hyphens or underscores.`);
  }
}

export function checkPassword(password) {
  if (password.length < PASSWORD_MIN_LENGTH || password.length > PASSWORD_MAX_LENGTH) {
    throw new Error(`The password needs at least ${PASSWORD_MIN_LENGTH} characters and at most ${PASSWORD_MAX_LENGTH}.`);
  }
}

export async function createOwner(client, { username, name, password }) {
  checkUsername(username);
  checkPassword(password);
  if (name.trim().length < 2) throw new Error("Enter the owner's full name.");
  if ((await client.query("select 1 from users where role = 'admin'")).rowCount) throw new Error("An owner account already exists.");
  await client.query("insert into users (public_id, username, full_name, role, password_hash) values ($1, $2, $3, 'admin', $4)", [
    randomUUID(), username, name.trim(), await hashPassword(password),
  ]);
}

/** For a lost or leaked owner password. The owner is signed out everywhere. */
export async function resetOwnerPassword(client, password) {
  checkPassword(password);
  const passwordHash = await hashPassword(password);
  await inTransaction(client, async () => {
    const { rows } = await client.query(
      "update users set password_hash = $1, version = version + 1, updated_at = now() where role = 'admin' returning id, public_id, username",
      [passwordHash],
    );
    const [owner] = rows;
    if (!owner) throw new Error("There is no owner account yet.");
    await client.query("update user_sessions set revoked_at = now() where user_id = $1 and revoked_at is null", [owner.id]);
    await client.query("delete from sign_in_attempts where username_key = lower($1)", [owner.username]);
    await client.query(
      `insert into audit_logs (public_id, occurred_at, business_date, actor_name, action, entity_type, entity_public_id, entity_label, correlation_id)
       values ($1, now(), $2, 'CashTrack', 'owner_password_reset', 'staff_account', $3, $4, $5)`,
      [randomUUID(), getCurrentBusinessDateIST(), owner.public_id, owner.username, randomUUID()],
    );
  });
}

/** Departments, categories and number sequences; rows that exist are left alone. */
async function addReferenceData(client) {
  for (const { code, name, description } of DEPARTMENTS) {
    await client.query("insert into departments (public_id, code, name, description) values ($1, $2, $3, $4) on conflict do nothing", [randomUUID(), code, name, description]);
  }
  for (const [name, code, cashIn, expense, consolidated] of CATEGORIES) {
    await client.query(
      `insert into categories (public_id, department_id, name, allows_cash_in, allows_expense, supports_consolidated)
       select $1, id, $2, $4, $5, $6 from departments where code = $3 on conflict do nothing`,
      [randomUUID(), name, code, cashIn, expense, consolidated],
    );
  }
  for (const prefix of PREFIXES) {
    await client.query("insert into document_sequences (public_id, prefix) values ($1, $2) on conflict do nothing", [randomUUID(), prefix]);
  }
}

export function readOpening({ date, amount }) {
  if (!isValidBusinessDate(date) || date > getCurrentBusinessDateIST()) throw new Error("Give a real date, today or earlier, as YYYY-MM-DD.");
  const parsed = parseRupeesToPaise(amount, { allowZero: true });
  if (!parsed.ok) throw new Error(parsed.error);
  return { date, paise: parsed.paise };
}

/** The cash in the counter on the first day. It can never be changed afterwards. */
export async function setOpeningCash(client, input) {
  const { date, paise } = readOpening(input);
  return inTransaction(client, async () => {
    if ((await client.query("select 1 from cash_counter")).rowCount) throw new Error("The opening cash is already set.");
    await addReferenceData(client);
    const id = randomUUID();
    await client.query("insert into cash_counter (public_id, opening_business_date, opening_balance_paise) values ($1, $2, $3)", [id, date, paise]);
    await client.query(
      `insert into audit_logs (public_id, occurred_at, business_date, actor_name, action, entity_type, entity_public_id, after_values, correlation_id)
       values ($1, now(), $2, 'CashTrack', 'opening_cash_set', 'cash_counter', $3, $4, $5)`,
      [randomUUID(), date, id, JSON.stringify({ openingBusinessDate: date, openingBalancePaise: paise }), randomUUID()],
    );
    return { date, paise };
  });
}
