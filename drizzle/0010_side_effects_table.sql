CREATE TABLE "side_effects" (
	"user_id" text NOT NULL,
	"schedule_id" uuid NOT NULL,
	"scheduled_for" timestamp with time zone NOT NULL,
	"name" text NOT NULL,
	"severity" "side_effect_severity" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "side_effects_schedule_id_scheduled_for_name_pk" PRIMARY KEY("schedule_id","scheduled_for","name")
);
--> statement-breakpoint
ALTER TABLE "side_effects" ADD CONSTRAINT "side_effects_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "side_effects" ADD CONSTRAINT "side_effects_dose_fk" FOREIGN KEY ("schedule_id","scheduled_for") REFERENCES "public"."dose_events"("schedule_id","scheduled_for") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "side_effects_user_scheduled_idx" ON "side_effects" USING btree ("user_id","scheduled_for");