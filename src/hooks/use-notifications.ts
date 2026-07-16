import { useState, useEffect, useCallback } from "react"
import { toast } from "sonner"
import { useAuth } from "@/contexts/auth-context"
import { useNotificationPreferences } from "@/hooks/use-notification-preferences"
import {
  getFcmToken,
  onForegroundMessage,
  requestNotificationPermission,
} from "@/lib/firebase-messaging"
import { addStoredNotification } from "@/lib/notifications"
import { ensureDefaultPreferencesPersisted } from "@/hooks/use-notification-preferences"
import type { StoredNotification } from "@/types/notification"

export function useNotifications() {
  const { user } = useAuth()
  const { preferences } = useNotificationPreferences()
  const [permission, setPermission] = useState<"granted" | "denied" | "default">(() => {
    if (typeof window !== "undefined" && "Notification" in window) {
      return Notification.permission
    }
    return "denied"
  })
  const [fcmToken, setFcmToken] = useState<string | null>(null)

  useEffect(() => {
    if (!user?.email) return

    const unsub = onForegroundMessage((payload) => {
      const data = payload.data || {}

      const notifType: StoredNotification["type"] | null =
        data.type === "update_placement"
          ? "update_placement"
          : data.type === "deadline_reminder"
            ? "deadline_reminder"
            : data.type === "new_placement"
              ? "new_placement"
              : null

      if (!notifType) return

      const notif = addStoredNotification({
        title: data.title || "placement.logs",
        body: data.body || "",
        type: notifType,
        placementId: data.placementId,
        company: data.company,
        role: data.role,
      })

      toast(notif.title, {
        description: notif.body,
        duration: 5000,
      })
    })

    return unsub
  }, [user])

  const requestPermission = useCallback(async () => {
    const result = await requestNotificationPermission()
    setPermission(result)

    if (result === "granted" && user?.email) {
      const token = await getFcmToken()
      setFcmToken(token)
      if (token) {
        await ensureDefaultPreferencesPersisted()
      }
    }
  }, [user])

  return { permission, fcmToken, preferences, requestPermission }
}
