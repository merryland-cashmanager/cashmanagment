import { sql } from "drizzle-orm";
import { boolean, check, foreignKey, index, integer, pgTable, text, unique, uniqueIndex } from "drizzle-orm/pg-core";
import { bytes, instant, internalId, publicId, recordedNow, reference } from "./columns";

export const departments = pgTable(
  "departments",
  {
    id: internalId(),
    publicId: publicId(),
    code: text("code").notNull().unique(),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    isActive: boolean("is_active").notNull().default(true),
  },
  () => [check("departments_code_check", sql`code IN ('wellness', 'pharmacy')`)],
);

export const categories = pgTable(
  "categories",
  {
    id: internalId(),
    publicId: publicId(),
    departmentId: reference("department_id").notNull().references(() => departments.id, { onDelete: "restrict" }),
    name: text("name").notNull(),
    nameKey: text("name_key").notNull().generatedAlwaysAs(sql`lower(btrim(name))`),
    allowsCashIn: boolean("allows_cash_in").notNull(),
    allowsExpense: boolean("allows_expense").notNull(),
    supportsConsolidated: boolean("supports_consolidated").notNull().default(false),
    isProvisional: boolean("is_provisional").notNull().default(false),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: recordedNow("created_at"),
    updatedAt: recordedNow("updated_at"),
  },
  (table) => [
    check("categories_name_check", sql`length(btrim(name)) BETWEEN 1 AND 80`),
    check("categories_usage_check", sql`allows_cash_in OR allows_expense`),
    check("categories_consolidated_check", sql`allows_cash_in OR NOT supports_consolidated`),
    unique("categories_department_id_name_key_key").on(table.departmentId, table.nameKey),
    unique("categories_id_department_id_key").on(table.id, table.departmentId),
  ],
);

export const users = pgTable(
  "users",
  {
    id: internalId(),
    publicId: publicId(),
    username: text("username").notNull(),
    usernameKey: text("username_key").notNull().generatedAlwaysAs(sql`lower(username)`).unique("users_username_key_key"),
    fullName: text("full_name").notNull(),
    role: text("role", { enum: ["admin", "staff"] }).notNull(),
    departmentId: reference("department_id").references(() => departments.id, { onDelete: "restrict" }),
    passwordHash: text("password_hash").notNull(),
    isActive: boolean("is_active").notNull().default(true),
    /** +1 when the username, department, password or active state changes. */
    version: integer("version").notNull().default(1),
    lastSignInAt: instant("last_sign_in_at"),
    createdByUserId: reference("created_by_user_id"),
    createdAt: recordedNow("created_at"),
    updatedAt: recordedNow("updated_at"),
  },
  (table) => [
    foreignKey({ name: "users_created_by_user_id_fk", columns: [table.createdByUserId], foreignColumns: [table.id] }).onDelete("restrict"),
    check("users_username_check", sql`username ~ '^[A-Za-z0-9._-]{3,32}$'`),
    check("users_full_name_check", sql`length(btrim(full_name)) BETWEEN 2 AND 80`),
    check("users_role_check", sql`role IN ('admin', 'staff')`),
    check("users_department_check", sql`(role = 'admin') = (department_id IS NULL)`),
    unique("users_id_department_id_key").on(table.id, table.departmentId),
    uniqueIndex("users_single_admin_uq").on(table.role).where(sql`role = 'admin'`),
    index("users_department_idx").on(table.departmentId),
    index("users_created_by_idx").on(table.createdByUserId),
  ],
);

/** The two composite links make it impossible to grant a category from another department. */
export const userCategoryPermissions = pgTable(
  "user_category_permissions",
  {
    id: internalId(),
    publicId: publicId(),
    userId: reference("user_id").notNull(),
    categoryId: reference("category_id").notNull(),
    departmentId: reference("department_id").notNull(),
    canCashIn: boolean("can_cash_in").notNull(),
    canExpense: boolean("can_expense").notNull(),
  },
  (table) => [
    unique("user_category_permissions_user_id_category_id_key").on(table.userId, table.categoryId),
    foreignKey({
      name: "user_category_permissions_user_fk",
      columns: [table.userId, table.departmentId],
      foreignColumns: [users.id, users.departmentId],
    }).onDelete("restrict"),
    foreignKey({
      name: "user_category_permissions_category_fk",
      columns: [table.categoryId, table.departmentId],
      foreignColumns: [categories.id, categories.departmentId],
    }).onDelete("restrict"),
    check("user_category_permissions_any_check", sql`can_cash_in OR can_expense`),
    index("user_category_permissions_category_idx").on(table.categoryId, table.departmentId),
  ],
);

export const userSessions = pgTable(
  "user_sessions",
  {
    id: internalId(),
    publicId: publicId(),
    userId: reference("user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
    /** SHA-256 of the cookie. The cookie itself is never stored. */
    tokenHash: bytes("token_hash").notNull().unique(),
    signedInAt: recordedNow("signed_in_at"),
    lastSeenAt: recordedNow("last_seen_at"),
    idleExpiresAt: instant("idle_expires_at").notNull(),
    absoluteExpiresAt: instant("absolute_expires_at").notNull(),
    revokedAt: instant("revoked_at"),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
  },
  (table) => [index("user_sessions_user_idx").on(table.userId, table.lastSeenAt.desc())],
);

export const signInAttempts = pgTable(
  "sign_in_attempts",
  {
    id: internalId(),
    publicId: publicId(),
    usernameKey: text("username_key").notNull(),
    ipAddress: text("ip_address").notNull(),
    failedCount: integer("failed_count").notNull().default(0),
    nextAllowedAt: recordedNow("next_allowed_at"),
    lastFailedAt: recordedNow("last_failed_at"),
  },
  (table) => [
    unique("sign_in_attempts_username_key_ip_address_key").on(table.usernameKey, table.ipAddress),
    index("sign_in_attempts_last_failed_idx").on(table.lastFailedAt),
  ],
);
