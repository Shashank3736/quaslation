import Link from "next/link";
import Image from "next/image";
import { ReactNode } from "react";
import { SITE_LOGO } from "@/lib/brand.mjs";

export function AuthCard({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <main className="w-full max-w-md">
      <div className="rounded-[6px] border border-[#E4DDD3] bg-white p-6 shadow-sm dark:border-[#302E3A] dark:bg-[#1B1A22] sm:p-8">
        <Link href="/" className="inline-flex items-center gap-2 rounded-[3px] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3F52CE] dark:focus-visible:outline-[#93A5FF]">
          <Image src={SITE_LOGO} alt="" width={36} height={36} className="size-9 object-contain" />
          <span className="font-[family-name:var(--font-newsreader)] text-xl font-medium tracking-[-0.02em]">Quaslation</span>
        </Link>
        <h1 className="mt-6 font-[family-name:var(--font-newsreader)] text-3xl font-medium leading-tight tracking-[-0.03em]">{title}</h1>
        <p className="mt-2 text-sm leading-6 text-[#655F6D] dark:text-[#AAA5B7]">{description}</p>
        <div className="mt-6">{children}</div>
      </div>
    </main>
  );
}
