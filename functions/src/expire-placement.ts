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
      logger.error("malformed task payload", { placementId, targetDeadline })
      return
    }

    const snap = await firestore.doc(`placements/${placementId}`).get()
    if (!snap.exists) {
      logger.info("placement deleted, skipping", { placementId })
      return
    }

    const data = snap.data()!

    // Lazy verification
    if (data.deadline !== targetDeadline) {
      logger.info("stale task — deadline changed", { placementId, current: data.deadline, expected: targetDeadline })
      return
    }

    if (data.status === "Expired") {
      logger.info("already expired", { placementId })
      return
    }

    // Safety check: only expire if deadline has actually passed
    if (new Date(data.deadline).getTime() > Date.now()) {
      logger.info("deadline still in future, skip", { placementId, deadline: data.deadline })
      return
    }

    await firestore.doc(`placements/${placementId}`).update({
      status: "Expired",
      expiredAt: FieldValue.serverTimestamp(),
    })

    logger.info("placement expired", { placementId, deadline: data.deadline })
  }
)
