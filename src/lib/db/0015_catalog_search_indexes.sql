CREATE INDEX "Novel_original_title_idx" ON "Novel" USING btree ("originalTitle");--> statement-breakpoint
CREATE INDEX "Novel_alternate_titles_idx" ON "Novel" USING gin ("alternateTitles");--> statement-breakpoint
CREATE INDEX "Novel_translation_status_idx" ON "Novel" USING btree ("translationStatus");--> statement-breakpoint
CREATE INDEX "Novel_original_status_idx" ON "Novel" USING btree ("originalStatus");