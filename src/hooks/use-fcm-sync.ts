import { useEffect } from "react"
import { useAuth } from "@/contexts/auth-context"
import { syncFcmToken } from "@/lib/firebase-messaging"
import { isIOSPwa } from "@/lib/platform"

const SIX_HOURS = 6 * 60 * 60 * 1000

export function useFcmSync() {
  const { user } = useAuth()

  useEffect(() => {
    if (!user?.email) return
    if (isIOSPwa()) return

    syncFcmToken()

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        syncFcmToken()
      }
    }
    document.addEventListener("visibilitychange", onVisibilityChange)

    const intervalId = window.setInterval(() => {
      syncFcmToken()
    }, SIX_HOURS)

    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange)
      window.clearInterval(intervalId)
    }
  }, [user])
}
