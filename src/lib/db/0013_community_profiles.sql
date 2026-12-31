CREATE TYPE "public"."ModerationKind" AS ENUM('HIDE', 'RESTORE', 'DELETE', 'REMOVE_RATING', 'RESOLVE_REPORT', 'DISMISS_REPORT');--> statement-breakpoint
CREATE TYPE "public"."ReactionKind" AS ENUM('LIKE', 'LOVE', 'LAUGH', 'WOW');--> statement-breakpoint
CREATE TYPE "public"."ReportReason" AS ENUM('SPOILER', 'HARASSMENT', 'SPAM', 'OTHER');--> statement-breakpoint
CREATE TYPE "public"."ReportState" AS ENUM('OPEN', 'RESOLVED', 'DISMISSED');--> statement-breakpoint
CREATE TYPE "public"."ReportTarget" AS ENUM('COMMENT', 'REVIEW');--> statement-breakpoint
CREATE TABLE "CommentReaction" (
	"commentId" integer NOT NULL,
	"profileId" text NOT NULL,
	"kind" "ReactionKind" NOT NULL,
	"createdAt" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "CommentReaction_commentId_profileId_pk" PRIMARY KEY("commentId","profileId")
);
--> statement-breakpoint
ALTER TABLE "CommentReaction" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "CommunityReport" (
	"id" serial PRIMARY KEY NOT NULL,
	"target" "ReportTarget" NOT NULL,
	"targetId" integer NOT NULL,
	"reporterId" text NOT NULL,
	"reason" "ReportReason" NOT NULL,
	"details" varchar(1000),
	"state" "ReportState" DEFAULT 'OPEN' NOT NULL,
	"createdAt" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"resolvedAt" timestamp (3) with time zone,
	"resolvedBy" text
);
--> statement-breakpoint
ALTER TABLE "CommunityReport" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "ModerationAction" (
	"id" serial PRIMARY KEY NOT NULL,
	"actorId" text,
	"target" "ReportTarget" NOT NULL,
	"targetId" integer NOT NULL,
	"reportId" integer,
	"kind" "ModerationKind" NOT NULL,
	"reason" varchar(1000) NOT NULL,
	"createdAt" timestamp (3) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ModerationAction" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "NovelFavorite" (
	"profileId" text NOT NULL,
	"novelId" integer NOT NULL,
	"createdAt" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "NovelFavorite_profileId_novelId_pk" PRIMARY KEY("profileId","novelId")
);
--> statement-breakpoint
ALTER TABLE "NovelFavorite" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "ProfileVisibility" (
	"profileId" text PRIMARY KEY NOT NULL,
	"publicId" uuid DEFAULT gen_random_uuid() NOT NULL,
	"profilePublic" boolean DEFAULT false NOT NULL,
	"favoritesPublic" boolean DEFAULT false NOT NULL,
	"reviewsPublic" boolean DEFAULT false NOT NULL,
	"statsPublic" boolean DEFAULT false NOT NULL,
	"updatedAt" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "profile_visibility_requires_public" CHECK ("ProfileVisibility"."profilePublic" OR
	  (NOT "ProfileVisibility"."favoritesPublic" AND NOT "ProfileVisibility"."reviewsPublic" AND NOT "ProfileVisibility"."statsPublic"))
);
--> statement-breakpoint
ALTER TABLE "ProfileVisibility" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "Review" (
	"id" serial PRIMARY KEY NOT NULL,
	"novelId" integer NOT NULL,
	"profileId" text NOT NULL,
	"rating" integer NOT NULL,
	"content" text,
	"ratingRemoved" boolean DEFAULT false NOT NULL,
	"isHidden" boolean DEFAULT false NOT NULL,
	"createdAt" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "review_rating" CHECK ("Review"."rating" BETWEEN 1 AND 5),
	CONSTRAINT "review_content" CHECK ("Review"."content" IS NULL OR length("Review"."content") <= 4000)
);
--> statement-breakpoint
ALTER TABLE "Review" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "Comment" ADD COLUMN "parentId" integer;--> statement-breakpoint
ALTER TABLE "Comment" ADD COLUMN "spoiler" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "Profile" ADD COLUMN "bio" text;--> statement-breakpoint
ALTER TABLE "CommentReaction" ADD CONSTRAINT "CommentReaction_commentId_Comment_id_fk" FOREIGN KEY ("commentId") REFERENCES "public"."Comment"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "CommentReaction" ADD CONSTRAINT "CommentReaction_profileId_Profile_id_fk" FOREIGN KEY ("profileId") REFERENCES "public"."Profile"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "CommunityReport" ADD CONSTRAINT "CommunityReport_reporterId_Profile_id_fk" FOREIGN KEY ("reporterId") REFERENCES "public"."Profile"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "CommunityReport" ADD CONSTRAINT "CommunityReport_resolvedBy_Profile_id_fk" FOREIGN KEY ("resolvedBy") REFERENCES "public"."Profile"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ModerationAction" ADD CONSTRAINT "ModerationAction_actorId_Profile_id_fk" FOREIGN KEY ("actorId") REFERENCES "public"."Profile"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ModerationAction" ADD CONSTRAINT "ModerationAction_reportId_CommunityReport_id_fk" FOREIGN KEY ("reportId") REFERENCES "public"."CommunityReport"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "NovelFavorite" ADD CONSTRAINT "NovelFavorite_profileId_Profile_id_fk" FOREIGN KEY ("profileId") REFERENCES "public"."Profile"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "NovelFavorite" ADD CONSTRAINT "NovelFavorite_novelId_Novel_id_fk" FOREIGN KEY ("novelId") REFERENCES "public"."Novel"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ProfileVisibility" ADD CONSTRAINT "ProfileVisibility_profileId_Profile_id_fk" FOREIGN KEY ("profileId") REFERENCES "public"."Profile"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "Review" ADD CONSTRAINT "Review_novelId_Novel_id_fk" FOREIGN KEY ("novelId") REFERENCES "public"."Novel"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "Review" ADD CONSTRAINT "Review_profileId_Profile_id_fk" FOREIGN KEY ("profileId") REFERENCES "public"."Profile"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "reaction_profile" ON "CommentReaction" USING btree ("profileId","createdAt");--> statement-breakpoint
CREATE INDEX "report_state_recent" ON "CommunityReport" USING btree ("state","createdAt");--> statement-breakpoint
CREATE UNIQUE INDEX "report_open_duplicate" ON "CommunityReport" USING btree ("target","targetId","reporterId") WHERE "CommunityReport"."state" = 'OPEN';--> statement-breakpoint
CREATE INDEX "moderation_target_recent" ON "ModerationAction" USING btree ("target","targetId","createdAt");--> statement-breakpoint
CREATE INDEX "moderation_actor_recent" ON "ModerationAction" USING btree ("actorId","createdAt");--> statement-breakpoint
CREATE INDEX "favorite_novel" ON "NovelFavorite" USING btree ("novelId","profileId");--> statement-breakpoint
CREATE UNIQUE INDEX "profile_visibility_public_id" ON "ProfileVisibility" USING btree ("publicId");--> statement-breakpoint
CREATE UNIQUE INDEX "review_profile_novel" ON "Review" USING btree ("profileId","novelId");--> statement-breakpoint
CREATE INDEX "review_novel_recent" ON "Review" USING btree ("novelId","createdAt");--> statement-breakpoint
ALTER TABLE "Comment" ADD CONSTRAINT "Comment_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "public"."Comment"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "Comment_parent_idx" ON "Comment" USING btree ("parentId","createdAt");--> statement-breakpoint
ALTER TABLE "Comment" ADD CONSTRAINT "Comment_not_self_parent" CHECK ("Comment"."parentId" IS NULL OR "Comment"."parentId" <> "Comment"."id");--> statement-breakpoint
UPDATE public."Profile"
SET "username" = NULL
WHERE "email" IS NOT NULL
  AND lower("username") = lower(split_part("email", '@', 1));--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.handle_supabase_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
	INSERT INTO public."Profile" (
		"id", "email", "role", "username", "firstName", "lastName", "imageUrl"
	)
	VALUES (
		NEW.id::text,
		NEW.email,
		'MEMBER',
		NULLIF(NEW.raw_user_meta_data ->> 'username', ''),
		NULLIF(NEW.raw_user_meta_data ->> 'first_name', ''),
		NULLIF(NEW.raw_user_meta_data ->> 'last_name', ''),
		NULLIF(NEW.raw_user_meta_data ->> 'avatar_url', '')
	)
	ON CONFLICT ("id") DO UPDATE SET
		"email" = EXCLUDED."email",
		"username" = COALESCE(EXCLUDED."username", public."Profile"."username"),
		"firstName" = COALESCE(EXCLUDED."firstName", public."Profile"."firstName"),
		"lastName" = COALESCE(EXCLUDED."lastName", public."Profile"."lastName"),
		"imageUrl" = COALESCE(EXCLUDED."imageUrl", public."Profile"."imageUrl"),
		"updatedAt" = now();
	RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.validate_comment_parent()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE parent_chapter integer;
BEGIN
	IF NEW."parentId" IS NULL THEN
		RETURN NEW;
	END IF;
	IF NEW."chapterId" IS NULL THEN
		RAISE EXCEPTION 'A reply must belong to a chapter';
	END IF;
	SELECT "chapterId" INTO parent_chapter FROM public."Comment" WHERE "id" = NEW."parentId";
	IF parent_chapter IS NULL OR parent_chapter <> NEW."chapterId" THEN
		RAISE EXCEPTION 'A reply and its parent must belong to the same chapter';
	END IF;
	RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER comment_parent_same_chapter
BEFORE INSERT OR UPDATE OF "parentId", "chapterId" ON public."Comment"
FOR EACH ROW EXECUTE FUNCTION public.validate_comment_parent();
