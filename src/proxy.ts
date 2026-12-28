import { NextResponse, type NextRequest } from "next/server";
import { getCachedUserRole } from "./lib/auth/role-cache";
import { chapterIdRedirect } from "./lib/config";
import { redirectWithSession, updateSession } from "./lib/supabase/proxy";

const chapterRedirectMap = new Map(Object.entries(chapterIdRedirect));

function isProtectedRoute(pathname: string) {
  return (
    pathname === "/admin" ||
    pathname.startsWith("/admin/") ||
    pathname === "/translate" ||
    pathname.startsWith("/translate/")
  );
}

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

  if (!isProtectedRoute(pathname)) {
    return response;
  }

  if (!user) {
    const signInUrl = new URL("/auth/sign-in", request.url);
    signInUrl.searchParams.set("next", `${pathname}${search}`);
    return redirectWithSession(response, signInUrl);
  }

  try {
    const role = await getCachedUserRole(user.id);

    if (role !== "ADMIN") {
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
    // Skip Next.js internals and static files unless they appear in search params.
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    // Always run for API routes.
    "/(api|trpc)(.*)",
  ],
};
