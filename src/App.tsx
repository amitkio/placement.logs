import { lazy, Suspense, useState, useMemo, useEffect, useCallback } from "react"
import { Toaster, toast } from "sonner"
import { TooltipProvider } from "@/components/ui/tooltip"
import { Briefcase, RefreshCw, ShieldOff } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { LoginForm } from "@/components/login-form"

// Types
import type { Opportunity, UserPlacementStatus } from "@/types/opportunity"
import type { AppView } from "@/types/view"

// Hooks
import { usePlacements } from "@/hooks/use-placements"
import { useUserStatuses } from "@/hooks/use-user-statuses"
import { useStudentProfile } from "@/hooks/use-student-profile"
import { useFcmSync } from "@/hooks/use-fcm-sync"


// Context
import { useAuth } from "@/contexts/auth-context"

// Modular Components
import { PwaLoader } from "@/components/pwa-loader"
import { PwaInstallBanner } from "@/components/pwa-install-banner"
import { EnableNotificationsBanner } from "@/components/enable-notifications-banner"
import { DashboardHeader } from "@/components/dashboard-header"
import { StatsOverview } from "@/components/stats-overview"
import { StudentProfile, CompactProfileBar } from "@/components/student-profile"
import { DiaTextReveal } from "@/components/ui/dia-text-reveal"
import { FiltersBar } from "@/components/filters-bar"
import { TabNavigation } from "@/components/tab-navigation"
import { OpportunityCard } from "@/components/opportunity-card"

// Lib
import { getSortableCompensation, slotRank } from "@/lib/utils"

function checkEligibility(
  eligibility: Opportunity["eligibility"],
  studentCgpa: number,
  studentBranch: string,
  studentBacklogs: number
) {
  const cgpaOk = studentCgpa >= eligibility.cgpa
  const backlogOk = studentBacklogs <= eligibility.backlogs

  const branchUpper = studentBranch.trim().toUpperCase()
  const cleanBranches = eligibility.branches.map(b => b.trim().toUpperCase())
  const branchOk =
    cleanBranches.includes("ALL") ||
    cleanBranches.includes("ALL BRANCHES") ||
    cleanBranches.some(b => b.includes("ALL")) ||
    cleanBranches.includes(branchUpper)

  return cgpaOk && backlogOk && branchOk
}

