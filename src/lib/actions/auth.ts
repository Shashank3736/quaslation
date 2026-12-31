"use server";

import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { profile, profileVisibility } from "@/lib/db/schema";
import { getCurrentUser } from "@/lib/auth/server";
import { createClient } from "@/lib/supabase/server";
import { CACHE_TAGS } from "@/lib/cache";

export async function signOutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/");
}

export interface ProfileUpdateResult {
  success: boolean;
  error?: string;
}

export async function updateProfileAction(data: {
  username: string;
  firstName: string;
  lastName: string;
  imageUrl: string;
  bio: string;
  profilePublic: boolean;
  favoritesPublic: boolean;
  reviewsPublic: boolean;
  statsPublic: boolean;
}): Promise<ProfileUpdateResult> {
  const user = await getCurrentUser();
  if (!user) {
    return { success: false, error: "You must be signed in to update your profile." };
  }
  if (!data || typeof data.username !== "string" || typeof data.firstName !== "string" ||
      typeof data.lastName !== "string" || typeof data.imageUrl !== "string" || typeof data.bio !== "string")
    return { success: false, error: "Invalid profile settings." };

  const username = data.username.trim();
  const firstName = data.firstName.trim();
  const lastName = data.lastName.trim();
  const imageUrl = data.imageUrl.trim();
  const bio = data.bio.trim();

  if (username.length > 50 || firstName.length > 80 || lastName.length > 80 || bio.length > 500) {
    return { success: false, error: "One or more fields are too long." };
  }
  if (username && !/^[\p{L}\p{N}_-]{2,50}$/u.test(username))
    return { success: false, error: "Use 2–50 letters, numbers, underscores or hyphens for your username." };
  if (![data.profilePublic, data.favoritesPublic, data.reviewsPublic, data.statsPublic].every(value => typeof value === "boolean"))
    return { success: false, error: "Invalid privacy settings." };
  if (imageUrl) {
    try {
      const url = new URL(imageUrl);
      if (url.protocol !== "https:" || url.username || url.password)
        return { success: false, error: "Avatar URL must be a public HTTPS URL." };
    } catch {
      return { success: false, error: "Enter a valid HTTPS avatar URL." };
    }
  }

  try {
    const publicId = await db.transaction(async tx => {
      await tx.update(profile).set({
        username: username || null,
        firstName: firstName || null,
        lastName: lastName || null,
        imageUrl: imageUrl || null,
        bio: bio || null,
        updatedAt: new Date(),
      })
      .where(eq(profile.id, user.id));

      const [visibility] = await tx.insert(profileVisibility).values({
        profileId: user.id,
        profilePublic: data.profilePublic,
        favoritesPublic: data.favoritesPublic,
        reviewsPublic: data.reviewsPublic,
        statsPublic: data.statsPublic,
        updatedAt: new Date(),
      }).onConflictDoUpdate({
        target: profileVisibility.profileId,
        set: {
          profilePublic: data.profilePublic,
          favoritesPublic: data.favoritesPublic,
          reviewsPublic: data.reviewsPublic,
          statsPublic: data.statsPublic,
          updatedAt: new Date(),
        },
      }).returning({ publicId: profileVisibility.publicId });
      return visibility.publicId;
    });

    revalidatePath("/user-profile");
    revalidatePath(`/readers/${encodeURIComponent(publicId)}`);
    revalidatePath(`/api/users/${encodeURIComponent(publicId)}`);
    revalidatePath("/novels");
    updateTag(CACHE_TAGS.catalog.all);
    return { success: true };
  } catch (error) {
    console.error("Error updating profile:", error);
    return { success: false, error: "Could not update your profile. Please try again." };
  }
}
