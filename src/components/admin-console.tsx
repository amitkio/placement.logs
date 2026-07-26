import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { httpsCallable } from "firebase/functions"
import { Activity, ArrowLeft, BellRing, Bot, CircleAlert, Database, MailCheck, RefreshCw, ShieldCheck, Sparkles, Users } from "lucide-react"
import { Toaster } from "sonner"
import { Badge } from "@/components/ui/badge"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Card, CardHeader } from "@/components/ui/card"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Input } from "@/components/ui/input"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { functions } from "@/lib/firebase"
import { useAuth } from "@/contexts/auth-context"
import { useAdminPlacements, type AdminPlacement, type PlacementEdits } from "@/hooks/use-admin-placements"
import { useApprovedUsers } from "@/hooks/use-approved-users"

type ActivityItem = { id: string; category: string; occurredAt: string; title: string; description: string; severity: "info" | "warning" | "error"; geminiResult?: Record<string, unknown>; detailsAvailable?: boolean }
type Overview = { siteMetrics: { placements: Record<string, number>; users: Record<string, number>; applications: Record<string, number>; reminders: Record<string, number>; ingestion: Record<string, number> }; activities: ActivityItem[]; activitySummary: Array<{ category: string; label: string; count: number }>; nextCursor?: string; generatedAt: string }

const numberFormat = new Intl.NumberFormat("en-IN")

export default function AdminConsole({ hasStudentAccess, onViewChange }: { hasStudentAccess: boolean; onViewChange: (view: "dashboard" | "admin") => void }) {
  const { user, signOut } = useAuth()
  const range = "all"
  const [category, setCategory] = useState<string | undefined>()
  const [overview, setOverview] = useState<Overview | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedActivity, setSelectedActivity] = useState<ActivityItem | null>(null)
  const requestVersion = useRef(0)
  const placementState = useAdminPlacements(user?.email)
  const approvedUserState = useApprovedUsers(true)

  const refresh = useCallback(async (cursor?: string) => {
    const version = ++requestVersion.current
    setLoading(true)
    try {
      const callable = httpsCallable<{ range: string; activityCategory?: string; cursor?: string }, Overview>(functions, "getAdminOverview")
      const result = await callable({ range, ...(cursor ? { cursor } : {}) })
      if (version !== requestVersion.current) return
      setOverview(current => cursor && current ? { ...result.data, activities: [...current.activities, ...result.data.activities] } : result.data)
      setError(null)
    } catch (err) {
      if (version !== requestVersion.current) return
      setError(err instanceof Error ? err.message : "Unable to load the administrator overview.")
    } finally { setLoading(false) }
  }, [range, category])

  useEffect(() => { void refresh() }, [refresh])
  useEffect(() => {
    if (document.visibilityState !== "visible") return
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") void refresh() }, 60_000)
    return () => window.clearInterval(timer)
  }, [refresh])

  return (
    <main className="mx-auto min-h-svh max-w-7xl px-4 py-5 md:px-8 md:py-8">
      <Toaster position="bottom-right" richColors />
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-border/60 pb-5">
        <div><div className="mb-2 flex items-center gap-2 font-mono text-[10px] font-medium tracking-[0.18em] text-muted-foreground uppercase"><ShieldCheck aria-hidden="true" /> Placement operations</div><h1 className="font-heading text-3xl font-semibold tracking-[-0.04em] text-balance">Admin console</h1><p className="mt-1 max-w-lg text-sm text-muted-foreground">A quiet control surface for the placement pipeline, access, and operational health.</p></div>
        <div className="flex items-center gap-2">
          {hasStudentAccess && <Button variant="outline" onClick={() => onViewChange("dashboard")}><ArrowLeft data-icon="inline-start" />Dashboard</Button>}
          <Button variant="outline" onClick={() => void refresh()} disabled={loading}><RefreshCw data-icon="inline-start" />Refresh</Button>
          <Button variant="ghost" onClick={() => void signOut()}>Sign out</Button>
        </div>
      </header>
      <Tabs defaultValue="overview">
        <TabsList variant="line" className="mb-8 w-full justify-start gap-5 border-b border-border/60"><TabsTrigger value="overview" className="px-0">Overview</TabsTrigger><TabsTrigger value="placements" className="px-0">Placements</TabsTrigger><TabsTrigger value="users" className="px-0">Approved users</TabsTrigger></TabsList>
        <TabsContent value="overview">
          <div className="mb-6"><p className="font-mono text-[10px] tracking-[0.16em] text-muted-foreground uppercase">Live view</p><h2 className="mt-1 font-heading text-xl font-medium tracking-tight">System pulse</h2></div>
          {loading && !overview ? <OverviewSkeleton /> : error ? <Empty className="border"><EmptyHeader><EmptyMedia variant="icon"><Activity /></EmptyMedia><EmptyTitle>Overview unavailable</EmptyTitle><EmptyDescription>{error}</EmptyDescription></EmptyHeader><Button onClick={() => void refresh()}>Try again</Button></Empty> : overview && <OverviewPanel overview={overview} category={category} onCategoryChange={setCategory} onSelect={setSelectedActivity} onLoadMore={() => overview.nextCursor && void refresh(overview.nextCursor)} loading={loading} />}
        </TabsContent>
        <TabsContent value="placements"><PlacementsPanel state={placementState} /></TabsContent>
        <TabsContent value="users"><ApprovedUsersPanel state={approvedUserState} /></TabsContent>
      </Tabs>
      <Sheet open={!!selectedActivity} onOpenChange={(open) => !open && setSelectedActivity(null)}><SheetContent className="w-full overflow-y-auto sm:max-w-xl"><SheetHeader><SheetTitle>{selectedActivity?.title}</SheetTitle><SheetDescription>{selectedActivity?.occurredAt && new Date(selectedActivity.occurredAt).toLocaleString()}</SheetDescription></SheetHeader><div className="flex flex-col gap-4 px-4 pb-6"><p>{selectedActivity?.description}</p>{selectedActivity?.detailsAvailable ? <GeminiDetails result={selectedActivity.geminiResult ?? {}} /> : <p className="text-sm text-muted-foreground">Parsed details were not retained for this event.</p>}</div></SheetContent></Sheet>
    </main>
  )
}

