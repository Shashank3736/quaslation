import { DISCORD_INVITE_URL } from "@/lib/config";
import { SITE_LOGO } from "@/lib/brand.mjs";
import Image from "next/image";
import Link from "next/link";
import { MessageCircle } from "lucide-react";

const footerLinks = [
  {
    name: "About",
    href: "/about",
  },
  {
    name: "Privacy",
    href: "/privacy",
  },
  {
    name: "Terms",
    href: "/terms-of-service",
  },
  {
    name: "Comment policy",
    href: "/comment-policy",
  },
  {
    name: "Contact",
    href: "/contact",
  },
];

const socialLinks = [
  {
    name: "Discord",
    href: DISCORD_INVITE_URL,
    icon: MessageCircle,
  },
];

export function FooterComponent() {
  return (
    <footer className="w-full border-t border-[#E4DDD3] bg-[#FBF8F3] font-[family-name:var(--font-manrope)] text-[#1D1A24] [.reader-focus_&]:hidden dark:border-[#2C2A36] dark:bg-[#111015] dark:text-[#F3EFE7]">
      <div className="mx-auto flex max-w-[1024px] flex-col gap-7 px-4 py-9 sm:px-6 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-3">
          <Image
            alt=""
            src={SITE_LOGO}
            width={36}
            height={36}
            className="size-8 shrink-0 object-contain"
          />
          <span className="font-[family-name:var(--font-newsreader)] text-lg font-medium tracking-[-0.02em]">
            Quaslation
          </span>
          <span className="hidden text-sm text-[#746D7D] sm:inline dark:text-[#A8A3B5]">
            · Fan-translated Asian web novels
          </span>
        </div>

        <nav
          aria-label="Footer navigation"
          className="flex flex-wrap items-center gap-x-5 gap-y-2"
        >
          {footerLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="rounded-[3px] text-sm text-[#655F6D] transition-colors hover:text-[#1D1A24] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3F52CE] dark:text-[#AAA5B7] dark:hover:text-[#F3EFE7] dark:focus-visible:outline-[#93A5FF]"
            >
              {link.name}
            </Link>
          ))}
        </nav>
      </div>

      <div className="border-t border-[#ECE6DD] dark:border-[#23212B]">
        <div className="mx-auto flex max-w-[1024px] flex-col-reverse items-start justify-between gap-3 px-4 py-5 text-xs text-[#746D7D] sm:flex-row sm:items-center sm:px-6 dark:text-[#9993A6]">
          <p>
            &copy; {new Date().getFullYear()} Quaslation. All rights reserved.
          </p>
          <div className="flex items-center gap-4">
            {socialLinks.map((social) => {
              const Icon = social.icon;
              return (
                <Link
                  key={social.name}
                  href={social.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-[3px] transition-colors hover:text-[#1D1A24] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3F52CE] dark:hover:text-[#F3EFE7] dark:focus-visible:outline-[#93A5FF]"
                  aria-label={`${social.name} (opens in new tab)`}
                >
                  <Icon className="size-4" aria-hidden="true" />
                  {social.name}
                </Link>
              );
            })}
          </div>
        </div>
      </div>
    </footer>
  );
}
