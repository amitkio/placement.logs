import { getMessagingInstance, db, functions, auth } from "@/lib/firebase"
import { getToken, onMessage } from "firebase/messaging"
import { httpsCallable } from "firebase/functions"
import { doc, setDoc, arrayUnion } from "firebase/firestore"

const topicCallable = httpsCallable<{ action: string; token?: string }, { success: boolean; topics?: string[] }>(
  functions,
  "manageNotificationTopics"
)

const DEVICE_ID_KEY = "placement_device_id"
const SEVEN_DAYS = 7 * 24 * 60 * 60 * 1000

function getFcmTokenKey(): string {
  const email = auth.currentUser?.email
  return email ? `placement_fcm_token_${email}` : "placement_fcm_token_anonymous"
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

function getDeviceId(): string {
  let id = localStorage.getItem(DEVICE_ID_KEY)
  if (!id) {
    id = getSafeUUID()
    localStorage.setItem(DEVICE_ID_KEY, id)
  }
  return id
}

function getStoredFcmToken(): string | null {
  const stored = localStorage.getItem(getFcmTokenKey())
  if (!stored) return null
  try {
    const parsed = JSON.parse(stored)
    const age = Date.now() - (parsed.savedAt ?? 0)
    if (age > SEVEN_DAYS) {
      return null
    }
    return parsed.token ?? null
  } catch {
    return null
  }
}

function setStoredFcmToken(token: string) {
  localStorage.setItem(
    getFcmTokenKey(),
    JSON.stringify({ token, savedAt: Date.now() })
  )
}

function clearStoredFcmToken() {
  localStorage.removeItem(getFcmTokenKey())
}

async function subscribeToTopics(token: string): Promise<string[]> {
  const result = await topicCallable({ action: "subscribe", token })
  return result.data.topics ?? []
}

async function topicAction(action: string): Promise<void> {
  await topicCallable({ action }).catch(() => {})
}

export async function subscribeToNewPlacements(): Promise<void> {
  await topicAction("subscribe-new")
}

export async function unsubscribeFromNewPlacements(): Promise<void> {
  await topicAction("unsubscribe-new")
}

async function registerTokenInFirestore(token: string) {
  const currentUser = auth.currentUser
  if (!currentUser?.email) return

  const userRef = doc(db, "users", currentUser.email)
  await setDoc(userRef, {
    fcmTokens: arrayUnion(token),
  }, { merge: true }).catch(() => {})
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

    const vapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY
    if (!vapidKey) return null

    const permission = await requestNotificationPermission()
    if (permission !== "granted") return null

    const swRegistration = await navigator.serviceWorker.ready
    const freshToken = await getToken(messaging, {
      vapidKey,
      serviceWorkerRegistration: swRegistration,
    })

    if (!freshToken) return null

    const stored = getStoredFcmToken()
    if (freshToken !== stored) {
      setStoredFcmToken(freshToken)
      try {
        await subscribeToTopics(freshToken)
        await registerTokenInFirestore(freshToken)
      } catch {
        // non-fatal
      }
    }

    return freshToken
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

/**
 * Silent re-check: calls getToken(), compares against the stored value,
 * and re-registers with Firestore + topics only when the token has
 * changed. Safe to call repeatedly (on mount, focus, interval).
 *
 * Returns the current valid token, or null if notifications are not
 * available.
 */
let syncInFlight = false
export async function syncFcmToken(): Promise<string | null> {
  if (syncInFlight) return getStoredFcmToken()
  syncInFlight = true
  try {
    const messaging = await getMessagingInstance()
    if (!messaging) return null

    const vapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY
    if (!vapidKey) return null

    if (!("Notification" in window) || Notification.permission !== "granted") return null

    const swRegistration = await navigator.serviceWorker.ready
    const freshToken = await getToken(messaging, {
      vapidKey,
      serviceWorkerRegistration: swRegistration,
    })
    if (!freshToken) return null

    const stored = getStoredFcmToken()
    if (freshToken !== stored) {
      setStoredFcmToken(freshToken)
      await subscribeToTopics(freshToken).catch(() => {})
      await registerTokenInFirestore(freshToken)
    }
    return freshToken
  } catch (e) {
    console.error("syncFcmToken failed:", e)
    return null
  } finally {
    syncInFlight = false
  }
}

export function onForegroundMessage(
  handler: ForegroundMessageHandler
): () => void {
  const vapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY
  if (!vapidKey) return () => {}

  let cancelled = false
  let unsubscribe: (() => void) | undefined

  getMessagingInstance().then((messaging) => {
    if (cancelled || !messaging) return

    unsubscribe = onMessage(messaging, (payload) => {
      handler({
        title: (payload.notification as any)?.title,
        body: (payload.notification as any)?.body,
        data: payload.data as Record<string, string> | undefined,
      })
    })
  })

  return () => {
    cancelled = true
    unsubscribe?.()
  }
}

export { getDeviceId }
