CREATE TYPE "public"."RevisionState" AS ENUM('DRAFT', 'IN_REVIEW', 'CHANGES_REQUESTED', 'APPROVED', 'IMPORTED');--> statement-breakpoint
CREATE TABLE "RevisionReview" (
	"revisionId" integer PRIMARY KEY NOT NULL,
	"version" integer NOT NULL,
	"reviewerId" text,
	"approved" boolean NOT NULL,
	"note" text,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "change_note" CHECK ("RevisionReview"."approved" OR nullif(btrim("RevisionReview"."note"), '') IS NOT NULL)
);
--> statement-breakpoint
ALTER TABLE "RevisionReview" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "ChapterRevision" ADD COLUMN "contributors" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "ChapterRevision" ADD COLUMN "sourceRef" text;--> statement-breakpoint
ALTER TABLE "ChapterRevision" ADD COLUMN "state" "RevisionState" DEFAULT 'DRAFT' NOT NULL;--> statement-breakpoint
ALTER TABLE "ChapterRevision" ADD COLUMN "selected" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "ChapterRevision" ADD COLUMN "live" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "RevisionReview" ADD CONSTRAINT "RevisionReview_revisionId_ChapterRevision_id_fk" FOREIGN KEY ("revisionId") REFERENCES "public"."ChapterRevision"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "RevisionReview" ADD CONSTRAINT "RevisionReview_reviewerId_Profile_id_fk" FOREIGN KEY ("reviewerId") REFERENCES "public"."Profile"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "one_live_revision" ON "ChapterRevision" USING btree ("chapterId") WHERE "ChapterRevision"."live";--> statement-breakpoint
CREATE UNIQUE INDEX "one_selected_revision" ON "ChapterRevision" USING btree ("chapterId") WHERE "ChapterRevision"."selected";--> statement-breakpoint
CREATE UNIQUE INDEX "one_working_revision" ON "ChapterRevision" USING btree ("chapterId") WHERE "ChapterRevision"."state" IN ('DRAFT', 'IN_REVIEW');--> statement-breakpoint
ALTER TABLE "ChapterRevision" ADD CONSTRAINT "selected_approved" CHECK (NOT "ChapterRevision"."selected" OR "ChapterRevision"."state" = 'APPROVED');--> statement-breakpoint
ALTER TABLE "ChapterRevision" ADD CONSTRAINT "live_approved" CHECK (NOT "ChapterRevision"."live" OR "ChapterRevision"."state" IN ('APPROVED','IMPORTED'));
--> statement-breakpoint
-- Milestone 2 wrote at most one private working copy per chapter. If the
-- legacy publisher released the original in the meantime, keep BOTH texts.
UPDATE public."ChapterRevision" r SET
  "contributors" = array_remove(ARRAY[r."authorId"], NULL),
  "state" = (CASE WHEN r."submittedAt" IS NULL THEN 'DRAFT' ELSE 'IN_REVIEW' END)::public."RevisionState",
  "number" = CASE WHEN c."publishedAt" IS NOT NULL THEN 2 ELSE 1 END
FROM public."Chapter" c WHERE c.id = r."chapterId";
--> statement-breakpoint
INSERT INTO public."ChapterRevision" ("chapterId", title, markdown, state, live, "updatedAt")
SELECT c.id, c.title, t.markdown,
  (CASE WHEN c."publishedAt" IS NULL THEN 'DRAFT' ELSE 'IMPORTED' END)::public."RevisionState",
  c."publishedAt" IS NOT NULL, c."updatedAt" AT TIME ZONE 'UTC'
FROM public."Chapter" c JOIN public."RichText" t ON c."richTextId" = t.id
ON CONFLICT ("chapterId","number") DO NOTHING;
--> statement-breakpoint
-- Rehearsal and CLI imports happen after migrations. Defer until commit so
-- explicit drafts and data-only restores can provide their own history.
CREATE FUNCTION public.seed_chapter_revision() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  INSERT INTO public."ChapterRevision" ("chapterId", title, markdown, state, live, "updatedAt")
  SELECT c.id, c.title, t.markdown,
    (CASE WHEN c."publishedAt" IS NULL THEN 'DRAFT' ELSE 'IMPORTED' END)::public."RevisionState",
    c."publishedAt" IS NOT NULL, c."updatedAt" AT TIME ZONE 'UTC'
  FROM public."Chapter" c JOIN public."RichText" t ON c."richTextId" = t.id
  WHERE c.id = NEW.id AND NOT EXISTS (
    SELECT 1 FROM public."ChapterRevision" r WHERE r."chapterId" = c.id
  );
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER seed_chapter_revision AFTER INSERT ON public."Chapter"
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.seed_chapter_revision();
--> statement-breakpoint
CREATE FUNCTION public.protect_revision() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF (NEW.id, NEW."chapterId", NEW.number) IS DISTINCT FROM (OLD.id, OLD."chapterId", OLD.number)
     OR (OLD.state <> 'DRAFT' AND (
       (NEW.title, NEW.markdown, NEW."sourceRef", NEW.version, NEW."submittedAt", NEW.contributors)
       IS DISTINCT FROM
       (OLD.title, OLD.markdown, OLD."sourceRef", OLD.version, OLD."submittedAt", OLD.contributors)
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
--> statement-breakpoint
CREATE TRIGGER protect_revision BEFORE UPDATE ON public."ChapterRevision"
FOR EACH ROW EXECUTE FUNCTION public.protect_revision();
