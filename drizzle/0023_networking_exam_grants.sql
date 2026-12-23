INSERT INTO "quests" ("slug", "title", "description", "sort") VALUES
	('study', 'Study app', 'Build an app or site that helps people learn or study something.', 4)
ON CONFLICT ("slug") DO NOTHING;--> statement-breakpoint
INSERT INTO "items" ("name", "blurb", "category", "price", "value_cents", "price_multiplier", "logos", "quest_id", "sort")
SELECT 'Exam fee grant', 'For the SAT, APs, IELTS or whatever exam you have to pay for.', 'grant', 88, 2000, 1.1, '{school,pencil}', "id", 0 FROM "quests" WHERE "slug" = 'study';--> statement-breakpoint
INSERT INTO "items" ("name", "blurb", "category", "price", "value_cents", "price_multiplier", "logos", "sort") VALUES
	('Networking grant', 'Give your phone''s hotspot a break with internet or networking gear.', 'grant', 88, 2000, 1.1, '{ubiquiti,tplink,mikrotik}', 0);
