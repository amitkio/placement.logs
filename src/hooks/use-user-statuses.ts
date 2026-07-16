import { useState, useEffect, useCallback } from "react"
import { collection, onSnapshot, doc, setDoc, serverTimestamp } from "firebase/firestore"
import { db } from "@/lib/firebase"
import { useAuth } from "@/contexts/auth-context"
import type { UserPlacementStatus } from "@/types/opportunity"

export function useUserStatuses() {
  const { user } = useAuth()
  const [statuses, setStatuses] = useState<Record<string, UserPlacementStatus>>({})
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!user?.email) return

    const appsRef = collection(db, "users", user.email, "applications")

    const unsubscribe = onSnapshot(
      appsRef,
      (snap) => {
        const newStatuses: Record<string, UserPlacementStatus> = {}
        snap.forEach((d) => {
          newStatuses[d.id] = d.data().status as UserPlacementStatus
        })
        setStatuses(newStatuses)
        setLoading(false)
      },
      () => {
        setLoading(false)
      }
    )

    return unsubscribe
  }, [user])

  const setStatus = useCallback(
    async (placementId: string, status: UserPlacementStatus) => {
      if (!user?.email) return

      const newStatuses = { ...statuses, [placementId]: status }
      setStatuses(newStatuses)

      const appRef = doc(db, "users", user.email, "applications", placementId)
      await setDoc(appRef, {
        placementId,
        status,
        updatedAt: serverTimestamp(),
      }, { merge: true })
    },
    [user, statuses]
  )

  return { statuses, loading, setStatus }
}
