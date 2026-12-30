import React from 'react'

export default function MainLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-[760px] px-4 py-12 sm:px-6 sm:py-16">
      <article className="prose max-w-none text-[#3F3A47] dark:prose-invert dark:text-[#D6D1DF] prose-headings:font-[family-name:var(--font-newsreader)] prose-headings:font-medium prose-headings:tracking-[-0.025em] prose-headings:text-[#1D1A24] dark:prose-headings:text-[#F3EFE7] prose-p:text-[#3F3A47] prose-li:text-[#3F3A47] prose-a:text-[#3F52CE] prose-strong:text-[#1D1A24] dark:prose-p:text-[#D6D1DF] dark:prose-li:text-[#D6D1DF] dark:prose-a:text-[#9FB0FF] dark:prose-strong:text-[#F3EFE7] prose-hr:border-[#E4DDD3] dark:prose-hr:border-[#302E3A]">
        {children}
      </article>
    </div>
  )
}
