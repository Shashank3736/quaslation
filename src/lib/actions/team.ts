"use server";

import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { CACHE_TAGS } from "@/lib/cache";
import { requireAdminProfile, verifiedRecipient } from "@/lib/auth/server";
import { roleCache } from "@/lib/auth/role-cache";
import { acceptInvite, createInvite, revokeInvite, TeamError } from "@/lib/db/team";

const positive = z.coerce.number().int().positive().max(2147483647);
const invitation = z.object({
  email: z.string().trim().email().max(254),
  role: z.enum(["TRANSLATOR", "EDITOR", "MODERATOR"]),
  novelId: positive.nullable(),
}).refine(v => (v.role === "MODERATOR") === (v.novelId === null));

async function refreshTeam(userId?: string | null) {
  if (userId) {
    await roleCache.invalidate(userId);
    updateTag(CACHE_TAGS.role.byUser(userId));
  }
  revalidatePath("/admin/team");
  revalidatePath("/user-profile");
  revalidatePath("/contribute", "layout");
  revalidatePath("/moderation");
}

function failure(error: unknown) {
  return { error: error instanceof TeamError ? error.message : "Could not save. Refresh and try again." };
}

export async function inviteAction(_: unknown, data: FormData) {
  const admin = await requireAdminProfile();
  const parsed = invitation.safeParse({
    email: data.get("email"), role: data.get("role"), novelId: data.get("novelId"),
  });
  if (!parsed.success) return { error: "Check the email, role and novel." };
  try {
    await createInvite(admin.id, parsed.data);
    await refreshTeam();
    return { message: "Invitation created. The reader can accept it from their profile." };
  } catch (error) { return failure(error); }
}

export async function revokeAction(_: unknown, data: FormData) {
  const admin = await requireAdminProfile();
  try {
    const user = await revokeInvite(admin.id, z.uuid().parse(data.get("id")));
    await refreshTeam(user);
    return { message: "Revoked." };
  } catch (error) { return failure(error); }
}

export async function acceptAction(_: unknown, data: FormData) {
  const actor = await verifiedRecipient();
  if (!actor) return { error: "Verify your email before accepting." };
  try {
    await acceptInvite(z.uuid().parse(data.get("id")), actor.id, actor.email);
    await refreshTeam(actor.id);
    return { message: "Invitation accepted." };
  } catch (error) { return failure(error); }
}
