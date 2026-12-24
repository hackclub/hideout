ALTER TABLE "noor_ships" ADD COLUMN "beats_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "noor_ships" ADD COLUMN "beats_tries" integer DEFAULT 0 NOT NULL;