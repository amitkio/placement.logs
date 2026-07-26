import { onMessagePublished } from "firebase-functions/v2/pubsub"
import { FieldValue } from "firebase-admin/firestore"
import { logger } from "firebase-functions"
import {
  GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN, GEMINI_API_KEY,
} from "./lib/secrets"
import { REGION } from "./lib/config"
import { firestore } from "./lib/admin"
import { SkipError } from "./lib/idempotency"
import { getGmailClient, PENDING_LABEL_NAME, PROCESSED_LABEL_NAME } from "./lib/gmail"
import { extractCandidateUrls, parseEmailWithGemini } from "./lib/gemini"
import {
  findPlacementByThreadId,
  getActivePlacements,
  listAllAllowedUsers,
  createApplicationDoc,
} from "./lib/firestore"
import { publishPlacementNotification } from "./lib/fcm"
import { rescheduleReminders } from "./lib/reminders"
import type { FirestorePlacement } from "./lib/types"

const PENDING_LABEL_ID = "Placement Cell/Pending" // display name, resolved at runtime

export const onGmailPush = onMessagePublished(
  {
    topic: "gmail-push",
    region: REGION,
    secrets: [GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN, GEMINI_API_KEY],
    memory: "512MiB",
    timeoutSeconds: 120,
  },
  async (event) => {
    const publishedHistoryId = event.data.message.json.historyId
    const configRef = firestore.doc("config/gmailWatch")

    let storedHistoryId: string
    let pendingLabelId: string
    let threads: Array<{ threadId: string; messageId: string }>

    try {
      // Phase 1: atomic claim — no external calls
      const result = await firestore.runTransaction(async (tx) => {
        const snap = await tx.get(configRef)
        const data = snap.data()
        const stored = data?.historyId ?? "0"
        const labelId = data?.pendingLabelId ?? ""
        if (BigInt(publishedHistoryId) <= BigInt(stored)) {
          throw new SkipError("stale")
        }
        tx.set(configRef, {
          historyId: publishedHistoryId,
          lastClaim: { processing: true, claimedAt: FieldValue.serverTimestamp() },
        }, { merge: true })
        return { storedHistoryId: stored, pendingLabelId: labelId }
      })
      storedHistoryId = result.storedHistoryId
      pendingLabelId = result.pendingLabelId

      // Phase 2: external call — outside the transaction
      const gmail = await getGmailClient()
      const history = await gmail.users.history.list({
        userId: "me",
        startHistoryId: storedHistoryId,
        historyTypes: ["messageAdded", "labelAdded"],
      })
      threads = extractPendingThreadIds(history.data)
    } catch (e) {
      if (e instanceof SkipError) {
        logger.info("Skipping stale or duplicate history ID.", { publishedHistoryId })
        return
      }
      throw e
    }

    for (const { threadId, messageId } of threads) {
      try {
        await processThread(threadId, messageId, pendingLabelId)
      } catch (err) {
        logger.error("Thread processing failed.", {
          threadId,
          messageId,
          error: err instanceof Error ? { message: err.message, stack: err.stack } : err
        })
      }
    }
  }
)

