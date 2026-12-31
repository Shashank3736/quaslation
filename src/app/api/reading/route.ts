import { getCurrentProfile } from "@/lib/auth/server";
import { readAccount, updateReader } from "@/lib/db/reading";
import { mutation } from "@/lib/reading";

function reply(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function GET(request: Request) {
  const actor = await getCurrentProfile();
  const params = new URL(request.url).searchParams;
  if (params.has("session")) {
    return (actor?.id ?? "guest") === request.headers.get("X-Reader") ? reply("ok") : reply("session", 401);
  }
  if (!actor || actor.id !== request.headers.get("X-Reader")) return reply("session", 401);
  const id = params.get("novel");
  if (id && (!/^[1-9]\d{0,9}$/.test(id) || Number(id) > 2147483647)) return reply("invalid", 400);
  return reply(await readAccount(actor.id, id ? Number(id) : undefined));
}

export async function POST(request: Request) {
  if (request.headers.get("content-type") !== "application/json" ||
    request.headers.get("sec-fetch-site") === "cross-site") return reply("invalid", 403);
  const actor = await getCurrentProfile();
  if (!actor || actor.id !== request.headers.get("X-Reader")) return reply("session", 401);
  const parsed = mutation.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return reply("invalid", 400);
  const status = await updateReader(actor.id, parsed.data);
  return reply(status, status === "saved" || status === "reread" ? 200 : 409);
}
