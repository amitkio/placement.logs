import { precacheAndRoute } from "workbox-precaching"
import { registerRoute } from "workbox-routing"
import { NetworkFirst, CacheFirst } from "workbox-strategies"
import { initializeApp } from "firebase/app"
import { getMessaging, onBackgroundMessage } from "firebase/messaging/sw"

// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore - __WB_MANIFEST injected by vite-plugin-pwa
precacheAndRoute(self.__WB_MANIFEST)

registerRoute(
  ({ request }) => request.mode === "navigate",
  new NetworkFirst()
)

registerRoute(
  ({ request }) => request.destination === "font",
  new CacheFirst()
)

const IDB_NAME = "placement-sw"
const IDB_VERSION = 1

interface NotificationPreferences {
  newPlacements: boolean
  updates: "all" | "tracked" | "none"
  deadlineReminders: {
    enabled: boolean
    hoursBefore: number[]
  }
}

const DEFAULT_PREFS: NotificationPreferences = {
  newPlacements: true,
  updates: "tracked",
  deadlineReminders: { enabled: true, hoursBefore: [24, 6, 2] },
}

const DEADLINE_WINDOW_PADDING = 1.5

function openSwDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, IDB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains("notifications")) {
        db.createObjectStore("notifications", { keyPath: "id" })
      }
      if (!db.objectStoreNames.contains("preferences")) {
        db.createObjectStore("preferences")
      }
      if (!db.objectStoreNames.contains("statuses")) {
        db.createObjectStore("statuses")
      }
      if (!db.objectStoreNames.contains("sent_reminders")) {
        db.createObjectStore("sent_reminders", { keyPath: "id" })
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

function getFromStore<T>(storeName: string, key: string): Promise<T | undefined> {
  return openSwDb().then((db) => {
    return new Promise<T | undefined>((resolve) => {
      try {
        const tx = db.transaction(storeName, "readonly")
        const store = tx.objectStore(storeName)
        const req = store.get(key)
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => resolve(undefined)
        tx.oncomplete = () => db.close()
      } catch {
        db.close()
        resolve(undefined)
      }
    })
  })
}

function putInStore(storeName: string, key: string, value: unknown): Promise<void> {
  return openSwDb().then((db) => {
    return new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(storeName, "readwrite")
        const store = tx.objectStore(storeName)
        store.put(value, key)
        tx.oncomplete = () => {
          db.close()
          resolve()
        }
        tx.onerror = () => {
          db.close()
          resolve()
        }
      } catch {
        db.close()
        resolve()
      }
    })
  })
}

function persistNotification(data: Record<string, string>) {
  try {
    openSwDb().then((db) => {
      try {
        const tx = db.transaction("notifications", "readwrite")
        tx.objectStore("notifications").put({
          id: crypto.randomUUID(),
          title: data.title || "placement.logs",
          body: data.body || "",
          type: data.type || "new_placement",
          placementId: data.placementId || "",
          company: data.company || "",
          role: data.role || "",
          read: false,
          timestamp: Date.now(),
        })
        tx.oncomplete = () => db.close()
      } catch {
        db.close()
      }
    })
  } catch { /* noop */ }
}

function getSwRegistration(): ServiceWorkerRegistration | null {
  try {
    return (self as unknown as {
      registration: ServiceWorkerRegistration
    }).registration
  } catch {
    return null
  }
}

async function showNotification(title: string, options: NotificationOptions, data: Record<string, string>): Promise<void> {
  const swReg = getSwRegistration()
  if (!swReg) return

  try {
    await swReg.showNotification(title, { ...options, data })
    await persistNotification(data)
  } catch {
    /* noop - notification permission may be revoked */
  }
}

async function shouldShowDeadlineReminder(
  data: Record<string, string>
): Promise<{ show: boolean; hoursBeforeMatch?: number }> {
  const prefs =
    (await getFromStore<NotificationPreferences>("preferences", "current")) ??
    DEFAULT_PREFS

  if (!prefs.deadlineReminders.enabled) return { show: false }

  const deadlineStr = data.deadline
  if (!deadlineStr) return { show: false }

  const deadline = new Date(deadlineStr)
  if (isNaN(deadline.getTime())) return { show: false }

  const hoursUntilDeadline =
    (deadline.getTime() - Date.now()) / (1000 * 60 * 60)

  const hoursBefore = prefs.deadlineReminders.hoursBefore ?? [24]

  for (const hb of hoursBefore) {
    const lowerBound = hb - DEADLINE_WINDOW_PADDING
    const upperBound = hb + DEADLINE_WINDOW_PADDING

    if (hoursUntilDeadline >= lowerBound && hoursUntilDeadline <= upperBound) {
      return { show: true, hoursBeforeMatch: hb }
    }
  }

  return { show: false }
}

async function getStatus(placementId: string): Promise<string> {
  const statuses = await getFromStore<Record<string, string>>("statuses", "current")
  if (!statuses) return "Pending"
  return statuses[placementId] ?? "Pending"
}

async function isReminderAlreadySent(
  reminderId: string
): Promise<boolean> {
  const sent = await getFromStore("sent_reminders", reminderId)
  return sent !== undefined
}

async function markReminderSent(reminderId: string): Promise<void> {
  await putInStore("sent_reminders", reminderId, { sentAt: Date.now() })
}

