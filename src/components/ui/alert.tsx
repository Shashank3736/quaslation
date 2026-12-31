import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const alertVariants = cva(
  "relative w-full rounded-[5px] border p-4 text-sm [&>svg~*]:pl-7 [&>svg+div]:translate-y-[-3px] [&>svg]:absolute [&>svg]:left-4 [&>svg]:top-4 [&>svg]:size-4",
  {
    variants: {
      variant: {
        default: "border-[#D6DFFF] bg-[#F2F5FF] text-[#24356F] [&>svg]:text-[#3F52CE] dark:border-[#2A3660] dark:bg-[#171D30] dark:text-[#C8D5FF] dark:[&>svg]:text-[#93A5FF]",
        destructive:
          "border-[#E8B8B0] bg-[#FFF2F0] text-[#7D2B20] [&>svg]:text-[#B24A3B] dark:border-[#5B2C2C] dark:bg-[#2A1717] dark:text-[#FFC5BF] dark:[&>svg]:text-[#FFB4A9]",
        warning:
          "border-[#EAD5B0] bg-[#FFF7E8] text-[#725017] [&>svg]:text-[#B67B22] dark:border-[#554224] dark:bg-[#2A2114] dark:text-[#F3D69A] dark:[&>svg]:text-[#F3C77B]",
        info:
          "border-[#B9DCEC] bg-[#EFF9FD] text-[#18506A] [&>svg]:text-[#2E88AF] dark:border-[#274657] dark:bg-[#14232C] dark:text-[#BDE7F6] dark:[&>svg]:text-[#81D2ED]",
        success:
          "border-[#B9DFCB] bg-[#EEF9F2] text-[#1F5A3A] [&>svg]:text-[#31855A] dark:border-[#244C36] dark:bg-[#14261B] dark:text-[#BDEBCF] dark:[&>svg]:text-[#7CD3A0]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

const Alert = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement> & VariantProps<typeof alertVariants>
>(({ className, variant, ...props }, ref) => (
  <div
    ref={ref}
    role="alert"
    className={cn(alertVariants({ variant }), className)}
    {...props}
  />
))
Alert.displayName = "Alert"

const AlertTitle = React.forwardRef<
  HTMLParagraphElement,
  React.HTMLAttributes<HTMLHeadingElement>
>(({ className, ...props }, ref) => (
  <h5
    ref={ref}
    className={cn("mb-1 font-semibold leading-none tracking-tight", className)}
    {...props}
  />
))
AlertTitle.displayName = "AlertTitle"

const AlertDescription = React.forwardRef<
  HTMLParagraphElement,
  React.HTMLAttributes<HTMLParagraphElement>
>(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn("text-sm leading-6 [&_p]:leading-relaxed", className)}
    {...props}
  />
))
AlertDescription.displayName = "AlertDescription"

export { Alert, AlertTitle, AlertDescription }
