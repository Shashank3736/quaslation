"use client";

import { BookOpen, CalendarDays, LayoutDashboard, MessagesSquare, Settings2, Users } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const sections = [
  { href: "/admin", title: "Overview", icon: LayoutDashboard },
  { href: "/admin/novel", title: "Novels", icon: BookOpen },
  { href: "/admin/team", title: "Team", icon: Users },
  { href: "/admin/chapters", title: "Releases", icon: CalendarDays },
  { href: "/admin/providers", title: "Providers", icon: Settings2 },
  { href: "/admin/comments", title: "Moderation", icon: MessagesSquare },
];

export function AdminNavigation() {
  const path = usePathname();
  return <nav aria-label="Administration" className="grid grid-cols-2 gap-1 sm:grid-cols-3 lg:grid-cols-1">
    {sections.map(({ href, title, icon: Icon }) => {
      const active = href === path || (href !== "/admin" && path.startsWith(href + "/"));
      return <Link key={href} href={href} aria-current={active ? "page" : undefined}
        className={cn("flex items-center gap-2 rounded-[4px] px-3 py-2.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3F52CE] dark:focus-visible:outline-[#93A5FF]",
          active ? "bg-[#F0EBE3] text-[#1D1A24] dark:bg-[#24232E] dark:text-[#F3EFE7]" : "text-[#655F6D] hover:bg-[#F3EFE9] hover:text-[#1D1A24] dark:text-[#AAA5B7] dark:hover:bg-[#201F29] dark:hover:text-[#F3EFE7]")}>
        <Icon size={17} aria-hidden />{title}
      </Link>;
    })}
  </nav>;
}
