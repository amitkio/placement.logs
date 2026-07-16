import { initializeApp } from "firebase/app"
import { getAuth, GoogleAuthProvider } from "firebase/auth"
import { getFirestore } from "firebase/firestore"
import { getMessaging, isSupported } from "firebase/messaging"
import { getFunctions } from "firebase/functions"

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID
}

const app = initializeApp(firebaseConfig)

export const auth = getAuth(app)
export const googleProvider = new GoogleAuthProvider()
export const db = getFirestore(app)
export const functions = getFunctions(app, "asia-south1")

let messaging: ReturnType<typeof getMessaging> | null = null

export async function initMessaging() {
  if (messaging) return messaging

  const vapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY
  if (!vapidKey) {
    console.warn("FCM disabled: VAPID key not configured (VITE_FIREBASE_VAPID_KEY)")
    return null
  }

  const supported = await isSupported()
  if (!supported) {
    console.warn("FCM disabled: browser does not support Firebase Messaging")
    return null
  }

  messaging = getMessaging(app)
  return messaging
}

export async function getMessagingInstance() {
  if (messaging) return messaging
  return initMessaging()
}
