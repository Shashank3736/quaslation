CREATE TYPE "public"."DeliveryChannel" AS ENUM('CACHE', 'DISCORD');--> statement-breakpoint
CREATE TYPE "public"."DeliveryState" AS ENUM('PENDING', 'SENDING', 'CONFIRMED', 'UNCERTAIN', 'DISABLED');--> statement-breakpoint
CREATE TYPE "public"."ReleaseKind" AS ENUM('MEMBERS', 'PUBLIC', 'CORRECTION');--> statement-breakpoint
CREATE TABLE "ChapterRelease" (
	"chapterId" integer PRIMARY KEY NOT NULL,
	"scheduledAt" timestamp (3) with time zone,
	"releasedAt" timestamp (3) with time zone,
	"publicAt" timestamp (3) with time zone,
	"unlockedAt" timestamp (3) with time zone,
	"revisedAt" timestamp (3) with time zone,
	"delayDays" integer DEFAULT 7 NOT NULL,
	"historical" boolean DEFAULT false NOT NULL,
	CONSTRAINT "valid_delay" CHECK ("ChapterRelease"."delayDays" >= 0),
	CONSTRAINT "release_dates" CHECK (("ChapterRelease"."releasedAt" is null) = ("ChapterRelease"."publicAt" is null) AND
	  ("ChapterRelease"."publicAt" >= "ChapterRelease"."releasedAt") AND ("ChapterRelease"."unlockedAt" is null OR "ChapterRelease"."publicAt" is not null))
);
--> statement-breakpoint
ALTER TABLE "ChapterRelease" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "Notification" (
	"id" serial PRIMARY KEY NOT NULL,
	"profileId" text NOT NULL,
	"novelId" integer NOT NULL,
	"batch" uuid NOT NULL,
	"createdAt" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"readAt" timestamp (3) with time zone
);
--> statement-breakpoint
ALTER TABLE "Notification" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "NotificationDelivery" (
	"id" serial PRIMARY KEY NOT NULL,
	"eventId" integer NOT NULL,
	"channel" "DeliveryChannel" NOT NULL,
	"status" "DeliveryState" DEFAULT 'PENDING' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"nextAttempt" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"confirmedAt" timestamp (3) with time zone,
	"detail" text
);
--> statement-breakpoint
ALTER TABLE "NotificationDelivery" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "NovelFollow" (
	"profileId" text NOT NULL,
	"novelId" integer NOT NULL,
	CONSTRAINT "NovelFollow_novelId_profileId_pk" PRIMARY KEY("novelId","profileId")
);
--> statement-breakpoint
ALTER TABLE "NovelFollow" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "ReleaseEvent" (
	"id" serial PRIMARY KEY NOT NULL,
	"chapterId" integer NOT NULL,
	"batch" uuid NOT NULL,
	"kind" "ReleaseKind" NOT NULL,
	"occurredAt" timestamp (3) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ReleaseEvent" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "Comment" ADD COLUMN "chapterId" integer;--> statement-breakpoint
ALTER TABLE "ChapterRelease" ADD CONSTRAINT "ChapterRelease_chapterId_Chapter_id_fk" FOREIGN KEY ("chapterId") REFERENCES "public"."Chapter"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_profileId_Profile_id_fk" FOREIGN KEY ("profileId") REFERENCES "public"."Profile"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_novelId_Novel_id_fk" FOREIGN KEY ("novelId") REFERENCES "public"."Novel"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "NotificationDelivery" ADD CONSTRAINT "NotificationDelivery_eventId_ReleaseEvent_id_fk" FOREIGN KEY ("eventId") REFERENCES "public"."ReleaseEvent"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "NovelFollow" ADD CONSTRAINT "NovelFollow_profileId_Profile_id_fk" FOREIGN KEY ("profileId") REFERENCES "public"."Profile"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "NovelFollow" ADD CONSTRAINT "NovelFollow_novelId_Novel_id_fk" FOREIGN KEY ("novelId") REFERENCES "public"."Novel"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ReleaseEvent" ADD CONSTRAINT "ReleaseEvent_chapterId_Chapter_id_fk" FOREIGN KEY ("chapterId") REFERENCES "public"."Chapter"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "release_due" ON "ChapterRelease" USING btree ("scheduledAt") WHERE "ChapterRelease"."releasedAt" is null;--> statement-breakpoint
CREATE INDEX "unlock_due" ON "ChapterRelease" USING btree ("publicAt") WHERE "ChapterRelease"."unlockedAt" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "inbox_batch" ON "Notification" USING btree ("profileId","batch");--> statement-breakpoint
CREATE INDEX "inbox_recent" ON "Notification" USING btree ("profileId","createdAt");--> statement-breakpoint
CREATE UNIQUE INDEX "delivery_event_channel" ON "NotificationDelivery" USING btree ("eventId","channel");--> statement-breakpoint
CREATE INDEX "delivery_due" ON "NotificationDelivery" USING btree ("channel","status","nextAttempt");--> statement-breakpoint
CREATE UNIQUE INDEX "release_audience" ON "ReleaseEvent" USING btree ("chapterId","kind") WHERE "ReleaseEvent"."kind" <> 'CORRECTION';--> statement-breakpoint
CREATE INDEX "release_batch" ON "ReleaseEvent" USING btree ("batch");--> statement-breakpoint
ALTER TABLE "Comment" ADD CONSTRAINT "Comment_chapterId_Chapter_id_fk" FOREIGN KEY ("chapterId") REFERENCES "public"."Chapter"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "Comment_chapter_idx" ON "Comment" USING btree ("chapterId");
--> statement-breakpoint
-- Legacy values are wall-clock timestamps. Confirm the source zone before
-- importing. Configure the same overrides for the migration and copy sessions.
CREATE FUNCTION public.import_release(p_id integer, p_date timestamp, p_gated boolean)
RETURNS void LANGUAGE plpgsql SET search_path = pg_catalog AS $$
DECLARE
  zone_name text := coalesce(nullif(current_setting('quaslation.legacy_zone', true), ''), 'UTC');
  days integer := CASE WHEN p_gated THEN coalesce(nullif(current_setting('quaslation.delay_days', true), '')::integer, 7) ELSE 0 END;
  released timestamptz := p_date AT TIME ZONE zone_name;
  deadline timestamptz := released + days * interval '24 hours';
BEGIN
  IF released > now() THEN
    RAISE EXCEPTION 'Future legacy release for chapter %. Verify source time zone before import.', p_id;
  END IF;
  INSERT INTO public."ChapterRelease"
    ("chapterId","releasedAt","publicAt","unlockedAt","delayDays",historical)
  VALUES (p_id, released, deadline, CASE WHEN deadline <= now() THEN deadline END, days, true)
  ON CONFLICT DO NOTHING;
END;
$$;
--> statement-breakpoint
SELECT public.import_release(id, "publishedAt", premium) FROM public."Chapter"
WHERE "publishedAt" IS NOT NULL;
--> statement-breakpoint
CREATE FUNCTION public.seed_chapter_release() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF NEW."publishedAt" IS NOT NULL AND NOT EXISTS
    (SELECT 1 FROM public."ChapterRelease" WHERE "chapterId" = NEW.id) THEN
    PERFORM public.import_release(NEW.id, NEW."publishedAt", NEW.premium);
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER seed_chapter_release AFTER INSERT ON public."Chapter"
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.seed_chapter_release();
