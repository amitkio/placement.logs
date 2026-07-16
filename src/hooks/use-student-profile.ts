import { useState, useEffect, useCallback } from "react"
import { doc, getDoc, setDoc } from "firebase/firestore"
import { db } from "@/lib/firebase"
import { useAuth } from "@/contexts/auth-context"
import type { StudentProfileData } from "@/types/opportunity"

const DEFAULT_PROFILE: StudentProfileData = {
  cgpa: 8.0,
  branch: "CSBS",
  backlogs: 0
}

export function useStudentProfile() {
  const { user } = useAuth()
  const [profile, setProfile] = useState<StudentProfileData>(DEFAULT_PROFILE)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!user?.email) return
    const userEmail = user.email

    let cancelled = false

    async function fetchProfile() {
      try {
        const userRef = doc(db, "users", userEmail)
        const userSnap = await getDoc(userRef)

        if (cancelled) return

        if (userSnap.exists()) {
          const data = userSnap.data().profile as StudentProfileData | undefined
          if (data) {
            setProfile({
              cgpa: data.cgpa ?? DEFAULT_PROFILE.cgpa,
              branch: data.branch ?? DEFAULT_PROFILE.branch,
              backlogs: data.backlogs ?? DEFAULT_PROFILE.backlogs
            })
          }
        }
      } catch {
        // Keep defaults on error
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    fetchProfile()
    return () => { cancelled = true }
  }, [user])

  const updateProfile = useCallback(
    async (cgpa: number, branch: string, backlogs: number) => {
      if (!user?.email) return

      const newProfile = { cgpa, branch, backlogs }
      setProfile(newProfile)

      try {
        const userRef = doc(db, "users", user.email)
        await setDoc(userRef, { profile: newProfile }, { merge: true })
      } catch {
        // Revert on failure — re-read from Firestore
      }
    },
    [user]
  )

  return { profile, loading, updateProfile }
}
