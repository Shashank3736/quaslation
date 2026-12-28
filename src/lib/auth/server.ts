import "server-only";

import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { profile } from "@/lib/db/schema";
import { createClient } from "@/lib/supabase/server";

export type CurrentProfile = typeof profile.$inferSelect;

export async function getCurrentUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
}

export async function getCurrentProfile(): Promise<CurrentProfile | null> {
  const user = await getCurrentUser();
  if (!user) return null;

  const rows = await db
    .select()
    .from(profile)
    .where(eq(profile.id, user.id))
    .limit(1);

  return rows[0] ?? null;
}

export async function getAdminProfile(): Promise<CurrentProfile | null> {
  const current = await getCurrentProfile();
  if (!current || current.role !== "ADMIN") return null;
  return current;
}
