// Shape of stats/2027, written by functions/scripts/import-stats.mjs
export interface Headcount {
  total: number
  fullTime: number
  internOnly: number
}

export interface CompanyStat {
  name: string
  type: string
  role: string
  location: string
  /** Yearly CTC in LPA, reduced from the announcement text; null if not stated. */
  ctc: { min: number; max: number } | null
  stipend: string
  bond: string
  announced: string
  /** Set by hand in the database for drives with no offers. */
  outcome: string | null
  ftOffers: number
  internOffers: number
}

export interface PlacementStats {
  /** ISO time the import script last ran. */
  generatedAt: string
  dataThrough: string
  totals: {
    students: number
    fullTime: number
    internOnly: number
    ftOffers: number
    internOffers: number
    companiesAnnounced: number
    companiesHiring: number
  }
  packages: {
    median: number | null
    average: number | null
    highest: number | null
    counted: number
    bands: Array<{ label: string; count: number }>
  }
  classes: Array<Headcount & { name: string; medianLpa: number | null }>
  gender: Array<Headcount & { name: string }>
  locations: Array<{ name: string; fullTime: number; internship: number }>
  months: Array<{
    month: string
    fullTime: number
    internship: number
    placementDrives: number
    internshipDrives: number
    /** Drives announced this month, by what became of them. */
    drivesWithOffers: number
    drivesNoneSelected: number
    drivesNoCommunication: number
  }>
  companies: CompanyStat[]
  // "counted" is how many drives had wording that could be read.
  eligibility: {
    counted: number
    branches: Array<{ name: string; placement: number; internship: number }>
  }
  cgpa: { counted: number; levels: Array<{ min: number; drives: number }> }
  stipends: {
    counted: number
    medianInternship: number | null
    bands: Array<{ label: string; placement: number; internship: number }>
  }
  offersPerStudent: Array<{ offers: number; students: number }>
  bothTypes: number
}
