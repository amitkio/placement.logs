import { logger } from "firebase-functions"
import { messaging, firestore } from "./admin"
import { listAllAllowedUsers } from "./firestore"
import type { FirestorePlacement } from "./types"

interface FcmPayload {
  title: string
  body: string
  link: string
  type: string
  placementId: string
  company: string
  role: string
  [key: string]: string
}

export async function sendFcmTopic(topic: string, data: FcmPayload) {
  try {
    await messaging.send({ topic, data, webpush: { fcmOptions: { link: data.link || "/" } } })
  } catch (err) {
    logger.error("FCM topic send failed", { topic, err })
  }
}

export type SendResult =
  | { ok: true }
  | { ok: false; dead: true }
  | { ok: false; dead: false; err: unknown }

export async function sendFcmToken(token: string, data: FcmPayload): Promise<SendResult> {
  try {
    await messaging.send({ token, data, webpush: { fcmOptions: { link: data.link || "/" } } })
    return { ok: true }
  } catch (err: any) {
    if (
      err.code === "messaging/registration-token-not-registered" ||
      err.code === "messaging/invalid-registration-token"
    ) {
      return { ok: false, dead: true }
    }
    return { ok: false, dead: false, err }
  }
}

export async function pruneDeadToken(userEmail: string, deadToken: string) {
  const ref = firestore.doc(`users/${userEmail}`)
  try {
    await firestore.runTransaction(async (transaction) => {
      const userSnap = await transaction.get(ref)
      if (!userSnap.exists) return

      const userData = userSnap.data()
      const activeTokens = ((userData?.fcmTokens ?? []) as string[])
        .filter(token => token !== deadToken)
      const invalidTokens = ((userData?.invalidFcmTokens ?? []) as string[])
      if (!invalidTokens.includes(deadToken)) invalidTokens.push(deadToken)
      const deviceTokens = (userData?.fcmTokensByDevice ?? {}) as Record<string, string>
      const activeDeviceTokens = Object.fromEntries(
        Object.entries(deviceTokens).filter(([, token]) => token !== deadToken)
      )

      transaction.set(ref, {
        fcmTokens: activeTokens,
        invalidFcmTokens: invalidTokens,
        fcmTokensByDevice: activeDeviceTokens,
      }, { merge: true })
    })
    logger.info("FCM token invalidated and queued for renewal.", { userEmail })
  } catch (err) {
    logger.warn("pruneDeadToken failed", { userEmail, err })
  }
}

export async function publishPlacementNotification(
  placement: FirestorePlacement,
  isNew: boolean,
  updateNote?: string
) {
  const title = isNew
    ? `New Placement: ${placement.company || "Unknown"}`
    : `Update: ${placement.company || "Placement"}`

  const body = isNew
    ? `${placement.role || "Role not specified"} - Apply by ${placement.deadline ? new Date(placement.deadline).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "N/A"}`
    : (updateNote || "New update received")

  const data: FcmPayload = {
    title,
    body,
    link: "/",
    type: isNew ? "new_placement" : "update_placement",
    placementId: placement.id || "",
    company: placement.company || "",
    role: placement.role || "",
  }

  if (!isNew && updateNote) data.updateNote = updateNote

  if (isNew) {
    await sendFcmTopic("placement_new", data)
  } else {
    await sendPlacementUpdatePerToken(placement, data)
  }
}

