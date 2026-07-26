export interface Compensation {
  min: number
  max: number
  interval: "monthly" | "yearly"
}

export interface FirestorePlacement {
  id?: string
  company: string
  role: string
  type: "FTE" | "Internship"
  stipend: Compensation | null
  ctc: Compensation | null
  ppo_ctc: Compensation | null
  location: string
  slot: string
  eligibility: {
    cgpa: number
    branches: string[]
    backlogs: number
  }
  form_urls: Array<{ label: string; url: string }>
  deadline: string
  notes: string
  status: "Active" | "Expired" | "Archived"
  threadId: string
  timestamp: { seconds: number; nanoseconds: number }
  updates: Array<{ timestamp: string; note: string }>
  revision?: number
  updatedAt?: { _seconds: number; _nanoseconds: number }
  updatedBy?: string
}

export type UserPlacementStatus =
  | "Pending" | "Applied" | "OA" | "Interview"
  | "HR" | "Offer" | "Rejected" | "Missed" | "Ignored"

export interface GeminiResult {
  is_opportunity: boolean
  is_update: boolean
  matched_placement_id: string
  company: string
  role: string
  type: "FTE" | "Internship"
  stipend: Compensation | null
  ctc: Compensation | null
  ppo_ctc: Compensation | null
  location: string
  slot: string
  cgpa: number | null
  branches: string[]
  backlogs: number | null
  form_urls: Array<{ label: string; url: string }>
  deadline: string
  notes: string
  update_notes: string
}

export interface CandidateUrl {
  index: number
  url: string
  anchorText: string
}

export interface GmailWatchConfig {
  historyId: string
  expiration: string
  pendingLabelId: string
  processedLabelId: string
  lastClaim?: {
    threadIds: string[]
    claimedAt: { _seconds: number; _nanoseconds: number }
  }
  refreshedAt?: { _seconds: number; _nanoseconds: number }
  setupAt?: { _seconds: number; _nanoseconds: number }
  setupBy?: string
}
