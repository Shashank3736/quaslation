import { cn } from '@/lib/utils'
import React from 'react'

export default function H2({ children, className }:{ children: React.ReactNode, className?: string }) {
  return (
    <h2 className={cn("scroll-m-20 pb-1 font-[family-name:var(--font-newsreader)] text-[1.9rem] font-medium leading-tight tracking-[-0.025em] first:mt-0 sm:text-4xl", className)}>{children}</h2>
  )
}
