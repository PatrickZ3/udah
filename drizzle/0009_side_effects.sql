CREATE TYPE "public"."side_effect_severity" AS ENUM('mild', 'moderate', 'severe');--> statement-breakpoint
ALTER TABLE "dose_events" ADD COLUMN "side_effect" text;--> statement-breakpoint
ALTER TABLE "dose_events" ADD COLUMN "side_effect_severity" "side_effect_severity";--> statement-breakpoint
ALTER TABLE "dose_events" ADD COLUMN "note" text;--> statement-breakpoint
ALTER TABLE "dose_events" ADD CONSTRAINT "dose_events_side_effect_severity" CHECK (("dose_events"."side_effect" is null) = ("dose_events"."side_effect_severity" is null));