export function StudentDashboard({ onViewChange }: { onViewChange?: (view: AppView) => void }) {
  const { user, loading: authLoading, hasAccess, signOut } = useAuth()
  const { placements: rawPlacements, loading: dataLoading, error } = usePlacements(!!(user && hasAccess))
  const { statuses: userStatuses, setStatus } = useUserStatuses()
  const { profile, updateProfile } = useStudentProfile()
  const [updateRegistration, setUpdateRegistration] = useState<ServiceWorkerRegistration | null>(null)

  useFcmSync()

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return

    // Register controllerchange listener globally on mount to handle updates in any tab
    let refreshing = false
    const handleControllerChange = () => {
      if (refreshing) return
      refreshing = true
      window.location.reload()
    }
    navigator.serviceWorker.addEventListener("controllerchange", handleControllerChange)

    function showUpdateToast(reg: ServiceWorkerRegistration) {
      setUpdateRegistration(reg)
    }

    function onStateChange(reg: ServiceWorkerRegistration) {
      return (e: Event) => {
        const worker = (e as Event & { target: ServiceWorker }).target
        if (worker.state === "installed" && navigator.serviceWorker.controller) {
          showUpdateToast(reg)
        }
      }
    }

    function setupUpdateListener(reg: ServiceWorkerRegistration) {
      if (reg.waiting) {
        showUpdateToast(reg)
        return
      }

      const installing = reg.installing
      if (installing) {
        const handler = onStateChange(reg)
        installing.addEventListener("statechange", handler)
        if (installing.state === "installed" && navigator.serviceWorker.controller) {
          showUpdateToast(reg)
        }
        return
      }

      reg.addEventListener("updatefound", () => {
        const newInstalling = reg.installing
        if (newInstalling) {
          const handler = onStateChange(reg)
          newInstalling.addEventListener("statechange", handler)
          if (newInstalling.state === "installed" && navigator.serviceWorker.controller) {
            showUpdateToast(reg)
          }
        }
      })
    }

    navigator.serviceWorker.ready.then(setupUpdateListener)

    return () => {
      navigator.serviceWorker.removeEventListener("controllerchange", handleControllerChange)
    }
  }, [])

  const studentCgpa = profile.cgpa
  const studentBranch = profile.branch
  const studentBacklogs = profile.backlogs

  // Merge placements with user statuses
  const opportunities: Opportunity[] = useMemo(() => {
    return rawPlacements.map(op => ({
      ...op,
      status: userStatuses[op.id] ?? ("Pending" as const)
    } as Opportunity))
  }, [rawPlacements, userStatuses])

  // UI State
  const [searchQuery, setSearchQuery] = useState("")
  const [typeFilter, setTypeFilter] = useState<string>("ALL")
  const [eligibilityFilter, setEligibilityFilter] = useState(false)
  const [slotFilter, setSlotFilter] = useState<string[]>([])
  const [sortBy, setSortBy] = useState<string>("deadline")
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({})
  const [showMobileFilters, setShowMobileFilters] = useState(false)
  const [activeTab, setActiveTab] = useState<"ALL" | "PENDING" | "IN_PROCESS" | "APPLIED" | "OFFERS" | "MISSED" | "REJECTED" | "IGNORED">("PENDING")

  const availableSlots = useMemo(() => {
    const set = new Set<string>()
    let hasUnslotted = false
    for (const op of opportunities) {
      if (op.slot && op.slot.trim()) set.add(op.slot)
      else hasUnslotted = true
    }
    return {
      slots: Array.from(set).sort((a, b) => {
        const diff = slotRank(a) - slotRank(b)
        if (diff !== 0) return diff
        const aHasDigit = /\d/.test(a)
        const bHasDigit = /\d/.test(b)
        if (aHasDigit && !bHasDigit) return -1
        if (!aHasDigit && bHasDigit) return 1
        return a.localeCompare(b)
      }),
      hasUnslotted
    }
  }, [opportunities])

  // Current time for deadline calculations (updates every 30s)
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(id)
  }, [])

  // Profile Save handler
  const handleSaveProfile = useCallback((cgpa: number, branch: string, backlogs: number) => {
    updateProfile(cgpa, branch, backlogs)
    toast.success("Academic profile updated successfully!")
  }, [updateProfile])

  // Change opportunity status
  const handleStatusChange = useCallback((id: string, newStatus: UserPlacementStatus) => {
    setStatus(id, newStatus)
    toast.success(`Application status updated to ${newStatus}`)
  }, [setStatus])

  // Filter & Sort dynamic logic
  const filteredAndSortedOpportunities = useMemo(() => {
    return opportunities
      .filter(op => {
        const matchSearch =
          op.company.toLowerCase().includes(searchQuery.toLowerCase()) ||
          op.role.toLowerCase().includes(searchQuery.toLowerCase())
        const matchType = typeFilter === "ALL" || op.type === typeFilter
        const matchEligibility = !eligibilityFilter || checkEligibility(op.eligibility, studentCgpa, studentBranch, studentBacklogs)
        const matchSlot =
          slotFilter.length === 0 ||
          (slotFilter.includes("__NONE__") && (!op.slot || !op.slot.trim())) ||
          (!!op.slot && slotFilter.includes(op.slot))

        let matchTab = true
        const isExpired = new Date(op.deadline).getTime() <= now
        if (activeTab === "PENDING") {
          matchTab = !isExpired && op.status === "Pending"
        } else if (activeTab === "IN_PROCESS") {
          matchTab = op.status === "OA" || op.status === "Interview" || op.status === "HR"
        } else if (activeTab === "APPLIED") {
          matchTab = op.status === "Applied"
        } else if (activeTab === "OFFERS") {
          matchTab = op.status === "Offer"
        } else if (activeTab === "MISSED") {
          matchTab = op.status === "Missed" || (isExpired && op.status === "Pending")
        } else if (activeTab === "REJECTED") {
          matchTab = op.status === "Rejected"
        } else if (activeTab === "IGNORED") {
          matchTab = op.status === "Ignored"
        }

        return matchSearch && matchType && matchEligibility && matchSlot && matchTab
      })
      .sort((a, b) => {
        if (sortBy === "deadline") {
          const isExpiredA = new Date(a.deadline).getTime() < now
          const isExpiredB = new Date(b.deadline).getTime() < now
          if (isExpiredA && !isExpiredB) return 1
          if (!isExpiredA && isExpiredB) return -1
          return new Date(a.deadline).getTime() - new Date(b.deadline).getTime()
        }
        if (sortBy === "ctc") {
          const diff = getSortableCompensation(b) - getSortableCompensation(a)
          if (diff !== 0) return diff
          return new Date(b.postedDate).getTime() - new Date(a.postedDate).getTime()
        }
        if (sortBy === "posted") {
          return new Date(b.postedDate).getTime() - new Date(a.postedDate).getTime()
        }
        return 0
      })
  }, [opportunities, searchQuery, typeFilter, eligibilityFilter, slotFilter, sortBy, studentCgpa, studentBranch, studentBacklogs, activeTab, now])

  // Expand all / Collapse all
  const handleExpandAll = useCallback(() => {
    setExpandedIds(prev => {
      const next = { ...prev }
      filteredAndSortedOpportunities.forEach(op => { next[op.id] = true })
      return next
    })
  }, [filteredAndSortedOpportunities])

  const handleCollapseAll = useCallback(() => {
    setExpandedIds(prev => {
      const next = { ...prev }
      filteredAndSortedOpportunities.forEach(op => { next[op.id] = false })
      return next
    })
  }, [filteredAndSortedOpportunities])

  const handleToggleExpanded = useCallback((id: string) => {
    setExpandedIds(prev => ({ ...prev, [id]: !prev[id] }))
  }, [])

  const expandAll = useMemo(() =>
    filteredAndSortedOpportunities.length > 0 &&
    filteredAndSortedOpportunities.every(op => expandedIds[op.id]),
    [filteredAndSortedOpportunities, expandedIds]
  )

  const handleToggleExpandAll = useCallback(() => {
    if (expandAll) {
      handleCollapseAll()
    } else {
      handleExpandAll()
    }
  }, [expandAll, handleExpandAll, handleCollapseAll])

  // Count Statistics
  const stats = useMemo(() => {
    const forYou = opportunities.filter(op =>
      new Date(op.deadline).getTime() > now &&
      op.status === "Pending" &&
      checkEligibility(op.eligibility, studentCgpa, studentBranch, studentBacklogs)
    )

    const pipelineApplied = opportunities.filter(op => op.status === "Applied")
    const pipelineInProcess = opportunities.filter(op => op.status === "OA" || op.status === "Interview" || op.status === "HR")
    const pipelineOffers = opportunities.filter(op => op.status === "Offer")

    const expiringSoon = opportunities.filter(op => {
      const msLeft = new Date(op.deadline).getTime() - now
      return msLeft > 0 && msLeft < 2 * 24 * 60 * 60 * 1000 && op.status === "Pending"
    })

    const newThisWeek = opportunities.filter(op => {
      const msSincePosted = now - new Date(op.postedDate).getTime()
      return msSincePosted < 7 * 24 * 60 * 60 * 1000
    })

    return {
      forYou: forYou.length,
      pipelineApplied: pipelineApplied.length,
      pipelineInProcess: pipelineInProcess.length,
      pipelineOffers: pipelineOffers.length,
      expiringSoon: expiringSoon.length,
      newThisWeek: newThisWeek.length
    }
  }, [opportunities, studentCgpa, studentBranch, studentBacklogs, now])

  // Count Tab Items
  const tabCounts = useMemo(() => {
    const all = opportunities.length
    const pending = opportunities.filter(op => new Date(op.deadline).getTime() > now && op.status === "Pending").length
    const inProcess = opportunities.filter(op => op.status === "OA" || op.status === "Interview" || op.status === "HR").length
    const applied = opportunities.filter(op => op.status === "Applied").length
    const offers = opportunities.filter(op => op.status === "Offer").length
    const missed = opportunities.filter(op => op.status === "Missed" || (new Date(op.deadline).getTime() <= now && op.status === "Pending")).length
    const rejected = opportunities.filter(op => op.status === "Rejected").length
    const ignored = opportunities.filter(op => op.status === "Ignored").length

    return { all, pending, inProcess, applied, offers, missed, rejected, ignored }
  }, [opportunities, now])

  if (authLoading || (user && hasAccess && dataLoading)) {
    return <PwaLoader />
  }

  if (!user) {
    return <LoginForm />
  }

  if (!hasAccess) {
    return (
      <div className="flex min-h-svh items-center justify-center bg-background p-6 md:p-10">
        <div className="w-full max-w-sm">
          <Card className="text-center">
            <CardHeader>
              <ShieldOff className="mx-auto size-10 text-muted-foreground/50" />
              <CardTitle className="font-heading text-xl">Access Denied</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Your account ({user.email}) is not authorized to access this dashboard. Contact your administrator.
              </p>
              <button
                onClick={() => signOut()}
                className="text-sm text-muted-foreground underline underline-offset-2 hover:text-foreground cursor-pointer"
              >
                Sign out
              </button>
            </CardContent>
          </Card>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center px-4">
        <Card className="w-full max-w-sm text-center">
          <CardHeader>
            <CardTitle className="font-heading text-destructive">Connection Error</CardTitle>
            <CardTitle className="text-sm text-muted-foreground font-normal">{error}</CardTitle>
          </CardHeader>
        </Card>
      </div>
    )
  }

  return (
    <TooltipProvider>
    <div className="mx-auto flex min-h-screen max-w-6xl flex-col px-4 pt-8 pb-2 md:px-8 md:pb-4 font-sans">
      <Toaster position="bottom-right" richColors />

      <DashboardHeader onViewChange={onViewChange} />

      {updateRegistration && (
        <div className="relative overflow-hidden rounded-2xl border border-black/[0.08] dark:border-white/[0.08] bg-white/75 dark:bg-zinc-900/75 p-4 mb-6 shadow-[0_8px_32px_0_rgba(0,0,0,0.06)] dark:shadow-[0_8px_32px_0_rgba(0,0,0,0.37)] backdrop-blur-md transition-all duration-300">
          <div className="relative flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 shrink-0">
                <RefreshCw className="size-4 animate-spin [animation-duration:12s]" />
              </div>
              <span className="text-xs text-muted-foreground font-medium">
                A new version of <span className="font-semibold text-foreground">placement.logs</span> is ready.
              </span>
            </div>
            
            <button
              onClick={() => {
                const waitingWorker = updateRegistration.waiting || updateRegistration.installing || updateRegistration.active
                waitingWorker?.postMessage({ type: "SKIP_WAITING" })
              }}
              className="w-full sm:w-auto px-4 py-2 bg-zinc-900 hover:bg-black dark:bg-white dark:hover:bg-zinc-100 text-white dark:text-zinc-900 rounded-xl font-medium text-xs shadow-sm transition-all active:scale-[0.97] cursor-pointer shrink-0 flex items-center justify-center gap-1.5 hover:scale-[1.01]"
            >
              Update Now
            </button>
          </div>
        </div>
      )}

      <PwaInstallBanner />

      <EnableNotificationsBanner />

      <div className="flex-1">
        <StatsOverview
        forYou={stats.forYou}
        pipelineApplied={stats.pipelineApplied}
        pipelineInProcess={stats.pipelineInProcess}
        pipelineOffers={stats.pipelineOffers}
        expiringSoon={stats.expiringSoon}
        newThisWeek={stats.newThisWeek}
      />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3 md:gap-8">

        <div className="hidden md:flex flex-col gap-6 md:col-span-1">
          <StudentProfile
            studentName={user?.displayName || user?.email || "Student"}
            studentCgpa={studentCgpa}
            studentBranch={studentBranch}
            studentBacklogs={studentBacklogs}
            onProfileSave={handleSaveProfile}
          />
        </div>

        <div className="flex flex-col gap-4 md:col-span-2 md:gap-6">
          <CompactProfileBar
            studentCgpa={studentCgpa}
            studentBranch={studentBranch}
            studentBacklogs={studentBacklogs}
            onProfileSave={handleSaveProfile}
          />

          <FiltersBar
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
            typeFilter={typeFilter}
            setTypeFilter={setTypeFilter}
            eligibilityFilter={eligibilityFilter}
            setEligibilityFilter={setEligibilityFilter}
            sortBy={sortBy}
            setSortBy={setSortBy}
            expandAll={expandAll}
            onToggleExpandAll={handleToggleExpandAll}
            showMobileFilters={showMobileFilters}
            setShowMobileFilters={setShowMobileFilters}
            isFilterActive={typeFilter !== "ALL" || eligibilityFilter || slotFilter.length > 0}
            slotFilter={slotFilter}
            setSlotFilter={setSlotFilter}
            availableSlots={availableSlots}
          />

          <TabNavigation
            activeTab={activeTab}
            setActiveTab={setActiveTab}
            tabCounts={tabCounts}
          />

          <div className="flex flex-col gap-3">
            {filteredAndSortedOpportunities.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border py-12 text-center">
                <Briefcase className="size-8 text-muted-foreground/50 mb-3" aria-hidden="true" />
                <p className="text-sm font-semibold text-foreground">No opportunities matching search filters</p>
                <p className="text-xs text-muted-foreground mt-1">Try resetting the status/eligibility criteria.</p>
              </div>
            ) : (
              filteredAndSortedOpportunities.map(op => (
                <OpportunityCard
                  key={op.id}
                  op={op}
                  studentCgpa={studentCgpa}
                  studentBranch={studentBranch}
                  studentBacklogs={studentBacklogs}
                  onStatusChange={handleStatusChange}
                  isExpanded={!!expandedIds[op.id]}
                  onToggleExpanded={() => handleToggleExpanded(op.id)}
                />
              ))
            )}
          </div>
        </div>

      </div>
      </div>

      <footer className="mt-auto border-t border-border/40 pt-2.5 pb-1 text-center sm:pt-4 sm:pb-2">
        <p className="font-mono text-[9px] text-muted-foreground sm:text-[10px] select-none">
          <DiaTextReveal text={`Created by Amit Krishna · v${import.meta.env.VITE_VERSION}`} repeat={false} />
        </p>
      </footer>
    </div>
    </TooltipProvider>
  )
}

