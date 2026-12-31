import "server-only";

import { eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db";
import { profile, profileVisibility } from "@/lib/db/schema";

export type PublicProfileFields = {
  displayName: string;
  avatarUrl: string | null;
  bio: string | null;
  profileUrl: string | null;
};

export type PublicProfileRecord = PublicProfileFields & {
  userId: string;
  favoritesPublic: boolean;
  reviewsPublic: boolean;
  statsPublic: boolean;
};

function privateAuthor(): PublicProfileFields {
  return { displayName: "Reader", avatarUrl: null, bio: null, profileUrl: null };
}

function safeAvatarUrl(value: string | null) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

function fieldsFor(row: {
  id: string;
  publicId: string | null;
  username: string | null;
  imageUrl: string | null;
  bio: string | null;
  profilePublic: boolean | null;
}): PublicProfileFields {
  if (!row.profilePublic) return privateAuthor();
  return {
    displayName: row.username?.trim() || "Reader",
    avatarUrl: safeAvatarUrl(row.imageUrl),
    bio: row.bio?.trim() || null,
    profileUrl: row.publicId ? `/readers/${encodeURIComponent(row.publicId)}` : null,
  };
}

export async function publicAuthors(userIds: string[]) {
  const ids = [...new Set(userIds)].filter(Boolean);
  if (!ids.length) return new Map<string, PublicProfileFields>();
  const rows = await db.select({
    id: profile.id,
    publicId: profileVisibility.publicId,
    username: profile.username,
    imageUrl: profile.imageUrl,
    bio: profile.bio,
    profilePublic: profileVisibility.profilePublic,
  }).from(profile).leftJoin(profileVisibility, eq(profileVisibility.profileId, profile.id))
    .where(inArray(profile.id, ids));
  const result = new Map(ids.map(id => [id, privateAuthor()]));
  for (const row of rows) result.set(row.id, fieldsFor(row));
  return result;
}

const publicIdSchema = z.uuid();

export async function publicProfile(publicId: string): Promise<PublicProfileRecord | null> {
  if (!publicIdSchema.safeParse(publicId).success) return null;
  const [row] = await db.select({
    id: profile.id,
    publicId: profileVisibility.publicId,
    username: profile.username,
    imageUrl: profile.imageUrl,
    bio: profile.bio,
    profilePublic: profileVisibility.profilePublic,
    favoritesPublic: profileVisibility.favoritesPublic,
    reviewsPublic: profileVisibility.reviewsPublic,
    statsPublic: profileVisibility.statsPublic,
  }).from(profile).leftJoin(profileVisibility, eq(profileVisibility.profileId, profile.id))
    .where(eq(profileVisibility.publicId, publicId)).limit(1);
  if (!row?.profilePublic) return null;
  return {
    userId: row.id,
    ...fieldsFor(row),
    favoritesPublic: row.favoritesPublic ?? false,
    reviewsPublic: row.reviewsPublic ?? false,
    statsPublic: row.statsPublic ?? false,
  };
}
