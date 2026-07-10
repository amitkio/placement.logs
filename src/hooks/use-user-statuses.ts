import { useState, useEffect, useCallback } from "react"
import { doc, onSnapshot, setDoc } from "firebase/firestore"
import { db } from "@/lib/firebase"
import { useAuth } from "@/contexts/auth-context"
import type { UserPlacementStatus } from "@/types/opportunity"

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
        if (snap.exists()) {
          setStatuses(snap.data().statuses ?? {})
        } else {
          setStatuses({})
        }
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

      const docRef = doc(db, "user_statuses", user.email)

      if (status === null) {
        const newStatuses = { ...statuses }
        delete newStatuses[placementId]
        await setDoc(docRef, { statuses: newStatuses }, { merge: true })
      } else {
        await setDoc(docRef, { statuses: { [placementId]: status } }, { merge: true })
      }
    },
    [user, statuses]
  )

  return { statuses, loading, setStatus }
}
