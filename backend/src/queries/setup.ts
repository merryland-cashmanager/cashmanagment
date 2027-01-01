import "server-only";
import { sql } from "drizzle-orm";
import { newPublicId } from "../core/ids";
import type { Transaction } from "../db/client";
import { CATEGORIES, DEPARTMENTS, SEQUENCE_PREFIXES } from "../domain/reference-data";

/** Departments, categories and number sequences. Ones that exist are left alone. */
export async function insertReferenceData(tx: Transaction): Promise<void> {
  for (const { code, name, description } of DEPARTMENTS) {
    await tx.execute(sql`insert into departments (public_id, code, name, description) values (${newPublicId()}, ${code}, ${name}, ${description}) on conflict do nothing`);
  }
  for (const category of CATEGORIES) {
    await tx.execute(sql`
      insert into categories (public_id, department_id, name, allows_cash_in, allows_expense, supports_consolidated)
      select ${newPublicId()}::uuid, id, ${category.name}, ${category.cashIn}::boolean, ${category.expense}::boolean, ${category.consolidated}::boolean
      from departments where code = ${category.department} on conflict do nothing`);
  }
  for (const prefix of SEQUENCE_PREFIXES) {
    await tx.execute(sql`insert into document_sequences (public_id, prefix) values (${newPublicId()}, ${prefix}) on conflict do nothing`);
  }
}

/** The database keeps one row at most, so a second try fails there. */
export async function insertCounter(tx: Transaction, opening: { openingDate: string; amountPaise: number }): Promise<string> {
  const id = newPublicId();
  await tx.execute(sql`insert into cash_counter (public_id, opening_business_date, opening_balance_paise) values (${id}, ${opening.openingDate}, ${opening.amountPaise})`);
  return id;
}