async function processThread(threadId: string, messageId: string, pendingLabelId: string) {
  const gmail = await getGmailClient()
  logger.info("Processing thread started.", { threadId, messageId })

  // Ledger keyed on messageId — each email in a thread gets its own unique claim.
  // This allows update emails (same threadId, new messageId) to be processed correctly.
  const ledgerRef = firestore.doc(`processedMessages/${messageId}`)

  // Atomic claim to prevent concurrent execution race conditions across Pub/Sub redeliveries
  const claimed = await firestore.runTransaction(async (tx) => {
    const snap = await tx.get(ledgerRef)
    if (snap.exists) return false
    tx.set(ledgerRef, {
      claimedAt: FieldValue.serverTimestamp(),
      status: "processing",
      threadId,
    })
    return true
  })

  if (!claimed) {
    logger.info("Message already claimed or processed. Skipping.", { threadId, messageId })
    return
  }

  try {
    // Fetch thread from Gmail
    const thread = await gmail.users.threads.get({ userId: "me", id: threadId })
    const messages = thread.data.messages ?? []

    // Safety check: ensure the thread has the custom Pending label
    const hasPendingLabel = messages.some(m => m.labelIds?.includes(pendingLabelId))
    if (!hasPendingLabel) {
      logger.info("Skipping thread processing: Target custom pending label not found in message labels.", { threadId })
      await ledgerRef.delete().catch(() => {})
      return
    }

    const latest = messages[messages.length - 1]
    if (!latest) {
      logger.warn("Thread has no messages. Skipping.", { threadId })
      return
    }

  const plainBody = extractPlainBody(latest)
  const htmlBody = extractHtmlBody(latest)
  if (!plainBody && !htmlBody) {
    logger.warn("Thread message has no body content. Skipping.", { threadId })
    return
  }

  // Layer 1: match by threadId in Firestore
  let matchedPlacement = await findPlacementByThreadId(threadId)
  let isUpdate = !!matchedPlacement

  // Give Gemini the thread subject history for concise follow-up emails where
  // the company appears only in an earlier subject line. This is prompt-only
  // context and is never persisted.
  const subjects = Array.from(new Set(messages.map(getMessageSubject).filter(Boolean)))
  const emailText = `${subjects.length ? `THREAD SUBJECT HISTORY:\n${subjects.join("\n")}\n\n` : ""}LATEST MESSAGE:\n${htmlBody ?? plainBody ?? ""}`

  // Load active placements for Gemini context
  const activePlacements = await getActivePlacements()

  // Extract candidate URLs
  const candidateUrls = extractCandidateUrls(htmlBody, plainBody)
  logger.debug("Extracted candidate URLs from message.", { urlCount: candidateUrls.length })

  // Parse with Gemini
  const geminiResult = await parseEmailWithGemini(
    activePlacements.map(p => ({ id: p.id!, company: p.company, role: p.role })),
    emailText,
    candidateUrls,
    matchedPlacement ? { id: matchedPlacement.id!, company: matchedPlacement.company, role: matchedPlacement.role } : undefined,
  )
  logger.debug("Gemini email parsing complete.", { isOpportunity: geminiResult.is_opportunity, isUpdate: geminiResult.is_update })

    // Skip non-placement emails
    if (geminiResult.is_opportunity === false && !isUpdate) {
      await ledgerRef.set({
        processedAt: FieldValue.serverTimestamp(),
        status: "done",
        outcome: "not_opportunity",
        geminiResult,
      }, { merge: true })
      await swapLabels(threadId, PENDING_LABEL_ID, PROCESSED_LABEL_NAME)
      logger.info("Thread processed: Email is not an opportunity. Skipping.", { threadId })
      return
    }

  // Layer 2: semantic match
  if (!isUpdate && geminiResult.is_update && geminiResult.matched_placement_id) {
    const matchExists = activePlacements.some(p => p.id === geminiResult.matched_placement_id)
    if (matchExists) {
      isUpdate = true
      matchedPlacement = activePlacements.find(p => p.id === geminiResult.matched_placement_id) ?? null
    } else {
      logger.warn("Gemini matched placement ID was not found in active opportunities list.", {
        matchedId: geminiResult.matched_placement_id,
      })
    }
  }

  const currentTimestamp = new Date().toISOString()

  if (isUpdate && matchedPlacement) {
    // Update path
    const fieldsToUpdate: Record<string, any> = {}
    const currentData = matchedPlacement

    // Append to updates ledger
    const updates = [...(currentData.updates ?? []), {
      timestamp: currentTimestamp,
      note: geminiResult.update_notes || "Update received via email.",
    }]
    fieldsToUpdate.updates = updates

    if (geminiResult.company) fieldsToUpdate.company = geminiResult.company
    if (geminiResult.role) fieldsToUpdate.role = geminiResult.role
    if (geminiResult.deadline) {
      fieldsToUpdate.deadline = geminiResult.deadline
    }
    if (geminiResult.form_urls?.length) fieldsToUpdate.form_urls = geminiResult.form_urls
    if (geminiResult.location) fieldsToUpdate.location = geminiResult.location
    if (geminiResult.slot) fieldsToUpdate.slot = geminiResult.slot
    if (geminiResult.type) fieldsToUpdate.type = geminiResult.type
    if (geminiResult.notes) fieldsToUpdate.notes = geminiResult.notes
    if (geminiResult.stipend && isValidCompensation(geminiResult.stipend)) {
      fieldsToUpdate.stipend = geminiResult.stipend
    }
    if (geminiResult.ctc && isValidCompensation(geminiResult.ctc)) {
      fieldsToUpdate.ctc = geminiResult.ctc
    }
    if (geminiResult.ppo_ctc && isValidCompensation(geminiResult.ppo_ctc)) {
      fieldsToUpdate.ppo_ctc = geminiResult.ppo_ctc
    }

    // Merge eligibility fields cleanly: union new branches with existing branches, preserve cgpa/backlogs
    const currentEligibility = currentData.eligibility ?? { cgpa: 0, branches: [], backlogs: 0 }
    let updatedBranches = currentEligibility.branches ?? []
    if (geminiResult.branches?.length) {
      if (geminiResult.branches.includes("ALL") || currentEligibility.branches?.includes("ALL")) {
        updatedBranches = ["ALL"]
      } else {
        updatedBranches = Array.from(new Set([...(currentEligibility.branches ?? []), ...geminiResult.branches]))
      }
    }

    fieldsToUpdate.eligibility = {
      cgpa: geminiResult.cgpa ?? currentEligibility.cgpa ?? 0,
      branches: updatedBranches,
      backlogs: geminiResult.backlogs ?? currentEligibility.backlogs ?? 0,
    }

    await firestore.doc(`placements/${matchedPlacement.id}`).set(fieldsToUpdate, { merge: true })

    // If deadline changed, reschedule reminders
    if (geminiResult.deadline && geminiResult.deadline !== matchedPlacement.deadline) {
      await rescheduleReminders(matchedPlacement.id!, geminiResult.deadline)
    }

    // Send update FCM
    try {
      await publishPlacementNotification(matchedPlacement!, false, geminiResult.update_notes)
    } catch (err) {
      logger.warn("Failed to dispatch update notification.", { error: err })
    }
  } else {
    // Create path
    const newPlacement: FirestorePlacement = {
      company: geminiResult.company || "Unknown Company",
      role: geminiResult.role || "Unknown Role",
      type: (geminiResult.type as "FTE" | "Internship") || "FTE",
      stipend: geminiResult.stipend ?? null,
      ctc: geminiResult.ctc ?? null,
      ppo_ctc: geminiResult.ppo_ctc ?? null,
      location: geminiResult.location || "",
      slot: geminiResult.slot || "",
      notes: geminiResult.notes || "",
      eligibility: {
        cgpa: geminiResult.cgpa ?? 0.0,
        branches: geminiResult.branches?.length ? geminiResult.branches : ["ALL BRANCHES"],
        backlogs: geminiResult.backlogs ?? 0,
      },
      form_urls: geminiResult.form_urls || [],
      deadline: geminiResult.deadline || "",
      status: "Active",
      threadId,
      timestamp: { seconds: Math.floor(Date.now() / 1000), nanoseconds: 0 },
      updates: [],
    }

    // Use threadId as the document ID for deterministic writes
    await firestore.doc(`placements/${threadId}`).set({ ...newPlacement, revision: 0 }, { merge: true })

    // Eager application docs for all allowed users
    try {
      const allowedEmails = await listAllAllowedUsers()
      await Promise.allSettled(
        allowedEmails.map(email => createApplicationDoc(email, threadId))
      )
      logger.info("Successfully created eager application records for students.", { studentCount: allowedEmails.length })
    } catch (err) {
      logger.warn("Failed to eagerly create student application records.", { error: err })
    }

    // Schedule deadline reminders
    if (geminiResult.deadline) {
      await rescheduleReminders(threadId, geminiResult.deadline)
    }

    // Send new placement FCM
    try {
      const placementWithId = { ...newPlacement, id: threadId } as FirestorePlacement
      await publishPlacementNotification(placementWithId, true)
    } catch (err) {
      logger.warn("Failed to dispatch new opportunity notification.", { error: err })
    }
  }

    // Mark as processed (idempotency for Pub/Sub redeliveries)
    await ledgerRef.set({
      processedAt: FieldValue.serverTimestamp(),
      status: "done",
      outcome: isUpdate ? "placement_updated" : "placement_created",
      placementId: isUpdate && matchedPlacement ? matchedPlacement.id : threadId,
      geminiResult,
    }, { merge: true })

    // Swap labels
    await swapLabels(threadId, PENDING_LABEL_NAME, PROCESSED_LABEL_NAME)
    logger.info("Thread processed successfully.", { threadId })
  } catch (err) {
    // Release claim on failure so the thread can be retried
    await ledgerRef.delete().catch(() => {})
    throw err
  }
}

