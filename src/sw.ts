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

function openSwDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, IDB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains("notifications")) {
        db.createObjectStore("notifications", { keyPath: "id" })
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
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

async function showNotification(
  title: string,
  options: NotificationOptions & { renotify?: boolean },
  data: Record<string, string>
): Promise<void> {
  const swReg = getSwRegistration()
  if (!swReg) {
    console.error("[notification] no SW registration")
    return
  }

  try {
    await swReg.showNotification(title, { ...options, data })
    await persistNotification(data)
  } catch (err) {
    console.error("[notification] showNotification failed:", err)
  }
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
    return
  }
})

self.addEventListener("activate", (event) => {
  const e = event as unknown as { waitUntil(promise: Promise<unknown>): void }
  e.waitUntil(
    (self as unknown as { clients: { claim(): Promise<void> } }).clients.claim()
  )
})

if (firebaseConfig.apiKey && firebaseConfig.messagingSenderId) {
  const app = initializeApp(firebaseConfig, "sw")
  const messaging = getMessaging(app)

  onBackgroundMessage(messaging, async (payload) => {
    const data = payload.data as Record<string, string> | undefined
    if (!data) return

    const placementId = data.placementId ?? ""

    // ---- NEW PLACEMENT ----
    if (data.type === "new_placement") {
      await showNotification(
        data.title || "New Placement",
        {
          body: data.body,
          icon: "/pwa-192x192.png",
          badge: "/pwa-192x192.png",
        },
        data
      )
      return
    }

    // ---- UPDATE ----
    if (data.type === "update_placement") {
      await showNotification(
        data.title || "Placement Update",
        {
          body: data.body,
          icon: "/pwa-192x192.png",
          badge: "/pwa-192x192.png",
        },
        data
      )
      return
    }

    // ---- DEADLINE REMINDER ----
    if (data.type === "deadline_reminder") {
      const hoursBefore = data.hoursBefore || "24"
      const title = `${data.company || "Placement"} closes in ${hoursBefore}h`
      const body = `${data.role || "Role"} — ${data.deadline ? formatDeadlineDisplay(data.deadline) : "N/A"}`

      await showNotification(
        title,
        {
          body,
          icon: "/pwa-192x192.png",
          badge: "/pwa-192x192.png",
          tag: `deadline_${placementId}_${hoursBefore}`,
          renotify: true,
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
