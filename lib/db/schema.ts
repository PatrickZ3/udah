import { relations, sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  time,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

// All timestamps are timestamptz stored in UTC (CLAUDE.md: data model).
const timestamptz = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });

// ── Better Auth tables ────────────────────────────────────────────────────────
// Shapes mirror better-auth 1.7's core schema (@better-auth/core getAuthTables).
// JS keys must stay camelCase because the adapter looks fields up by key;
// the database columns are snake_case.

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  // IANA zone; all schedule maths happens in this zone (decision #3).
  timezone: text("timezone").notNull(),
  // "Try the demo" users (Better Auth anonymous plugin); deleted with all their data
  // by the daily cleanup once demo_expires_at has passed (decision #10).
  isAnonymous: boolean("is_anonymous").notNull().default(false),
  demoExpiresAt: timestamptz("demo_expires_at"),
  createdAt: timestamptz("created_at").notNull().defaultNow(),
  updatedAt: timestamptz("updated_at")
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    token: text("token").notNull().unique(),
    expiresAt: timestamptz("expires_at").notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
    updatedAt: timestamptz("updated_at")
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [index("session_user_id_idx").on(t.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamptz("access_token_expires_at"),
    refreshTokenExpiresAt: timestamptz("refresh_token_expires_at"),
    scope: text("scope"),
    // Better Auth stores a scrypt hash here, never the plain password.
    password: text("password"),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
    updatedAt: timestamptz("updated_at")
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [index("account_user_id_idx").on(t.userId)],
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamptz("expires_at").notNull(),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
    updatedAt: timestamptz("updated_at")
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [index("verification_identifier_idx").on(t.identifier)],
);

// ── App tables ────────────────────────────────────────────────────────────────
// Every table carries user_id (cascade on account deletion, decision #17) so
// ownership checks never need a join. Postgres doesn't index FK columns
// automatically, hence the explicit user_id indexes.

const userId = () =>
  text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" });

export const recurrenceKind = pgEnum("recurrence_kind", ["daily", "weekdays", "interval"]);
export const doseStatus = pgEnum("dose_status", ["taken", "skipped"]);
export const reminderKind = pgEnum("reminder_kind", ["due", "follow-up"]);
export const sideEffectSeverity = pgEnum("side_effect_severity", ["mild", "moderate", "severe"]);

export const medications = pgTable(
  "medications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: userId(),
    name: text("name").notNull(),
    strength: text("strength"), // free text as printed on the label, e.g. "500 mg"
    unit: text("unit").notNull().default("tablet"), // tablet | mL | puff …, validated by Zod
    din: text("din"), // Health Canada Drug Identification Number, 8 digits
    instructions: text("instructions"),
    // Supply facts, reset on recount/refill; units left is computed (decision #5).
    supplyCount: numeric("supply_count", { mode: "number" }),
    supplyCountedAt: timestamptz("supply_counted_at"),
    archivedAt: timestamptz("archived_at"), // never hard-delete a medication
    createdAt: timestamptz("created_at").notNull().defaultNow(),
    updatedAt: timestamptz("updated_at")
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    index("medications_user_id_idx").on(t.userId),
    check("medications_din_format", sql`${t.din} ~ '^[0-9]{8}$'`),
    check("medications_supply_pair", sql`(${t.supplyCount} is null) = (${t.supplyCountedAt} is null)`),
  ],
);

/**
 * One row per dose time, versioned: an edit closes the row (effective_to) and
 * inserts a new one, so past occurrences never move (decision #2).
 * time_of_day and the dates are local to user.timezone; expand.ts does the maths.
 */
export const schedules = pgTable(
  "schedules",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: userId(),
    medicationId: uuid("medication_id")
      .notNull()
      .references(() => medications.id, { onDelete: "cascade" }),
    kind: recurrenceKind("kind").notNull(),
    timeOfDay: time("time_of_day").notNull(), // the dose time; for "interval", the anchor
    // The IANA zone this version's wall-clock times are in. Stored per version, so changing
    // the profile zone never moves past doses (it closes these rows and opens new ones).
    timezone: text("timezone").notNull(),
    weekdays: integer("weekdays").array(), // "weekdays" only: 0 = Sunday … 6 = Saturday
    intervalHours: integer("interval_hours"), // "interval" only
    quantity: numeric("quantity", { precision: 6, scale: 2, mode: "number" }).notNull(),
    startDate: date("start_date").notNull(),
    endDate: date("end_date"), // inclusive, optional
    effectiveFrom: timestamptz("effective_from").notNull().defaultNow(),
    effectiveTo: timestamptz("effective_to"), // null = current version
    createdAt: timestamptz("created_at").notNull().defaultNow(),
  },
  (t) => [
    index("schedules_user_id_idx").on(t.userId),
    index("schedules_medication_id_idx").on(t.medicationId),
    check("schedules_quantity_positive", sql`${t.quantity} > 0`),
    check(
      "schedules_kind_fields",
      sql`(${t.kind} = 'weekdays') = (${t.weekdays} is not null)
        and (${t.kind} = 'interval') = (${t.intervalHours} is not null)`,
    ),
    check("schedules_interval_range", sql`${t.intervalHours} between 1 and 24`),
    check("schedules_dates_order", sql`${t.endDate} is null or ${t.endDate} >= ${t.startDate}`),
  ],
);

