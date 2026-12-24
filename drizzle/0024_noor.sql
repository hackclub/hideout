CREATE TABLE "noor_events" (
	"id" serial PRIMARY KEY NOT NULL,
	"event_id" text NOT NULL,
	"payload" jsonb NOT NULL,
	"done_at" timestamp with time zone,
	"outcome" text,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "noor_events_event_id_unique" UNIQUE("event_id")
);
--> statement-breakpoint
CREATE TABLE "noor_ships" (
	"ship_id" integer PRIMARY KEY NOT NULL,
	"shipped_at" timestamp with time zone NOT NULL,
	"noor_id" text,
	"open" boolean DEFAULT false NOT NULL,
	"error" text,
	"synced_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "noor_ships" ADD CONSTRAINT "noor_ships_ship_id_ships_id_fk" FOREIGN KEY ("ship_id") REFERENCES "public"."ships"("id") ON DELETE cascade ON UPDATE no action;