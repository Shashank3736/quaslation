CREATE TYPE "public"."TeamRole" AS ENUM('TRANSLATOR', 'EDITOR', 'MODERATOR');--> statement-breakpoint
CREATE TABLE "ChapterRevision" (
	"id" serial PRIMARY KEY NOT NULL,
	"chapterId" integer NOT NULL,
	"number" integer DEFAULT 1 NOT NULL,
	"authorId" text,
	"title" text NOT NULL,
	"markdown" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"submittedAt" timestamp with time zone,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ChapterRevision" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "NovelAssignment" (
	"profileId" text NOT NULL,
	"novelId" integer NOT NULL,
	"role" "TeamRole" NOT NULL,
	"inviteId" uuid NOT NULL,
	CONSTRAINT "NovelAssignment_profileId_novelId_role_pk" PRIMARY KEY("profileId","novelId","role"),
	CONSTRAINT "NovelAssignment_inviteId_unique" UNIQUE("inviteId"),
	CONSTRAINT "novel_role" CHECK ("NovelAssignment"."role" IN ('TRANSLATOR', 'EDITOR'))
);
--> statement-breakpoint
ALTER TABLE "NovelAssignment" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "TeamInvite" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"role" "TeamRole" NOT NULL,
	"novelId" integer,
	"invitedBy" text,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"expiresAt" timestamp with time zone NOT NULL,
	"acceptedBy" text,
	"acceptedAt" timestamp with time zone,
	"revokedBy" text,
	"revokedAt" timestamp with time zone,
	CONSTRAINT "invite_scope" CHECK (("TeamInvite"."role" = 'MODERATOR') = ("TeamInvite"."novelId" IS NULL))
);
--> statement-breakpoint
ALTER TABLE "TeamInvite" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "ChapterRevision" ADD CONSTRAINT "ChapterRevision_chapterId_Chapter_id_fk" FOREIGN KEY ("chapterId") REFERENCES "public"."Chapter"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ChapterRevision" ADD CONSTRAINT "ChapterRevision_authorId_Profile_id_fk" FOREIGN KEY ("authorId") REFERENCES "public"."Profile"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "NovelAssignment" ADD CONSTRAINT "NovelAssignment_profileId_Profile_id_fk" FOREIGN KEY ("profileId") REFERENCES "public"."Profile"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "NovelAssignment" ADD CONSTRAINT "NovelAssignment_novelId_Novel_id_fk" FOREIGN KEY ("novelId") REFERENCES "public"."Novel"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "NovelAssignment" ADD CONSTRAINT "NovelAssignment_inviteId_TeamInvite_id_fk" FOREIGN KEY ("inviteId") REFERENCES "public"."TeamInvite"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "TeamInvite" ADD CONSTRAINT "TeamInvite_novelId_Novel_id_fk" FOREIGN KEY ("novelId") REFERENCES "public"."Novel"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "TeamInvite" ADD CONSTRAINT "TeamInvite_invitedBy_Profile_id_fk" FOREIGN KEY ("invitedBy") REFERENCES "public"."Profile"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "TeamInvite" ADD CONSTRAINT "TeamInvite_acceptedBy_Profile_id_fk" FOREIGN KEY ("acceptedBy") REFERENCES "public"."Profile"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "TeamInvite" ADD CONSTRAINT "TeamInvite_revokedBy_Profile_id_fk" FOREIGN KEY ("revokedBy") REFERENCES "public"."Profile"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "chapter_revision_number" ON "ChapterRevision" USING btree ("chapterId","number");--> statement-breakpoint
CREATE INDEX "invite_inbox" ON "TeamInvite" USING btree ("email","expiresAt");--> statement-breakpoint
CREATE UNIQUE INDEX "active_moderator" ON "TeamInvite" USING btree ("acceptedBy") WHERE "TeamInvite"."role" = 'MODERATOR' AND "TeamInvite"."revokedAt" IS NULL;