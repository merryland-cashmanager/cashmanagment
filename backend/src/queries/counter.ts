import "server-only";
import { sql } from "drizzle-orm";
import { appError } from "../core/errors";
import type { Database, Transaction } from "../db/client";

export interface CounterState extends Record<string, unknown> {
  openingBusinessDate: string;
  openingBalancePaise: number;
  ledgerRevision: number;
  catalogRevision: number;
}

const columns = sql`opening_business_date as "openingBusinessDate", opening_balance_paise as "openingBalancePaise",
  ledger_revision as "ledgerRevision", catalog_revision as "catalogRevision"`;
const notReady = () => appError("setup_required", "CashTrack isn't ready yet. The owner needs to enter the opening cash first.");

/** Every write starts here. Others wait until this one is saved, so nobody works from an old balance. */
export async function lockCounter(tx: Transaction): Promise<CounterState> {
  const { rows } = await tx.execute<CounterState>(sql`select ${columns} from cash_counter for update`);
  if (!rows[0]) throw notReady();
  return rows[0];
}

export async function readCounter(db: Database | Transaction): Promise<CounterState> {
  const { rows } = await db.execute<CounterState>(sql`select ${columns} from cash_counter`);
  if (!rows[0]) throw notReady();
  return rows[0];
}

export async function bumpLedgerRevision(tx: Transaction): Promise<void> {
  await tx.execute(sql`update cash_counter set ledger_revision = ledger_revision + 1`);
}

export async function bumpCatalogRevision(tx: Transaction): Promise<void> {
  await tx.execute(sql`update cash_counter set catalog_revision = catalog_revision + 1`);
}
