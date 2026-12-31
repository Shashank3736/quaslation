"use client";

import { useEffect } from "react";

// An old tab can still hold the previous reader's page after a sign-out elsewhere.
export function ReaderSession({ owner }: { owner: string | null }) {
  useEffect(() => {
    const controller = new AbortController();
    async function verify() {
      if (document.hidden) return;
      try {
        const result = await fetch("/api/reading?session=1", {
          cache: "no-store", headers: { "X-Reader": owner ?? "guest" }, signal: controller.signal,
        });
        if (result.status === 401 && !controller.signal.aborted) window.location.reload();
      } catch { /* Offline readers can keep reading the current page. */ }
    }
    function restore(event: PageTransitionEvent) { if (event.persisted) void verify(); }
    document.addEventListener("visibilitychange", verify);
    window.addEventListener("pageshow", restore);
    return () => {
      controller.abort();
      document.removeEventListener("visibilitychange", verify);
      window.removeEventListener("pageshow", restore);
    };
  }, [owner]);
  return null;
}