async function swapLabels(threadId: string, removeLabelName: string, addLabelName: string) {
  const gmail = await getGmailClient()
  // Resolve label IDs dynamically
  const { data: labels } = await gmail.users.labels.list({ userId: "me" })
  const removeLabel = labels.labels?.find(l => l.name === removeLabelName)
  const addLabel = labels.labels?.find(l => l.name === addLabelName)
  if (!removeLabel?.id || !addLabel?.id) {
    logger.warn("Gmail label not found for swap operation.", { removeLabelName, addLabelName })
    return
  }
  // Find the message ID in the thread
  const thread = await gmail.users.threads.get({ userId: "me", id: threadId })
  const msgIds = thread.data.messages?.map(m => m.id).filter(Boolean) as string[] ?? []
  if (msgIds.length === 0) return

  await gmail.users.messages.batchModify({
    userId: "me",
    requestBody: {
      ids: msgIds,
      removeLabelIds: [removeLabel.id],
      addLabelIds: [addLabel.id],
    },
  })
}

function extractPlainBody(message: any): string | null {
  return extractMimePart(message?.payload, "text/plain")?.body?.data
    ? Buffer.from(extractMimePart(message.payload, "text/plain").body.data, "base64").toString("utf-8")
    : null
}

function extractHtmlBody(message: any): string | null {
  return extractMimePart(message?.payload, "text/html")?.body?.data
    ? Buffer.from(extractMimePart(message.payload, "text/html").body.data, "base64").toString("utf-8")
    : null
}

