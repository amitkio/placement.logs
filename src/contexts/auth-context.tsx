import { createContext, useContext, useState, useEffect, type ReactNode } from "react"
import {
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut as firebaseSignOut,
  type User
} from "firebase/auth"
import { doc, getDoc } from "firebase/firestore"
import { auth, googleProvider, db } from "@/lib/firebase"
import { isIOS } from "@/lib/platform"

interface AuthContextValue {
  user: User | null
  loading: boolean
  hasAccess: boolean
  signInWithGoogle: () => Promise<void>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [hasAccess, setHasAccess] = useState(false)

  useEffect(() => {
    let cancelled = false
    const inflight = { current: 0 }

    getRedirectResult(auth).catch((err) => {
      if (!cancelled) console.error("Google redirect sign-in failed:", err)
    })

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      const token = ++inflight.current
      setUser(firebaseUser)
      setLoading(true)

      let access = false
      if (firebaseUser?.email) {
        try {
          const docRef = doc(db, "allowed_users", firebaseUser.email)
          const docSnap = await getDoc(docRef)
          access = docSnap.exists()
        } catch {
          access = false
        }
      }

      if (token !== inflight.current) return
      setHasAccess(access)
      setLoading(false)
    })

    return () => {
      cancelled = true
      unsubscribe()
    }
  }, [])

  const signInWithGoogle = async () => {
    if (isIOS()) {
      await signInWithRedirect(auth, googleProvider)
    } else {
      await signInWithPopup(auth, googleProvider)
    }
  }

  const signOut = async () => {
    await firebaseSignOut(auth)
    setHasAccess(false)
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        hasAccess,
        signInWithGoogle,
        signOut
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error("useAuth must be used within AuthProvider")
  return ctx
}
