"use client";

import { useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { updateProfileAction } from "@/lib/actions/auth";

export function ProfileForm({
  initialUsername,
  initialFirstName,
  initialLastName,
}: {
  initialUsername: string;
  initialFirstName: string;
  initialLastName: string;
}) {
  const [username, setUsername] = useState(initialUsername);
  const [firstName, setFirstName] = useState(initialFirstName);
  const [lastName, setLastName] = useState(initialLastName);
  const [status, setStatus] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus(null);
    setIsSubmitting(true);

    try {
      const result = await updateProfileAction({ username, firstName, lastName });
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

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {status ? (
        <p
          role={status.type === "error" ? "alert" : "status"}
          aria-live="polite"
          className={`rounded border-2 border-black px-3 py-2 text-sm font-medium dark:border-white ${
            status.type === "error" ? "bg-brutal-pink/20" : "bg-brutal-cyan/20"
          }`}
        >
          {status.message}
        </p>
      ) : null}

      <div className="space-y-2">
        <Label htmlFor="profile-username">Username</Label>
        <Input
          id="profile-username"
          value={username}
          maxLength={50}
          onChange={(event) => setUsername(event.target.value)}
          disabled={isSubmitting}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="profile-first-name">First name</Label>
          <Input
            id="profile-first-name"
            value={firstName}
            maxLength={80}
            onChange={(event) => setFirstName(event.target.value)}
            disabled={isSubmitting}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="profile-last-name">Last name</Label>
          <Input
            id="profile-last-name"
            value={lastName}
            maxLength={80}
            onChange={(event) => setLastName(event.target.value)}
            disabled={isSubmitting}
          />
        </div>
      </div>

      <Button type="submit" disabled={isSubmitting}>
        {isSubmitting ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Saving...
          </>
        ) : (
          "Save profile"
        )}
      </Button>
    </form>
  );
}
