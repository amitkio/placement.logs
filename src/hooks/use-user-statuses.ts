import { useState, useEffect, useCallback } from "react"
import { doc, onSnapshot, setDoc } from "firebase/firestore"
import { getAuth } from "firebase/auth"
import { db } from "@/lib/firebase"
import { useAuth } from "@/contexts/auth-context"
import type { UserPlacementStatus } from "@/types/opportunity"

function postStatusesToSw(statuses: Record<string, UserPlacementStatus>) {
  navigator.serviceWorker.controller?.postMessage({
    type: "SYNC_STATUSES",
    statuses,
  })
}

async function sendSyncPing() {
  const auth = getAuth()
  const idToken = await auth.currentUser?.getIdToken()
  if (!idToken) return

  fetch("/api/notifications", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ action: "sync-statuses" }),
  }).catch(() => {})
}

export function useUserStatuses() {
  const { user } = useAuth()
  const [statuses, setStatuses] = useState<Record<string, UserPlacementStatus>>({})
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!user?.email) return

    const docRef = doc(db, "user_statuses", user.email)

    const unsubscribe = onSnapshot(
      docRef,
      (snap) => {
        const newStatuses = snap.exists() ? (snap.data().statuses ?? {}) : {}
        setStatuses(newStatuses)
        postStatusesToSw(newStatuses)
        setLoading(false)
      },
      () => {
        setLoading(false)
      }
    )

    return unsubscribe
  }, [user])

  const setStatus = useCallback(
    async (placementId: string, status: UserPlacementStatus | null) => {
      if (!user?.email) return

      const newStatuses = status === null
        ? (() => { const s = { ...statuses }; delete s[placementId]; return s })()
        : { ...statuses, [placementId]: status }

      setStatuses(newStatuses)
      postStatusesToSw(newStatuses)

      await setDoc(
        doc(db, "user_statuses", user.email),
        { statuses: newStatuses },
        { merge: true }
      )

      sendSyncPing()
    },
    [user, statuses]
  )

  return { statuses, loading, setStatus }
}
