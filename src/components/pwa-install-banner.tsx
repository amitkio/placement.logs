import { useState, useEffect } from "react"
import { X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { usePwaInstall } from "@/hooks/use-pwa-install"

const DISMISS_KEY = "pwa_banner_dismissed"

export function PwaInstallBanner() {
  const { canInstall, install, isInstalled, isMobile } = usePwaInstall()
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(DISMISS_KEY) === "true")

  useEffect(() => {
    if (canInstall && !isInstalled && isMobile && dismissed) {
      setDismissed(false)
    }
  }, [canInstall, isInstalled, isMobile, dismissed])

  if (!canInstall || isInstalled || !isMobile || dismissed) return null

  function handleDismiss() {
    localStorage.setItem(DISMISS_KEY, "true")
    setDismissed(true)
  }

  return (
    <div className="flex items-center gap-3 rounded-lg bg-blue-500/10 border border-blue-500/20 px-3 py-2.5">
      <div className="flex-1 min-w-0">
        <p className="text-[11px] font-medium text-foreground">Install app</p>
        <p className="text-[10px] text-muted-foreground">Add to your home screen for quick access</p>
      </div>
      <Button
        size="xs"
        className="shrink-0 bg-blue-500 hover:bg-blue-600 text-white font-medium"
        onClick={install}
      >
        Install
      </Button>
      <button
        onClick={handleDismiss}
        className="flex size-5 shrink-0 items-center justify-center rounded text-muted-foreground hover:text-foreground transition-colors"
        title="Dismiss"
      >
        <X className="size-3" />
      </button>
    </div>
  )
}
