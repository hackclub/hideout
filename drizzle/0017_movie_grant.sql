ALTER TABLE "items" ADD COLUMN "closes_at" timestamp with time zone;--> statement-breakpoint
INSERT INTO "items" ("name", "blurb", "category", "price", "value_cents", "price_multiplier", "logos", "sort", "closes_at") VALUES
	('Movie grant', 'A stackable grant for a movie theater ticket. Order by Jan 7.', 'grant', 44, 1000, 1.1, '{popcorn,movie}', 0, '2027-01-08 05:00:00+00');
