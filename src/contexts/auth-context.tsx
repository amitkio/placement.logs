import { createContext, useContext, useState, useEffect, type ReactNode } from "react"
import {
  onAuthStateChanged,
  signOut as firebaseSignOut,
  signInWithCredential,
  GoogleAuthProvider,
  type User
} from "firebase/auth"
import { doc, getDoc } from "firebase/firestore"
import { auth, db } from "@/lib/firebase"

interface AuthContextValue {
  user: User | null
  loading: boolean
  hasAccess: boolean
  isAdmin: boolean
  signInWithGoogleToken: (idToken: string | null, accessToken: string | null) => Promise<void>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [hasAccess, setHasAccess] = useState(false)
  const [isAdmin, setIsAdmin] = useState(false)

  useEffect(() => {
    const inflight = { current: 0 }

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      const token = ++inflight.current
      setUser(firebaseUser)
      setLoading(true)
      setHasAccess(false)
      setIsAdmin(false)

      let access = false
      let admin = false
      if (firebaseUser) {
        try {
          // Preserve the existing allowlist document-ID contract. Legacy records
          // may have been created with the exact Firebase Auth email value.
          const email = firebaseUser.email
          const [allowedResult, adminResult] = await Promise.allSettled([
            email ? getDoc(doc(db, "allowed_users", email)) : Promise.resolve(null),
            getDoc(doc(db, "admins", firebaseUser.uid)),
          ])
          // The allowlist remains independently authoritative for student access.
          // This keeps existing users working during the rules rollout, when an
          // older ruleset may still deny reads of the new admins collection.
          const allowedSnap = allowedResult.status === "fulfilled" ? allowedResult.value : null
          const adminSnap = adminResult.status === "fulfilled" ? adminResult.value : null
          access = allowedSnap?.exists() ?? false
          admin = adminSnap?.exists() === true && adminSnap.data().active === true
        } catch {
          access = false
          admin = false
        }
      }

      if (token !== inflight.current) return
      setHasAccess(access)
      setIsAdmin(admin)
      setLoading(false)
    })

    return () => {
      unsubscribe()
    }
  }, [])

  const signInWithGoogleToken = async (idToken: string | null, accessToken: string | null) => {
    setLoading(true)
    try {
      const credential = GoogleAuthProvider.credential(idToken, accessToken)
      await signInWithCredential(auth, credential)
    } catch (error) {
      console.error("Firebase GIS sign-in failed:", error)
      alert("Failed to complete Google Sign-In.")
      setLoading(false)
      throw error
    }
  }

  const signOut = async () => {
    await firebaseSignOut(auth)
    setHasAccess(false)
    setIsAdmin(false)
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        hasAccess,
        isAdmin,
        signInWithGoogleToken,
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
