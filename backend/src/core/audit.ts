import "server-only";

const FORBIDDEN_KEY = /password|token|hash|secret|pepper/i;

/** Audit rows are kept forever, so nothing secret may ever get into one. */
export function assertAuditSafe(values: Record<string, unknown> | null | undefined): void {
  for (const [key, value] of Object.entries(values ?? {})) {
    if (FORBIDDEN_KEY.test(key)) throw new Error(`"${key}" is not allowed in audit values.`);
    if (value && typeof value === "object") assertAuditSafe(value as Record<string, unknown>);
  }
}
