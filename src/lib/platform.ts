type SafariNavigator = Navigator & { standalone?: boolean }

export function isIOS(): boolean {
  if (typeof navigator === "undefined") return false
  const ua = navigator.userAgent
  if (/iPad|iPhone|iPod/.test(ua)) return true
  if (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1) return true
  return false
}

export function isIOSPwa(): boolean {
  if (typeof window === "undefined") return false
  const nav = window.navigator as SafariNavigator
  const isStandalone =
    nav.standalone === true || window.matchMedia("(display-mode: standalone)").matches
  return isIOS() && isStandalone
}
