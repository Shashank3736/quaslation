"use client"

import * as React from "react"
import { Computer, Moon, Sun } from "lucide-react"
import { useTheme } from "next-themes"

import { Button, type ButtonProps } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

const subscribeToClient = () => () => {}

export function ModeToggle({
  showTheme = false,
  variant = "outline",
  size = "default",
  contentClassName,
  contentInteraction = false,
}: {
  showTheme?: boolean
  variant?: ButtonProps["variant"]
  size?: ButtonProps["size"]
  contentClassName?: string
  contentInteraction?: boolean
}) {
  const { setTheme, theme } = useTheme()
  const client = React.useSyncExternalStore(subscribeToClient, () => true, () => false)

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant={variant}
          size={size}
          className={showTheme ? "flex" : undefined}
          aria-label="Toggle theme"
        >
          {(client && showTheme && theme) ? (
            <p className="mr-2">{theme[0].toUpperCase() + theme.slice(1)}</p>
          ) : (
            <></>
          )}
          {client ? (theme === "system" ? (
            <Computer />
          ) : (theme === "dark" ? (
            <Moon />
          ) : (
            <Sun />
          ))) : (
            <span className="sr-only">Toggle theme</span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className={contentClassName}
        data-inside-interaction={contentInteraction ? "true" : undefined}
      >
        <DropdownMenuItem onClick={() => setTheme("light")} aria-current={theme === "light" ? "true" : undefined}>
          Light
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => setTheme("dark")} aria-current={theme === "dark" ? "true" : undefined}>
          Dark
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => setTheme("system")} aria-current={theme === "system" ? "true" : undefined}>
          System
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
