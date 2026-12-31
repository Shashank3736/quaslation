"use client"

import * as TabsPrimitive from "@radix-ui/react-tabs"

import * as React from "react"

import { cn } from "@/lib/utils"

type TabsVariant = "default" | "editorial"

function Tabs({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Root>) {
  return (
    <TabsPrimitive.Root
      data-slot="tabs"
      className={cn("w-full", className)}
      {...props}
    />
  )
}

function TabsList({
  className,
  variant = "default",
  ...props
}: React.ComponentProps<typeof TabsPrimitive.List> & {
  variant?: TabsVariant
}) {
  return (
    <TabsPrimitive.List
      data-slot="tabs-list"
      className={cn(
        variant === "editorial"
          ? "inline-flex h-auto items-center gap-1 rounded-[5px] border border-[#E4DDD3] bg-[#F3EFE8] p-1 dark:border-[#302E3A] dark:bg-[#1B1A22]"
          : "inline-flex h-12 items-center justify-center rounded-lg border-brutal-mobile md:border-brutal border-black dark:border-white bg-background p-1 text-foreground shadow-brutal-mobile dark:shadow-brutal-mobile-dark md:shadow-brutal md:dark:shadow-brutal-dark",
        className,
      )}
      {...props}
    />
  )
}

function TabsTrigger({
  className,
  variant = "default",
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Trigger> & {
  variant?: TabsVariant
}) {
  return (
    <TabsPrimitive.Trigger
      data-slot="tabs-trigger"
      className={cn(
        variant === "editorial"
          ? "inline-flex min-h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-[3px] border border-transparent px-4 py-1.5 text-sm font-semibold text-[#655F6D] transition-colors hover:text-[#1D1A24] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3F52CE] disabled:pointer-events-none disabled:opacity-50 data-[state=active]:border-[#DDD5CA] data-[state=active]:bg-white data-[state=active]:text-[#1D1A24] data-[state=active]:shadow-sm dark:text-[#AAA5B7] dark:hover:text-[#F3EFE7] dark:focus-visible:outline-[#93A5FF] dark:data-[state=active]:border-[#3A3845] dark:data-[state=active]:bg-[#24232E] dark:data-[state=active]:text-[#F3EFE7]"
          : "inline-flex items-center justify-center whitespace-nowrap rounded-lg border-brutal-mobile md:border-brutal border-transparent px-2 py-1 gap-1.5 text-sm font-bold ring-offset-white transition-all focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-black dark:focus-visible:ring-white focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 data-[state=active]:bg-brutal-cyan data-[state=active]:text-black data-[state=active]:border-black dark:data-[state=active]:border-white data-[state=active]:shadow-brutal-mobile-cyan md:data-[state=active]:shadow-brutal-cyan hover:bg-brutal-yellow/50",
        className,
      )}
      {...props}
    />
  )
}

function TabsContent({
  className,
  variant = "default",
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Content> & {
  variant?: TabsVariant
}) {
  return (
    <TabsPrimitive.Content
      data-slot="tabs-content"
      className={cn(
        variant === "editorial"
          ? "mt-8 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3F52CE] dark:focus-visible:outline-[#93A5FF]"
          : "mt-2 ring-offset-white focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-black dark:focus-visible:ring-white focus-visible:ring-offset-2",
        className,
      )}
      {...props}
    />
  )
}

export { Tabs, TabsList, TabsTrigger, TabsContent }
