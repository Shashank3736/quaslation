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
import Image from "next/image";
import Link from "next/link";
import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";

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
    title: "Contact Us",
    href: "/contact",
  },
];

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

export default function Navbar({ user }: { user: NavbarUser | null }) {
  const [scrolled, setScrolled] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 10);
    };

    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const signInHref =
    pathname && pathname !== "/"
      ? `/auth/sign-in?next=${encodeURIComponent(pathname)}`
      : "/auth/sign-in";

  return (
    <nav
      aria-label="Main navigation"
      className={cn(
        "flex flex-wrap justify-between items-center sticky top-0 z-50 bg-background border-b-brutal-lg border-black dark:border-white transition-shadow duration-300",
        scrolled && "shadow-brutal-lg dark:shadow-white"
      )}
    >
      {/* Logo/Brand Area */}
      <div className="flex min-w-0 items-center px-2 py-3 md:px-4">
        <Image
          alt="Quaslation logo"
          src={"/icon.jpg"}
          width={256}
          height={256}
          className="rounded-full w-10 h-10 border-brutal border-black hidden md:block"
        />
        <Sheet>
          <SheetTrigger
            className="md:hidden p-1 hover:bg-black/10 dark:hover:bg-white/10 rounded transition-colors"
            aria-label="Open navigation menu"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth={2.5}
              stroke="currentColor"
              className="size-6"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h8.25"
              />
            </svg>
          </SheetTrigger>
          <SheetContent
            className="flex flex-col bg-background border-r-brutal border-black dark:border-white shadow-brutal-lg"
            side={"left"}
          >
            <SheetHeader>
              <SheetTitle className="text-center font-bold text-xl uppercase">
                Index
              </SheetTitle>
              <SheetDescription className="sr-only">
                Site navigation links
              </SheetDescription>
              <Separator className="bg-black dark:bg-white h-[3px]" />
              {navLinks.map((data) => (
                <SheetClose key={data.title} asChild>
                  <Button
                    variant={"outline"}
                    className="hover:bg-brutal-cyan hover:text-black hover:-translate-x-1 hover:-translate-y-1 hover:shadow-brutal transition-all"
                    asChild
                  >
                    <Link href={data.href}>{data.title}</Link>
                  </Button>
                </SheetClose>
              ))}
              <SheetClose
                key={"dark-mode"}
                asChild
                className="flex justify-center"
                data-inside-interaction="true"
              >
                <ModeToggle showTheme />
              </SheetClose>
            </SheetHeader>
          </SheetContent>
        </Sheet>
        <Link
          href={"/"}
          className="ml-1 text-[clamp(1.125rem,5vw,1.5rem)] md:ml-3 font-bold tracking-tight hover:scale-105 transition-transform"
        >
          Quaslation
        </Link>
      </div>

      {/* Desktop Navigation */}
      <div
        className="hidden md:flex space-x-2 justify-center items-center px-4"
        role="navigation"
        aria-label="Desktop navigation"
      >
        {navLinks.map((data) => (
          <Button
            key={data.title}
            variant={"outline"}
            className="hover:bg-brutal-cyan hover:text-black hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-brutal transition-all font-semibold"
            asChild
          >
            <Link href={data.href}>{data.title}</Link>
          </Button>
        ))}
        <ModeToggle />
      </div>

      {/* Auth Section */}
      <div className="flex flex-wrap gap-2 justify-center items-center px-2 py-3 md:px-4">
        {user ? (
          <>
            {user.role === "ADMIN" ? (
              <Button variant="outline" size="sm" asChild className="hidden sm:inline-flex">
                <Link href="/admin">Admin</Link>
              </Button>
            ) : null}
            <Button variant="outline" asChild>
              <Link href="/user-profile" aria-label="Open your profile">
                <span className="mr-2 inline-flex h-6 w-6 items-center justify-center rounded-full bg-brutal-purple text-xs font-bold text-white">
                  {getDisplayName(user).charAt(0).toUpperCase()}
                </span>
                <span className="max-w-24 truncate">{getDisplayName(user)}</span>
              </Link>
            </Button>
          </>
        ) : (
          <Button asChild className="font-semibold">
            <Link href={signInHref}>Sign In</Link>
          </Button>
        )}
      </div>
    </nav>
  );
}