export async function sendPlacementUpdatePerToken(placement: FirestorePlacement, data: FcmPayload) {
  const snap = await firestore
    .collectionGroup("applications")
    .where("placementId", "==", placement.id)
    .get()

  const deadRefs: Array<{ email: string; token: string }> = []
  const seenDead = new Set<string>()

  for (const appDoc of snap.docs) {
    const email = appDoc.ref.path.split("/")[1]
    const userSnap = await firestore.doc(`users/${email}`).get()
    if (!userSnap.exists) continue

    const userData = userSnap.data()
    const prefs = userData?.preferences ?? {}

    // Check updates preference
    if (prefs.updates === "none") continue
    const appStatus = appDoc.data().status
    if (prefs.updates === "tracked" && (appStatus === "Rejected" || appStatus === "Missed" || appStatus === "Ignored")) continue

    const tokens: string[] = userData?.fcmTokens ?? []
    for (const token of tokens) {
      const result = await sendFcmToken(token, data)
      if (!result.ok) {
        const deadKey = `${email}\u0000${token}`
        if (result.dead && !seenDead.has(deadKey)) {
          seenDead.add(deadKey)
          deadRefs.push({ email, token })
        } else if ('err' in result && result.err) {
          logger.warn("transient FCM error, skipping prune", { email, err: result.err })
        }
      }
    }
  }

  for (const { email, token } of deadRefs) {
    await pruneDeadToken(email, token)
  }
}

export async function sendDeadlineReminderFcm(
  placement: FirestorePlacement,
  hoursBefore: number
) {
  logger.info("Initiating deadline reminder dispatch.", { placementId: placement.id, hoursBefore })

  const snap = await firestore
    .collectionGroup("applications")
    .where("placementId", "==", placement.id)
    .where("status", "==", "Pending")
    .get()

  logger.debug("Retrieved pending applications from database.", { count: snap.docs.length })

  const data: FcmPayload = {
    title: "Deadline Reminder",
    body: `${placement.company || "A placement"} (${placement.role || ""})`,
    link: "/",
    type: "deadline_reminder",
    placementId: placement.id || "",
    company: placement.company || "",
    role: placement.role || "",
    deadline: placement.deadline || "",
    hoursBefore: String(hoursBefore),
  }

  const deadRefs: Array<{ email: string; token: string }> = []
  const seenDead = new Set<string>()

  let totalUsersChecked = 0
  let totalUsersMatched = 0
  let totalTokensAttempted = 0
  let totalTokensSuccessful = 0

  for (const appDoc of snap.docs) {
    const email = appDoc.ref.path.split("/")[1]
    totalUsersChecked++

    const userSnap = await firestore.doc(`users/${email}`).get()
    if (!userSnap.exists) {
      logger.debug("Skipping user: No registered user profile found in Firestore.", { email })
      continue
    }

    const userData = userSnap.data()
    const prefs = userData?.preferences ?? {}
    const reminderPrefs = prefs.deadlineReminders ?? { enabled: true, hoursBefore: [24, 6, 2] }

    if (!reminderPrefs.enabled) {
      logger.debug("Skipping user: Deadline reminders are disabled in preferences.", { email })
      continue
    }
    if (!reminderPrefs.hoursBefore?.includes(hoursBefore)) {
      logger.debug("Skipping user: Specific reminder interval is disabled in preferences.", { email, hoursBefore, userHours: reminderPrefs.hoursBefore })
      continue
    }

    const tokens: string[] = userData?.fcmTokens ?? []
    if (tokens.length === 0) {
      logger.warn("Skipping user: No active FCM registration tokens found in user profile.", { email })
      continue
    }

    totalUsersMatched++
    logger.info("Dispatching deadline reminder notification.", { email, tokenCount: tokens.length, hoursBefore })

    for (const token of tokens) {
      totalTokensAttempted++
      const result = await sendFcmToken(token, data)
      if (result.ok) {
        totalTokensSuccessful++
      } else {
        const deadKey = `${email}\u0000${token}`
        if (result.dead && !seenDead.has(deadKey)) {
          seenDead.add(deadKey)
          deadRefs.push({ email, token })
        } else if ('err' in result && result.err) {
          logger.warn("Transient FCM error encountered. Skipping token pruning.", { email, err: result.err })
        }
      }
    }
  }

  for (const { email, token } of deadRefs) {
    await pruneDeadToken(email, token)
  }

  logger.info("Deadline reminder dispatch completed.", {
    placementId: placement.id,
    hoursBefore,
    totalUsersChecked,
    totalUsersMatched,
    totalTokensAttempted,
    totalTokensSuccessful
  })
}
