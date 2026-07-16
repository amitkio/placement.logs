import { onTaskDispatched } from "firebase-functions/v2/tasks"
import { FieldValue } from "firebase-admin/firestore"
import { logger } from "firebase-functions"
import { REGION } from "./lib/config"
import { firestore } from "./lib/admin"

export const expirePlacement = onTaskDispatched(
  { region: REGION },
  async (request) => {
    const { placementId, targetDeadline } = request.data

    if (!placementId || !targetDeadline) {
      logger.error("Invalid task payload received. Missing required fields.", { placementId, targetDeadline })
      return
    }

    const snap = await firestore.doc(`placements/${placementId}`).get()
    if (!snap.exists) {
      logger.info("Placement opportunity has been deleted. Skipping expiration.", { placementId })
      return
    }

    const data = snap.data()!

    // Lazy verification
    if (data.deadline !== targetDeadline) {
      logger.info("Stale task detected: The deadline has been updated. Skipping expiration.", { placementId, current: data.deadline, expected: targetDeadline })
      return
    }

    if (data.status === "Expired") {
      logger.info("Placement opportunity has already been marked as expired.", { placementId })
      return
    }

    // Safety check: only expire if deadline has actually passed
    if (new Date(data.deadline).getTime() > Date.now()) {
      logger.info("Safety check failed: The deadline is still in the future. Skipping expiration.", { placementId, deadline: data.deadline })
      return
    }

    await firestore.doc(`placements/${placementId}`).update({
      status: "Expired",
      expiredAt: FieldValue.serverTimestamp(),
    })

    logger.info("Placement opportunity successfully transitioned to Expired status.", { placementId, deadline: data.deadline })
  }
)
