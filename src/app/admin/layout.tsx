import { ModeToggle } from "@/components/system/dark-mode-button";
import { getAdminProfile } from "@/lib/auth/server";
import { SITE_LOGO } from "@/lib/brand.mjs";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminNavigation } from "./navigation";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  if (!(await getAdminProfile())) redirect("/");
  return <div className="min-h-dvh bg-[#FBF8F3] font-[family-name:var(--font-manrope)] text-[#1D1A24] dark:bg-[#111015] dark:text-[#F3EFE7]">
    <div className="mx-auto grid max-w-screen-2xl gap-6 p-4 lg:grid-cols-[15rem_minmax(0,1fr)] lg:p-8">
      <aside className="space-y-5 lg:sticky lg:top-8 lg:self-start">
        <div className="flex items-center justify-between gap-2">
          <Link href="/" className="inline-flex items-center gap-2 rounded-[3px] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3F52CE] dark:focus-visible:outline-[#93A5FF]">
            <Image src={SITE_LOGO} alt="" width={36} height={36} className="size-8 object-contain" />
            <span className="font-[family-name:var(--font-newsreader)] text-lg font-medium tracking-[-0.02em]">Quaslation</span>
          </Link>
          <ModeToggle size="icon" />
        </div>
        <AdminNavigation />
      </aside>
      <main className="min-w-0 py-2 lg:px-5">{children}</main>
    </div>
  </div>;
}
