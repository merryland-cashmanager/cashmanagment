import "server-only";
import { readEnv } from "./env";

const MAX_LENGTH = 300;

/** The visitor's address, from the header our host fills in. Unknown visitors share one sign-in delay. */
export function clientIp(request: Request): string {
  const value = request.headers.get(readEnv().clientIpHeader)?.split(",")[0].trim();
  return value ? value.slice(0, 64) : "unknown";
}

export const userAgent = (request: Request): string | null => request.headers.get("user-agent")?.slice(0, MAX_LENGTH) ?? null;
