import { Sun, Moon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useTheme } from "@/components/theme-provider"

export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme()

  const isDark = theme === "dark" ||
    (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches)

  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={toggleTheme}
      className="h-7 text-muted-foreground hover:text-foreground sm:h-8"
      title={isDark ? "Switch to light mode (D)" : "Switch to dark mode (D)"}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
    >
      {isDark ? (
        <Sun className="size-3 sm:size-3.5" aria-hidden="true" />
      ) : (
        <Moon className="size-3 sm:size-3.5" aria-hidden="true" />
      )}
    </Button>
  )
}
