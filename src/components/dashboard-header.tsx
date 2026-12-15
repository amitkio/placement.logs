import { BarChart3, LogOut, Shield } from "lucide-react"
import type { AppView } from "@/types/view"
import { Button } from "@/components/ui/button"
import { useAuth } from "@/contexts/auth-context"
import { NotificationCenter } from "@/components/notification-center"
import { ThemeToggle } from "@/components/theme-toggle"

export function DashboardHeader({ onViewChange }: { onViewChange?: (view: AppView) => void }) {
  const { user, signOut, isAdmin } = useAuth()

  return (
    <header className="mb-4 flex flex-row items-center justify-between gap-2 border-b border-border/40 pb-4 sm:mb-8 sm:pb-6">
      <div className="flex flex-col">
        <h1 className="font-heading text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          placement<span className="text-muted-foreground font-light">.logs</span>
        </h1>
        <div className="hidden sm:flex items-center gap-1.5 sm:mt-1 md:gap-2">
          <span className="inline-block size-1.5 rounded-full bg-emerald-500 animate-pulse" />
          <span className="font-mono text-[9px] tracking-wider text-muted-foreground uppercase sm:text-xs">Your placement tracker</span>
        </div>
      </div>

      <div className="flex items-center gap-1.5 sm:gap-3">
        {user?.email && (
          <span className="hidden font-mono text-[10px] text-muted-foreground sm:inline" title={user.email}>
            {user.displayName || user.email}
          </span>
        )}

        <NotificationCenter />

        {onViewChange && (
          <Button variant="ghost" size="icon-sm" onClick={() => onViewChange("stats")} className="inline-flex text-muted-foreground hover:text-foreground sm:h-8 sm:w-auto sm:border sm:border-input sm:px-3">
            <BarChart3 data-icon="inline-start" />
            <span className="sr-only sm:not-sr-only">Stats</span>
          </Button>
        )}

        {isAdmin && onViewChange && (
          <Button variant="ghost" size="icon-sm" onClick={() => onViewChange("admin")} className="inline-flex text-muted-foreground hover:text-foreground sm:h-8 sm:w-auto sm:border sm:border-input sm:px-3">
            <Shield data-icon="inline-start" />
            <span className="sr-only sm:not-sr-only">Admin</span>
          </Button>
        )}

        <ThemeToggle />

        <Button
          variant="ghost"
          size="sm"
          onClick={signOut}
          className="h-7 gap-1.5 font-mono text-[10px] text-muted-foreground hover:text-destructive sm:h-8 sm:text-xs"
          title="Sign out"
        >
          <LogOut className="size-3 sm:size-3.5" aria-hidden="true" />
        </Button>
      </div>
    </header>
  )
}
