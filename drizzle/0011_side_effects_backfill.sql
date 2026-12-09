-- Decision U: copy the one-per-dose side effects (0009 columns) into side_effects.
-- The old columns stay until a later migration drops them.
INSERT INTO "side_effects" ("user_id", "schedule_id", "scheduled_for", "name", "severity", "created_at")
SELECT "user_id", "schedule_id", "scheduled_for", "side_effect", "side_effect_severity", "updated_at"
FROM "dose_events"
WHERE "side_effect" IS NOT NULL
ON CONFLICT DO NOTHING;
