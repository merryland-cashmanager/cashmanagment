import "server-only";
import type { StaffCategoryAssignment } from "@shared/types/catalog";
import { AccessManagementError, normalizeAssignmentsForDepartment } from "@shared/utils/access-rules";
import { appError } from "@backend/core/errors";
import type { Transaction } from "@backend/db/client";
import { writeAudit } from "@backend/queries/audit";
import { listCategories } from "@backend/queries/category";
import { revokeUserSessions } from "@backend/queries/session";
import { findUser } from "@backend/queries/staff";
import type { UserRecord } from "@backend/types/catalog";
import type { WriteContext } from "@backend/types/context";

/** The staff account to change. The owner's own account can't be changed from these screens. */
export async function requireStaffAccount(tx: Transaction, userId: string): Promise<UserRecord> {
  const user = await findUser(tx, userId);
  if (!user) throw appError("not_found", "Staff account could not be found.");
  if (user.role === "admin") throw appError("admin_account_protected", "The owner's account can't be changed here.");
  return user;
}

/** Keeps only access this department's open categories really offer; refuses anything else. */
export async function checkAssignments(tx: Transaction, departmentId: string, assignments: readonly StaffCategoryAssignment[]): Promise<StaffCategoryAssignment[]> {
  const categories = new Map((await listCategories(tx)).map((category) => [category.id, category]));
  try {
    return normalizeAssignmentsForDepartment(assignments, departmentId, categories);
  } catch (error) {
    if (error instanceof AccessManagementError) throw appError(error.code, error.message);
    throw error;
  }
}

/** Signs the person out everywhere. Call it after saving the account, so a sign-in in progress can't slip past. */
export async function endSessionsOf(write: WriteContext, user: UserRecord, reason: string): Promise<void> {
  const ended = await revokeUserSessions(write.tx, user.id, write.now);
  if (ended === 0) return;
  await writeAudit(write, [{ action: "session_revoked", entityType: "staff_account", entityId: user.id, entityLabel: user.username, reason }]);
}
