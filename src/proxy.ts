import { NextResponse, type NextRequest } from "next/server";
import { hasWorkspace, workspaceFor } from "./lib/auth/workspaces";
import { chapterIdRedirect } from "./lib/config";
import { redirectWithSession, updateSession } from "./lib/supabase/proxy";

const chapterRedirectMap = new Map(Object.entries(chapterIdRedirect));

export default async function proxy(request: NextRequest) {
  const url = request.nextUrl;
  const { pathname, search } = url;

  // Preserve legacy chapter redirects before doing session work.
  if (pathname.startsWith("/chapter/")) {
    const chapterId = pathname.split("/")[2];
    const chapterSlugs = chapterRedirectMap.get(chapterId);

    if (chapterSlugs) {
      return NextResponse.redirect(
        new URL(
          `/novels/${chapterSlugs.novel}/${chapterSlugs.chapter}`,
          request.url
        )
      );
    }
  }

  const { response, user } = await updateSession(request);

  const workspace = workspaceFor(pathname);
  if (!workspace) {
    return response;
  }

  if (!user) {
    const signInUrl = new URL("/auth/sign-in", request.url);
    signInUrl.searchParams.set("next", `${pathname}${search}`);
    return redirectWithSession(response, signInUrl);
  }

  // A redirect would replay a draft POST at the home page. The action
  // authenticates again and locks the assignment on save, allowing the
  // editor to display a denial without losing the user's unsaved text.
  if (workspace === "contributor" && request.method === "POST" && request.headers.has("next-action")) {
    return response;
  }

  try {
    if (!(await hasWorkspace(user.id, workspace))) {
      return redirectWithSession(response, new URL("/", request.url));
    }
  } catch (error) {
    console.error("Proxy authorization error:", error);
    return redirectWithSession(response, new URL("/", request.url));
  }

  return response;
}

export const config = {
  matcher: [
    // Always run for admin routes, even when a dynamic segment looks like a
    // static file (e.g. /admin/chapters/edit/1.png), so the extension
    // exclusion below cannot bypass auth.
    "/admin",
    "/admin/:path*",
    "/translate/:path*",
    "/contribute/:path*",
    "/moderation/:path*",
    // Skip Next.js internals and static files unless they appear in search params.
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    // Always run for API routes.
    "/(api|trpc)(.*)",
  ],
};
