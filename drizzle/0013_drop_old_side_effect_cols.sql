ALTER TABLE "dose_events" DROP CONSTRAINT "dose_events_side_effect_severity";--> statement-breakpoint
ALTER TABLE "dose_events" DROP COLUMN "side_effect";--> statement-breakpoint
ALTER TABLE "dose_events" DROP COLUMN "side_effect_severity";