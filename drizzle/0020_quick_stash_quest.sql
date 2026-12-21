ALTER TYPE "public"."ledger_reason" ADD VALUE 'flat_hours';--> statement-breakpoint
ALTER TABLE "quests" ADD COLUMN "flat_acorns_per_hour" numeric(8, 2);--> statement-breakpoint
ALTER TABLE "quests" ADD COLUMN "min_hours" numeric(8, 2);--> statement-breakpoint
INSERT INTO "quests" ("slug", "title", "description", "sort", "flat_acorns_per_hour", "min_hours") VALUES
	('quick-stash', 'Quick Stash', 'Ship with just 1 hour for a flat 20 acorns per hour. One time only.', 0, 20, 1)
ON CONFLICT ("slug") DO NOTHING;
