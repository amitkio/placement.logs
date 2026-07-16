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

function getSafeUUID(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID()
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0
    const v = c === "x" ? r : (r & 0x3) | 0x8
    return v.toString(16)
  })
}

export function addStoredNotification(
  notif: Omit<StoredNotification, "id" | "timestamp" | "read">
) {
  const all = getStoredNotifications()
  const entry: StoredNotification = {
    ...notif,
    id: getSafeUUID(),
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

export async function syncIdbNotifications(): Promise<StoredNotification[]> {
  const existing = getStoredNotifications()

  try {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open("placement-sw", 1)
      req.onupgradeneeded = () => {
        const db = req.result
        if (!db.objectStoreNames.contains("notifications")) {
          db.createObjectStore("notifications", { keyPath: "id" })
        }
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })

    const idbEntries = await new Promise<StoredNotification[]>((resolve) => {
      const tx = db.transaction("notifications", "readonly")
      const store = tx.objectStore("notifications")
      const req = store.getAll()
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => resolve([])
    })

    db.close()

    if (idbEntries.length === 0) return existing

    const existingKeys = new Set(
      existing.map((n) => `${n.type}:${n.placementId}:${Math.round(n.timestamp / 5000)}`)
    )

    let changed = false
    for (const entry of idbEntries) {
      const key = `${entry.type}:${entry.placementId}:${Math.round(entry.timestamp / 5000)}`
      if (!existingKeys.has(key)) {
        existing.unshift(entry)
        changed = true
      }
    }

    if (changed) {
      persistNotifications(existing.slice(0, 100))
    }

    return getStoredNotifications()
  } catch {
    return existing
  }
}

export async function clearStoredNotifications(): Promise<void> {
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch { /* noop */ }

  try {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open("placement-sw", 1)
      req.onupgradeneeded = () => {
        const d = req.result
        if (!d.objectStoreNames.contains("notifications")) {
          d.createObjectStore("notifications", { keyPath: "id" })
        }
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })

    await new Promise<void>((resolve) => {
      const tx = db.transaction("notifications", "readwrite")
      tx.objectStore("notifications").clear()
      tx.oncomplete = () => { db.close(); resolve() }
      tx.onerror = () => { db.close(); resolve() }
    })
  } catch { /* noop */ }
}
