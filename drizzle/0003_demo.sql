CREATE TABLE "demo_signups" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ip_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "is_anonymous" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "demo_expires_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "demo_signups_ip_hash_created_at_idx" ON "demo_signups" USING btree ("ip_hash","created_at");--> statement-breakpoint
CREATE INDEX "demo_signups_created_at_idx" ON "demo_signups" USING btree ("created_at");