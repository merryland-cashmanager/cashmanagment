import "server-only";
import type { Department } from "@shared/types/catalog";
import { appError } from "@backend/core/errors";
import type { Transaction } from "@backend/db/client";
import { listDepartments } from "@backend/queries/category";

export async function requireDepartment(tx: Transaction, departmentId: string): Promise<Department> {
  const department = (await listDepartments(tx)).find((item) => item.id === departmentId && item.active);
  if (!department) throw appError("validation_error", "A valid active department must be selected.");
  return department;
}