function OverviewPanel({ overview, category, onCategoryChange, onSelect, onLoadMore, loading }: { overview: Overview; category?: string; onCategoryChange: (category?: string) => void; onSelect: (activity: ActivityItem) => void; onLoadMore: () => void; loading: boolean }) {
  const loadMoreSentinel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const target = loadMoreSentinel.current
    if (!target || !overview.nextCursor || loading) return
    const observer = new IntersectionObserver(entries => { if (entries[0]?.isIntersecting) onLoadMore() }, { rootMargin: "320px" })
    observer.observe(target)
    return () => observer.disconnect()
  }, [overview.nextCursor, loading, onLoadMore])
  const metrics = [
    ["Active placements", overview.siteMetrics.placements.active], ["Archived placements", overview.siteMetrics.placements.archived], ["Approved users", overview.siteMetrics.users.approvedUsers], ["Applications", overview.siteMetrics.applications.total], ["Reminder dispatches", overview.siteMetrics.reminders.totalDispatches], ["Processed emails", overview.siteMetrics.ingestion.processed],
  ]
  const categoryLabel = (value: string) => value.replace(/_/g, " ").replace(/\b\w/g, letter => letter.toUpperCase())
  const visibleActivities = category ? overview.activities.filter(activity => activity.category === category) : overview.activities
  return <div className="flex flex-col gap-8">
    <div className="grid grid-cols-2 border-l border-t border-border/60 sm:grid-cols-3 lg:grid-cols-6">
      {metrics.map(([label, value], index) => <div key={String(label)} className="min-w-0 border-b border-r border-border/60 px-4 py-4 sm:px-5"><p className="flex items-center gap-2 font-mono text-[10px] tracking-[0.12em] text-muted-foreground uppercase"><span className={`size-1.5 shrink-0 rounded-full ${metricTone(index)}`} />{label}</p><p className="mt-2 font-mono text-3xl font-medium tracking-[-0.06em] tabular-nums">{numberFormat.format(Number(value ?? 0))}</p></div>)}
    </div>
    <section>
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3"><div><p className="font-mono text-[10px] tracking-[0.16em] text-muted-foreground uppercase">Event stream</p><h2 className="mt-1 flex items-center gap-2 font-heading text-xl font-medium tracking-tight"><Activity aria-hidden="true" />Operational activity</h2></div><div className="flex flex-wrap gap-1"><Button size="xs" variant={!category ? "secondary" : "ghost"} onClick={() => onCategoryChange(undefined)}>All</Button>{overview.activitySummary.filter(item => item.count > 0).map(item => <Button key={item.category} size="xs" variant={category === item.category ? "secondary" : "ghost"} onClick={() => onCategoryChange(item.category)}>{categoryLabel(item.label)} · {item.count}</Button>)}</div></div>
      <div className="border-y border-border/60">{visibleActivities.length === 0 ? <p className="py-10 text-center text-sm text-muted-foreground">No matching activity in this range.</p> : visibleActivities.map(activity => <ActivityRow key={activity.id} activity={activity} onSelect={onSelect} />)}{overview.nextCursor && <div ref={loadMoreSentinel} className="p-3 text-center text-xs text-muted-foreground">{loading ? "Loading more…" : "Scroll for more activity"}</div>}</div>
    </section>
  </div>
}

