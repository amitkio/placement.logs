import { useEffect, useState } from "react"
import { collection, doc, onSnapshot, orderBy, query, runTransaction, serverTimestamp } from "firebase/firestore"
import { db } from "@/lib/firebase"
import type { FirestorePlacement } from "@/types/opportunity"

export type AdminPlacement = FirestorePlacement & { id: string }
export type PlacementEdits = Pick<AdminPlacement, "company" | "role" | "type" | "stipend" | "ctc" | "ppo_ctc" | "location" | "slot" | "notes" | "form_urls" | "eligibility">

function restoreStatus(deadline: string): "Active" | "Expired" {
  const normalized = /Z$|[+-]\d{2}:?\d{2}$/.test(deadline) ? deadline : `${deadline}+05:30`
  const time = new Date(normalized).getTime()
  return Number.isFinite(time) && time > Date.now() ? "Active" : "Expired"
}

export function useAdminPlacements(adminEmail: string | null | undefined) {
  const [placements, setPlacements] = useState<AdminPlacement[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!adminEmail) return
    const unsubscribe = onSnapshot(query(collection(db, "placements"), orderBy("timestamp", "desc")), (snapshot) => {
      setPlacements(snapshot.docs.map(item => ({ id: item.id, ...item.data() }) as AdminPlacement))
      setError(null); setLoading(false)
    }, (err) => { setError(err.message); setLoading(false) })
    return unsubscribe
  }, [adminEmail])

  async function mutate(placement: AdminPlacement, update: Record<string, unknown>) {
    if (!adminEmail) throw new Error("Administrator email unavailable.")
    await runTransaction(db, async (transaction) => {
      const ref = doc(db, "placements", placement.id)
      const snapshot = await transaction.get(ref)
      if (!snapshot.exists()) throw new Error("This placement no longer exists.")
      const revision = typeof snapshot.data().revision === "number" ? snapshot.data().revision : 0
      const expectedRevision = placement.revision ?? 0
      if (revision !== expectedRevision) throw new Error("This placement changed elsewhere. Reload it before saving.")
      transaction.update(ref, { ...update, revision: revision + 1, updatedAt: serverTimestamp(), updatedBy: adminEmail })
    })
  }

  return { placements, loading, error, save: (placement: AdminPlacement, edits: PlacementEdits) => mutate(placement, edits), archive: (placement: AdminPlacement) => mutate(placement, { status: "Archived" }), restore: (placement: AdminPlacement) => mutate(placement, { status: restoreStatus(placement.deadline) }) }
}
