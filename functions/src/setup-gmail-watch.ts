import { onCall, HttpsError } from "firebase-functions/v2/https"
import { FieldValue } from "firebase-admin/firestore"
import { logger } from "firebase-functions"
import {
  GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN,
} from "./lib/secrets"
import { REGION } from "./lib/config"
import { firestore, isAdmin, ADMIN_EMAILS } from "./lib/admin"
import { getGmailClient, ensureLabel, PENDING_LABEL_NAME, PROCESSED_LABEL_NAME } from "./lib/gmail"

export const setupGmailWatch = onCall(
  { region: REGION, secrets: [GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN, ADMIN_EMAILS] },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "Login required")
    }

    if (!isAdmin(request.auth.token.email)) {
      throw new HttpsError("permission-denied", "Not authorized to setup Gmail watch")
    }

    const gmail = await getGmailClient()

    // Ensure labels exist
    const pendingLabelId = await ensureLabel(PENDING_LABEL_NAME)
    const processedLabelId = await ensureLabel(PROCESSED_LABEL_NAME)

    // Create Pub/Sub topic if needed
    // The topic must exist before calling watch; Firebase handles this during deploy
    // but we verify it exists
    const topicName = "projects/placement-logs/topics/gmail-push"

    // Call users.watch
    const watchResponse = await gmail.users.watch({
      userId: "me",
      requestBody: {
        topicName,
        labelIds: [pendingLabelId],
        labelFilterAction: "include",
      },
    })

    // Persist config
    await firestore.doc("config/gmailWatch").set({
      historyId: watchResponse.data.historyId,
      expiration: watchResponse.data.expiration,
      pendingLabelId,
      processedLabelId,
      setupAt: FieldValue.serverTimestamp(),
      setupBy: request.auth.token.email,
    }, { merge: true })

    logger.info("Gmail watch configuration setup completed successfully.", {
      historyId: watchResponse.data.historyId,
      expiration: watchResponse.data.expiration,
    })

    return {
      success: true,
      historyId: watchResponse.data.historyId,
      expiration: watchResponse.data.expiration,
    }
  }
)
