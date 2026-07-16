import { useState } from "react"
import { X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { usePwaInstall } from "@/hooks/use-pwa-install"

const DISMISS_KEY = "pwa_banner_dismissed"

export function PwaInstallBanner() {
  const { canInstall, install, isInstalled } = usePwaInstall()
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(DISMISS_KEY) === "true")

  if (!canInstall || isInstalled || dismissed) return null

  function handleDismiss() {
    localStorage.setItem(DISMISS_KEY, "true")
    setDismissed(true)
  }

  return (
    <div className="flex items-center gap-3 rounded-[--radius-widget] bg-card p-3 shadow-[0px_1px_3px_1px_rgba(0,0,0,0.15)] mb-6">
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-foreground">Install app</p>
        <p className="text-xs text-muted-foreground">Add to your home screen for quick access</p>
      </div>
      <Button
        size="xs"
        className="shrink-0 bg-primary text-primary-foreground hover:bg-primary/80 font-medium"
        onClick={install}
      >
        Install
      </Button>
      <button
        onClick={handleDismiss}
        className="flex size-6 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors"
        title="Dismiss"
      >
        <X className="size-3.5" />
      </button>
    </div>
  )
}
