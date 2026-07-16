import { onCall, HttpsError } from "firebase-functions/v2/https"
import { REGION } from "./lib/config"
import { messaging, firestore } from "./lib/admin"

const BROADCAST_TOPICS = ["placement_new"]

export const manageNotificationTopics = onCall(
  { region: REGION },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "Login required")
    }

    const email = request.auth.token.email
    if (!email) {
      throw new HttpsError("unauthenticated", "Email not found in token")
    }

    const allowedSnap = await firestore.doc(`allowed_users/${email}`).get()
    if (!allowedSnap.exists) {
      throw new HttpsError("permission-denied", "Not in allowed_users")
    }

    const { action, token } = request.data ?? {}

    switch (action) {
      case "subscribe": {
        if (!token || typeof token !== "string") {
          throw new HttpsError("invalid-argument", "FCM token required")
        }

        const results = await Promise.allSettled(
          BROADCAST_TOPICS.map(t => messaging.subscribeToTopic(token, t))
        )

        const failed = results.filter(r => r.status === "rejected")
        if (failed.length === BROADCAST_TOPICS.length) {
          throw new HttpsError("internal", "All topic subscriptions failed")
        }

        return { success: true, topics: BROADCAST_TOPICS }
      }

      case "subscribe-new": {
        const userDoc = await firestore.doc(`users/${email}`).get()
        const tokens = (userDoc.data()?.fcmTokens ?? []) as string[]
        if (tokens.length > 0) {
          await messaging.subscribeToTopic(tokens, "placement_new")
        }
        return { success: true }
      }

      case "unsubscribe-new": {
        const userDoc = await firestore.doc(`users/${email}`).get()
        const tokens = (userDoc.data()?.fcmTokens ?? []) as string[]
        if (tokens.length > 0) {
          await messaging.unsubscribeFromTopic(tokens, "placement_new")
        }
        return { success: true }
      }

      default:
        throw new HttpsError("invalid-argument", `Unknown action: ${action}`)
    }
  }
)
