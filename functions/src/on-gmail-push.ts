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
    let threadIds: string[]

    try {
      // Phase 1: atomic claim — no external calls
      storedHistoryId = await firestore.runTransaction(async (tx) => {
        const snap = await tx.get(configRef)
        const stored = snap.data()?.historyId ?? "0"
        if (BigInt(publishedHistoryId) <= BigInt(stored)) {
          throw new SkipError("stale")
        }
        tx.set(configRef, {
          historyId: publishedHistoryId,
          lastClaim: { processing: true, claimedAt: FieldValue.serverTimestamp() },
        }, { merge: true })
        return stored
      })

      // Phase 2: external call — outside the transaction
      const gmail = await getGmailClient()
      const history = await gmail.users.history.list({
        userId: "me",
        startHistoryId: storedHistoryId,
        historyTypes: ["messageAdded", "labelAdded"],
      })
      threadIds = extractPendingThreadIds(history.data)
    } catch (e) {
      if (e instanceof SkipError) {
        logger.info("skipping stale/duplicate historyId", { publishedHistoryId })
        return
      }
      throw e
    }

    for (const threadId of threadIds) {
      try {
        await processThread(threadId)
      } catch (err) {
        logger.error(`Thread processing failed for thread ${threadId}: ${err instanceof Error ? err.message : String(err)}`, {
          threadId,
          error: err instanceof Error ? { message: err.message, stack: err.stack } : err
        })
      }
    }
  }
)

async function processThread(threadId: string) {
  const gmail = await getGmailClient()
  logger.info("processing thread", { threadId })

  // Ledger check — skip if already processed (idempotency across Pub/Sub redeliveries)
  const ledgerRef = firestore.doc(`processedThreads/${threadId}`)
  
  // Atomic claim to prevent concurrent execution race conditions
  const claimed = await firestore.runTransaction(async (tx) => {
    const snap = await tx.get(ledgerRef)
    if (snap.exists) return false
    tx.set(ledgerRef, {
      claimedAt: FieldValue.serverTimestamp(),
      status: "processing",
    })
    return true
  })

  if (!claimed) {
    logger.info("thread already claimed or processed, skipping", { threadId })
    return
  }

  try {
    // Fetch thread from Gmail
    const thread = await gmail.users.threads.get({ userId: "me", id: threadId })
  const messages = thread.data.messages ?? []
  const latest = messages[messages.length - 1]
  if (!latest) {
    logger.warn("thread has no messages", { threadId })
    return
  }

  const plainBody = extractPlainBody(latest)
  const htmlBody = extractHtmlBody(latest)
  if (!plainBody) {
    logger.warn("thread message has no body", { threadId })
    return
  }

  // Layer 1: match by threadId in Firestore
  let matchedPlacement = await findPlacementByThreadId(threadId)
  let isUpdate = !!matchedPlacement

  // Load active placements for Gemini context
  const activePlacements = await getActivePlacements()

  // Extract candidate URLs
  const candidateUrls = extractCandidateUrls(htmlBody, plainBody)
  logger.info("extracted candidate URLs", { count: candidateUrls.length })

  // Parse with Gemini
  const geminiResult = await parseEmailWithGemini(
    activePlacements.map(p => ({ id: p.id!, company: p.company, role: p.role })),
    plainBody,
    candidateUrls,
  )
  logger.info("gemini parse result", { isOpportunity: geminiResult.is_opportunity, isUpdate: geminiResult.is_update })

    // Skip non-placement emails
    if (geminiResult.is_opportunity === false) {
      await ledgerRef.set({
        processedAt: FieldValue.serverTimestamp(),
        status: "done",
      })
      await swapLabels(threadId, PENDING_LABEL_ID, PROCESSED_LABEL_NAME)
      logger.info("thread processed (not an opportunity)", { threadId })
      return
    }

  // Layer 2: semantic match
  if (!isUpdate && geminiResult.is_update && geminiResult.matched_placement_id) {
    const matchExists = activePlacements.some(p => p.id === geminiResult.matched_placement_id)
    if (matchExists) {
      isUpdate = true
      matchedPlacement = activePlacements.find(p => p.id === geminiResult.matched_placement_id) ?? null
    } else {
      logger.warn("Gemini matched_placement_id not found in active placements", {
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
    if (geminiResult.stipend && !isCompensationEmpty(geminiResult.stipend)) {
      fieldsToUpdate.stipend = geminiResult.stipend
    }
    if (geminiResult.ctc && !isCompensationEmpty(geminiResult.ctc)) {
      fieldsToUpdate.ctc = geminiResult.ctc
    }
    if (geminiResult.ppo_ctc && !isCompensationEmpty(geminiResult.ppo_ctc)) {
      fieldsToUpdate.ppo_ctc = geminiResult.ppo_ctc
    }

    // Eligibility sub-fields
    const eligPatch: Record<string, any> = {}
    if (geminiResult.branches?.length) eligPatch.branches = geminiResult.branches
    if (geminiResult.cgpa != null) eligPatch.cgpa = geminiResult.cgpa
    if (geminiResult.backlogs != null) eligPatch.backlogs = geminiResult.backlogs
    if (Object.keys(eligPatch).length > 0) fieldsToUpdate.eligibility = eligPatch

    await firestore.doc(`placements/${matchedPlacement.id}`).set(fieldsToUpdate, { merge: true })

    // If deadline changed, reschedule reminders
    if (geminiResult.deadline && geminiResult.deadline !== matchedPlacement.deadline) {
      await rescheduleReminders(matchedPlacement.id!, geminiResult.deadline)
    }

    // Send update FCM
    try {
      await publishPlacementNotification(matchedPlacement!, false, geminiResult.update_notes)
    } catch (err) {
      logger.warn("update notification failed (non-fatal)", { err })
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
    await firestore.doc(`placements/${threadId}`).set(newPlacement, { merge: true })

    // Eager application docs for all allowed users
    try {
      const allowedEmails = await listAllAllowedUsers()
      await Promise.allSettled(
        allowedEmails.map(email => createApplicationDoc(email, threadId))
      )
      logger.info("created application docs", { count: allowedEmails.length })
    } catch (err) {
      logger.warn("eager application creation failed (non-fatal)", { err })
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
      logger.warn("new placement notification failed (non-fatal)", { err })
    }
  }

    // Mark as processed (idempotency for Pub/Sub redeliveries)
    await ledgerRef.set({
      processedAt: FieldValue.serverTimestamp(),
      status: "done",
    })

    // Swap labels
    await swapLabels(threadId, PENDING_LABEL_NAME, PROCESSED_LABEL_NAME)
    logger.info("thread processed successfully", { threadId })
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
    logger.warn("label not found for swap", { removeLabelName, addLabelName })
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

function extractPendingThreadIds(history: any): string[] {
  if (!history.history) return []
  const threadIds = new Set<string>()
  for (const record of history.history) {
    const entries = [
      ...(record.messagesAdded ?? []),
      ...(record.labelsAdded ?? []),
    ]
    for (const entry of entries) {
      if (entry.message?.threadId) threadIds.add(entry.message.threadId)
    }
  }
  return [...threadIds]
}

function isCompensationEmpty(comp: any): boolean {
  if (!comp) return true
  return comp.min === null && comp.max === null && comp.interval === null
}
