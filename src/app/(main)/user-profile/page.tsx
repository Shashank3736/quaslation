import Link from "next/link";
import { redirect } from "next/navigation";
import { ProfileForm } from "@/components/auth/profile-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { signOutAction } from "@/lib/actions/auth";
import { getCurrentProfile } from "@/lib/auth/server";

export default async function UserProfilePage() {
  const profile = await getCurrentProfile();
  if (!profile) {
    redirect("/auth/sign-in?next=/user-profile");
  }

  return (
    <div className="my-6 max-w-2xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Your profile</h1>
          <p className="text-sm text-muted-foreground">
            Manage your account details for Quaslation.
          </p>
        </div>
        <Badge variant="secondary">{profile.role}</Badge>
      </div>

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
          />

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
    </div>
  );
}
