import { cn } from '@/lib/utils'
import React from 'react'

export default function H3({ children, className }:{ children: React.ReactNode, className?: string }) {
  return (
    <h3 className={cn("scroll-m-20 font-[family-name:var(--font-newsreader)] text-2xl font-semibold leading-snug tracking-[-0.015em]", className)}>{children}</h3>
  )
}
