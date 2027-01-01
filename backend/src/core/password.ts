import "server-only";
import { createHmac, pbkdf2, randomBytes, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { readEnv } from "./env";

const derive = promisify(pbkdf2);
const FORMAT = /^pbkdf2-sha256\$(\d+)\$([A-Za-z0-9+/=]+)\$([A-Za-z0-9+/=]+)\$pepper_v(\d+)$/;

/** PBKDF2-SHA256 over HMAC-SHA256(pepper, password). The pepper lives outside the database. */
function stretch(password: string, pepper: string, salt: Buffer, rounds: number): Promise<Buffer> {
  const peppered = createHmac("sha256", Buffer.from(pepper, "base64")).update(password.normalize("NFKC")).digest();
  return derive(peppered, salt, rounds, 32, "sha256");
}

export async function hashPassword(password: string): Promise<string> {
  const { passwordPeppers, currentPepperVersion, passwordRounds } = readEnv();
  const salt = randomBytes(16);
  const hash = await stretch(password, passwordPeppers[currentPepperVersion], salt, passwordRounds);
  return `pbkdf2-sha256$${passwordRounds}$${salt.toString("base64")}$${hash.toString("base64")}$pepper_v${currentPepperVersion}`;
}

/**
 * Checks a password. With no stored hash it still does the same work and says no, so an unknown username takes as
 * long as a wrong password.
 */
export async function verifyPassword(password: string, stored: string | null): Promise<{ ok: boolean; needsRehash: boolean }> {
  const { passwordPeppers, currentPepperVersion, passwordRounds } = readEnv();
  const match = stored ? FORMAT.exec(stored) : null;
  const pepper = match ? passwordPeppers[Number(match[4])] : undefined;
  if (!match || !pepper) {
    await stretch(password, passwordPeppers[currentPepperVersion], Buffer.alloc(16), passwordRounds);
    return { ok: false, needsRehash: false };
  }
  const [, rounds, salt, hash, version] = match;
  const expected = Buffer.from(hash, "base64");
  const actual = await stretch(password, pepper, Buffer.from(salt, "base64"), Number(rounds));
  const ok = expected.length === actual.length && timingSafeEqual(actual, expected);
  return { ok, needsRehash: ok && (Number(rounds) !== passwordRounds || Number(version) !== currentPepperVersion) };
}
