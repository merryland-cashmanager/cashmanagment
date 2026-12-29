import "server-only";
import { z } from "zod";
import { SetupError } from "./errors";

const pepper = z.string().refine((value) => Buffer.from(value, "base64").length >= 32, "must be at least 32 random bytes in base64");

const settings = z.object({
  DATABASE_URL: z.string().default(""),
  APP_ORIGIN: z.url(),
  PASSWORD_PEPPER_CURRENT_VERSION: z.coerce.number().int().positive().default(1),
  PASSWORD_PBKDF2_ROUNDS: z.coerce.number().int().min(1000).default(600_000),
  SUPABASE_URL: z.url().optional(),
  SUPABASE_SECRET_KEY: z.string().min(1).optional(),
  RECEIPT_BUCKET: z.string().min(1).default("receipts"),
  /** The certificate that signed the database's own, as text. Supabase: Database settings, SSL. */
  DATABASE_CA_CERT: z.string().optional(),
  CRON_SECRET: z.string().min(24).optional(),
  /** The header the host fills with the visitor's address. Must be one that visitors can't set themselves. */
  CLIENT_IP_HEADER: z.string().min(1).default("x-real-ip"),
});

export interface Env {
  databaseUrl: string;
  databaseCa: string | undefined;
  appOrigin: string;
  passwordPeppers: Readonly<Record<number, string>>;
  currentPepperVersion: number;
  passwordRounds: number;
  supabase: { url: string; secretKey: string; bucket: string } | null;
  cronSecret: string | null;
  clientIpHeader: string;
}

let cached: Env | undefined;

/** Reads and checks the settings once. The error names the setting, never its value. */
export function readEnv(): Env {
  if (cached) return cached;
  const present = Object.fromEntries(Object.entries(process.env).filter(([, value]) => value !== ""));
  const parsed = settings.safeParse(present);
  if (!parsed.success) {
    throw new SetupError(`Check these settings: ${parsed.error.issues.map((issue) => issue.path.join(".")).join(", ")}`);
  }
  const values = parsed.data;
  const peppers: Record<number, string> = {};
  for (const [name, value] of Object.entries(present)) {
    const version = /^PASSWORD_PEPPER_V(\d+)$/.exec(name)?.[1];
    if (version && pepper.safeParse(value).success) peppers[Number(version)] = value as string;
  }
  if (!peppers[values.PASSWORD_PEPPER_CURRENT_VERSION]) {
    throw new SetupError(`Check these settings: PASSWORD_PEPPER_V${values.PASSWORD_PEPPER_CURRENT_VERSION} must be at least 32 random bytes in base64`);
  }
  cached = {
    databaseUrl: values.DATABASE_URL,
    databaseCa: values.DATABASE_CA_CERT,
    appOrigin: new URL(values.APP_ORIGIN).origin,
    passwordPeppers: peppers,
    currentPepperVersion: values.PASSWORD_PEPPER_CURRENT_VERSION,
    passwordRounds: values.PASSWORD_PBKDF2_ROUNDS,
    supabase:
      values.SUPABASE_URL && values.SUPABASE_SECRET_KEY
        ? { url: values.SUPABASE_URL, secretKey: values.SUPABASE_SECRET_KEY, bucket: values.RECEIPT_BUCKET }
        : null,
    cronSecret: values.CRON_SECRET ?? null,
    clientIpHeader: values.CLIENT_IP_HEADER,
  };
  return cached;
}
