import { getMessagingInstance, db, functions, auth } from "@/lib/firebase"
import { deleteToken, getToken, onMessage, type Messaging } from "firebase/messaging"
import { httpsCallable } from "firebase/functions"
import { arrayRemove, doc, getDoc, runTransaction, setDoc } from "firebase/firestore"

const topicCallable = httpsCallable<{ action: string; token?: string }, { success: boolean; topics?: string[] }>(
  functions,
  "manageNotificationTopics"
)

function getFcmTokenKey(): string {
  const email = auth.currentUser?.email
  return email ? `placement_fcm_token_${email}` : "placement_fcm_token_anonymous"
}

function getStoredFcmToken(): string | null {
  const stored = localStorage.getItem(getFcmTokenKey())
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

async function registerTokenInFirestore(token: string, previousToken: string | null) {
  const currentUser = auth.currentUser
  if (!currentUser?.email) return

  const userRef = doc(db, "users", currentUser.email)
  await runTransaction(db, async (transaction) => {
    const userSnap = await transaction.get(userRef)
    const userData = userSnap.data()
    const tokens = ((userData?.fcmTokens ?? []) as string[]).filter(value => value !== previousToken)
    if (!tokens.includes(token)) tokens.push(token)
    transaction.set(userRef, {
      fcmTokens: tokens,
    }, { merge: true })
  }).catch(() => {})
}

async function replaceInvalidatedToken(messaging: Messaging, token: string, swRegistration: ServiceWorkerRegistration): Promise<{ token: string | null; replaced: boolean }> {
  const currentUser = auth.currentUser
  if (!currentUser?.email) return { token, replaced: false }

  try {
    const userRef = doc(db, "users", currentUser.email)
    const userSnap = await getDoc(userRef)
    const invalidTokens = (userSnap.data()?.invalidFcmTokens ?? []) as string[]
    if (!invalidTokens.includes(token)) return { token, replaced: false }

    await deleteToken(messaging)
    clearStoredFcmToken()
    const replacement = await getToken(messaging, {
      vapidKey: import.meta.env.VITE_FIREBASE_VAPID_KEY,
      serviceWorkerRegistration: swRegistration,
    })
    if (!replacement || replacement === token) return { token: null, replaced: false }

    await setDoc(userRef, { invalidFcmTokens: arrayRemove(token) }, { merge: true })
    return { token: replacement, replaced: true }
  } catch {
    return { token, replaced: false }
  }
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

    const stored = getStoredFcmToken()
    const swRegistration = await navigator.serviceWorker.ready
    const initialToken = await getToken(messaging, {
      vapidKey,
      serviceWorkerRegistration: swRegistration,
    })

    if (!initialToken) return null

    const recovery = await replaceInvalidatedToken(messaging, initialToken, swRegistration)
    const freshToken = recovery.token
    if (!freshToken) return null

    if (freshToken !== stored) {
      setStoredFcmToken(freshToken)
      await subscribeToTopics(freshToken).catch(() => {})
      await registerTokenInFirestore(freshToken, stored)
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

let syncInFlight = false
let registeredTokenThisSession: string | null = null
export async function syncFcmToken(): Promise<string | null> {
  if (syncInFlight) return getStoredFcmToken()
  syncInFlight = true
  try {
    const messaging = await getMessagingInstance()
    if (!messaging) return null

    const vapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY
    if (!vapidKey) return null

    if (!("Notification" in window) || Notification.permission !== "granted") return null

    const stored = getStoredFcmToken()
    const swRegistration = await navigator.serviceWorker.ready
    const initialToken = await getToken(messaging, {
      vapidKey,
      serviceWorkerRegistration: swRegistration,
    })
    if (!initialToken) return null

    const recovery = await replaceInvalidatedToken(messaging, initialToken, swRegistration)
    const freshToken = recovery.token
    if (!freshToken) return null

    if (freshToken !== stored) {
      setStoredFcmToken(freshToken)
      await subscribeToTopics(freshToken).catch(() => {})
    }

    const registrationKey = `${auth.currentUser?.uid ?? "anonymous"}:${freshToken}`
    if (registeredTokenThisSession !== registrationKey) {
      await registerTokenInFirestore(freshToken, stored)
    }
    registeredTokenThisSession = registrationKey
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
