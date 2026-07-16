import { useState } from "react"
import { BellPlus, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useNotifications } from "@/hooks/use-notifications"

const DISMISS_KEY = "enable_notif_banner_dismissed"

export function EnableNotificationsBanner() {
  const { permission, requestPermission } = useNotifications()
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(DISMISS_KEY) === "true")

  if (permission !== "default" || dismissed) return null

  function handleDismiss() {
    localStorage.setItem(DISMISS_KEY, "true")
    setDismissed(true)
  }

  return (
    <div className="flex items-center gap-3 rounded-[--radius-widget] bg-card p-3 shadow-[0px_1px_3px_1px_rgba(0,0,0,0.15)] mb-6">
      <BellPlus className="size-4 shrink-0 text-blue-500" />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-foreground">Enable notifications</p>
        <p className="text-xs text-muted-foreground">Get alerts for new placements, updates, and deadlines</p>
      </div>
      <Button
        size="xs"
        className="shrink-0 bg-blue-500 hover:bg-blue-600 text-white font-medium"
        onClick={requestPermission}
      >
        Enable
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
