import { getToken, onMessage } from "firebase/messaging"
import { getAuth } from "firebase/auth"
import { getMessagingInstance } from "@/lib/firebase"

const DEVICE_ID_KEY = "placement_device_id"
const FCM_TOKEN_KEY = "placement_fcm_token"

function getDeviceId(): string {
  let id = localStorage.getItem(DEVICE_ID_KEY)
  if (!id) {
    id = crypto.randomUUID()
    localStorage.setItem(DEVICE_ID_KEY, id)
  }
  return id
}

function getStoredFcmToken(): string | null {
  const stored = localStorage.getItem(FCM_TOKEN_KEY)
  if (!stored) return null
  try {
    const parsed = JSON.parse(stored)
    return parsed.token ?? null
  } catch {
    return null
  }
}

function setStoredFcmToken(token: string) {
  localStorage.setItem(
    FCM_TOKEN_KEY,
    JSON.stringify({ token, savedAt: Date.now() })
  )
}

function clearStoredFcmToken() {
  localStorage.removeItem(FCM_TOKEN_KEY)
}

async function subscribeToTopics(token: string): Promise<string[]> {
  const auth = getAuth()
  const idToken = await auth.currentUser?.getIdToken()
  if (!idToken) throw new Error("Not authenticated")

  const response = await fetch("/api/notifications", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ action: "subscribe", token }),
  })

  if (!response.ok) {
    const err = await response.json().catch(() => ({ error: "Unknown error" }))
    throw new Error(err.error || "Topic subscription failed")
  }

  const result = await response.json()
  return result.topics
}

export type ForegroundMessageHandler = (payload: {
  title?: string
  body?: string
  data?: Record<string, string>
}) => void

export async function requestNotificationPermission(): Promise<
  "granted" | "denied" | "default"
> {
  if (!("Notification" in window)) return "denied"
  if (Notification.permission === "granted") return "granted"
  if (Notification.permission === "denied") return "denied"
  const result = await Notification.requestPermission()
  return result
}

export async function getFcmToken(): Promise<string | null> {
  try {
    const messaging = await getMessagingInstance()
    if (!messaging) return null

    const storedToken = getStoredFcmToken()
    if (storedToken) return storedToken

    const vapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY
    if (!vapidKey) return null

    const permission = await requestNotificationPermission()
    if (permission !== "granted") return null

    const swRegistration = await navigator.serviceWorker.ready
    const currentToken = await getToken(messaging, {
      vapidKey,
      serviceWorkerRegistration: swRegistration,
    })

    if (currentToken) {
      setStoredFcmToken(currentToken)
      await subscribeToTopics(currentToken)
      return currentToken
    }

    return null
  } catch (e) {
    console.error("getFcmToken failed:", e)
    clearStoredFcmToken()
    return null
  }
}

export async function refreshFcmToken(): Promise<string | null> {
  clearStoredFcmToken()
  return getFcmToken()
}

export function onForegroundMessage(
  handler: ForegroundMessageHandler
): () => void {
  const vapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY
  if (!vapidKey) return () => {}

  let unsubscribe: (() => void) | undefined

  getMessagingInstance().then((messaging) => {
    if (!messaging) return

    unsubscribe = onMessage(messaging, (payload) => {
      const notification =
        payload.notification as
          | { title?: string; body?: string }
          | undefined

      handler({
        title: notification?.title,
        body: notification?.body,
        data: payload.data as Record<string, string> | undefined,
      })
    })
  })

  return () => {
    unsubscribe?.()
  }
}

export { getDeviceId }
