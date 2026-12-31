"use client";

import { useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { updateProfileAction } from "@/lib/actions/auth";

type Visibility = { profilePublic: boolean; favoritesPublic: boolean; reviewsPublic: boolean; statsPublic: boolean };

export function ProfileForm({
  initialUsername,
  initialFirstName,
  initialLastName,
  initialImageUrl,
  initialBio,
  initialVisibility,
}: {
  initialUsername: string;
  initialFirstName: string;
  initialLastName: string;
  initialImageUrl: string;
  initialBio: string;
  initialVisibility: Visibility;
}) {
  const [username, setUsername] = useState(initialUsername);
  const [firstName, setFirstName] = useState(initialFirstName);
  const [lastName, setLastName] = useState(initialLastName);
  const [imageUrl, setImageUrl] = useState(initialImageUrl);
  const [bio, setBio] = useState(initialBio);
  const [visibility, setVisibility] = useState(initialVisibility);
  const [status, setStatus] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus(null);
    setIsSubmitting(true);
    try {
      const result = await updateProfileAction({ username, firstName, lastName, imageUrl, bio, ...visibility });
      if (!result.success) {
        setStatus({ type: "error", message: result.error ?? "Could not update profile." });
        return;
      }
      setStatus({ type: "success", message: "Profile updated." });
    } catch {
      setStatus({ type: "error", message: "Could not update profile. Please try again." });
    } finally {
      setIsSubmitting(false);
    }
  }

  return <form onSubmit={handleSubmit} className="space-y-4">
    {status && <p role={status.type === "error" ? "alert" : "status"} aria-live="polite"
      className={`rounded-[4px] border px-3 py-2 text-sm font-medium ${status.type === "error" ? "border-[#E8B8B0] bg-[#FFF2F0] text-[#7D2B20] dark:border-[#5B2C2C] dark:bg-[#2A1717] dark:text-[#FFC5BF]" : "border-[#B9DFCB] bg-[#EEF9F2] text-[#1F5A3A] dark:border-[#244C36] dark:bg-[#14261B] dark:text-[#BDEBCF]"}`}>
      {status.message}
    </p>}
    <div className="space-y-2">
      <Label htmlFor="profile-username">Username</Label>
      <Input id="profile-username" value={username} maxLength={50} onChange={event => setUsername(event.target.value)} disabled={isSubmitting} />
      <p className="text-xs text-muted-foreground">This is the name readers see when your profile is public. It is never filled from your email address.</p>
    </div>
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="space-y-2">
        <Label htmlFor="profile-first-name">First name · private</Label>
        <Input id="profile-first-name" value={firstName} maxLength={80} onChange={event => setFirstName(event.target.value)} disabled={isSubmitting} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="profile-last-name">Last name · private</Label>
        <Input id="profile-last-name" value={lastName} maxLength={80} onChange={event => setLastName(event.target.value)} disabled={isSubmitting} />
      </div>
    </div>
    <div className="space-y-2">
      <Label htmlFor="profile-avatar">Avatar image URL</Label>
      <Input id="profile-avatar" type="url" inputMode="url" placeholder="https://…" value={imageUrl}
        maxLength={2000} onChange={event => setImageUrl(event.target.value)} disabled={isSubmitting} />
      <p className="text-xs text-muted-foreground">Only shown when your public profile is enabled. Use an HTTPS image you control.</p>
    </div>
    <div className="space-y-2">
      <Label htmlFor="profile-bio">Bio</Label>
      <Textarea id="profile-bio" value={bio} maxLength={500} onChange={event => setBio(event.target.value)}
        disabled={isSubmitting} placeholder="A short introduction" />
    </div>
    <fieldset className="space-y-3 rounded-[5px] border border-[#E4DDD3] bg-[#FAF7F2] p-4 dark:border-[#302E3A] dark:bg-[#17161D]">
      <legend className="px-1 text-xs font-semibold text-[#1D1A24] dark:text-[#F3EFE7]">Public profile and privacy</legend>
      {([
        ["profilePublic", "Make my profile visible"],
        ["favoritesPublic", "Show favorite novels"],
        ["reviewsPublic", "Show my reviews"],
        ["statsPublic", "Show community activity"],
      ] as const).map(([key, label]) => <label key={key} className="flex items-center gap-3 text-sm">
        <input type="checkbox" className="accent-[#3F52CE] dark:accent-[#93A5FF]" checked={visibility[key]} disabled={isSubmitting || (key !== "profilePublic" && !visibility.profilePublic)}
          onChange={event => setVisibility(current => key === "profilePublic" && !event.target.checked
            ? { profilePublic: false, favoritesPublic: false, reviewsPublic: false, statsPublic: false }
            : { ...current, [key]: event.target.checked })} />
        {label}
      </label>)}
      <p className="text-xs text-muted-foreground">Sections are private by default. Email, account details and reading positions are never public.</p>
    </fieldset>
    <Button type="submit" disabled={isSubmitting}>
      {isSubmitting ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Saving...</> : "Save profile"}
    </Button>
  </form>;
}
