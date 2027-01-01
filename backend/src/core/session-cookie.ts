import "server-only";

const NAME = "__Host-cashtrack_session";
const ATTRIBUTES = "Path=/; HttpOnly; Secure; SameSite=Lax";

export const sessionCookie = (token: string, maxAgeSeconds: number) => `${NAME}=${token}; ${ATTRIBUTES}; Max-Age=${Math.floor(maxAgeSeconds)}`;
export const clearedSessionCookie = () => `${NAME}=; ${ATTRIBUTES}; Max-Age=0`;

export function readSessionToken(request: Request): string | null {
  for (const part of (request.headers.get("cookie") ?? "").split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === NAME) return rest.join("=") || null;
  }
  return null;
}
