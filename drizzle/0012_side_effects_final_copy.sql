-- Decision U: copy side effects logged on the old code after 0011 ran (the deploy gap),
-- right before 0013 drops the old columns. Same statement as 0011; idempotent.
INSERT INTO "side_effects" ("user_id", "schedule_id", "scheduled_for", "name", "severity", "created_at")
SELECT "user_id", "schedule_id", "scheduled_for", "side_effect", "side_effect_severity", "updated_at"
FROM "dose_events"
WHERE "side_effect" IS NOT NULL
ON CONFLICT DO NOTHING;
