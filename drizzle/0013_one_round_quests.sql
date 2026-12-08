CREATE TYPE "public"."quest_status" AS ENUM('pending', 'approved', 'rejected');--> statement-breakpoint
CREATE TABLE "quest_entries" (
	"id" serial PRIMARY KEY NOT NULL,
	"quest_id" integer NOT NULL,
	"ship_id" integer NOT NULL,
	"user_id" integer NOT NULL,
	"status" "quest_status" DEFAULT 'pending' NOT NULL,
	"reviewer_id" integer,
	"reviewed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "quests" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"title" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"sort" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "quests_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "quest_id" integer;--> statement-breakpoint
ALTER TABLE "rounds" ADD COLUMN "config" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "ships" ADD COLUMN "hours_from" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "quest_entries" ADD CONSTRAINT "quest_entries_quest_id_quests_id_fk" FOREIGN KEY ("quest_id") REFERENCES "public"."quests"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quest_entries" ADD CONSTRAINT "quest_entries_ship_id_ships_id_fk" FOREIGN KEY ("ship_id") REFERENCES "public"."ships"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quest_entries" ADD CONSTRAINT "quest_entries_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quest_entries" ADD CONSTRAINT "quest_entries_reviewer_id_users_id_fk" FOREIGN KEY ("reviewer_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "quest_entries_ship_quest" ON "quest_entries" USING btree ("ship_id","quest_id");--> statement-breakpoint
CREATE INDEX "quest_entries_user" ON "quest_entries" USING btree ("user_id");--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "items_quest_id_quests_id_fk" FOREIGN KEY ("quest_id") REFERENCES "public"."quests"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
UPDATE "rounds" SET "config" = '{"baseAcornsPerHour":10,"poolAcornsPerHour":10,"capMultiplier":3,"globalPointsCap":0,"shipMinHours":[5,8,15]}'::jsonb WHERE "number" = 1;--> statement-breakpoint
UPDATE "seasons" SET "config" = "config" || '{"baseAcornsPerHour":15,"poolAcornsPerHour":5,"capMultiplier":2,"globalPointsCap":100,"shipMinHours":[6]}'::jsonb;--> statement-breakpoint
UPDATE "rounds" SET "break_starts_at" = '2027-01-12 05:00:00+00', "break_ends_at" = '2027-01-20 05:00:00+00' WHERE "number" = 2 AND "status" = 'open';--> statement-breakpoint
DELETE FROM "rounds" r WHERE r."number" IN (3, 4) AND r."status" = 'open'
	AND NOT EXISTS (SELECT 1 FROM "ships" WHERE "round_id" = r."id")
	AND NOT EXISTS (SELECT 1 FROM "assignments" WHERE "round_id" = r."id")
	AND NOT EXISTS (SELECT 1 FROM "bugs" WHERE "round_id" = r."id")
	AND NOT EXISTS (SELECT 1 FROM "ledger" WHERE "round_id" = r."id")
	AND NOT EXISTS (SELECT 1 FROM "round_scores" WHERE "round_id" = r."id");--> statement-breakpoint
INSERT INTO "quests" ("slug", "title", "description", "sort") VALUES
	('friend', 'Build with a friend', 'Build a project with a friend. Both of you ship it from your own accounts with your own hours. Pick this quest and say who you built it with in the description.', 1),
	('phone', 'Phone app', 'Build an Android or iOS app people can install, as an APK or on an app store.', 2)
ON CONFLICT ("slug") DO NOTHING;--> statement-breakpoint
INSERT INTO "items" ("name", "blurb", "category", "price", "value_cents", "price_multiplier", "logos", "quest_id", "sort")
SELECT 'Snacks grant', 'A grant for snacks while you and a friend code together.', 'grant', 44, 1000, 1.1, '{}', "id", 0 FROM "quests" WHERE "slug" = 'friend';--> statement-breakpoint
INSERT INTO "items" ("name", "blurb", "category", "price", "value_cents", "price_multiplier", "logos", "quest_id", "sort")
SELECT 'Phone grant', 'A grant toward a phone to test your apps on.', 'grant', 430, 10000, 1.08, '{googleplay,apple}', "id", 0 FROM "quests" WHERE "slug" = 'phone';
