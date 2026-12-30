import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const primaryStyle =
  "border border-[#3F52CE] bg-[#3F52CE] text-white shadow-none hover:border-[#3344B4] hover:bg-[#3344B4] dark:border-[#93A5FF] dark:bg-[#93A5FF] dark:text-[#111322] dark:hover:border-[#A9B8FF] dark:hover:bg-[#A9B8FF]"
const outlineStyle =
  "border border-[#D8D0C4] bg-white/80 text-[#1D1A24] shadow-none hover:border-[#3F52CE] hover:bg-[#F5F1EB] dark:border-[#363442] dark:bg-[#1A1921] dark:text-[#F3EFE7] dark:hover:border-[#93A5FF] dark:hover:bg-[#22212B]"
const ghostStyle =
  "border border-transparent bg-transparent text-[#655F6D] shadow-none hover:bg-[#F3EFE9] hover:text-[#1D1A24] dark:text-[#AAA5B7] dark:hover:bg-[#24232E] dark:hover:text-[#F3EFE7]"
const destructiveStyle =
  "border border-[#B24A3B] bg-[#B24A3B] text-white shadow-none hover:border-[#943A2F] hover:bg-[#943A2F] dark:border-[#FFB4A9] dark:bg-[#FFB4A9] dark:text-[#370B07] dark:hover:border-[#FFC7BF] dark:hover:bg-[#FFC7BF]"

const buttonVariants = cva(
  "inline-flex items-center justify-center whitespace-nowrap rounded-[4px] font-[family-name:var(--font-manrope)] text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3F52CE] disabled:pointer-events-none disabled:opacity-50 dark:focus-visible:outline-[#93A5FF]",
  {
    variants: {
      variant: {
        default: primaryStyle,
        primary: primaryStyle,
        secondary: outlineStyle,
        outline: outlineStyle,
        destructive: destructiveStyle,
        ghost: ghostStyle,
        link: "border-0 bg-transparent p-0 text-[#3F52CE] underline-offset-4 hover:underline dark:text-[#9FB0FF]",
        editorial: primaryStyle,
        editorialOutline: outlineStyle,
        editorialGhost: ghostStyle,
      },
      size: {
        default: "h-10 px-4 py-2",
        sm: "h-9 px-3 text-sm",
        lg: "h-11 px-6",
        icon: "h-10 w-10 p-0",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button"
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    )
  }
)
Button.displayName = "Button"

export { Button, buttonVariants }
