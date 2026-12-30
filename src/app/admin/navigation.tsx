"use client";

import { BookOpen, CalendarDays, LayoutDashboard, MessagesSquare, Settings2, Users } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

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
  return <nav aria-label="Administration" className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-1">
    {sections.map(({ href, title, icon: Icon }) => {
      const active = href === path || (href !== "/admin" && path.startsWith(href + "/"));
      return <Link key={href} href={href} aria-current={active ? "page" : undefined}
        className="flex items-center gap-2 rounded-lg border-2 border-transparent px-3 py-3 text-sm font-bold hover:bg-accent aria-[current=page]:border-black aria-[current=page]:bg-brutal-yellow aria-[current=page]:text-black">
        <Icon size={17} aria-hidden />{title}
      </Link>;
    })}
  </nav>;
}
