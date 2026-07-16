import { onSchedule } from "firebase-functions/v2/scheduler"
import { FieldValue } from "firebase-admin/firestore"
import { logger } from "firebase-functions"
import {
  GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN,
} from "./lib/secrets"
import { REGION } from "./lib/config"
import { firestore } from "./lib/admin"
import { getGmailClient } from "./lib/gmail"

export const refreshGmailWatch = onSchedule(
  {
    schedule: "0 0 */6 * *",
    region: REGION,
    timeZone: "UTC",
    secrets: [GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN],
  },
  async () => {
    const config = await firestore.doc("config/gmailWatch").get()
    const data = config.data()

    // Skip if the current watch has more than 1 day of life left
    if (data?.expiration) {
      const expirationMs = new Date(data.expiration as string).getTime()
      const oneDayFromNow = Date.now() + 24 * 3600 * 1000
      if (expirationMs > oneDayFromNow) {
        logger.info("Gmail watch is still valid. Skipping refresh.", { expiration: data.expiration })
        return
      }
    }

    if (!data?.pendingLabelId) {
      logger.warn("Configuration missing pendingLabelId. Cannot refresh Gmail watch.")
      return
    }

    const gmail = await getGmailClient()
    const watchResponse = await gmail.users.watch({
      userId: "me",
      requestBody: {
        topicName: "projects/placement-logs/topics/gmail-push",
        labelIds: [data.pendingLabelId],
        labelFilterAction: "include",
      },
    })

    await firestore.doc("config/gmailWatch").update({
      historyId: watchResponse.data.historyId,
      expiration: watchResponse.data.expiration,
      refreshedAt: FieldValue.serverTimestamp(),
    })

    logger.info("Gmail watch successfully refreshed.", {
      historyId: watchResponse.data.historyId,
      expiration: watchResponse.data.expiration,
    })
  }
)
