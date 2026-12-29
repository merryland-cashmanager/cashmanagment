import "server-only";
import { sql, type SQL } from "drizzle-orm";

// Turns a public UUID into the internal id inside the same statement. An unknown UUID gives NULL.
export const userIdOf = (publicId: string): SQL<number> => sql`(select id from users where public_id = ${publicId})`;
export const departmentIdOf = (publicId: string): SQL<number> => sql`(select id from departments where public_id = ${publicId})`;
export const categoryIdOf = (publicId: string): SQL<number> => sql`(select id from categories where public_id = ${publicId})`;
export const transactionIdOf = (publicId: string): SQL<number> => sql`(select id from cash_transactions where public_id = ${publicId})`;
export const closingIdOf = (publicId: string): SQL<number> => sql`(select id from daily_closings where public_id = ${publicId})`;
export const requestIdOf = (publicId: string): SQL<number> => sql`(select id from correction_requests where public_id = ${publicId})`;
export const receiptIdOf = (publicId: string): SQL<number> => sql`(select id from receipts where public_id = ${publicId})`;
