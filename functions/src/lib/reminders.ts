import { logger } from "firebase-functions"
import { getFunctions } from "firebase-admin/functions"
import { REGION } from "./config"

const BUCKETS = [1, 2, 6, 12, 24, 48] as const
const EXPIRY_OFFSET_MS = 3600 * 1000

export { BUCKETS }

export async function rescheduleReminders(placementId: string, deadlineIso: string) {
  // Naive datetime strings (no Z, no +HH:MM) are treated as local time by Date().
  // The function runs in UTC, so 18:30 would be treated as 18:30 UTC instead of 18:30 IST.
  // Assume IST (UTC+5:30) when no timezone is specified.
  const normalized = /Z$|[+-]\d{2}:?\d{2}$/.test(deadlineIso)
    ? deadlineIso
    : `${deadlineIso}+05:30`
  const newDeadline = new Date(normalized).getTime()
  const tasks: Promise<unknown>[] = []
  const sendQueue = getFunctions().taskQueue(`locations/${REGION}/functions/sendDeadlineReminder`)
  const expireQueue = getFunctions().taskQueue(`locations/${REGION}/functions/expirePlacement`)

  for (const hours of BUCKETS) {
    const fireAt = new Date(newDeadline - hours * 3600 * 1000)
    if (fireAt.getTime() <= Date.now()) continue
    tasks.push(
      sendQueue.enqueue(
        { placementId, hoursBefore: hours, targetDeadline: deadlineIso },
        { scheduleTime: fireAt }
      ).catch((err) => logger.error("enqueue reminder failed", { placementId, hours, err }))
    )
  }

  const expiryAt = new Date(newDeadline + EXPIRY_OFFSET_MS)
  if (expiryAt.getTime() > Date.now()) {
    tasks.push(
      expireQueue.enqueue(
        { placementId, targetDeadline: deadlineIso },
        { scheduleTime: expiryAt }
      ).catch((err) => logger.error("enqueue expiry failed", { placementId, err }))
    )
  }

  await Promise.allSettled(tasks)
}
