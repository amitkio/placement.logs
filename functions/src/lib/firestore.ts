import { FieldValue } from "firebase-admin/firestore"
import { firestore } from "./admin"
import type { FirestorePlacement } from "./types"

export async function findPlacementByThreadId(threadId: string): Promise<FirestorePlacement | null> {
  const snap = await firestore
    .collection("placements")
    .where("threadId", "==", threadId)
    .limit(1)
    .get()

  if (snap.empty) return null
  const doc = snap.docs[0]
  return { id: doc.id, ...doc.data() } as unknown as FirestorePlacement
}

export async function getActivePlacements(): Promise<FirestorePlacement[]> {
  const snap = await firestore
    .collection("placements")
    .where("status", "==", "Active")
    .get()

  return snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as unknown as FirestorePlacement))
}

export async function listAllAllowedUsers(): Promise<string[]> {
  const snap = await firestore.collection("allowed_users").get()
  return snap.docs.map(doc => doc.id)
}

export async function createApplicationDoc(email: string, placementId: string) {
  const ref = firestore.doc(`users/${email}/applications/${placementId}`)
  const now = new Date().toISOString()
  await ref.set({
    placementId,
    status: "Pending",
    createdAt: now,
    updatedAt: now,
  }, { merge: true })
}

export async function alreadySentReminder(placementId: string, hoursBefore: number, deadline: string): Promise<boolean> {
  const snap = await firestore.doc(`sentReminders/${placementId}_${hoursBefore}`).get()
  if (!snap.exists) return false
  return snap.data()?.deadline === deadline
}

export async function markReminderSent(placementId: string, hoursBefore: number, deadline: string) {
  await firestore.doc(`sentReminders/${placementId}_${hoursBefore}`).set({
    placementId,
    hoursBefore,
    deadline,
    sentAt: FieldValue.serverTimestamp(),
  })
}
