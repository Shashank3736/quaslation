import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseConfig } from "./config";

/**
 * Refresh the Supabase session cookie and return the current user.
 * Must be called for every request that may need an authenticated session.
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  const { url, key } = getSupabaseConfig();

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value)
        );
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options)
        );
        Object.entries(headers).forEach(([headerName, headerValue]) =>
          response.headers.set(headerName, headerValue)
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  return { response, user };
}

/**
 * Return a redirect that keeps any refreshed auth cookies and their
 * no-cache headers attached to the outgoing response.
 */
export function redirectWithSession(
  sessionResponse: NextResponse,
  destination: URL
) {
  const redirectResponse = NextResponse.redirect(destination);

  sessionResponse.cookies
    .getAll()
    .forEach((cookie) => redirectResponse.cookies.set(cookie));

  ["cache-control", "expires", "pragma"].forEach((headerName) => {
    const value = sessionResponse.headers.get(headerName);
    if (value) redirectResponse.headers.set(headerName, value);
  });

  return redirectResponse;
}