function getMessageSubject(message: any): string {
  const subject = message?.payload?.headers?.find((header: any) => String(header?.name).toLowerCase() === "subject")?.value
  return typeof subject === "string" ? subject.trim() : ""
}

function extractMimePart(payload: any, mimeType: string): any {
  if (!payload) return null
  if (payload.mimeType === mimeType) return payload
  if (payload.parts) {
    for (const part of payload.parts) {
      const found = extractMimePart(part, mimeType)
      if (found) return found
    }
  }
  return null
}

function extractPendingThreadIds(history: any): Array<{ threadId: string; messageId: string }> {
  if (!history.history) return []
  const seen = new Set<string>()
  const results: Array<{ threadId: string; messageId: string }> = []
  for (const record of history.history) {
    const entries = [
      ...(record.messagesAdded ?? []),
      ...(record.labelsAdded ?? []),
    ]
    for (const entry of entries) {
      const { id: messageId, threadId } = entry.message ?? {}
      if (messageId && threadId && !seen.has(messageId)) {
        seen.add(messageId)
        results.push({ threadId, messageId })
      }
    }
  }
  return results
}

function isValidCompensation(comp: any): boolean {
  if (!comp) return false
  const hasMin = typeof comp.min === "number" && isFinite(comp.min) && comp.min > 0
  const hasMax = typeof comp.max === "number" && isFinite(comp.max) && comp.max > 0
  return hasMin || hasMax
}
