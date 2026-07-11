import type { VercelRequest, VercelResponse } from "@vercel/node"
import { initializeApp, cert } from "firebase-admin/app"
import { getAuth } from "firebase-admin/auth"
import { getFirestore } from "firebase-admin/firestore"
import { getMessaging } from "firebase-admin/messaging"
import type { Message } from "firebase-admin/messaging"
import * as crypto from "crypto"

let initialized = false

function getAdmin() {
  if (!initialized) {
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON
    if (!raw) throw new Error("FIREBASE_SERVICE_ACCOUNT_JSON not set")
    const sa = JSON.parse(raw)
    initializeApp({ credential: cert(sa) })
    initialized = true
  }
  return { getAuth, getFirestore, getMessaging }
}

function emailHash(email: string): string {
  return crypto
    .createHash("sha256")
    .update(email.toLowerCase().trim())
    .digest("base64url")
}

const BROADCAST_TOPICS = ["placement_new", "placement_updates", "deadline_reminders"]

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed" })
    return
  }

  try {
    const { action, token } = (req.body ?? {}) as {
      action?: string
      token?: string
    }

    if (!action) {
      res.status(400).json({ error: "action required" })
      return
    }

    const authHeader = req.headers.authorization
    const idToken = typeof authHeader === "string"
      ? authHeader.split("Bearer ")[1]
      : undefined

    if (!idToken) {
      res.status(401).json({ error: "Unauthorized" })
      return
    }

    const a = getAdmin()
    const decoded = await a.getAuth().verifyIdToken(idToken)
    const email = decoded.email
    if (!email) {
      res.status(400).json({ error: "Email not found" })
      return
    }

    const allowedSnap = await a
      .getFirestore()
      .collection("allowed_users")
      .doc(email)
      .get()

    if (!allowedSnap.exists) {
      res.status(403).json({ error: "Forbidden" })
      return
    }

    const eh = emailHash(email)
    const syncTopic = `sync_${eh}`

    switch (action) {
      case "subscribe": {
        if (!token || typeof token !== "string") {
          res.status(400).json({ error: "FCM token required" })
          return
        }

        const topics = [...BROADCAST_TOPICS, syncTopic]

        const results = await Promise.allSettled(
          topics.map((t) => a.getMessaging().subscribeToTopic(token, t))
        )

        const failed = results.filter((r) => r.status === "rejected")
        if (failed.length === topics.length) {
          res.status(500).json({ error: "All topic subscriptions failed" })
          return
        }

        res.json({ success: true, topics })
        break
      }

      case "sync-statuses": {
        const statusDoc = await a
          .getFirestore()
          .collection("user_statuses")
          .doc(email)
          .get()

        const statuses = statusDoc.exists
          ? (statusDoc.data()?.statuses ?? {})
          : {}

        const msg: Message = {
          topic: syncTopic,
          data: {
            type: "sync",
            syncType: "statuses",
            payload: JSON.stringify(statuses),
          },
          webpush: { fcmOptions: { link: "/" } },
        }

        await a.getMessaging().send(msg)

        res.json({ success: true })
        break
      }

      case "sync-preferences": {
        const prefDoc = await a
          .getFirestore()
          .collection("users")
          .doc(email)
          .collection("preferences")
          .doc("notifications")
          .get()

        if (prefDoc.exists) {
          const msg: Message = {
            topic: syncTopic,
            data: {
              type: "sync",
              syncType: "preferences",
              payload: JSON.stringify(prefDoc.data()),
            },
            webpush: { fcmOptions: { link: "/" } },
          }

          await a.getMessaging().send(msg)
        }

        res.json({ success: true })
        break
      }

      default:
        res.status(400).json({ error: `Unknown action: ${action}` })
    }
  } catch (err) {
    console.error("notifications handler error:", err)
    res.status(500).json({ error: "Internal server error" })
  }
}
