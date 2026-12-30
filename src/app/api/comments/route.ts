import { NextRequest, NextResponse } from "next/server";
import { getCurrentProfile } from "@/lib/auth/server";
import { hasWorkspace } from "@/lib/auth/workspaces";
import { getComments } from "@/lib/actions/comments";

export async function GET(request: NextRequest) {
  const novelId = Number(request.nextUrl.searchParams.get("novelId"));
  const chapter = request.nextUrl.searchParams.get("chapter");
  if (!Number.isSafeInteger(novelId) || novelId <= 0 || !chapter)
    return NextResponse.json({ error: "Novel and chapter required." }, { status: 400 });
  const [profile, comments] = await Promise.all([getCurrentProfile(), getComments(novelId, chapter)]);
  const canModerate = profile ? await hasWorkspace(profile.id, "moderator") : false;
  return NextResponse.json({ comments, canModerate },
    { headers: { "Cache-Control": "private, no-store" } });
}
