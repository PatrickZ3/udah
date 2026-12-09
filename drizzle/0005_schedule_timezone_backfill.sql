-- Custom migration (drizzle-kit generate --custom): existing schedule versions were always
-- expanded in their owner's profile zone, so that is the zone they were written in.
UPDATE "schedules" SET "timezone" = "user"."timezone" FROM "user" WHERE "schedules"."user_id" = "user"."id" AND "schedules"."timezone" IS NULL;
