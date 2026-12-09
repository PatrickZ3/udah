CREATE TABLE "rate_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"key" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "rate_events_key_created_at_idx" ON "rate_events" USING btree ("key","created_at");--> statement-breakpoint
CREATE INDEX "rate_events_created_at_idx" ON "rate_events" USING btree ("created_at");