import { onTaskDispatched } from "firebase-functions/v2/tasks"
import { logger } from "firebase-functions"
import { REGION } from "./lib/config"
import { firestore } from "./lib/admin"
import { sendDeadlineReminderFcm } from "./lib/fcm"
import { alreadySentReminder, markReminderSent } from "./lib/firestore"

export const sendDeadlineReminder = onTaskDispatched(
  { region: REGION },
  async (request) => {
    const { placementId, hoursBefore, targetDeadline } = request.data

    if (!placementId || typeof hoursBefore !== "number" || !targetDeadline) {
      logger.error("malformed task payload", { placementId, hoursBefore, targetDeadline })
      return
    }

    const snap = await firestore.doc(`placements/${placementId}`).get()
    if (!snap.exists) {
      logger.info("placement deleted, skipping", { placementId })
      return
    }

    const data = snap.data()!

    // Lazy verification: if deadline changed after this task was enqueued, skip
    if (data.deadline !== targetDeadline) {
      logger.info("stale task — deadline changed", { placementId, current: data.deadline, expected: targetDeadline })
      return
    }

    if (data.status !== "Active") {
      logger.info("placement not active", { placementId, status: data.status })
      return
    }

    // Idempotency ledger
    const wasSent = await alreadySentReminder(placementId, hoursBefore, data.deadline)
    if (wasSent) {
      logger.info("reminder already sent", { placementId, hoursBefore })
      return
    }

    const placementWithId = { ...data, id: placementId } as any
    // Send FCM
    await sendDeadlineReminderFcm(placementWithId, hoursBefore)

    // Mark in ledger before returning to make retries safe
    await markReminderSent(placementId, hoursBefore, data.deadline)

    logger.info("deadline reminder sent", { placementId, hoursBefore })
  }
)
