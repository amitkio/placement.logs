import type { StoredNotification } from "@/types/notification"

const STORAGE_KEY = "placement_notifications"

export function getStoredNotifications(): StoredNotification[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    return JSON.parse(raw) as StoredNotification[]
  } catch {
    return []
  }
}

function persistNotifications(notifs: StoredNotification[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(notifs))
}

export function addStoredNotification(
  notif: Omit<StoredNotification, "id" | "timestamp" | "read">
) {
  const all = getStoredNotifications()
  const entry: StoredNotification = {
    ...notif,
    id: crypto.randomUUID(),
    read: false,
    timestamp: Date.now(),
  }
  all.unshift(entry)

  const trimmed = all.slice(0, 100)
  persistNotifications(trimmed)
  return entry
}

export function getUnreadCount(): number {
  return getStoredNotifications().filter((n) => !n.read).length
}

export function markAllRead() {
  const all = getStoredNotifications().map((n) => ({ ...n, read: true }))
  persistNotifications(all)
}

export function markNotificationRead(id: string) {
  const all = getStoredNotifications().map((n) =>
    n.id === id ? { ...n, read: true } : n
  )
  persistNotifications(all)
}
