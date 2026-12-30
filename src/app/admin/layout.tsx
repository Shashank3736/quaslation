import { ModeToggle } from "@/components/system/dark-mode-button";
import { getAdminProfile } from "@/lib/auth/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminNavigation } from "./navigation";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  if (!(await getAdminProfile())) redirect("/");
  return <div className="min-h-dvh bg-background bg-pattern">
    <div className="mx-auto grid max-w-screen-2xl gap-6 p-4 lg:grid-cols-[15rem_minmax(0,1fr)] lg:p-8">
      <aside className="space-y-5 lg:sticky lg:top-8 lg:self-start">
        <div className="flex items-center justify-between gap-2">
          <Link href="/" className="text-xl font-bold tracking-tight">← Quaslation</Link>
          <ModeToggle />
        </div>
        <AdminNavigation />
      </aside>
      <main className="min-w-0 py-2 lg:px-5">{children}</main>
    </div>
  </div>;
}
