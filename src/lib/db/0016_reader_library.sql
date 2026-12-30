CREATE TABLE "LibraryEntry" (
	"profileId" text NOT NULL,
	"novelId" integer NOT NULL,
	"createdAt" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "LibraryEntry_profileId_novelId_pk" PRIMARY KEY("profileId","novelId")
);
--> statement-breakpoint
ALTER TABLE "LibraryEntry" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "ReaderPreferences" (
	"profileId" text PRIMARY KEY NOT NULL,
	"settings" jsonb NOT NULL,
	"version" integer DEFAULT 1 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ReaderPreferences" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "ReadingActivity" (
	"profileId" text NOT NULL,
	"chapterId" integer NOT NULL,
	"lastReadAt" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ReadingActivity_profileId_chapterId_pk" PRIMARY KEY("profileId","chapterId")
);
--> statement-breakpoint
ALTER TABLE "ReadingActivity" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "ReadingProgress" (
	"profileId" text NOT NULL,
	"novelId" integer NOT NULL,
	"chapterId" integer NOT NULL,
	"revisionId" integer NOT NULL,
	"paragraph" integer NOT NULL,
	"anchor" text NOT NULL,
	"percent" integer NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"updatedAt" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ReadingProgress_profileId_novelId_pk" PRIMARY KEY("profileId","novelId"),
	CONSTRAINT "reading_position_bounds" CHECK ("ReadingProgress"."paragraph" >= 0 AND "ReadingProgress"."percent" BETWEEN 0 AND 100 AND "ReadingProgress"."version" > 0)
);
--> statement-breakpoint
ALTER TABLE "ReadingProgress" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "LibraryEntry" ADD CONSTRAINT "LibraryEntry_profileId_Profile_id_fk" FOREIGN KEY ("profileId") REFERENCES "public"."Profile"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "LibraryEntry" ADD CONSTRAINT "LibraryEntry_novelId_Novel_id_fk" FOREIGN KEY ("novelId") REFERENCES "public"."Novel"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ReaderPreferences" ADD CONSTRAINT "ReaderPreferences_profileId_Profile_id_fk" FOREIGN KEY ("profileId") REFERENCES "public"."Profile"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ReadingActivity" ADD CONSTRAINT "ReadingActivity_profileId_Profile_id_fk" FOREIGN KEY ("profileId") REFERENCES "public"."Profile"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ReadingActivity" ADD CONSTRAINT "ReadingActivity_chapterId_Chapter_id_fk" FOREIGN KEY ("chapterId") REFERENCES "public"."Chapter"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ReadingProgress" ADD CONSTRAINT "ReadingProgress_profileId_Profile_id_fk" FOREIGN KEY ("profileId") REFERENCES "public"."Profile"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ReadingProgress" ADD CONSTRAINT "ReadingProgress_novelId_Novel_id_fk" FOREIGN KEY ("novelId") REFERENCES "public"."Novel"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ReadingProgress" ADD CONSTRAINT "ReadingProgress_chapterId_Chapter_id_fk" FOREIGN KEY ("chapterId") REFERENCES "public"."Chapter"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ReadingProgress" ADD CONSTRAINT "ReadingProgress_revisionId_ChapterRevision_id_fk" FOREIGN KEY ("revisionId") REFERENCES "public"."ChapterRevision"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "reading_recent" ON "ReadingProgress" USING btree ("profileId","updatedAt");