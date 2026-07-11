import { useState, useEffect, useCallback, useRef } from "react"

export function usePwaInstall() {
  const deferredPrompt = useRef<Event | null>(null)
  const [canInstall, setCanInstall] = useState(false)
  const [isInstalled, setIsInstalled] = useState(false)
  const [isMobile, setIsMobile] = useState(false)

  useEffect(() => {
    setIsInstalled(window.matchMedia("(display-mode: standalone)").matches)
    setIsMobile(window.matchMedia("(pointer: coarse)").matches)

    function handler(e: Event) {
      e.preventDefault()
      deferredPrompt.current = e
      setCanInstall(true)
    }

    window.addEventListener("beforeinstallprompt", handler)

    window.addEventListener("appinstalled", () => {
      setCanInstall(false)
      setIsInstalled(true)
    })

    return () => {
      window.removeEventListener("beforeinstallprompt", handler)
    }
  }, [])

  const install = useCallback(() => {
    const event = deferredPrompt.current
    if (!event) return

    const promptEvent = event as Event & { prompt: () => void; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> }
    promptEvent.prompt()
    deferredPrompt.current = null

    promptEvent.userChoice.then((choice) => {
      if (choice.outcome === "accepted") {
        setCanInstall(false)
        setIsInstalled(true)
      }
    })
  }, [])

  return { canInstall, install, isInstalled, isMobile }
}
