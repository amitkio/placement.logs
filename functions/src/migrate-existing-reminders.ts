import { onCall, HttpsError } from "firebase-functions/v2/https"
import { logger } from "firebase-functions"
import { REGION } from "./lib/config"
import { firestore, isAdmin, ADMIN_EMAILS } from "./lib/admin"
import { rescheduleReminders } from "./lib/reminders"

export const migrateExistingReminders = onCall(
  { region: REGION, secrets: [ADMIN_EMAILS] },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "Login required")
    }

    if (!isAdmin(request.auth.token.email)) {
      throw new HttpsError("permission-denied", "Not authorized")
    }

    const active = await firestore
      .collection("placements")
      .where("status", "==", "Active")
      .where("deadline", ">", new Date().toISOString())
      .get()

    let scheduled = 0
    for (const doc of active.docs) {
      const data = doc.data()
      await rescheduleReminders(doc.id, data.deadline as string)
      scheduled++
    }

    logger.info("Successfully migrated existing active placement reminders.", { scheduledCount: scheduled, totalCount: active.size })
    return { scheduled, total: active.size }
  }
)
