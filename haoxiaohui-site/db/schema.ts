import { sql } from "drizzle-orm";
import { check, index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const userProviders = ["google", "microsoft"] as const;
export const userRoles = ["user", "admin"] as const;
export const admissionGrantStatuses = [
  "active",
  "revoked",
  "expired",
  "superseded_by_rule_change",
] as const;

export const users = sqliteTable(
  "users",
  {
    id: text("id").primaryKey(),
    provider: text("provider", { enum: userProviders }).notNull(),
    providerIdentityHash: text("provider_identity_hash").notNull(),
    displayName: text("display_name").notNull(),
    avatarUrl: text("avatar_url"),
    role: text("role", { enum: userRoles }).notNull().default("user"),
    createdAt: integer("created_at", { mode: "number" }).notNull(),
    updatedAt: integer("updated_at", { mode: "number" }).notNull(),
    disabledAt: integer("disabled_at", { mode: "number" }),
  },
  (table) => ({
    usersProviderIdentityUnique: uniqueIndex("users_provider_identity_unique").on(
      table.provider,
      table.providerIdentityHash,
    ),
  }),
);

export const sessions = sqliteTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    sessionIdHash: text("session_id_hash").notNull(),
    createdAt: integer("created_at", { mode: "number" }).notNull(),
    lastSeenAt: integer("last_seen_at", { mode: "number" }).notNull(),
    expiresAt: integer("expires_at", { mode: "number" }).notNull(),
    revokedAt: integer("revoked_at", { mode: "number" }),
    rotatedFromSessionHash: text("rotated_from_session_hash"),
    userAgentHash: text("user_agent_hash"),
    ipHash: text("ip_hash"),
  },
  (table) => ({
    sessionsSessionHashUnique: uniqueIndex("sessions_session_hash_unique").on(table.sessionIdHash),
    sessionsUserActiveLookup: index("sessions_user_active_lookup").on(
      table.userId,
      table.expiresAt,
      table.revokedAt,
    ),
  }),
);

export const admissionAttempts = sqliteTable(
  "admission_attempts",
  {
    id: text("id").primaryKey(),
    attemptNonceHash: text("attempt_nonce_hash").notNull(),
    userId: text("user_id").references(() => users.id),
    visitorIdHash: text("visitor_id_hash"),
    ruleVersion: text("rule_version").notNull(),
    questionSetVersion: text("question_set_version").notNull(),
    periodKey: text("period_key").notNull(),
    answersHash: text("answers_hash").notNull(),
    correctCount: integer("correct_count", { mode: "number" }).notNull(),
    totalCount: integer("total_count", { mode: "number" }).notNull(),
    passed: integer("passed", { mode: "boolean" }).notNull(),
    createdAt: integer("created_at", { mode: "number" }).notNull(),
    clientWindowKey: text("client_window_key"),
  },
  (table) => ({
    admissionAttemptsNonceUnique: uniqueIndex("admission_attempts_nonce_unique").on(
      table.attemptNonceHash,
    ),
    admissionAttemptsUserWindowLookup: index("admission_attempts_user_window_lookup").on(
      table.userId,
      table.createdAt,
    ),
    admissionAttemptsVisitorWindowLookup: index("admission_attempts_visitor_window_lookup").on(
      table.visitorIdHash,
      table.createdAt,
    ),
  }),
);

export const admissionGrants = sqliteTable(
  "admission_grants",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    ruleVersion: text("rule_version").notNull(),
    periodKey: text("period_key").notNull(),
    sourceAttemptId: text("source_attempt_id")
      .notNull()
      .references(() => admissionAttempts.id),
    status: text("status", { enum: admissionGrantStatuses }).notNull(),
    grantedAt: integer("granted_at", { mode: "number" }).notNull(),
    expiresAt: integer("expires_at", { mode: "number" }).notNull(),
    revokedAt: integer("revoked_at", { mode: "number" }),
    revokedReason: text("revoked_reason"),
    updatedAt: integer("updated_at", { mode: "number" }).notNull(),
  },
  (table) => ({
    admissionGrantsOneActivePerUserPeriodRule: uniqueIndex(
      "admission_grants_one_active_per_user_period_rule",
    )
      .on(table.userId, table.periodKey, table.ruleVersion)
      .where(sql`status = 'active'`),
    admissionGrantsUserPeriodLookup: index("admission_grants_user_period_lookup").on(
      table.userId,
      table.periodKey,
      table.ruleVersion,
      table.status,
    ),
    admissionGrantsStatusCheck: check(
      "admission_grants_status_check",
      sql`${table.status} in ('active','revoked','expired','superseded_by_rule_change')`,
    ),
  }),
);
