ALTER TABLE "bugs" DROP CONSTRAINT "bugs_pr_url_unique";--> statement-breakpoint
CREATE UNIQUE INDEX "bugs_pr_url_live" ON "bugs" USING btree ("pr_url") WHERE status <> 'withdrawn';