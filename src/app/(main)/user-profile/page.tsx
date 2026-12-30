import Link from "next/link";
import { redirect } from "next/navigation";
import { ProfileForm } from "@/components/auth/profile-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
  return (
    <div className="my-6 max-w-2xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Your profile</h1>
          <Link href="/library" className="mr-4 font-semibold underline">Your library</Link>
          <Link href="/notifications" className="font-semibold underline">Notifications</Link>
          <p className="text-sm text-muted-foreground">
            Manage your account details for Quaslation.
          </p>
        </div>
        <Badge variant="secondary">{profile.role}</Badge>
      </div>

      <Card accent="purple" className="space-y-4 p-5">
        <div>
          <h2 className="text-xl font-bold">Followed novels</h2>
          <p className="text-sm text-muted-foreground">Follow a novel to get a notification when new chapters are released. Manage your follows here.</p>
        </div>
        {!followedNovels.length ? <p className="text-sm">You are not following any novels yet. Open a novel page to follow it.</p> :
          <ul className="space-y-3">
            {followedNovels.map(book => <li key={book.id} className="flex flex-wrap items-center justify-between gap-3 border-t pt-3">
              <Link href={`/novels/${book.slug}`} className="font-semibold underline">{book.title}</Link>
              <FollowNovelButton novelId={book.id} slug={book.slug} following label={book.title} />
            </li>)}
          </ul>}
      </Card>

      {(access?.admin || access?.contributor || access?.moderator || invites.length > 0) && (
        <Card accent="cyan" className="space-y-4 p-5">
          <h2 className="text-xl font-bold">Team workspace</h2>
          <div className="flex flex-wrap gap-3">
            {access?.admin && <Button asChild><Link href="/admin">Administration</Link></Button>}
            {access?.contributor && <Button asChild><Link href="/contribute">Your assignments</Link></Button>}
            {access?.moderator && <Button asChild><Link href="/moderation">Moderation</Link></Button>}
          </div>
          {invites.map(i => <div key={i.id} className="flex flex-wrap items-center justify-between gap-3 border-t pt-3">
            <div>
              <p className="font-bold"><span className="capitalize">{i.role.toLowerCase()}</span> · {i.title ?? "All discussions"}</p>
              <p className="text-sm">Expires {i.expires.toISOString().slice(0, 10)} UTC</p>
            </div>
            <InviteDecision id={i.id} />
          </div>)}
        </Card>
      )}

      <Card accent="purple">
        <CardHeader>
          <CardTitle>Account</CardTitle>
          <CardDescription>{profile.email ?? "No email on file"}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <ProfileForm
            initialUsername={profile.username ?? ""}
            initialFirstName={profile.firstName ?? ""}
            initialLastName={profile.lastName ?? ""}
            initialImageUrl={profile.imageUrl ?? ""}
            initialBio={profile.bio ?? ""}
            initialVisibility={{ profilePublic: visibility.profilePublic, favoritesPublic: visibility.favoritesPublic,
              reviewsPublic: visibility.reviewsPublic, statsPublic: visibility.statsPublic }}
          />
          {visibility.profilePublic && <Link href={`/readers/${encodeURIComponent(visibility.publicId)}`} className="font-semibold underline">View your public profile</Link>}

          <Separator />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-semibold">Password</p>
              <p className="text-sm text-muted-foreground">
                Request a secure email link to change your password.
              </p>
            </div>
            <Button variant="outline" asChild>
              <Link href="/auth/forgot-password">Change password</Link>
            </Button>
          </div>

          <Separator />

          <form action={signOutAction} className="flex justify-end">
            <Button type="submit" variant="destructive">
              Sign out
            </Button>
          </form>
        </CardContent>
      </Card>
      <Card accent="purple" className="space-y-4 p-5">
        <div><h2 className="text-xl font-bold">Favorite novels</h2>
          <p className="text-sm text-muted-foreground">Choose titles to feature on your profile. Your favorites stay private until you share them.</p></div>
        {!favoriteNovels.length ? <p className="text-sm">No favorites yet. Add a novel from its page.</p> : <ul className="space-y-3">
          {favoriteNovels.map(book => <li key={book.id} className="flex flex-wrap items-center justify-between gap-3 border-t pt-3">
            <Link href={`/novels/${book.slug}`} className="font-semibold underline">{book.title}</Link>
            <FavoriteNovelButton novelId={book.id} slug={book.slug} favorite />
          </li>)}
        </ul>}
      </Card>
    </div>
  );
}
