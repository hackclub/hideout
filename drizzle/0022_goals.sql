CREATE TYPE "public"."goal_status" AS ENUM('open', 'shipped', 'won', 'missed', 'cancelled', 'rejected');--> statement-breakpoint
ALTER TYPE "public"."ledger_reason" ADD VALUE 'goal_stake';--> statement-breakpoint
ALTER TYPE "public"."ledger_reason" ADD VALUE 'goal_win';--> statement-breakpoint
CREATE TABLE "goals" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"project_id" integer NOT NULL,
	"ship_id" integer,
	"hours" integer NOT NULL,
	"stake" integer NOT NULL,
	"multiplier" numeric(3, 2) NOT NULL,
	"deadline" timestamp with time zone NOT NULL,
	"status" "goal_status" DEFAULT 'open' NOT NULL,
	"tracked_hours" numeric(8, 2),
	"bonus" numeric(8, 2),
	"shipped_at" timestamp with time zone,
	"settled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "goals_ship_id_unique" UNIQUE("ship_id")
);
--> statement-breakpoint
ALTER TABLE "goals" ADD CONSTRAINT "goals_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goals" ADD CONSTRAINT "goals_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goals" ADD CONSTRAINT "goals_ship_id_ships_id_fk" FOREIGN KEY ("ship_id") REFERENCES "public"."ships"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "goals_project" ON "goals" USING btree ("project_id");--> statement-breakpoint
CREATE UNIQUE INDEX "goals_one_open" ON "goals" USING btree ("user_id") WHERE status = 'open';