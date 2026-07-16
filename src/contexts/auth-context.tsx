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
  signInWithGoogleToken: (idToken: string | null, accessToken: string | null) => Promise<void>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [hasAccess, setHasAccess] = useState(false)

  useEffect(() => {
    const inflight = { current: 0 }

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
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        hasAccess,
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
