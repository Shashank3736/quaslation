import Link from "next/link";
import { redirect } from "next/navigation";
import { ProfileForm } from "@/components/auth/profile-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { signOutAction } from "@/lib/actions/auth";
import { InviteDecision } from "@/components/auth/team-forms";
import { inbox, workspaceAccess } from "@/lib/db/team";
import { verifiedRecipient, getCurrentProfile } from "@/lib/auth/server";
import { asc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { novel, novelFavorite, novelFollow, profileVisibility } from "@/lib/db/schema";
import { FollowNovelButton } from "@/components/shared/follow-novel-button";
import { FavoriteNovelButton } from "@/components/shared/favorite-novel-button";

export default async function UserProfilePage() {
  const profile = await getCurrentProfile();
  if (!profile) {
    redirect("/auth/sign-in?next=/user-profile");
  }

  const verified = await verifiedRecipient();
  const [access, invites, followedNovels, favoriteNovels, visibilityRows] = await Promise.all([
    workspaceAccess(profile.id), verified ? inbox(verified.email) : [],
    db.select({ id: novel.id, slug: novel.slug, title: novel.title }).from(novelFollow)
      .innerJoin(novel, eq(novel.id, novelFollow.novelId))
      .where(eq(novelFollow.profileId, profile.id)).orderBy(asc(novel.title)).limit(200),
    db.select({ id: novel.id, slug: novel.slug, title: novel.title }).from(novelFavorite)
      .innerJoin(novel, eq(novel.id, novelFavorite.novelId))
      .where(eq(novelFavorite.profileId, profile.id)).orderBy(asc(novel.title)).limit(200),
    db.select().from(profileVisibility).where(eq(profileVisibility.profileId, profile.id)).limit(1),
  ]);
  const visibility = visibilityRows[0] ?? { publicId: "", profilePublic: false, favoritesPublic: false, reviewsPublic: false, statsPublic: false };
  const listLink = "min-w-0 rounded-[2px] font-[family-name:var(--font-newsreader)] text-lg font-semibold leading-snug transition-colors hover:text-[#3F52CE] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3F52CE] dark:hover:text-[#A9B9FF] dark:focus-visible:outline-[#93A5FF]";
  const row = "flex flex-wrap items-center justify-between gap-3 border-b border-[#E7E0D6] py-4 dark:border-[#272531]";

  return (
    <div className="mx-auto w-full max-w-[860px] px-4 py-10 sm:px-6 sm:py-14">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E7E0D6] pb-8 dark:border-[#272531]">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#3F52CE] dark:text-[#9FB0FF]">Account settings</p>
          <h1 className="mt-2 font-[family-name:var(--font-newsreader)] text-[2.4rem] font-medium leading-[1.05] tracking-[-0.035em] sm:text-[3rem]">Your profile</h1>
          <p className="mt-3 text-sm leading-6 text-[#655F6D] dark:text-[#AAA5B7]">Manage your account details for Quaslation.</p>
          <div className="mt-4 flex flex-wrap gap-4 text-sm font-semibold text-[#3F52CE] dark:text-[#9FB0FF]">
            <Link className="rounded-[3px] underline-offset-4 hover:underline" href="/library">Your library</Link>
            <Link className="rounded-[3px] underline-offset-4 hover:underline" href="/notifications">Notifications</Link>
          </div>
        </div>
        <Badge variant="secondary">{profile.role}</Badge>
      </header>

      <div className="mt-8 flex flex-col gap-6">
        <Card className="p-5 sm:p-6">
          <h2 className="font-[family-name:var(--font-newsreader)] text-2xl font-semibold">Followed novels</h2>
          <p className="mt-2 text-sm leading-6 text-[#655F6D] dark:text-[#AAA5B7]">Follow a novel to get a notification when new chapters are released. Manage your follows here.</p>
          {!followedNovels.length ? <p className="mt-4 text-sm text-[#655F6D] dark:text-[#AAA5B7]">You are not following any novels yet. Open a novel page to follow it.</p> :
            <ul className="mt-4 border-t border-[#E7E0D6] dark:border-[#272531]">
              {followedNovels.map(book => <li key={book.id} className={row}>
                <Link href={`/novels/${book.slug}`} className={listLink}>{book.title}</Link>
                <FollowNovelButton novelId={book.id} slug={book.slug} following label={book.title} />
              </li>)}
            </ul>}
        </Card>

        {(access?.admin || access?.contributor || access?.moderator || invites.length > 0) && (
          <Card className="p-5 sm:p-6">
            <h2 className="font-[family-name:var(--font-newsreader)] text-2xl font-semibold">Team workspace</h2>
            <div className="mt-4 flex flex-wrap gap-3">
              {access?.admin && <Button asChild><Link href="/admin">Administration</Link></Button>}
              {access?.contributor && <Button asChild><Link href="/contribute">Your assignments</Link></Button>}
              {access?.moderator && <Button asChild><Link href="/moderation">Moderation</Link></Button>}
            </div>
            {invites.map(i => <div key={i.id} className={`mt-4 ${row}`}>
              <div>
                <p className="font-semibold"><span className="capitalize">{i.role.toLowerCase()}</span> · {i.title ?? "All discussions"}</p>
                <p className="mt-1 text-xs text-[#746D7D] dark:text-[#A8A3B5]">Expires {i.expires.toISOString().slice(0, 10)} UTC</p>
              </div>
              <InviteDecision id={i.id} />
            </div>)}
          </Card>
        )}

        <Card className="p-5 sm:p-6">
          <h2 className="font-[family-name:var(--font-newsreader)] text-2xl font-semibold">Account</h2>
          <p className="mt-1 text-sm text-[#655F6D] dark:text-[#AAA5B7]">{profile.email ?? "No email on file"}</p>
          <div className="mt-6 space-y-6">
            <ProfileForm
              initialUsername={profile.username ?? ""}
              initialFirstName={profile.firstName ?? ""}
              initialLastName={profile.lastName ?? ""}
              initialImageUrl={profile.imageUrl ?? ""}
              initialBio={profile.bio ?? ""}
              initialVisibility={{ profilePublic: visibility.profilePublic, favoritesPublic: visibility.favoritesPublic,
                reviewsPublic: visibility.reviewsPublic, statsPublic: visibility.statsPublic }}
            />
            {visibility.profilePublic && <Link href={`/readers/${encodeURIComponent(visibility.publicId)}`} className="inline-block rounded-[2px] text-sm font-semibold text-[#3F52CE] underline underline-offset-4 dark:text-[#9FB0FF]">View your public profile</Link>}

            <Separator />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold">Password</p>
                <p className="mt-1 text-sm text-[#655F6D] dark:text-[#AAA5B7]">Request a secure email link to change your password.</p>
              </div>
              <Button variant="outline" asChild>
                <Link href="/auth/forgot-password">Change password</Link>
              </Button>
            </div>

            <Separator />

            <form action={signOutAction} className="flex justify-end">
              <Button type="submit" variant="destructive">Sign out</Button>
            </form>
          </div>
        </Card>

        <Card className="p-5 sm:p-6">
          <h2 className="font-[family-name:var(--font-newsreader)] text-2xl font-semibold">Favorite novels</h2>
          <p className="mt-2 text-sm leading-6 text-[#655F6D] dark:text-[#AAA5B7]">Choose titles to feature on your profile. Your favorites stay private until you share them.</p>
          {!favoriteNovels.length ? <p className="mt-4 text-sm text-[#655F6D] dark:text-[#AAA5B7]">No favorites yet. Add a novel from its page.</p> : <ul className="mt-4 border-t border-[#E7E0D6] dark:border-[#272531]">
            {favoriteNovels.map(book => <li key={book.id} className={row}>
              <Link href={`/novels/${book.slug}`} className={listLink}>{book.title}</Link>
              <FavoriteNovelButton novelId={book.id} slug={book.slug} favorite />
            </li>)}
          </ul>}
        </Card>
      </div>
    </div>
  );
}
