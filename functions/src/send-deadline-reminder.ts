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
      logger.error("Invalid task payload received. Missing required fields.", { placementId, hoursBefore, targetDeadline })
      return
    }

    const snap = await firestore.doc(`placements/${placementId}`).get()
    if (!snap.exists) {
      logger.info("Placement opportunity has been deleted. Skipping reminder dispatch.", { placementId })
      return
    }

    const data = snap.data()!

    // Lazy verification: if deadline changed after this task was enqueued, skip
    if (data.deadline !== targetDeadline) {
      logger.info("Stale task detected: The deadline has been updated. Skipping reminder.", { placementId, current: data.deadline, expected: targetDeadline })
      return
    }

    if (data.status !== "Active") {
      logger.info("Placement opportunity is no longer active. Skipping reminder.", { placementId, status: data.status })
      return
    }

    // Idempotency ledger
    const wasSent = await alreadySentReminder(placementId, hoursBefore, data.deadline)
    if (wasSent) {
      logger.info("Deadline reminder has already been dispatched. Skipping.", { placementId, hoursBefore })
      return
    }

    const placementWithId = { ...data, id: placementId } as any
    // Send FCM
    await sendDeadlineReminderFcm(placementWithId, hoursBefore)

    // Mark in ledger before returning to make retries safe
    await markReminderSent(placementId, hoursBefore, data.deadline)

    logger.info("Deadline reminder task completed successfully.", { placementId, hoursBefore })
  }
)
