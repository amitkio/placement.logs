import { useState, useEffect } from "react"
import { collection, onSnapshot, query, orderBy } from "firebase/firestore"
import { db } from "@/lib/firebase"
import type { FirestorePlacement, Opportunity } from "@/types/opportunity"

function convertDoc(docSnap: { id: string; data(): FirestorePlacement }): Opportunity {
  const data = docSnap.data()
  const ts = data.timestamp

  return {
    id: docSnap.id,
    company: data.company,
    role: data.role,
    type: data.type,
    stipend: data.stipend ?? null,
    ctc: data.ctc ?? null,
    ppo_ctc: data.ppo_ctc ?? null,
    location: data.location,
    slot: data.slot,
    eligibility: data.eligibility,
    form_urls: data.form_urls ?? [],
    deadline: data.deadline,
    notes: data.notes ?? "",
    status: "Pending",
    threadId: data.threadId,
    postedDate: ts
      ? new Date(ts.seconds * 1000 + ts.nanoseconds / 1e6).toISOString()
      : new Date().toISOString(),
    updates: data.updates ?? []
  }
}

export function usePlacements(enabled: boolean = true) {
  const [placements, setPlacements] = useState<Opportunity[]>([])
  const [loading, setLoading] = useState(enabled)
  const [error, setError] = useState<string | null>(null)

  // Derive state from props to prevent render flashing/flicker
  const [prevEnabled, setPrevEnabled] = useState(enabled)
  if (enabled !== prevEnabled) {
    setPrevEnabled(enabled)
    setLoading(enabled)
  }

  useEffect(() => {
    if (!enabled) {
      setLoading(false)
      return
    }

    setLoading(true)
    const q = query(collection(db, "placements"), orderBy("timestamp", "desc"))

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const items = snapshot.docs.map((doc) => convertDoc(doc as unknown as { id: string; data(): FirestorePlacement }))
        setPlacements(items)
        setLoading(false)
        setError(null)
      },
      (err) => {
        setError(err.message)
        setLoading(false)
      }
    )

    return unsubscribe
  }, [enabled])

  return { placements, loading, error }
}
