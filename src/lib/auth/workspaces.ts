import { workspaceAccess } from "@/lib/db/team";

export function workspaceFor(path: string) {
  const segment = path.split("/")[1];
  if (segment === "admin" || segment === "translate") return "admin";
  if (segment === "contribute") return "contributor";
  if (segment === "moderation") return "moderator";
}

export async function hasWorkspace(userId: string, workspace: "moderator" | "contributor" | "admin") {
  const access = await workspaceAccess(userId);
  if (!access) return false;
  if (workspace === "contributor") return access.contributor;
  if (workspace === "moderator") return access.admin || access.moderator;
  return access.admin;
}
