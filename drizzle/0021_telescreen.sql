CREATE TABLE "telescreen_reviews" (
	"id" serial PRIMARY KEY NOT NULL,
	"ship_id" integer,
	"assignment_id" integer,
	"project_id" text,
	"state" text,
	"result" text,
	"note" text,
	"deduct_hours" numeric(8, 2),
	"credited_hours" numeric(8, 2),
	"outcome" text,
	"reviewed_at" timestamp with time zone,
	"error" text,
	"synced_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "telescreen_reviews_ship_id_unique" UNIQUE("ship_id"),
	CONSTRAINT "telescreen_reviews_assignment_id_unique" UNIQUE("assignment_id"),
	CONSTRAINT "telescreen_reviews_project_id_unique" UNIQUE("project_id"),
	CONSTRAINT "telescreen_one_target" CHECK (num_nonnulls(ship_id, assignment_id) = 1)
);
--> statement-breakpoint
ALTER TABLE "telescreen_reviews" ADD CONSTRAINT "telescreen_reviews_ship_id_ships_id_fk" FOREIGN KEY ("ship_id") REFERENCES "public"."ships"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "telescreen_reviews" ADD CONSTRAINT "telescreen_reviews_assignment_id_assignments_id_fk" FOREIGN KEY ("assignment_id") REFERENCES "public"."assignments"("id") ON DELETE cascade ON UPDATE no action;