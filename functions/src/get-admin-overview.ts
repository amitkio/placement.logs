import { Logging } from "@google-cloud/logging"
import { onCall, HttpsError } from "firebase-functions/v2/https"
import { REGION } from "./lib/config"
import { firestore } from "./lib/admin"

type ActivityCategory = "placement_created" | "placement_updated" | "not_opportunity" | "legacy_processed" | "reminder_dispatched" | "operational_warning" | "operational_failure"
type Range = "1h" | "24h" | "7d" | "all"
type Activity = { id: string; category: ActivityCategory; occurredAt: string; title: string; description: string; severity: "info" | "warning" | "error"; [key: string]: unknown }

const PROJECT_ID = "placement-logs"
const PAGE_SIZE = 100
const RANGES = new Set<Range>(["1h", "24h", "7d", "all"])
const CATEGORIES = new Set<ActivityCategory>(["placement_created", "placement_updated", "not_opportunity", "legacy_processed", "reminder_dispatched", "operational_warning", "operational_failure"])
const logging = new Logging({ projectId: PROJECT_ID })

function startFor(range: Range) { return range === "all" ? new Date(0) : new Date(Date.now() - (range === "1h" ? 1 : range === "24h" ? 24 : 168) * 3600000) }
function asIso(value: unknown) { return value && typeof (value as { toDate?: () => Date }).toDate === "function" ? (value as { toDate: () => Date }).toDate().toISOString() : new Date(0).toISOString() }
function deadline(value: unknown) { if (typeof value !== "string" || !value) return null; const date = new Date(/Z$|[+-]\d{2}:?\d{2}$/.test(value) ? value : `${value}+05:30`); return Number.isNaN(date.getTime()) ? null : date }
function decodeCursor(cursor: unknown, range: Range, category?: ActivityCategory) { if (!cursor) return 0; try { const parsed = JSON.parse(Buffer.from(String(cursor), "base64url").toString("utf8")); if (parsed.range !== range || parsed.category !== (category ?? null) || !Number.isInteger(parsed.offset) || parsed.offset < 0) throw new Error(); return parsed.offset as number } catch { throw new HttpsError("invalid-argument", "Invalid activity cursor.") } }
function encodeCursor(offset: number, range: Range, category?: ActivityCategory) { return Buffer.from(JSON.stringify({ offset, range, category: category ?? null })).toString("base64url") }
function sanitize(value: unknown) { return String(value ?? "Operational event").replace(/(bearer|token|authorization|cookie|api[_-]?key)[^\s,;]*/gi, "$1 [redacted]").replace(/\s+/g, " ").slice(0, 360) }

function classifyLog(entry: any): Activity | null {
  const severity = String(entry.metadata?.severity ?? "DEFAULT").toUpperCase()
  if (!["WARNING", "ERROR", "CRITICAL", "ALERT", "EMERGENCY"].includes(severity)) return null
  const data = entry.data ?? {}
  const raw = data.message ?? data ?? entry.metadata?.textPayload ?? entry.textPayload
  const cause = typeof data.error?.message === "string" ? data.error.message : ""
  const rawMessage = typeof raw === "object" ? raw?.message ?? JSON.stringify(raw) : raw
  const message = sanitize(cause ? `${rawMessage}: ${cause}` : rawMessage)
  const error = ["ERROR", "CRITICAL", "ALERT", "EMERGENCY"].includes(severity)
  let title = error ? "Operational failure" : "Operational warning"
  if (/gemini/i.test(message)) title = "Gemini parsing failure"
  else if (/gmail.*(oauth|token)/i.test(message)) title = "Gmail OAuth token issue"
  else if (/gmail/i.test(message)) title = error ? "Gmail processing failure" : "Gmail processing warning"
  else if (/notification|fcm/i.test(message)) title = "Notification dispatch failure"
  else if (/enqueue.*(reminder|expiry)/i.test(message)) title = "Reminder enqueue failure"
  const timestamp = entry.metadata?.timestamp ? new Date(entry.metadata.timestamp).toISOString() : new Date(0).toISOString()
  const functionName = entry.metadata?.resource?.labels?.service_name ?? entry.metadata?.resource?.labels?.function_name ?? "Unknown service"
  return { id: `log-${entry.metadata?.insertId ?? timestamp}-${title}`, category: error ? "operational_failure" : "operational_warning", occurredAt: timestamp, title, description: message, severity: error ? "error" : "warning", functionName }
}

