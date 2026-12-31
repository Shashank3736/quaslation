/**
 * Only allow redirects to local application paths.
 */
export function getSafeRedirectPath(
  value: string | null | undefined,
  fallback = "/"
): string {
  if (typeof value !== "string" || !value) return fallback;

  const trimmed = value.trim();
  if (
    !trimmed.startsWith("/") ||
    /[\r\n\t]/.test(trimmed) ||
    trimmed.startsWith("//") ||
    trimmed.startsWith("/\\") ||
    trimmed.startsWith("/auth/sign-in") ||
    trimmed.startsWith("/auth/sign-up") ||
    trimmed.startsWith("/auth/callback")
  ) {
    return fallback;
  }

  return trimmed;
}

export function getSignInUrl(nextPath?: string) {
  const safeNext = getSafeRedirectPath(nextPath, "");
  return safeNext
    ? `/auth/sign-in?next=${encodeURIComponent(safeNext)}`
    : "/auth/sign-in";
}
