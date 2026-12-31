CREATE TABLE "ArchivedComment" (
	"id" integer PRIMARY KEY NOT NULL,
	"novelId" integer NOT NULL,
	"authorNumber" integer NOT NULL,
	"content" text NOT NULL,
	"createdAt" timestamp(3) NOT NULL,
	"updatedAt" timestamp(3) NOT NULL,
	"isHidden" boolean NOT NULL,
	"isEdited" boolean NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ArchivedComment" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "ArchivedComment" ADD CONSTRAINT "ArchivedComment_novelId_Novel_id_fk" FOREIGN KEY ("novelId") REFERENCES "public"."Novel"("id") ON DELETE restrict ON UPDATE cascade;--> statement-breakpoint
CREATE INDEX "ArchivedComment_novel_created_idx" ON "ArchivedComment" USING btree ("novelId","createdAt","id");