export const getAdminOverview = onCall({ region: REGION }, async request => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in to continue.")
  const admin = await firestore.doc(`admins/${request.auth.uid}`).get()
  if (!admin.exists || admin.data()?.active !== true) throw new HttpsError("permission-denied", "Administrator access is required.")
  const data = request.data ?? {}; const range = (data.range ?? "all") as Range; const category = data.activityCategory as ActivityCategory | undefined
  const offset = decodeCursor(data.cursor, range, category); const now = new Date(); const start = startFor(range); const fetchLimit = Math.min(offset + PAGE_SIZE, 500)
  const [placements, approvedUsers, profiles, applications, processedTotal, created, updated, ignored, processing, reminderTotal, reminder24h, reminder7d, processedEvents, reminderEvents, loggingResult] = await Promise.all([
    firestore.collection("placements").get(), firestore.collection("allowed_users").count().get(), firestore.collection("users").count().get(), firestore.collectionGroup("applications").get(),
    firestore.collection("processedMessages").count().get(), firestore.collection("processedMessages").where("outcome", "==", "placement_created").count().get(), firestore.collection("processedMessages").where("outcome", "==", "placement_updated").count().get(), firestore.collection("processedMessages").where("outcome", "==", "not_opportunity").count().get(), firestore.collection("processedMessages").where("status", "==", "processing").count().get(),
    firestore.collection("sentReminders").count().get(), firestore.collection("sentReminders").where("sentAt", ">=", new Date(now.getTime() - 86400000)).count().get(), firestore.collection("sentReminders").where("sentAt", ">=", new Date(now.getTime() - 7 * 86400000)).count().get(),
    firestore.collection("processedMessages").where("processedAt", ">=", start).orderBy("processedAt", "desc").limit(fetchLimit).get(), firestore.collection("sentReminders").where("sentAt", ">=", start).orderBy("sentAt", "desc").limit(fetchLimit).get(),
    logging.getEntries({ resourceNames: [`projects/${PROJECT_ID}`], filter: `timestamp >= \"${start.toISOString()}\" AND severity >= WARNING`, orderBy: "timestamp desc", pageSize: Math.min(fetchLimit, 200) }).catch(() => [[], null, null] as any),
  ])
  let active = 0, expired = 0, archived = 0, addedLast7Days = 0, closingNext24Hours = 0, closingNext7Days = 0, overdueButActive = 0
  const placementsById = new Map<string, any>()
  for (const doc of placements.docs) { const item = doc.data(); placementsById.set(doc.id, item); if (item.status === "Active") active++; else if (item.status === "Expired") expired++; else if (item.status === "Archived") archived++; const addedAt = item.timestamp?.toDate?.(); if (addedAt && addedAt >= new Date(now.getTime() - 7 * 86400000)) addedLast7Days++; const close = deadline(item.deadline); if (item.status === "Active" && close) { const left = close.getTime() - now.getTime(); if (left > 0 && left <= 86400000) closingNext24Hours++; if (left > 0 && left <= 7 * 86400000) closingNext7Days++; if (left <= 0) overdueButActive++ } }
  const appCounts = { total: applications.size, pending: 0, applied: 0, inProcess: 0, offers: 0, rejected: 0, missed: 0, ignored: 0 }
  for (const doc of applications.docs) { const status = doc.data().status; if (status === "Pending") appCounts.pending++; else if (status === "Applied") appCounts.applied++; else if (["OA", "Interview", "HR"].includes(status)) appCounts.inProcess++; else if (status === "Offer") appCounts.offers++; else if (status === "Rejected") appCounts.rejected++; else if (status === "Missed") appCounts.missed++; else if (status === "Ignored") appCounts.ignored++ }
  const processedActivities: Activity[] = processedEvents.docs.map(doc => { const item = doc.data(); const outcome = CATEGORIES.has(item.outcome) ? item.outcome : "legacy_processed"; const details = !!item.geminiResult; return { id: `message-${doc.id}`, category: outcome as ActivityCategory, occurredAt: asIso(item.processedAt ?? item.claimedAt), title: outcome === "placement_created" ? "New placement created" : outcome === "placement_updated" ? "Placement updated" : outcome === "not_opportunity" ? "Email processed and ignored" : "Placement email processed", description: details ? "Validated placement details are available." : "Parsed details were not retained for this event.", severity: "info", messageId: doc.id, threadId: item.threadId, placementId: item.placementId, geminiResult: item.geminiResult, detailsAvailable: details } })
  const reminderActivities: Activity[] = reminderEvents.docs.map(doc => { const item = doc.data(); const placement = placementsById.get(item.placementId); return { id: `reminder-${doc.id}`, category: "reminder_dispatched", occurredAt: asIso(item.sentAt), title: "Reminder dispatch completed", description: placement ? `${placement.company ?? "Placement"} — ${placement.role ?? item.placementId}` : item.placementId, severity: "info", placementId: item.placementId, hoursBefore: item.hoursBefore, deadline: item.deadline } })
  const logActivities = (loggingResult[0] as any[]).map(classifyLog).filter(Boolean) as Activity[]
  const allActivities = [...processedActivities, ...reminderActivities, ...logActivities].sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
  const filteredActivities = category ? allActivities.filter(item => item.category === category) : allActivities
  const activities = filteredActivities.slice(offset, offset + PAGE_SIZE); const mayHaveMore = processedEvents.size === fetchLimit || reminderEvents.size === fetchLimit || (loggingResult[0] as any[]).length === Math.min(fetchLimit, 200); const nextCursor = activities.length === PAGE_SIZE && mayHaveMore ? encodeCursor(offset + PAGE_SIZE, range, category) : undefined
  return { siteMetrics: { placements: { total: placements.size, active, expired, archived, addedLast7Days, closingNext24Hours, closingNext7Days, overdueButActive }, users: { approvedUsers: approvedUsers.data().count, registeredProfiles: profiles.data().count }, applications: appCounts, reminders: { totalDispatches: reminderTotal.data().count, last24Hours: reminder24h.data().count, last7Days: reminder7d.data().count }, ingestion: { processed: processedTotal.data().count, placementsCreated: created.data().count, placementsUpdated: updated.data().count, ignoredEmails: ignored.data().count, currentlyProcessing: processing.data().count, legacyWithoutDetails: Math.max(0, processedTotal.data().count - created.data().count - updated.data().count - ignored.data().count) } }, healthMetrics: { errors: logActivities.filter(item => item.severity === "error").length, warnings: logActivities.filter(item => item.severity === "warning").length, byFunction: [], logsTruncated: (loggingResult[0] as any[]).length >= 2000 }, activitySummary: Array.from(CATEGORIES).map(value => ({ category: value, label: value.replace(/_/g, " "), count: allActivities.filter(item => item.category === value).length, severity: value.includes("failure") ? "error" : value.includes("warning") ? "warning" : "neutral" })), activities, nextCursor, generatedAt: now.toISOString() }
})
