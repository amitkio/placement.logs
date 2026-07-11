import { useState, useEffect, useCallback } from "react"
import { doc, getDoc, setDoc } from "firebase/firestore"
import { getAuth } from "firebase/auth"
import { db } from "@/lib/firebase"
import { useAuth } from "@/contexts/auth-context"
import {
  defaultNotificationPreferences,
  type NotificationPreferences,
} from "@/types/notification"

function postPreferencesToSw(preferences: NotificationPreferences) {
  navigator.serviceWorker.controller?.postMessage({
    type: "SYNC_PREFERENCES",
    preferences,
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
    body: JSON.stringify({ action: "sync-preferences" }),
  }).catch(() => {})
}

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
        const data = snap.exists()
          ? { ...defaultNotificationPreferences(), ...(snap.data() as NotificationPreferences) }
          : defaultNotificationPreferences()
        setPreferences(data)
        postPreferencesToSw(data)
      })
      .catch(() => {
        const defaults = defaultNotificationPreferences()
        setPreferences(defaults)
        postPreferencesToSw(defaults)
      })
      .finally(() => setLoading(false))
  }, [user])

  const updatePreferences = useCallback(
    async (prefs: NotificationPreferences) => {
      if (!user?.email) return

      setPreferences(prefs)
      postPreferencesToSw(prefs)

      const prefRef = doc(db, "users", user.email, "preferences", "notifications")
      await setDoc(prefRef, prefs, { merge: true })

      sendSyncPing()
    },
    [user]
  )

  return { preferences, loading, updatePreferences }
}
