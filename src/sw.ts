import { precacheAndRoute } from "workbox-precaching"
import { registerRoute } from "workbox-routing"
import { StaleWhileRevalidate, CacheFirst } from "workbox-strategies"
import { initializeApp } from "firebase/app"
import { getMessaging, onBackgroundMessage } from "firebase/messaging/sw"

// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore - __WB_MANIFEST injected by vite-plugin-pwa
precacheAndRoute(self.__WB_MANIFEST)

registerRoute(
  ({ request }) => request.mode === "navigate",
  new StaleWhileRevalidate()
)

registerRoute(
  ({ request }) => request.destination === "font",
  new CacheFirst()
)

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY as string,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID as string,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET as string,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID as string,
  appId: import.meta.env.VITE_FIREBASE_APP_ID as string,
}

function persistNotification(data: Record<string, string>) {
  try {
    const dbReq = indexedDB.open("placement-history", 1)
    dbReq.onupgradeneeded = () => {
      const db = dbReq.result
      if (!db.objectStoreNames.contains("notifications")) {
        db.createObjectStore("notifications", { keyPath: "id" })
      }
    }
    dbReq.onsuccess = () => {
      const db = dbReq.result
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
    }
  } catch {}
}

if (firebaseConfig.apiKey && firebaseConfig.messagingSenderId) {
  const app = initializeApp(firebaseConfig, "sw")
  const messaging = getMessaging(app)

  onBackgroundMessage(messaging, (payload) => {
    const data = payload.data as Record<string, string> | undefined

    if (data) {
      persistNotification(data)
    }

    const notificationTitle = data?.title || "placement.logs"
    const notificationOptions: NotificationOptions & { data?: unknown } = {
      body: data?.body,
      icon: "/pwa-192x192.svg",
      badge: "/pwa-192x192.svg",
      data: data,
    }

    const swReg = (self as unknown as { registration: ServiceWorkerRegistration }).registration
    swReg.showNotification(notificationTitle, notificationOptions)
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

self.addEventListener("message", (event) => {
  if ((event as MessageEvent).data?.type === "SKIP_WAITING") {
    (self as unknown as { skipWaiting(): void }).skipWaiting()
  }
})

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
