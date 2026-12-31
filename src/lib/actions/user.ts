"use server";

import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { profile as profileTable } from "@/lib/db/schema";
import { getCurrentUser } from "@/lib/auth/server";

/**
 * Get the current user's role.
 * Returns null if unauthenticated or if no profile exists yet.
 */
export async function getUserRole(): Promise<string | null> {
  try {
    const user = await getCurrentUser();
    if (!user) return null;

    const currentUser = await db
      .select({ role: profileTable.role })
      .from(profileTable)
      .where(eq(profileTable.id, user.id))
      .limit(1);

    return currentUser[0]?.role ?? "MEMBER";
  } catch (error) {
    console.error("Error fetching user role:", error);
    return null;
  }
}
