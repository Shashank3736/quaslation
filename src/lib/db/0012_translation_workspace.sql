CREATE TYPE "public"."TranslationProviderKind" AS ENUM('GEMINI', 'GRADIO', 'OPENAI_COMPATIBLE', 'CUSTOM');--> statement-breakpoint
CREATE TABLE "NovelGlossary" (
	"id" serial PRIMARY KEY NOT NULL,
	"novelId" integer NOT NULL,
	"sourceTerm" varchar(300) NOT NULL,
	"preferredTranslation" varchar(300) NOT NULL,
	"note" varchar(1000),
	"updatedBy" text,
	"updatedAt" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "novel_glossary_nonempty" CHECK (length(btrim("NovelGlossary"."sourceTerm")) > 0 AND length(btrim("NovelGlossary"."preferredTranslation")) > 0)
);
--> statement-breakpoint
ALTER TABLE "NovelGlossary" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "TranslationProvider" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(100) NOT NULL,
	"kind" "TranslationProviderKind" NOT NULL,
	"endpoint" text,
	"model" varchar(200),
	"credentialEnv" varchar(100),
	"dailyRequestsPerTranslator" integer DEFAULT 40 NOT NULL,
	"dailyCharacters" integer DEFAULT 1000000 NOT NULL,
	"enabled" boolean DEFAULT false NOT NULL,
	"updatedAt" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "translation_provider_request_limit" CHECK ("TranslationProvider"."dailyRequestsPerTranslator" BETWEEN 1 AND 10000),
	CONSTRAINT "translation_provider_character_limit" CHECK ("TranslationProvider"."dailyCharacters" BETWEEN 1 AND 100000000)
);
--> statement-breakpoint
ALTER TABLE "TranslationProvider" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "TranslationUsage" (
	"requestId" uuid PRIMARY KEY NOT NULL,
	"providerId" integer NOT NULL,
	"contributorId" text,
	"novelId" integer NOT NULL,
	"inputCharacters" integer NOT NULL,
	"state" varchar(12) DEFAULT 'RESERVED' NOT NULL,
	"createdAt" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"completedAt" timestamp (3) with time zone,
	CONSTRAINT "translation_usage_characters" CHECK ("TranslationUsage"."inputCharacters" BETWEEN 1 AND 200000),
	CONSTRAINT "translation_usage_state" CHECK ("TranslationUsage"."state" IN ('RESERVED','SUCCEEDED','FAILED'))
);
--> statement-breakpoint
ALTER TABLE "TranslationUsage" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "ChapterRevision" ADD COLUMN "sourceText" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "NovelGlossary" ADD CONSTRAINT "NovelGlossary_novelId_Novel_id_fk" FOREIGN KEY ("novelId") REFERENCES "public"."Novel"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "NovelGlossary" ADD CONSTRAINT "NovelGlossary_updatedBy_Profile_id_fk" FOREIGN KEY ("updatedBy") REFERENCES "public"."Profile"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "TranslationUsage" ADD CONSTRAINT "TranslationUsage_providerId_TranslationProvider_id_fk" FOREIGN KEY ("providerId") REFERENCES "public"."TranslationProvider"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "TranslationUsage" ADD CONSTRAINT "TranslationUsage_contributorId_Profile_id_fk" FOREIGN KEY ("contributorId") REFERENCES "public"."Profile"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "TranslationUsage" ADD CONSTRAINT "TranslationUsage_novelId_Novel_id_fk" FOREIGN KEY ("novelId") REFERENCES "public"."Novel"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "novel_glossary_source" ON "NovelGlossary" USING btree ("novelId","sourceTerm");--> statement-breakpoint
CREATE INDEX "novel_glossary_novel" ON "NovelGlossary" USING btree ("novelId");--> statement-breakpoint
CREATE UNIQUE INDEX "translation_provider_name" ON "TranslationProvider" USING btree ("name");--> statement-breakpoint
CREATE INDEX "translation_usage_daily" ON "TranslationUsage" USING btree ("providerId","createdAt");--> statement-breakpoint
CREATE INDEX "translation_usage_contributor_daily" ON "TranslationUsage" USING btree ("providerId","contributorId","createdAt");
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.protect_revision() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF (NEW.id, NEW."chapterId", NEW.number) IS DISTINCT FROM (OLD.id, OLD."chapterId", OLD.number)
     OR (OLD.state <> 'DRAFT' AND (
       (NEW.title, NEW.markdown, NEW."sourceText", NEW."sourceRef", NEW.version, NEW."submittedAt", NEW.contributors)
       IS DISTINCT FROM
       (OLD.title, OLD.markdown, OLD."sourceText", OLD."sourceRef", OLD.version, OLD."submittedAt", OLD.contributors)
       OR (NEW."authorId" IS NOT NULL AND NEW."authorId" IS DISTINCT FROM OLD."authorId")
     )) THEN
    RAISE EXCEPTION 'Submitted revision content is immutable';
  END IF;
  IF NEW.state <> OLD.state AND NOT (
    (OLD.state = 'DRAFT' AND NEW.state = 'IN_REVIEW') OR
    (OLD.state = 'IN_REVIEW' AND NEW.state IN ('APPROVED','CHANGES_REQUESTED') AND EXISTS (
      SELECT 1 FROM public."RevisionReview" rr
      WHERE rr."revisionId" = NEW.id AND rr.version = NEW.version AND rr.approved = (NEW.state = 'APPROVED')
    ))
  ) THEN
    RAISE EXCEPTION 'Invalid revision transition';
  END IF;
  RETURN NEW;
END;
$$;
