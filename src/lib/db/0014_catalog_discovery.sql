CREATE TYPE "public"."CatalogTermKind" AS ENUM('GENRE', 'TAG', 'WARNING');--> statement-breakpoint
CREATE TYPE "public"."WorkStatus" AS ENUM('UNKNOWN', 'ONGOING', 'COMPLETED', 'HIATUS', 'CANCELLED');--> statement-breakpoint
CREATE TABLE "CatalogTerm" (
	"id" serial PRIMARY KEY NOT NULL,
	"kind" "CatalogTermKind" NOT NULL,
	"label" text NOT NULL,
	"slug" text NOT NULL,
	"createdAt" timestamp (3) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "CatalogTerm" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "NovelCredit" (
	"id" serial PRIMARY KEY NOT NULL,
	"novelId" integer NOT NULL,
	"name" text NOT NULL,
	"role" text NOT NULL,
	"sortOrder" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "NovelCredit" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "NovelSource" (
	"id" serial PRIMARY KEY NOT NULL,
	"novelId" integer NOT NULL,
	"label" text NOT NULL,
	"url" text NOT NULL,
	"sortOrder" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "NovelSource" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "NovelTerm" (
	"novelId" integer NOT NULL,
	"termId" integer NOT NULL,
	"createdAt" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "NovelTerm_novelId_termId_pk" PRIMARY KEY("novelId","termId")
);
--> statement-breakpoint
ALTER TABLE "NovelTerm" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "StaffPick" (
	"novelId" integer PRIMARY KEY NOT NULL,
	"addedBy" text,
	"note" text,
	"displayOrder" integer DEFAULT 0 NOT NULL,
	"createdAt" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp (3) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "StaffPick" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "Novel" ADD COLUMN "originalTitle" text;--> statement-breakpoint
ALTER TABLE "Novel" ADD COLUMN "alternateTitles" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "Novel" ADD COLUMN "originalLanguage" text;--> statement-breakpoint
ALTER TABLE "Novel" ADD COLUMN "workType" text;--> statement-breakpoint
ALTER TABLE "Novel" ADD COLUMN "releaseYear" integer;--> statement-breakpoint
ALTER TABLE "Novel" ADD COLUMN "originalStatus" "WorkStatus" DEFAULT 'UNKNOWN' NOT NULL;--> statement-breakpoint
ALTER TABLE "Novel" ADD COLUMN "translationStatus" "WorkStatus" DEFAULT 'UNKNOWN' NOT NULL;--> statement-breakpoint
ALTER TABLE "Novel" ADD COLUMN "totalChapterCount" integer;--> statement-breakpoint
ALTER TABLE "NovelFollow" ADD COLUMN "createdAt" timestamp (3) with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "NovelCredit" ADD CONSTRAINT "NovelCredit_novelId_Novel_id_fk" FOREIGN KEY ("novelId") REFERENCES "public"."Novel"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "NovelSource" ADD CONSTRAINT "NovelSource_novelId_Novel_id_fk" FOREIGN KEY ("novelId") REFERENCES "public"."Novel"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "NovelTerm" ADD CONSTRAINT "NovelTerm_novelId_Novel_id_fk" FOREIGN KEY ("novelId") REFERENCES "public"."Novel"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "NovelTerm" ADD CONSTRAINT "NovelTerm_termId_CatalogTerm_id_fk" FOREIGN KEY ("termId") REFERENCES "public"."CatalogTerm"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "StaffPick" ADD CONSTRAINT "StaffPick_novelId_Novel_id_fk" FOREIGN KEY ("novelId") REFERENCES "public"."Novel"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "StaffPick" ADD CONSTRAINT "StaffPick_addedBy_Profile_id_fk" FOREIGN KEY ("addedBy") REFERENCES "public"."Profile"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "catalog_term_kind_slug" ON "CatalogTerm" USING btree ("kind","slug");--> statement-breakpoint
CREATE UNIQUE INDEX "catalog_term_kind_label" ON "CatalogTerm" USING btree ("kind","label");--> statement-breakpoint
CREATE UNIQUE INDEX "novel_credit_identity" ON "NovelCredit" USING btree ("novelId","role","name");--> statement-breakpoint
CREATE INDEX "novel_credit_name" ON "NovelCredit" USING btree ("name");--> statement-breakpoint
CREATE UNIQUE INDEX "novel_source_url" ON "NovelSource" USING btree ("novelId","url");--> statement-breakpoint
CREATE INDEX "novel_source_novel" ON "NovelSource" USING btree ("novelId","sortOrder");--> statement-breakpoint
CREATE INDEX "novel_term_term" ON "NovelTerm" USING btree ("termId","novelId");--> statement-breakpoint
CREATE INDEX "staff_pick_order" ON "StaffPick" USING btree ("displayOrder","updatedAt");--> statement-breakpoint
ALTER TABLE "Novel" ADD CONSTRAINT "Novel_release_year_range" CHECK ("Novel"."releaseYear" IS NULL OR "Novel"."releaseYear" BETWEEN 1 AND 9999);--> statement-breakpoint
ALTER TABLE "Novel" ADD CONSTRAINT "Novel_total_chapter_count_nonnegative" CHECK ("Novel"."totalChapterCount" IS NULL OR "Novel"."totalChapterCount" >= 0);