function formatDeadlineDisplay(isoString: string): string {
  try {
    const d = new Date(isoString)
    if (isNaN(d.getTime())) return isoString
    const hours = d.getHours().toString().padStart(2, "0")
    const mins = d.getMinutes().toString().padStart(2, "0")
    return `${d.getDate()} ${d.toLocaleString("en-IN", { month: "short" })} ${hours}:${mins}`
  } catch {
    return isoString
  }
}

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY as string,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID as string,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET as string,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID as string,
  appId: import.meta.env.VITE_FIREBASE_APP_ID as string,
}

self.addEventListener("message", (event) => {
  const data = (event as MessageEvent).data

  if (data?.type === "SKIP_WAITING") {
    (self as unknown as { skipWaiting(): void }).skipWaiting()
    ;(self as unknown as { clients: { claim(): Promise<void> } }).clients.claim()
    return
  }

  if (data?.type === "SEED_IDB") {
    const promises: Promise<void>[] = []
    if (data.preferences) {
      promises.push(putInStore("preferences", "current", data.preferences))
    }
    if (data.statuses) {
      promises.push(putInStore("statuses", "current", data.statuses))
    }
    if (promises.length > 0) {
      const extended = event as unknown as { waitUntil(p: Promise<unknown>): void }
      if (typeof extended.waitUntil === "function") {
        extended.waitUntil(Promise.all(promises))
      } else {
        void Promise.all(promises)
      }
    }
    return
  }

  if (data?.type === "SYNC_STATUSES" && data.statuses) {
    ;(event as unknown as { waitUntil(p: Promise<unknown>): void }).waitUntil(
      putInStore("statuses", "current", data.statuses)
    )
    return
  }

  if (data?.type === "SYNC_PREFERENCES" && data.preferences) {
    ;(event as unknown as { waitUntil(p: Promise<unknown>): void }).waitUntil(
      putInStore("preferences", "current", data.preferences)
    )
    return
  }
})

if (firebaseConfig.apiKey && firebaseConfig.messagingSenderId) {
  const app = initializeApp(firebaseConfig, "sw")
  const messaging = getMessaging(app)

  onBackgroundMessage(messaging, async (payload) => {
    const data = payload.data as Record<string, string> | undefined
    if (!data) return

    // Sync messages: update IDB, suppress notification
    if (data.type === "sync") {
      try {
        const parsed = JSON.parse(data.payload ?? "{}")
        if (data.syncType === "statuses") {
          await putInStore("statuses", "current", parsed)
        } else if (data.syncType === "preferences") {
          await putInStore("preferences", "current", parsed)
        }
      } catch { /* noop */ }
      return
    }

    const prefs =
      (await getFromStore<NotificationPreferences>("preferences", "current")) ??
      DEFAULT_PREFS

    const placementId = data.placementId ?? ""

    // ---- NEW PLACEMENT ----
    if (data.type === "new_placement") {
      if (!prefs.newPlacements) return
      await showNotification(
        data.title || "New Placement",
        {
          body: data.body,
          icon: "/pwa-192x192.svg",
          badge: "/pwa-192x192.svg",
        },
        data
      )
      return
    }

    // ---- UPDATE ----
    if (data.type === "update_placement") {
      if (prefs.updates === "none") return

      if (prefs.updates === "tracked") {
        const status = await getStatus(placementId)
        if (status === "Rejected" || status === "Ignored") return
      }

      await showNotification(
        data.title || "Placement Update",
        {
          body: data.body,
          icon: "/pwa-192x192.svg",
          badge: "/pwa-192x192.svg",
        },
        data
      )
      return
    }

    // ---- DEADLINE REMINDER ----
    if (data.type === "deadline_reminder") {
      const { show, hoursBeforeMatch } =
        await shouldShowDeadlineReminder(data)
      if (!show) return

      const status = await getStatus(placementId)
      if (status !== "Pending") return

      const reminderId = `${placementId}_${hoursBeforeMatch}`
      const alreadySent = await isReminderAlreadySent(reminderId)
      if (alreadySent) return

      await markReminderSent(reminderId)

      const deadline = data.deadline
        ? formatDeadlineDisplay(data.deadline)
        : "N/A"
      const title = `${data.company || "Placement"} closes in ${hoursBeforeMatch}h`
      const body = `${data.role || "Role"} — ${deadline}`

      await showNotification(
        title,
        {
          body,
          icon: "/pwa-192x192.svg",
          badge: "/pwa-192x192.svg",
        },
        data
      )
      return
    }
  })
}

const swClients = (self as unknown as {
  clients: {
    matchAll(options?: { type?: string; includeUncontrolled?: boolean }): Promise<Array<{ url: string; focus(): Promise<unknown> }>>
    openWindow(url: string): Promise<unknown>
  }
  location: Location
}).clients

const swLocation = (self as unknown as { location: Location }).location

self.addEventListener("notificationclick", (event) => {
  const e = event as unknown as {
    notification: { close(): void; data: unknown }
    waitUntil(promise: Promise<unknown>): void
  }

  e.notification.close()

  const data = e.notification.data as Record<string, string> | undefined
  const link = data?.link || "/"
  const urlToOpen = new URL(link, swLocation.origin).href

  e.waitUntil(
    swClients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((windowClients) => {
        const matchingClient = windowClients.find(
          (client) => client.url === urlToOpen
        )
        return matchingClient
          ? matchingClient.focus()
          : swClients.openWindow(urlToOpen)
      })
  )
})
