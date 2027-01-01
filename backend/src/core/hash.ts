import "server-only";
import { createHash } from "node:crypto";

/** JSON with sorted keys and without undefined values, so equal content always gives equal text. */
function canonical(value: unknown): string {
  return JSON.stringify(value, (_, item: unknown) =>
    item && typeof item === "object" && !Array.isArray(item)
      ? Object.fromEntries(Object.entries(item).filter(([, inner]) => inner !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)))
      : item,
  );
}

export const hashContent = (value: unknown): Buffer => createHash("sha256").update(canonical(value)).digest();
