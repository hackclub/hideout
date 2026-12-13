ALTER TABLE "quests" ADD COLUMN "closes_at" timestamp with time zone;--> statement-breakpoint
INSERT INTO "quests" ("slug", "title", "description", "sort", "closes_at") VALUES
	('early', 'Early bird', 'Ship by the end of Dec 31 ET. It counts from when you ship, even if the review comes later.', 0, '2027-01-01 05:00:00+00'),
	('game', 'Make a game', 'Build a game people can play, in the browser or as a download.', 3, NULL)
ON CONFLICT ("slug") DO NOTHING;--> statement-breakpoint
INSERT INTO "items" ("name", "blurb", "category", "price", "value_cents", "price_multiplier", "logos", "quest_id", "sort")
SELECT 'Coffee & energy drinks', 'A grant for coffee or energy drinks, for the early birds.', 'grant', 44, 1000, 1.1, '{coffee,bolt}', "id", 0 FROM "quests" WHERE "slug" = 'early';--> statement-breakpoint
INSERT INTO "items" ("name", "blurb", "category", "price", "value_cents", "price_multiplier", "logos", "quest_id", "sort")
SELECT 'Game grant', 'A stackable grant for games or game dev stuff like assets and tools.', 'grant', 22, 500, 1.1, '{steam,itchdotio,godotengine,unity}', "id", 0 FROM "quests" WHERE "slug" = 'game';--> statement-breakpoint
INSERT INTO "items" ("name", "blurb", "category", "price", "value_cents", "price_multiplier", "logos", "quest_id", "sort")
SELECT 'Steam developer fee', 'Covers the fee to publish your game on Steam.', 'grant', 380, 10000, 0.95, '{steam}', "id", 0 FROM "quests" WHERE "slug" = 'game';--> statement-breakpoint
UPDATE "items" SET "logos" = '{cookie,pizza}' WHERE "name" = 'Snacks grant' AND "logos" = '{}' AND "quest_id" = (SELECT "id" FROM "quests" WHERE "slug" = 'friend');--> statement-breakpoint
UPDATE "items" SET "active" = false WHERE "name" = 'Steam/GOG gift card' AND "quest_id" IS NULL;
