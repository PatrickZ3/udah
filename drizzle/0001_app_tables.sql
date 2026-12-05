CREATE TYPE "public"."dose_status" AS ENUM('taken', 'skipped');--> statement-breakpoint
CREATE TYPE "public"."recurrence_kind" AS ENUM('daily', 'weekdays', 'interval');--> statement-breakpoint
CREATE TYPE "public"."reminder_kind" AS ENUM('due', 'follow-up');--> statement-breakpoint
CREATE TABLE "dose_events" (
	"user_id" text NOT NULL,
	"schedule_id" uuid NOT NULL,
	"scheduled_for" timestamp with time zone NOT NULL,
	"status" "dose_status" NOT NULL,
	"taken_at" timestamp with time zone,
	"skip_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "dose_events_schedule_id_scheduled_for_pk" PRIMARY KEY("schedule_id","scheduled_for"),
	CONSTRAINT "dose_events_taken_at" CHECK (("dose_events"."status" = 'taken') = ("dose_events"."taken_at" is not null))
);
--> statement-breakpoint
CREATE TABLE "dose_snoozes" (
	"user_id" text NOT NULL,
	"schedule_id" uuid NOT NULL,
	"scheduled_for" timestamp with time zone NOT NULL,
	"snoozed_until" timestamp with time zone NOT NULL,
	CONSTRAINT "dose_snoozes_schedule_id_scheduled_for_pk" PRIMARY KEY("schedule_id","scheduled_for")
);
--> statement-breakpoint
CREATE TABLE "medications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"strength" text,
	"unit" text DEFAULT 'tablet' NOT NULL,
	"din" text,
	"instructions" text,
	"supply_count" numeric,
	"supply_counted_at" timestamp with time zone,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "medications_din_format" CHECK ("medications"."din" ~ '^[0-9]{8}$'),
	CONSTRAINT "medications_supply_pair" CHECK (("medications"."supply_count" is null) = ("medications"."supply_counted_at" is null))
);
--> statement-breakpoint
CREATE TABLE "push_subscriptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"endpoint" text NOT NULL,
	"p256dh" text NOT NULL,
	"auth" text NOT NULL,
	"user_agent" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "push_subscriptions_endpoint_unique" UNIQUE("endpoint")
);
--> statement-breakpoint
CREATE TABLE "reminder_log" (
	"user_id" text NOT NULL,
	"schedule_id" uuid NOT NULL,
	"scheduled_for" timestamp with time zone NOT NULL,
	"kind" "reminder_kind" NOT NULL,
	"sent_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reminder_log_schedule_id_scheduled_for_kind_pk" PRIMARY KEY("schedule_id","scheduled_for","kind")
);
--> statement-breakpoint
CREATE TABLE "schedules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"medication_id" uuid NOT NULL,
	"kind" "recurrence_kind" NOT NULL,
	"time_of_day" time NOT NULL,
	"weekdays" integer[],
	"interval_hours" integer,
	"quantity" numeric(6, 2) NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date,
	"effective_from" timestamp with time zone DEFAULT now() NOT NULL,
	"effective_to" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "schedules_quantity_positive" CHECK ("schedules"."quantity" > 0),
	CONSTRAINT "schedules_kind_fields" CHECK (("schedules"."kind" = 'weekdays') = ("schedules"."weekdays" is not null)
        and ("schedules"."kind" = 'interval') = ("schedules"."interval_hours" is not null)),
	CONSTRAINT "schedules_interval_range" CHECK ("schedules"."interval_hours" between 1 and 24),
	CONSTRAINT "schedules_dates_order" CHECK ("schedules"."end_date" is null or "schedules"."end_date" >= "schedules"."start_date")
);
--> statement-breakpoint
CREATE TABLE "user_settings" (
	"user_id" text PRIMARY KEY NOT NULL,
	"missed_after_min" integer DEFAULT 120 NOT NULL,
	"followup_after_min" integer DEFAULT 30 NOT NULL,
	"refill_alert_days" integer DEFAULT 7 NOT NULL,
	"quiet_hours_start" time,
	"quiet_hours_end" time,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "dose_events" ADD CONSTRAINT "dose_events_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dose_events" ADD CONSTRAINT "dose_events_schedule_id_schedules_id_fk" FOREIGN KEY ("schedule_id") REFERENCES "public"."schedules"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dose_snoozes" ADD CONSTRAINT "dose_snoozes_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dose_snoozes" ADD CONSTRAINT "dose_snoozes_schedule_id_schedules_id_fk" FOREIGN KEY ("schedule_id") REFERENCES "public"."schedules"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "medications" ADD CONSTRAINT "medications_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscriptions_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reminder_log" ADD CONSTRAINT "reminder_log_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reminder_log" ADD CONSTRAINT "reminder_log_schedule_id_schedules_id_fk" FOREIGN KEY ("schedule_id") REFERENCES "public"."schedules"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schedules" ADD CONSTRAINT "schedules_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schedules" ADD CONSTRAINT "schedules_medication_id_medications_id_fk" FOREIGN KEY ("medication_id") REFERENCES "public"."medications"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_settings" ADD CONSTRAINT "user_settings_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "dose_events_user_scheduled_idx" ON "dose_events" USING btree ("user_id","scheduled_for");--> statement-breakpoint
CREATE INDEX "dose_snoozes_user_id_idx" ON "dose_snoozes" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "medications_user_id_idx" ON "medications" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "push_subscriptions_user_id_idx" ON "push_subscriptions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "reminder_log_user_id_idx" ON "reminder_log" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "schedules_user_id_idx" ON "schedules" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "schedules_medication_id_idx" ON "schedules" USING btree ("medication_id");