const ADMIN_CHUNK_RETRY_KEY = "placement-admin-chunk-retry"
const AdminConsole = lazy(async () => {
  try {
    const component = await import("@/components/admin-console")
    sessionStorage.removeItem(ADMIN_CHUNK_RETRY_KEY)
    return component
  } catch (error) {
    if (!sessionStorage.getItem(ADMIN_CHUNK_RETRY_KEY)) {
      sessionStorage.setItem(ADMIN_CHUNK_RETRY_KEY, "1")
      const registration = await navigator.serviceWorker?.getRegistration()
      if (registration?.waiting) {
        await new Promise<void>((resolve) => {
          const finish = () => resolve()
          navigator.serviceWorker.addEventListener("controllerchange", finish, { once: true })
          window.setTimeout(finish, 1500)
          registration.waiting?.postMessage({ type: "SKIP_WAITING" })
        })
      }
      window.location.reload()
      return await new Promise<never>(() => {})
    }
    throw error
  }
})

const StatsPage = lazy(() => import("@/components/stats-page").then(m => ({ default: m.StatsPage })))

const viewFromPath = (): AppView => (/^\/stats\/?$/.test(window.location.pathname) ? "stats" : "dashboard")

export function App() {
  const { user, loading, hasAccess, isAdmin, signOut } = useAuth()
  const [activeView, setView] = useState<AppView>(viewFromPath)

  // Only /stats has its own URL; dashboard and admin both live at /
  const setActiveView = useCallback((view: AppView) => {
    const path = view === "stats" ? "/stats" : "/"
    if (window.location.pathname !== path) window.history.pushState(null, "", path)
    setView(view)
  }, [])

  useEffect(() => {
    const handlePopState = () => setView(viewFromPath())
    window.addEventListener("popstate", handlePopState)
    return () => window.removeEventListener("popstate", handlePopState)
  }, [])

  useEffect(() => {
    if (!isAdmin) setView(view => (view === "admin" ? "dashboard" : view))
  }, [isAdmin])

  if (loading) return <PwaLoader />
  if (!user) return <LoginForm />
  if (!hasAccess && !isAdmin) {
    return (
      <div className="flex min-h-svh items-center justify-center bg-background p-6">
        <div className="w-full max-w-sm text-center">
          <Card className="text-center">
            <CardHeader><ShieldOff className="mx-auto size-10 text-muted-foreground/50" /><CardTitle>Access Denied</CardTitle></CardHeader>
            <CardContent className="flex flex-col gap-4"><p className="text-sm text-muted-foreground">Your account is not authorized to access placement.logs.</p><button onClick={() => void signOut()} className="text-sm text-muted-foreground underline">Sign out</button></CardContent>
          </Card>
        </div>
      </div>
    )
  }

  if (activeView === "stats") {
    return <Suspense fallback={<PwaLoader />}><StatsPage onBack={() => setActiveView("dashboard")} /></Suspense>
  }

  if (isAdmin && !hasAccess) {
    return <Suspense fallback={<PwaLoader />}><AdminConsole hasStudentAccess={false} onViewChange={setActiveView} /></Suspense>
  }

  if (isAdmin && activeView === "admin") {
    return <Suspense fallback={<PwaLoader />}><AdminConsole hasStudentAccess={hasAccess} onViewChange={setActiveView} /></Suspense>
  }

  return <StudentDashboard onViewChange={setActiveView} />
}

export default App
