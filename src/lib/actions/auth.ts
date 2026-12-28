"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { profile } from "@/lib/db/schema";
import { getCurrentUser } from "@/lib/auth/server";
import { createClient } from "@/lib/supabase/server";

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
}): Promise<ProfileUpdateResult> {
  const user = await getCurrentUser();
  if (!user) {
    return { success: false, error: "You must be signed in to update your profile." };
  }

  const username = data.username.trim();
  const firstName = data.firstName.trim();
  const lastName = data.lastName.trim();

  if (username.length > 50 || firstName.length > 80 || lastName.length > 80) {
    return { success: false, error: "One or more fields are too long." };
  }

  try {
    await db
      .update(profile)
      .set({
        username: username || null,
        firstName: firstName || null,
        lastName: lastName || null,
        updatedAt: new Date(),
      })
      .where(eq(profile.id, user.id));

    revalidatePath("/user-profile");
    return { success: true };
  } catch (error) {
    console.error("Error updating profile:", error);
    return { success: false, error: "Could not update your profile. Please try again." };
  }
}
