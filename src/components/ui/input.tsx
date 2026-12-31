import * as React from "react"

import { cn } from "@/lib/utils"

export interface InputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {}

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          "flex h-10 min-h-[44px] w-full rounded-[4px] border border-[#DDD5CA] bg-[#FBF8F3] px-3 py-2 text-sm text-[#1D1A24] outline-none transition-colors placeholder:text-[#8A8392] focus:border-[#3F52CE] focus:ring-2 focus:ring-[#3F52CE]/20 disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#3A3845] dark:bg-[#14131A] dark:text-[#F3EFE7] dark:placeholder:text-[#8F899B] dark:focus:border-[#93A5FF] dark:focus:ring-[#93A5FF]/25",
          className
        )}
        ref={ref}
        {...props}
      />
    )
  }
)
Input.displayName = "Input"

export { Input }
