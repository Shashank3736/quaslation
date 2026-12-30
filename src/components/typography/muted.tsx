import { cn } from '@/lib/utils'
import React from 'react'

export default function Muted({ children, className }:{ children: React.ReactNode, className?: string }) {
  return (
    <p className={cn("text-sm text-[#655F6D] dark:text-[#AAA5B7]", className)}>{children}</p>
  )
}