function ActivityRow({ activity, onSelect }: { activity: ActivityItem; onSelect: (activity: ActivityItem) => void }) {
  const presentation = activityPresentation(activity.category, activity.severity)
  const Icon = presentation.icon
  return <button onClick={() => onSelect(activity)} className="group flex w-full items-start gap-3 border-b border-border/60 px-1 py-4 text-left transition-colors last:border-0 hover:bg-muted/40 sm:px-3"><span className={`mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md ${presentation.iconTone}`}><Icon aria-hidden="true" /></span><span className="min-w-0 flex-1"><span className="mb-1 flex flex-wrap items-center gap-2"><span className="font-medium">{activity.title}</span><Badge variant="outline" className={`gap-1 border-0 bg-transparent px-0 font-normal capitalize ${presentation.labelTone}`}><span className="size-1.5 rounded-full bg-current" />{activity.category.replace(/_/g, " ")}</Badge></span><span className="block text-sm text-muted-foreground">{activity.description}</span></span><time className="shrink-0 pt-1 text-right font-mono text-[10px] text-muted-foreground">{new Date(activity.occurredAt).toLocaleString()}</time></button>
}

function activityPresentation(category: string, severity: ActivityItem["severity"]) {
  if (severity === "error") return { icon: CircleAlert, iconTone: "bg-destructive/10 text-destructive", labelTone: "text-destructive" }
  if (severity === "warning") return { icon: CircleAlert, iconTone: "bg-amber-500/10 text-amber-700 dark:text-amber-400", labelTone: "text-amber-700 dark:text-amber-400" }
  if (category === "placement_created") return { icon: Sparkles, iconTone: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400", labelTone: "text-emerald-700 dark:text-emerald-400" }
  if (category === "placement_updated") return { icon: Bot, iconTone: "bg-sky-500/10 text-sky-700 dark:text-sky-400", labelTone: "text-sky-700 dark:text-sky-400" }
  if (category === "reminder_dispatched") return { icon: BellRing, iconTone: "bg-violet-500/10 text-violet-700 dark:text-violet-400", labelTone: "text-violet-700 dark:text-violet-400" }
  return { icon: MailCheck, iconTone: "bg-muted text-muted-foreground", labelTone: "text-muted-foreground" }
}

function metricTone(index: number) {
  return ["bg-emerald-500", "bg-amber-500", "bg-sky-500", "bg-violet-500", "bg-pink-500", "bg-orange-500"][index] ?? "bg-muted-foreground"
}


function OverviewSkeleton() { return <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{Array.from({ length: 6 }, (_, index) => <Card key={index} size="sm"><CardHeader><Skeleton className="h-4 w-28" /><Skeleton className="h-8 w-16" /></CardHeader></Card>)}</div> }

function GeminiDetails({ result }: { result: Record<string, unknown> }) {
  const fields = ["is_opportunity", "is_update", "matched_placement_id", "company", "role", "type", "location", "slot", "cgpa", "branches", "backlogs", "deadline", "notes", "update_notes"]
  const label = (field: string) => field.replace(/_/g, " ").replace(/\b\w/g, letter => letter.toUpperCase())
  const format = (value: unknown) => value === null || value === undefined || value === "" || (Array.isArray(value) && value.length === 0) ? "Not provided" : typeof value === "boolean" ? (value ? "Yes" : "No") : Array.isArray(value) ? value.join(", ") : typeof value === "object" ? JSON.stringify(value) : String(value)
  return <><Badge variant="secondary">Validated Gemini result</Badge><dl className="grid gap-x-4 gap-y-3 sm:grid-cols-2">{fields.map(field => <div key={field} className="border-b pb-2"><dt className="text-xs font-medium text-muted-foreground">{label(field)}</dt><dd className="mt-1 break-words text-sm">{format(result[field])}</dd></div>)}</dl><details className="rounded-lg border p-3"><summary className="cursor-pointer text-sm font-medium">Structured JSON</summary><pre className="mt-3 overflow-x-auto text-xs leading-relaxed">{JSON.stringify(result, null, 2)}</pre></details></>
}

function PlacementActions({ placement, busy, onEdit, onArchive, onRestore }: { placement: AdminPlacement; busy: boolean; onEdit: (placement: AdminPlacement) => void; onArchive: (placement: AdminPlacement) => void; onRestore: (placement: AdminPlacement) => void }) {
  return <div className="flex items-center justify-end gap-2"><Button size="sm" variant="ghost" onClick={() => onEdit(placement)}>Edit</Button>{placement.status === "Archived" ? <Button size="sm" variant="outline" disabled={busy} onClick={() => onRestore(placement)}>Restore</Button> : <Button size="sm" variant="ghost" className="text-destructive hover:bg-destructive/10 hover:text-destructive" disabled={busy} onClick={() => onArchive(placement)}>Archive</Button>}</div>
}

function PlacementsPanel({ state }: { state: ReturnType<typeof useAdminPlacements> }) {
  const [search, setSearch] = useState("")
  const [editing, setEditing] = useState<AdminPlacement | null>(null)
  const [pendingArchive, setPendingArchive] = useState<AdminPlacement | null>(null)
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const placements = useMemo(() => state.placements.filter(item => `${item.company} ${item.role}`.toLowerCase().includes(search.toLowerCase())), [state.placements, search])
  async function archive(placement: AdminPlacement) { setBusy(true); try { await state.archive(placement); setActionError(null) } catch (err) { setActionError(err instanceof Error ? err.message : "Unable to archive this placement.") } finally { setBusy(false) } }
  async function restore(placement: AdminPlacement) { setBusy(true); try { await state.restore(placement); setActionError(null) } catch (err) { setActionError(err instanceof Error ? err.message : "Unable to restore this placement.") } finally { setBusy(false) } }
  const edit = (placement: AdminPlacement) => { setActionError(null); setEditing(placement) }
  return <div className="flex flex-col gap-5">
    <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border/60 pb-5">
      <div><p className="font-mono text-[10px] tracking-[0.16em] text-muted-foreground uppercase">Placement directory</p><h2 className="mt-1 font-heading text-xl font-medium">Placements <span className="font-mono text-sm font-normal text-muted-foreground">{numberFormat.format(placements.length)}</span></h2><p className="mt-1 text-sm text-muted-foreground">Update published details or archive duplicate records.</p></div>
      <Input name="placement-search" autoComplete="off" value={search} onChange={event => setSearch(event.target.value)} className="w-full sm:max-w-xs" placeholder="Search company or role…" aria-label="Search placements" />
    </div>
    {actionError && <p className="text-sm text-destructive">{actionError}</p>}{state.error ? <p className="text-sm text-destructive">{state.error}</p> : state.loading ? <OverviewSkeleton /> : placements.length === 0 ? <Empty className="border"><EmptyHeader><EmptyMedia variant="icon"><Database /></EmptyMedia><EmptyTitle>No placements found</EmptyTitle><EmptyDescription>Try a different search term.</EmptyDescription></EmptyHeader></Empty> : <><div className="divide-y divide-border/60 border-y border-border/60 md:hidden">{placements.map(placement => <article key={placement.id} className="px-1 py-4"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><h3 className="truncate font-medium">{placement.company}</h3><p className="mt-1 text-sm text-muted-foreground">{placement.role || "Role not specified"}</p></div><Badge className="shrink-0" variant={placement.status === "Archived" ? "secondary" : "outline"}>{placement.status}</Badge></div><dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-sm"><div><dt className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">Deadline</dt><dd className="mt-1 font-mono text-xs text-muted-foreground">{placement.deadline || "—"}</dd></div><div><dt className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">Location</dt><dd className="mt-1 truncate text-muted-foreground">{placement.location || "—"}</dd></div></dl><div className="mt-4 border-t border-border/60 pt-2"><PlacementActions placement={placement} busy={busy} onEdit={edit} onArchive={setPendingArchive} onRestore={item => void restore(item)} /></div></article>)}</div><div className="hidden overflow-x-auto border-y border-border/60 md:block"><Table><TableHeader><TableRow><TableHead>Placement</TableHead><TableHead>Status</TableHead><TableHead>Deadline</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader><TableBody>{placements.map(placement => <TableRow key={placement.id}><TableCell><div className="font-medium">{placement.company}</div><div className="mt-0.5 text-sm text-muted-foreground">{placement.role}{placement.location ? ` · ${placement.location}` : ""}</div></TableCell><TableCell><Badge variant={placement.status === "Archived" ? "secondary" : "outline"}>{placement.status}</Badge></TableCell><TableCell className="font-mono text-xs text-muted-foreground">{placement.deadline || "—"}</TableCell><TableCell><PlacementActions placement={placement} busy={busy} onEdit={edit} onArchive={setPendingArchive} onRestore={item => void restore(item)} /></TableCell></TableRow>)}</TableBody></Table></div></>}
    <PlacementEditor placement={editing} onClose={() => setEditing(null)} onSave={async (placement, edits) => { setBusy(true); try { await state.save(placement, edits); setActionError(null); setEditing(null) } catch (err) { setActionError(err instanceof Error ? err.message : "Unable to save placement changes.") } finally { setBusy(false) } }} busy={busy} />
    <AlertDialog open={!!pendingArchive} onOpenChange={open => !open && setPendingArchive(null)}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Archive this placement?</AlertDialogTitle><AlertDialogDescription>{pendingArchive?.company} — {pendingArchive?.role} will disappear from student views. Existing reminder tasks will skip it; restoring a future placement does not recreate reminders.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction variant="destructive" disabled={busy} onClick={() => { if (pendingArchive) { void archive(pendingArchive); setPendingArchive(null) } }}>Archive placement</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </div>
}

function PlacementEditor({ placement, onClose, onSave, busy }: { placement: AdminPlacement | null; onClose: () => void; onSave: (placement: AdminPlacement, edits: PlacementEdits) => Promise<void>; busy: boolean }) {
  const [form, setForm] = useState<PlacementEdits | null>(null)
  useEffect(() => { if (placement) setForm({ company: placement.company, role: placement.role, type: placement.type, stipend: placement.stipend, ctc: placement.ctc, ppo_ctc: placement.ppo_ctc, location: placement.location, slot: placement.slot, notes: placement.notes, form_urls: placement.form_urls, eligibility: placement.eligibility }) }, [placement])
  if (!placement || !form) return null
  const change = (field: "company" | "role" | "location" | "slot" | "notes", value: string) => setForm(current => current ? { ...current, [field]: value } : current)
  const changeEligibility = (field: "cgpa" | "backlogs" | "branches", value: string) => setForm(current => { if (!current) return current; const eligibility = field === "branches" ? { ...current.eligibility, branches: value.split(",").map(item => item.trim().toUpperCase()).filter(Boolean) } : { ...current.eligibility, [field]: Number(value) || 0 }; return { ...current, eligibility } })
  const changeCompensation = (field: "stipend" | "ctc" | "ppo_ctc", property: "min" | "max" | "interval", value: string) => setForm(current => { if (!current) return current; const existing = current[field] ?? { min: 0, max: 0, interval: field === "stipend" ? "monthly" : "yearly" }; return { ...current, [field]: { ...existing, [property]: property === "interval" ? value as "monthly" | "yearly" : Number(value) || 0 } } })
  const changeUrls = (value: string) => setForm(current => current ? { ...current, form_urls: value.split("\n").map(line => line.trim()).filter(Boolean).map(line => { const [label, ...url] = line.split("|"); return { label: url.length ? label.trim() : line, url: (url.length ? url.join("|") : line).trim() } }).filter(item => /^https?:\/\//i.test(item.url)) } : current)
  const compensationField = (label: string, field: "stipend" | "ctc" | "ppo_ctc") => <Field><FieldLabel>{label}</FieldLabel><div className="grid grid-cols-3 gap-2"><Input type="number" min="0" value={form[field]?.min ?? ""} onChange={event => changeCompensation(field, "min", event.target.value)} placeholder="Min INR" /><Input type="number" min="0" value={form[field]?.max ?? ""} onChange={event => changeCompensation(field, "max", event.target.value)} placeholder="Max INR" /><Select value={form[field]?.interval ?? (field === "stipend" ? "monthly" : "yearly")} onValueChange={value => { if (value) changeCompensation(field, "interval", value) }}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectGroup><SelectItem value="monthly">Monthly</SelectItem><SelectItem value="yearly">Yearly</SelectItem></SelectGroup></SelectContent></Select></div></Field>
  return <Sheet open={!!placement} onOpenChange={open => !open && onClose()}><SheetContent className="w-full overflow-y-auto sm:max-w-xl"><SheetHeader><SheetTitle>Edit placement</SheetTitle><SheetDescription>Deadline, source thread, timestamps, and processing updates are read-only.</SheetDescription></SheetHeader><form className="px-4 pb-6" onSubmit={event => { event.preventDefault(); void onSave(placement, form) }}><FieldGroup><Field><FieldLabel htmlFor="company">Company</FieldLabel><Input id="company" value={form.company} onChange={event => change("company", event.target.value)} required /></Field><Field><FieldLabel htmlFor="role">Role</FieldLabel><Input id="role" value={form.role} onChange={event => change("role", event.target.value)} required /></Field><Field><FieldLabel>Type</FieldLabel><Select value={form.type} onValueChange={value => { if (value) setForm(current => current ? { ...current, type: value as AdminPlacement["type"] } : current) }}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectGroup><SelectItem value="FTE">Full-time</SelectItem><SelectItem value="Internship">Internship</SelectItem></SelectGroup></SelectContent></Select></Field><div className="grid gap-4 sm:grid-cols-2"><Field><FieldLabel htmlFor="location">Location</FieldLabel><Input id="location" value={form.location} onChange={event => change("location", event.target.value)} /></Field><Field><FieldLabel htmlFor="slot">Slot</FieldLabel><Input id="slot" value={form.slot} onChange={event => change("slot", event.target.value)} /></Field></div>{compensationField("Stipend", "stipend")}{compensationField("CTC", "ctc")}{compensationField("PPO CTC", "ppo_ctc")}<div className="grid gap-4 sm:grid-cols-3"><Field><FieldLabel htmlFor="cgpa">Minimum CGPA</FieldLabel><Input id="cgpa" type="number" min="0" step="0.01" value={form.eligibility.cgpa} onChange={event => changeEligibility("cgpa", event.target.value)} /></Field><Field><FieldLabel htmlFor="backlogs">Backlogs</FieldLabel><Input id="backlogs" type="number" min="0" step="1" value={form.eligibility.backlogs} onChange={event => changeEligibility("backlogs", event.target.value)} /></Field><Field><FieldLabel htmlFor="branches">Eligible branches</FieldLabel><Input id="branches" value={form.eligibility.branches.join(", ")} onChange={event => changeEligibility("branches", event.target.value)} placeholder="CSE, ECE" /></Field></div><Field><FieldLabel htmlFor="urls">Application links</FieldLabel><Textarea id="urls" value={form.form_urls.map(item => `${item.label} | ${item.url}`).join("\n")} onChange={event => changeUrls(event.target.value)} placeholder="Apply | https://example.com/apply" /></Field><Field><FieldLabel htmlFor="notes">Notes</FieldLabel><Textarea id="notes" value={form.notes} onChange={event => change("notes", event.target.value)} /></Field><div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" disabled={busy}>Save changes</Button></div></FieldGroup></form></SheetContent></Sheet>
}

function ApprovedUsersPanel({ state }: { state: ReturnType<typeof useApprovedUsers> }) {
  const [email, setEmail] = useState(""); const [search, setSearch] = useState(""); const [error, setError] = useState<string | null>(null); const [busy, setBusy] = useState(false); const [pendingRevoke, setPendingRevoke] = useState<string | null>(null)
  async function approve(event: React.FormEvent) { event.preventDefault(); setBusy(true); try { await state.approve(email); setEmail(""); setError(null) } catch (err) { setError(err instanceof Error ? err.message : "Unable to approve this email.") } finally { setBusy(false) } }
  const visibleEmails = state.emails.filter(item => item.includes(search.trim().toLowerCase()))
  async function revoke() { if (!pendingRevoke) return; setBusy(true); try { await state.revoke(pendingRevoke); setPendingRevoke(null) } catch (err) { setError(err instanceof Error ? err.message : "Unable to revoke this email.") } finally { setBusy(false) } }
  return <div className="flex w-full flex-col gap-6">
    <div className="border-b border-border/60 pb-5"><p className="font-mono text-[10px] tracking-[0.16em] text-muted-foreground uppercase">Access directory</p><h2 className="mt-1 font-heading text-xl font-medium">Approved users <span className="font-mono text-sm font-normal text-muted-foreground">{numberFormat.format(state.emails.length)}</span></h2><p className="mt-1 text-sm text-muted-foreground">Grant or remove student access without touching their data.</p></div>
    <form className="border-y border-border/60 py-4" onSubmit={approve}><FieldGroup><Field><FieldLabel htmlFor="approved-email">Add an email address</FieldLabel><div className="flex flex-col gap-2 sm:flex-row"><Input id="approved-email" type="email" value={email} onChange={event => setEmail(event.target.value)} placeholder="student@example.edu" required /><Button type="submit" disabled={busy}>Approve user</Button></div></Field>{error && <p className="text-sm text-destructive">{error}</p>}</FieldGroup></form>
    {state.error ? <p className="text-sm text-destructive">{state.error}</p> : <section><div className="mb-3 flex flex-wrap items-end justify-between gap-3"><div><p className="font-mono text-[10px] tracking-[0.16em] text-muted-foreground uppercase">Current allowlist</p><p className="mt-1 text-sm text-muted-foreground">{numberFormat.format(visibleEmails.length)} shown of {numberFormat.format(state.emails.length)} approved.</p></div><Input value={search} onChange={event => setSearch(event.target.value)} placeholder="Filter emails" className="max-w-xs" aria-label="Filter approved users" /></div>{state.loading ? <Skeleton className="h-10 w-full" /> : visibleEmails.length === 0 ? <Empty className="border"><EmptyHeader><EmptyMedia variant="icon"><Users /></EmptyMedia><EmptyTitle>No approved emails found</EmptyTitle><EmptyDescription>Try another address or approve a new student.</EmptyDescription></EmptyHeader></Empty> : <div className="overflow-x-auto border-y border-border/60"><Table><TableHeader><TableRow><TableHead>Email address</TableHead><TableHead className="text-right">Access</TableHead></TableRow></TableHeader><TableBody>{visibleEmails.map(item => <TableRow key={item}><TableCell className="font-mono text-sm">{item}</TableCell><TableCell className="text-right"><Button size="sm" variant="ghost" className="text-destructive hover:bg-destructive/10 hover:text-destructive" disabled={busy} onClick={() => setPendingRevoke(item)}>Revoke</Button></TableCell></TableRow>)}</TableBody></Table></div>}</section>}
    <AlertDialog open={!!pendingRevoke} onOpenChange={open => !open && setPendingRevoke(null)}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Revoke access?</AlertDialogTitle><AlertDialogDescription>{pendingRevoke} will no longer be able to use the student dashboard. Their profile, applications, and notification records will remain intact.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction variant="destructive" onClick={() => void revoke()} disabled={busy}>Revoke access</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </div>
}
