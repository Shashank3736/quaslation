"use client";

import { ModeToggle } from "@/components/system/dark-mode-button";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { SITE_LOGO } from "@/lib/brand.mjs";
import { Menu } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";

const navLinks = [
  {
    title: "Home",
    href: "/home",
  },
  {
    title: "Novels",
    href: "/novels",
  },
  {
    title: "Library",
    href: "/library",
  },
  {
    title: "Contact",
    href: "/contact",
  },
];

const editorialMenu =
  "border! border-[#E4DDD3]! bg-white! text-[#1D1A24]! shadow-lg! dark:border-[#34323F]! dark:bg-[#1B1A22]! dark:text-[#F3EFE7]!";

interface NavbarUser {
  username: string | null;
  firstName: string | null;
  lastName: string | null;
  email: string | null;
  role: string;
}

function getDisplayName(user: NavbarUser) {
  return (
    user.username ||
    [user.firstName, user.lastName].filter(Boolean).join(" ").trim() ||
    user.email?.split("@")[0] ||
    "Account"
  );
}

function isCurrentPath(pathname: string | null, href: string) {
  if (!pathname) return false;
  if (href === "/home") return pathname === "/" || pathname === "/home";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export default function Navbar({ user }: { user: NavbarUser | null }) {
  const pathname = usePathname();

  const signInHref =
    pathname && pathname !== "/"
      ? `/auth/sign-in?next=${encodeURIComponent(pathname)}`
      : "/auth/sign-in";

  return (
    <nav
      aria-label="Main navigation"
      className="sticky top-0 z-50 border-b border-[#E4DDD3] bg-[#FBF8F3]/95 text-[#1D1A24] backdrop-blur supports-[backdrop-filter]:bg-[#FBF8F3]/85 [.reader-focus_&]:hidden dark:border-[#2C2A36] dark:bg-[#111015]/95 dark:text-[#F3EFE7] dark:supports-[backdrop-filter]:bg-[#111015]/85"
    >
      <div className="mx-auto flex h-[68px] max-w-[1024px] items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-1 sm:gap-2">
          <Sheet>
            <SheetTrigger
              className="inline-flex size-10 shrink-0 items-center justify-center rounded-[4px] text-[#1D1A24] transition-colors hover:bg-[#F0EBE3] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3F52CE] dark:text-[#F3EFE7] dark:hover:bg-[#24232E] dark:focus-visible:outline-[#93A5FF] md:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="size-5" aria-hidden="true" />
            </SheetTrigger>
            <SheetContent
              side="left"
              className="flex flex-col border-r border-[#E4DDD3] bg-[#FBF8F3] p-6 text-[#1D1A24] shadow-none dark:border-[#2C2A36] dark:bg-[#111015] dark:text-[#F3EFE7]"
            >
              <SheetHeader className="space-y-4 text-left">
                <SheetTitle className="flex items-center gap-2.5 pr-8 font-[family-name:var(--font-newsreader)] text-2xl font-medium tracking-[-0.025em] text-[#1D1A24] dark:text-[#F3EFE7]">
                  <Image
                    alt=""
                    src={SITE_LOGO}
                    width={36}
                    height={36}
                    className="size-9 object-contain"
                  />
                  Quaslation
                </SheetTitle>
                <SheetDescription className="sr-only">
                  Site navigation links
                </SheetDescription>
                <div className="h-px w-full bg-[#E4DDD3] dark:bg-[#2C2A36]" />
              </SheetHeader>

              <nav
                aria-label="Mobile navigation"
                className="mt-2 flex flex-col gap-1 font-[family-name:var(--font-manrope)]"
              >
                {navLinks.map((data) => {
                  const current = isCurrentPath(pathname, data.href);
                  return (
                    <SheetClose key={data.title} asChild>
                      <Link
                        href={data.href}
                        aria-current={current ? "page" : undefined}
                        className={cn(
                          "flex min-h-11 items-center justify-between rounded-[4px] px-3 py-2.5 text-base font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3F52CE] dark:focus-visible:outline-[#93A5FF]",
                          current
                            ? "bg-[#F0EBE3] text-[#1D1A24] dark:bg-[#24232E] dark:text-[#F3EFE7]"
                            : "text-[#514B59] hover:bg-[#F3EFE9] hover:text-[#1D1A24] dark:text-[#B8B3C4] dark:hover:bg-[#201F29] dark:hover:text-[#F3EFE7]"
                        )}
                      >
                        {data.title}
                        {current && (
                          <span
                            className="size-1.5 rounded-full bg-[#617AFF]"
                            aria-hidden="true"
                          />
                        )}
                      </Link>
                    </SheetClose>
                  );
                })}
              </nav>

              <div className="mt-auto flex items-center justify-between gap-4 border-t border-[#E4DDD3] pt-5 dark:border-[#2C2A36]">
                <span className="font-[family-name:var(--font-manrope)] text-sm font-medium text-[#655F6D] dark:text-[#AAA5B7]">
                  Theme
                </span>
                <ModeToggle
                  showTheme
                  variant="editorialOutline"
                  contentClassName={editorialMenu}
                  contentInteraction
                />
              </div>
            </SheetContent>
          </Sheet>

          <Link
            href="/"
            className="flex items-center gap-2 rounded-[4px] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3F52CE] dark:focus-visible:outline-[#93A5FF]"
          >
            <Image
              alt=""
              src={SITE_LOGO}
              width={40}
              height={40}
              priority
              className="size-8 shrink-0 object-contain sm:size-10"
            />
            <span className="font-[family-name:var(--font-newsreader)] text-[1.35rem] font-medium leading-none tracking-[-0.025em] sm:text-2xl">
              Quaslation
            </span>
          </Link>
        </div>

        <div
          className="hidden items-center gap-1 font-[family-name:var(--font-manrope)] md:flex"
          role="navigation"
          aria-label="Desktop navigation"
        >
          {navLinks.map((data) => {
            const current = isCurrentPath(pathname, data.href);
            return (
              <Link
                key={data.title}
                href={data.href}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "rounded-[4px] px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3F52CE] dark:focus-visible:outline-[#93A5FF]",
                  current
                    ? "bg-[#F0EBE3] text-[#1D1A24] dark:bg-[#24232E] dark:text-[#F3EFE7]"
                    : "text-[#655F6D] hover:bg-[#F3EFE9] hover:text-[#1D1A24] dark:text-[#AAA5B7] dark:hover:bg-[#201F29] dark:hover:text-[#F3EFE7]"
                )}
              >
                {data.title}
              </Link>
            );
          })}
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <div className="hidden md:block">
            <ModeToggle
              variant="editorialOutline"
              size="icon"
              contentClassName={editorialMenu}
            />
          </div>

          {user ? (
            <>
              {user.role === "ADMIN" ? (
                <Button
                  variant="editorialOutline"
                  size="sm"
                  asChild
                  className="hidden h-9 px-3.5 lg:inline-flex"
                >
                  <Link href="/admin">Admin</Link>
                </Button>
              ) : null}
              <Button
                variant="editorialOutline"
                asChild
                className="h-10 gap-2 px-2.5 sm:px-3"
              >
                <Link
                  href="/user-profile"
                  aria-label={`Open profile for ${getDisplayName(user)}`}
                >
                  <span className="inline-flex size-6 items-center justify-center rounded-full bg-[#EAF2FF] text-xs font-semibold text-[#2E4BA8] dark:bg-[#243253] dark:text-[#B6CCFF]">
                    {getDisplayName(user).charAt(0).toUpperCase()}
                  </span>
                  <span className="hidden max-w-24 truncate text-sm font-semibold sm:inline">
                    {getDisplayName(user)}
                  </span>
                </Link>
              </Button>
            </>
          ) : (
            <Button
              variant="editorialOutline"
              asChild
              className="h-10 px-3.5 sm:px-4"
            >
              <Link href={signInHref}>Sign in</Link>
            </Button>
          )}
        </div>
      </div>
    </nav>
  );
}
