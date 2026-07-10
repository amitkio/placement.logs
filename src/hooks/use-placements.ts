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

export function usePlacements() {
  const [placements, setPlacements] = useState<Opportunity[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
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
  }, [])

  return { placements, loading, error }
}
