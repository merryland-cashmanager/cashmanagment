import type { User } from "@shared/types/auth";
import type { Department } from "@shared/types/catalog";
import type { HandoverSourceOption } from "@shared/types/transaction";

export const SHARED_COUNTER_SOURCE_KEY = "shared_counter";
export const SHARED_COUNTER_LABEL = "Shared Counter / All Staff";

export type SourcePerson = Pick<User, "id" | "name" | "role" | "active" | "departmentId">;

export function staffSourceLabel(user: SourcePerson, departments: readonly Department[]): string {
  return `${user.name} (${departments.find((department) => department.id === user.departmentId)?.name ?? "Counter Staff"})`;
}

/** Who the owner can say handed over the cash. */
export function buildHandoverSources(users: readonly SourcePerson[], departments: readonly Department[]): HandoverSourceOption[] {
  const staff = users
    .filter((user) => user.role === "staff" && user.active)
    .map((user): HandoverSourceOption => ({
      key: `staff:${user.id}`,
      sourceType: "staff",
      staffUserId: user.id,
      label: staffSourceLabel(user, departments),
      description: `Cash handed over physically by ${user.name}`,
    }));
  return [
    ...staff,
    { key: SHARED_COUNTER_SOURCE_KEY, sourceType: "shared_counter", label: SHARED_COUNTER_LABEL, description: "Combined physical cash from the shared counter" },
  ];
}
