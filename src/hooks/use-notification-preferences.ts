import { useState, useEffect, useCallback } from "react"
import { doc, getDoc, setDoc } from "firebase/firestore"
import { auth, db } from "@/lib/firebase"
import { useAuth } from "@/contexts/auth-context"
import {
  defaultNotificationPreferences,
  type NotificationPreferences,
} from "@/types/notification"
import {
  subscribeToNewPlacements,
  unsubscribeFromNewPlacements,
} from "@/lib/firebase-messaging"

export function useNotificationPreferences() {
  const { user } = useAuth()
  const [preferences, setPreferences] = useState<NotificationPreferences>(
    defaultNotificationPreferences()
  )
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!user?.email) return

    const userRef = doc(db, "users", user.email)

    setLoading(true)
    getDoc(userRef)
      .then((snap) => {
        const data = snap.exists()
          ? { ...defaultNotificationPreferences(), ...(snap.data().preferences as NotificationPreferences | undefined) }
          : defaultNotificationPreferences()
        setPreferences(data)
      })
      .catch(() => {
        setPreferences(defaultNotificationPreferences())
      })
      .finally(() => setLoading(false))
  }, [user])

  useEffect(() => {
    if (!user?.email || loading) return

    if (!preferences.newPlacements) {
      unsubscribeFromNewPlacements()
    }
  }, [user, preferences, loading])

  const updatePreferences = useCallback(
    async (prefs: NotificationPreferences) => {
      if (!user?.email) return

      const oldPrefs = preferences
      setPreferences(prefs)

      const userRef = doc(db, "users", user.email)
      await setDoc(userRef, { preferences: prefs }, { merge: true })

      if (oldPrefs.newPlacements && !prefs.newPlacements) {
        await unsubscribeFromNewPlacements()
      } else if (!oldPrefs.newPlacements && prefs.newPlacements) {
        await subscribeToNewPlacements()
      }
    },
    [user, preferences]
  )

  return { preferences, loading, updatePreferences }
}

export async function ensureDefaultPreferencesPersisted(): Promise<void> {
  const currentUser = auth.currentUser
  if (!currentUser?.email) return

  const userRef = doc(db, "users", currentUser.email)
  try {
    const snap = await getDoc(userRef)
    if (snap.exists() && snap.data().preferences) return
    await setDoc(
      userRef,
      { preferences: defaultNotificationPreferences() },
      { merge: true }
    )
  } catch {
    // non-fatal: preferences will be persisted on next save
  }
}
