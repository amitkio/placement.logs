import { useState, useRef, useEffect } from "react"
import { Bell, BellDot, Clock, Briefcase, RefreshCw, CheckCheck, Settings, Trash2 } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { NotificationPreferences } from "@/components/notification-preferences"
import {
  getStoredNotifications,
  markAllRead,
  syncIdbNotifications,
  clearStoredNotifications,
} from "@/lib/notifications"
import type { StoredNotification } from "@/types/notification"

const typeIcons: Record<StoredNotification["type"], typeof Bell> = {
  new_placement: Briefcase,
  update_placement: RefreshCw,
  deadline_reminder: Clock,
}

function timeAgo(timestamp: number): string {
  const diff = Date.now() - timestamp
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return "now"
  if (mins < 60) return `${mins}m`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h`
  const days = Math.floor(hours / 24)
  return `${days}d`
}

export function NotificationCenter() {
  const [open, setOpen] = useState(false)
  const [prefsOpen, setPrefsOpen] = useState(false)
  const [notifications, setNotifications] = useState<StoredNotification[]>(() =>
    getStoredNotifications()
  )
  const unreadCount = notifications.filter((n) => !n.read).length
  const dropdownRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    syncIdbNotifications().then(setNotifications)
  }, [])

  useEffect(() => {
    if (!open) return
    const interval = setInterval(() => {
      setNotifications(getStoredNotifications())
    }, 5000)
    return () => clearInterval(interval)
  }, [open])

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      const target = e.target as Node
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(target)
      ) {
        if (
          target instanceof Element &&
          target.closest('[data-slot="dialog-content"], [data-slot="dialog-overlay"]')
        ) {
          return
        }
        setOpen(false)
      }
    }
    if (open) {
      document.addEventListener("mousedown", handleClickOutside)
    }
    return () => document.removeEventListener("mousedown", handleClickOutside)
  }, [open])

  function handleToggle() {
    setOpen((prev) => !prev)
    if (!open) {
      setNotifications(getStoredNotifications())
    }
  }

  function handleMarkAllRead() {
    markAllRead()
    setNotifications(getStoredNotifications())
  }

  function handleClearAll() {
    if (!window.confirm("Clear all notification history? This cannot be undone.")) return
    clearStoredNotifications().then(() => setNotifications([]))
  }

  const recent = notifications.slice(0, 20)

  return (
    <div ref={dropdownRef} className="relative">
      <Button
        variant="ghost"
        size="icon-sm"
        onClick={handleToggle}
        className="relative"
        title="Notifications"
      >
        {unreadCount > 0 ? (
          <>
            <BellDot className="size-3.5 sm:size-4" />
            <span className="absolute -top-0.5 -right-0.5 flex size-4 items-center justify-center rounded-full bg-destructive text-[9px] font-bold text-destructive-foreground">
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          </>
        ) : (
          <Bell className="size-3.5 sm:size-4" />
        )}
      </Button>

      {open && (
        <div className="fixed left-1/2 top-12 z-50 -translate-x-1/2 w-[calc(100vw-1.5rem)] max-w-80 rounded-[16px] bg-card p-2 shadow-[0px_1px_3px_1px_rgba(0,0,0,0.15)] data-open:animate-in data-open:fade-in data-open:zoom-in-95 sm:absolute sm:left-auto sm:right-2 sm:top-full sm:translate-x-0 sm:mt-2 sm:w-80 sm:max-w-[calc(100vw-1.5rem)]">
          <div className="mb-2 flex items-center justify-between px-2">
            <span className="text-xs font-semibold text-foreground">
              Notifications
            </span>
            <div className="flex items-center gap-1">
              {unreadCount > 0 && (
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={handleMarkAllRead}
                  className="gap-1 text-[10px] text-muted-foreground"
                >
                  <CheckCheck className="size-3" />
                  Mark all read
                </Button>
              )}
              {notifications.length > 0 && (
                <Button
                  variant="ghost"
                  size="icon-xs"
                  onClick={handleClearAll}
                  title="Clear all notifications"
                  className="text-muted-foreground hover:text-destructive"
                >
                  <Trash2 className="size-3" />
                </Button>
              )}
              <Dialog open={prefsOpen} onOpenChange={setPrefsOpen}>
                <DialogTrigger className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground" title="Notification preferences">
                  <Settings className="size-3" />
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Notification Preferences</DialogTitle>
                  </DialogHeader>
                  <NotificationPreferences onClose={() => setPrefsOpen(false)} />
                </DialogContent>
              </Dialog>
            </div>
          </div>

          {recent.length === 0 ? (
            <div className="flex flex-col items-center py-8 text-center">
              <Bell className="mb-2 size-6 text-muted-foreground/40" />
              <p className="text-xs text-muted-foreground">
                No notifications yet
              </p>
              <p className="text-[10px] text-muted-foreground/60">
                Enable notifications to get alerts
              </p>
            </div>
          ) : (
            <div className="flex max-h-80 flex-col gap-0.5 overflow-y-auto">
              {recent.map((n) => {
                const Icon = typeIcons[n.type]
                return (
                  <button
                    key={n.id}
                    className={cn(
                      "flex w-full items-start gap-2.5 rounded-lg px-2 py-2 text-left text-xs transition-colors hover:bg-muted",
                      !n.read && "bg-muted/50"
                    )}
                  >
                    <Icon
                      className={cn(
                        "mt-0.5 size-3.5 shrink-0",
                        n.type === "new_placement" && "text-blue-500",
                        n.type === "update_placement" && "text-sky-500",
                        n.type === "deadline_reminder" && "text-violet-500"
                      )}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-foreground">
                        {n.title}
                      </p>
                      <p className="mt-0.5 line-clamp-2 text-muted-foreground">
                        {n.body}
                      </p>
                    </div>
                    <span className="shrink-0 text-[10px] text-muted-foreground/60">
                      {timeAgo(n.timestamp)}
                    </span>
                  </button>
                )
              })}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
