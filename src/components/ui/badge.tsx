import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const badgeVariants = cva(
  "inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-none transition-colors focus:outline-hidden focus:ring-2 focus:ring-[#3F52CE] focus:ring-offset-2 dark:focus:ring-[#93A5FF]",
  {
    variants: {
      variant: {
        default:
          "border-transparent bg-[#FFF0E8] text-[#8F4A22] dark:bg-[#30221D] dark:text-[#FFC5A3]",
        secondary:
          "border-[#E4DDD3] bg-[#F5F1EB] text-[#3F3A47] dark:border-[#3A3845] dark:bg-[#24232E] dark:text-[#D6D1DF]",
        destructive:
          "border-transparent bg-[#FDE8E8] text-[#9B3B3B] dark:bg-[#3A2024] dark:text-[#FFB4AB]",
        outline:
          "border-[#E4DDD3] bg-transparent text-[#655F6D] dark:border-[#3A3845] dark:text-[#AAA5B7]",
        pink: "border-transparent bg-[#FDE8EC] text-[#9B3B54] dark:bg-[#3A2029] dark:text-[#FFC2D0]",
        purple: "border-transparent bg-[#EEF0FF] text-[#3F52CE] dark:bg-[#20243F] dark:text-[#B6C2FF]",
        orange: "border-transparent bg-[#FFF4E5] text-[#8A5A17] dark:bg-[#30261A] dark:text-[#F3C77B]",
        blue: "border-transparent bg-[#EAF2FF] text-[#2E4BA8] dark:bg-[#19243F] dark:text-[#B6CCFF]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props} />
  )
}

export { Badge, badgeVariants }
