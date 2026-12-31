CREATE TABLE "Profile" (
	"id" text PRIMARY KEY NOT NULL,
	"email" text,
	"role" "Role" DEFAULT 'MEMBER' NOT NULL,
	"username" text,
	"firstName" text,
	"lastName" text,
	"imageUrl" text,
	"createdAt" timestamp (3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
-- Preserve existing role records before replacing the Clerk-specific table.
INSERT INTO "Profile" ("id", "role", "email")
SELECT
	"clerkId",
	"role",
	CASE WHEN "clerkId" LIKE '%@%' THEN lower("clerkId") ELSE NULL END
FROM "User"
ON CONFLICT DO NOTHING;
--> statement-breakpoint
ALTER TABLE "Comment" DROP CONSTRAINT IF EXISTS "Comment_userId_fkey";
--> statement-breakpoint
DROP TABLE "User" CASCADE;
--> statement-breakpoint
CREATE UNIQUE INDEX "Profile_email_key" ON "Profile" USING btree ("email");
--> statement-breakpoint
ALTER TABLE "Comment" ADD CONSTRAINT "Comment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."Profile"("id") ON DELETE cascade ON UPDATE cascade;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.handle_supabase_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
	INSERT INTO public."Profile" (
		"id",
		"email",
		"role",
		"username",
		"firstName",
		"lastName",
		"imageUrl"
	)
	VALUES (
		NEW.id::text,
		NEW.email,
		'MEMBER',
		COALESCE(
			NULLIF(NEW.raw_user_meta_data ->> 'username', ''),
			CASE WHEN TG_OP = 'INSERT' THEN split_part(NEW.email, '@', 1) END
		),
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
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.handle_supabase_user_delete()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
	DELETE FROM public."Profile" WHERE "id" = OLD.id::text;
	RETURN OLD;
END;
$$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
--> statement-breakpoint
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_supabase_user();
--> statement-breakpoint
DROP TRIGGER IF EXISTS on_auth_user_updated ON auth.users;
--> statement-breakpoint
CREATE TRIGGER on_auth_user_updated
AFTER UPDATE OF email, raw_user_meta_data ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_supabase_user();
--> statement-breakpoint
DROP TRIGGER IF EXISTS on_auth_user_deleted ON auth.users;
--> statement-breakpoint
CREATE TRIGGER on_auth_user_deleted
AFTER DELETE ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_supabase_user_delete();
