import { useState, useEffect, useCallback } from "react"
import { doc, getDoc, setDoc } from "firebase/firestore"
import { db } from "@/lib/firebase"
import { useAuth } from "@/contexts/auth-context"
import {
  defaultNotificationPreferences,
  type NotificationPreferences,
} from "@/types/notification"

export function useNotificationPreferences() {
  const { user } = useAuth()
  const [preferences, setPreferences] = useState<NotificationPreferences>(
    defaultNotificationPreferences()
  )
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!user?.email) return

    const prefRef = doc(db, "users", user.email, "preferences", "notifications")

    setLoading(true)
    getDoc(prefRef)
      .then((snap) => {
        if (snap.exists()) {
          const data = snap.data() as NotificationPreferences
          setPreferences({ ...defaultNotificationPreferences(), ...data })
        } else {
          setPreferences(defaultNotificationPreferences())
        }
      })
      .catch(() => {
        setPreferences(defaultNotificationPreferences())
      })
      .finally(() => setLoading(false))
  }, [user])

  const updatePreferences = useCallback(
    async (prefs: NotificationPreferences) => {
      if (!user?.email) return

      setPreferences(prefs)

      const prefRef = doc(db, "users", user.email, "preferences", "notifications")
      await setDoc(prefRef, prefs, { merge: true })
    },
    [user]
  )

  return { preferences, loading, updatePreferences }
}
