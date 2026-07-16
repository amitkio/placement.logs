import { initializeApp, applicationDefault } from "firebase-admin/app"
import { getFirestore } from "firebase-admin/firestore"
import { getMessaging } from "firebase-admin/messaging"
import { defineSecret } from "firebase-functions/params"

initializeApp({ credential: applicationDefault() })

export const firestore = getFirestore()
export const messaging = getMessaging()

export const ADMIN_EMAILS = defineSecret("ADMIN_EMAILS")

export function isAdmin(email: string | undefined): boolean {
  if (!email) return false
  try {
    const list = JSON.parse(ADMIN_EMAILS.value()) as string[]
    return Array.isArray(list) && list.includes(email)
  } catch {
    return false
  }
}
