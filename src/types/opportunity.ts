export interface Compensation {
  min: number
  max: number
  interval: "monthly" | "yearly"
}

export interface FirestorePlacement {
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
  updatedAt?: { seconds: number; nanoseconds: number }
  updatedBy?: string
}

export type UserPlacementStatus = "Pending" | "Applied" | "OA" | "Interview" | "HR" | "Offer" | "Rejected" | "Missed" | "Ignored"

export interface UserStatuses {
  statuses: Record<string, UserPlacementStatus>
}

export interface Opportunity {
  id: string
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
  status: "Pending" | UserPlacementStatus
  threadId: string
  postedDate: string
  updates: Array<{ timestamp: string; note: string }>
}

export interface StudentProfileData {
  cgpa: number
  branch: string
  backlogs: number
}
