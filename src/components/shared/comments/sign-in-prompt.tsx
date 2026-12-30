import Link from "next/link";

export function SignInPrompt() {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 rounded-[5px] border border-dashed border-[#D8D0C6] px-4 py-4 dark:border-[#34323F]">
      <p className="text-sm leading-6 text-[#655F6D] dark:text-[#AAA5B7]">
        Sign in to post a comment or reply with spoiler tags.
      </p>
      <Link
        href="/auth/sign-in"
        className="rounded-[3px] text-sm font-semibold text-[#3F52CE] underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3F52CE] dark:text-[#9FB0FF] dark:focus-visible:outline-[#93A5FF]"
      >
        Sign in
      </Link>
    </div>
  );
}
