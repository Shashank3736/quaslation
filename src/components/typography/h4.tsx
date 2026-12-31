import { cn } from '@/lib/utils'
import React from 'react'

export default function H4({ children, className }:{ children: React.ReactNode, className?: string }) {
  return (
    <h4 className={cn("scroll-m-20 font-[family-name:var(--font-newsreader)] text-xl font-semibold leading-snug tracking-[-0.01em]", className)}>{children}</h4>
  )
}
