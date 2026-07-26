import { useEffect, useState } from "react"
import { collection, deleteDoc, doc, onSnapshot, setDoc } from "firebase/firestore"
import { db } from "@/lib/firebase"

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function useApprovedUsers(enabled: boolean) {
  const [emails, setEmails] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    if (!enabled) return
    return onSnapshot(collection(db, "allowed_users"), (snapshot) => { setEmails(snapshot.docs.map(item => item.id).sort()); setError(null); setLoading(false) }, (err) => { setError(err.message); setLoading(false) })
  }, [enabled])
  async function approve(rawEmail: string) {
    const email = rawEmail.trim().toLowerCase()
    if (!EMAIL.test(email)) throw new Error("Enter a valid email address.")
    await setDoc(doc(db, "allowed_users", email), {})
    return email
  }
  return { emails, loading, error, approve, revoke: (email: string) => deleteDoc(doc(db, "allowed_users", email)) }
}
