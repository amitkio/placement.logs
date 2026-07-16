import { useEffect, useState } from "react"
import { useAuth } from "@/contexts/auth-context"
import { DiaTextReveal } from "@/components/ui/dia-text-reveal"

declare global {
  interface Window {
    google?: any;
  }
}

export function LoginForm() {
  const { signInWithGoogleToken } = useAuth()
  const [mounted, setMounted] = useState(false)
  const [tokenClient, setTokenClient] = useState<any>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    const t = setTimeout(() => setMounted(true), 50)
    return () => clearTimeout(t)
  }, [])

  useEffect(() => {
    const initTokenClient = () => {
      if (window.google?.accounts?.oauth2) {
        const client = window.google.accounts.oauth2.initTokenClient({
          client_id: import.meta.env.VITE_GOOGLE_CLIENT_ID,
          scope: "openid email profile",
          callback: async (response: any) => {
            if (response.error) {
              console.error("Google OAuth error:", response.error)
              setLoading(false)
              return
            }
            try {
              // Sign in to Firebase using the access token
              await signInWithGoogleToken(null, response.access_token)
            } catch (err) {
              console.error("GIS login failed:", err)
              setLoading(false)
            }
          },
        })
        setTokenClient(client)
      }
    }

    if (window.google?.accounts?.oauth2) {
      initTokenClient()
    } else {
      const interval = setInterval(() => {
        if (window.google?.accounts?.oauth2) {
          initTokenClient()
          clearInterval(interval)
        }
      }, 100)
      return () => clearInterval(interval)
    }
  }, [signInWithGoogleToken])

  const handleSignIn = () => {
    if (!tokenClient) {
      alert("Google Sign-In is still loading. Please try again in a moment.")
      return
    }
    setLoading(true)
    tokenClient.requestAccessToken()
  }

  return (
    <div className="relative flex min-h-svh flex-col overflow-hidden bg-background dark:bg-[#000]">
      <div className="pointer-events-none absolute inset-0 flex items-start justify-center text-foreground/10"
        style={{ paddingTop: "20vh" }}
      >
        <div className="h-[500px] w-[500px] rounded-full sm:h-[700px] sm:w-[700px]"
          style={{
            background: "radial-gradient(circle at center, currentColor 0%, transparent 65%)",
          }}
        />
      </div>

      <div className="pointer-events-none absolute inset-0 bg-[length:40px_40px] bg-[linear-gradient(rgba(0,0,0,0.035)_1px,transparent_1px),linear-gradient(90deg,rgba(0,0,0,0.035)_1px,transparent_1px)] dark:bg-[linear-gradient(rgba(255,255,255,0.05)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.05)_1px,transparent_1px)]" />

      <main className="relative z-10 flex flex-1 flex-col items-center justify-center gap-10 px-6">
        <div
          className="flex flex-col items-center gap-4"
          style={{
            opacity: mounted ? 1 : 0,
            transform: mounted ? "translateY(0)" : "translateY(20px)",
            transition: "opacity 0.7s ease-out, transform 0.7s ease-out",
          }}
        >
          <h1 className="text-5xl font-bold tracking-tight text-foreground dark:text-white sm:text-6xl">
            placement<span className="font-light text-muted-foreground dark:text-white/60">.logs</span>
          </h1>
          <p className="text-sm text-muted-foreground sm:text-base">
            Track your placement journey
          </p>
        </div>

        <div
          style={{
            opacity: mounted ? 1 : 0,
            transform: mounted ? "translateY(0)" : "translateY(20px)",
            transition: "opacity 0.7s ease-out, transform 0.7s ease-out",
            transitionDelay: "250ms",
          }}
        >
          <button
            onClick={handleSignIn}
            disabled={loading}
            className="flex w-full min-w-[240px] items-center justify-center gap-2.5 rounded-md border px-5 py-2.5 text-sm font-medium shadow-sm transition-all active:scale-[0.98] sm:min-w-[280px] dark:border-white/20 dark:bg-white dark:text-[#3c4043] dark:shadow-lg dark:shadow-black/20 dark:hover:bg-[#f8f9fa] dark:hover:shadow-xl dark:hover:shadow-black/30 border-foreground/10 bg-foreground text-background hover:bg-foreground/90 hover:shadow-md disabled:opacity-75 disabled:pointer-events-none cursor-pointer"
          >
            {loading ? (
              <span className="text-sm font-medium animate-pulse">Connecting...</span>
            ) : (
              <>
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" className="size-[18px] shrink-0">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                </svg>
                <span className="text-sm font-medium">Continue with Google</span>
              </>
            )}
          </button>
        </div>
      </main>

      <footer className="relative z-10 border-t border-border/40 dark:border-white/5 bg-background dark:bg-[#000] py-1.5 text-center">
        <p className="font-mono text-[10px] text-muted-foreground dark:text-white/70 sm:text-xs select-none">
          <DiaTextReveal text={`Created by Amit Krishna · v${import.meta.env.VITE_VERSION}`} repeat={false} />
        </p>
      </footer>
    </div>
  )
}
