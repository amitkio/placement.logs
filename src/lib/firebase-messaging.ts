import { getToken, onMessage } from "firebase/messaging"
import { doc, setDoc, serverTimestamp } from "firebase/firestore"
import { db, getMessagingInstance } from "@/lib/firebase"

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

async function getStoredFcmToken(): Promise<string | null> {
  const stored = localStorage.getItem(FCM_TOKEN_KEY)
  if (!stored) return null

  try {
    const parsed = JSON.parse(stored)
    return parsed.token ?? null
  } catch {
    return null
  }
}

async function setStoredFcmToken(token: string) {
  localStorage.setItem(
    FCM_TOKEN_KEY,
    JSON.stringify({ token, savedAt: Date.now() })
  )
}

function clearStoredFcmToken() {
  localStorage.removeItem(FCM_TOKEN_KEY)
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

export async function getFcmToken(
  userEmail: string
): Promise<string | null> {
  try {
    const messaging = await getMessagingInstance()
    if (!messaging) return null

    const storedToken = await getStoredFcmToken()
    if (storedToken) return storedToken

    const vapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY
    if (!vapidKey) return null

    const permission = await requestNotificationPermission()
    if (permission !== "granted") return null

    const deviceId = getDeviceId()
    const swRegistration = await navigator.serviceWorker.ready
    const currentToken = await getToken(messaging, {
      vapidKey,
      serviceWorkerRegistration: swRegistration,
    })

    if (currentToken) {
      await setStoredFcmToken(currentToken)

      const tokenRef = doc(db, "users", userEmail, "fcmTokens", deviceId)
      await setDoc(
        tokenRef,
        {
          token: currentToken,
          platform: "web",
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      )

      return currentToken
    }

    return null
  } catch (e) {
    console.error("getFcmToken failed:", e)
    clearStoredFcmToken()
    return null
  }
}

export async function refreshFcmToken(
  userEmail: string
): Promise<string | null> {
  clearStoredFcmToken()
  return getFcmToken(userEmail)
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