/**
 * Only explicit user actions write here (core rule 2). No row = unconfirmed.
 * The key is the occurrence itself, so logging is always an upsert.
 */
export const doseEvents = pgTable(
  "dose_events",
  {
    userId: userId(),
    scheduleId: uuid("schedule_id")
      .notNull()
      .references(() => schedules.id, { onDelete: "cascade" }),
    scheduledFor: timestamptz("scheduled_for").notNull(),
    status: doseStatus("status").notNull(),
    takenAt: timestamptz("taken_at"), // what the user reports; null when skipped
    skipReason: text("skip_reason"),
    // Deprecated (decision U): side effects moved to `side_effects`. Nothing reads or writes these;
    // they're dropped in a later migration, once production no longer runs code that uses them.
    sideEffect: text("side_effect"),
    sideEffectSeverity: sideEffectSeverity("side_effect_severity"),
    note: text("note"), // "Note for your doctor", with or without a side effect
    createdAt: timestamptz("created_at").notNull().defaultNow(),
    updatedAt: timestamptz("updated_at")
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    primaryKey({ columns: [t.scheduleId, t.scheduledFor] }),
    index("dose_events_user_scheduled_idx").on(t.userId, t.scheduledFor),
    check("dose_events_taken_at", sql`(${t.status} = 'taken') = (${t.takenAt} is not null)`),
    check("dose_events_side_effect_severity", sql`(${t.sideEffect} is null) = (${t.sideEffectSeverity} is null)`),
  ],
);

/**
 * Self-reported side effects of one dose (decision U): one row per symptom, never diagnosed.
 * Hangs off the dose record, so Undo / Remove this record deletes them with it.
 */
export const sideEffects = pgTable(
  "side_effects",
  {
    userId: userId(),
    scheduleId: uuid("schedule_id").notNull(),
    scheduledFor: timestamptz("scheduled_for").notNull(),
    name: text("name").notNull(), // a preset chip or the user's own words
    severity: sideEffectSeverity("severity").notNull(),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.scheduleId, t.scheduledFor, t.name] }),
    foreignKey({ name: "side_effects_dose_fk", columns: [t.scheduleId, t.scheduledFor], foreignColumns: [doseEvents.scheduleId, doseEvents.scheduledFor] }).onDelete("cascade"),
    index("side_effects_user_scheduled_idx").on(t.userId, t.scheduledFor),
  ],
);

/** Snooze never touches dose_events; this only tells the dispatcher when to ping (decision A). */
export const doseSnoozes = pgTable(
  "dose_snoozes",
  {
    userId: userId(),
    scheduleId: uuid("schedule_id")
      .notNull()
      .references(() => schedules.id, { onDelete: "cascade" }),
    scheduledFor: timestamptz("scheduled_for").notNull(),
    snoozedUntil: timestamptz("snoozed_until").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.scheduleId, t.scheduledFor] }),
    index("dose_snoozes_user_id_idx").on(t.userId),
  ],
);

/** One row per user, created with the user; column defaults are the app defaults. */
export const userSettings = pgTable("user_settings", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  missedAfterMin: integer("missed_after_min").notNull().default(120),
  followupAfterMin: integer("followup_after_min").notNull().default(30),
  refillAlertDays: integer("refill_alert_days").notNull().default(7),
  // Local to user.timezone; may wrap midnight (22:00–07:00). Both null = off.
  quietHoursStart: time("quiet_hours_start"),
  quietHoursEnd: time("quiet_hours_end"),
  soundEnabled: boolean("sound_enabled").notNull().default(true), // success chime on "Taken"
  updatedAt: timestamptz("updated_at")
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export const pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: userId(),
    endpoint: text("endpoint").notNull().unique(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    userAgent: text("user_agent"), // so Settings can label "iPhone · Safari"
    createdAt: timestamptz("created_at").notNull().defaultNow(),
  },
  (t) => [index("push_subscriptions_user_id_idx").on(t.userId)],
);

/** What was actually sent; the key makes a double send impossible (core rule 6). */
export const reminderLog = pgTable(
  "reminder_log",
  {
    userId: userId(),
    scheduleId: uuid("schedule_id")
      .notNull()
      .references(() => schedules.id, { onDelete: "cascade" }),
    scheduledFor: timestamptz("scheduled_for").notNull(),
    kind: reminderKind("kind").notNull(),
    sentAt: timestamptz("sent_at").notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.scheduleId, t.scheduledFor, t.kind] }),
    index("reminder_log_user_id_idx").on(t.userId),
  ],
);

// Relations only power db.query.*.findMany({ with }); they don't change the database.
export const medicationsRelations = relations(medications, ({ many }) => ({ schedules: many(schedules) }));
export const schedulesRelations = relations(schedules, ({ one }) => ({
  medication: one(medications, { fields: [schedules.medicationId], references: [medications.id] }),
}));

/**
 * Rate-limit hits for the demo, sign-in and sign-up (decision #11, refined in S): one row per
 * hit, keyed by scope + an HMAC of the IP or email, never the raw value. Rows older than 24 h
 * (the longest window) are deleted by the daily cleanup. No user_id: hits aren't tied to users.
 */
export const rateEvents = pgTable(
  "rate_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    key: text("key").notNull(),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
  },
  (t) => [index("rate_events_key_created_at_idx").on(t.key, t.createdAt), index("rate_events_created_at_idx").on(t.createdAt)],
);
