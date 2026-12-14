ALTER TABLE "side_effects" DROP CONSTRAINT "side_effects_dose_fk";
--> statement-breakpoint
ALTER TABLE "side_effects" ADD CONSTRAINT "side_effects_dose_fk" FOREIGN KEY ("schedule_id","scheduled_for") REFERENCES "public"."dose_events"("schedule_id","scheduled_for") ON DELETE cascade ON UPDATE cascade;