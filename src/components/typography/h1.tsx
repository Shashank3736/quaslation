import { cn } from '@/lib/utils'
import React from 'react'

export default function H1({ children, className }:{ children: React.ReactNode, className?: string }) {
  return (
    <h1 className={cn("scroll-m-20 text-balance font-[family-name:var(--font-newsreader)] text-[2.5rem] font-medium leading-[1.04] tracking-[-0.035em] sm:text-[3.25rem]", className)}>{children}</h1>
  )
}
