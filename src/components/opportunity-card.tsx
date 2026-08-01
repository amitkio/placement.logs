import { useState, useEffect, useMemo } from "react"
import { Check, X, Clock, Calendar, ExternalLink, ChevronDown, ChevronUp, MapPin, Tag } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button, buttonVariants } from "@/components/ui/button"
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select"
import { Tooltip, TooltipTrigger, TooltipContent } from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"
import type { Opportunity, Compensation } from "@/types/opportunity"

function formatINR(n: number | null | undefined): string {
  if (typeof n !== "number" || !isFinite(n) || isNaN(n) || n <= 0) return ""
  if (n >= 1e7) return `${(n / 1e7).toFixed(1)}Cr`
  if (n >= 1e5) return `${(n / 1e5).toFixed(1)}L`
  if (n >= 1e3) return `${(n / 1e3).toFixed(0)}K`
  return String(n)
}

function formatComp(comp: Compensation | null): string {
  if (!comp) return ""
  const minVal = typeof comp.min === "number" && isFinite(comp.min) && comp.min > 0 ? comp.min : null
  const maxVal = typeof comp.max === "number" && isFinite(comp.max) && comp.max > 0 ? comp.max : null

  if (!minVal && !maxVal) return ""

  const minStr = minVal ? `₹${formatINR(minVal)}` : ""
  const maxStr = maxVal ? `₹${formatINR(maxVal)}` : ""

  let range = ""
  if (minVal && maxVal) {
    range = minVal === maxVal ? minStr : `${minStr} - ${maxStr}`
  } else {
    range = minStr || maxStr
  }

  const suffix = comp.interval === "monthly" ? "/mo" : "/yr"
  return range ? range + suffix : ""
}

function formatCompDetailed(comp: Compensation | null, label: string): string {
  const formatted = formatComp(comp)
  if (!formatted) return ""
  return `${label}: ${formatted}`
}

const RECENT_UPDATES_LIMIT = 5

interface OpportunityCardProps {
  op: Opportunity
  studentCgpa: number
  studentBranch: string
  studentBacklogs: number
  onStatusChange: (id: string, status: Opportunity["status"]) => void
  isExpanded: boolean
  onToggleExpanded: () => void
}

const getStatusColorClass = (status: Opportunity["status"]) => {
  switch (status) {
    case "Pending": return "bg-amber-500"
    case "Applied": return "bg-slate-400"
    case "OA": return "bg-cyan-500"
    case "Interview": return "bg-violet-500"
    case "HR": return "bg-pink-500"
    case "Offer": return "bg-emerald-500"
    case "Rejected": return "bg-rose-500"
    case "Missed": return "bg-neutral-500"
    case "Ignored": return "bg-orange-500"
  }
}

function computeDeadlineText(isoString: string, now: number) {
  const diff = new Date(isoString).getTime() - now
  if (diff < 0) return { text: "Expired", isUrgent: false, progress: 0, isExpired: true }

  const hours = Math.floor(diff / (1000 * 60 * 60))
  const days = Math.floor(hours / 24)

  const maxWindow = 3 * 24 * 60 * 60 * 1000
  const progress = Math.min(100, Math.max(0, (diff / maxWindow) * 100))

  if (days > 0) {
    return { text: `${days}d left`, isUrgent: days < 2, progress, isExpired: false }
  } else {
    return { text: `${hours}h left`, isUrgent: true, progress, isExpired: false }
  }
}

export function OpportunityCard({
  op,
  studentCgpa,
  studentBranch,
  studentBacklogs,
  onStatusChange,
  isExpanded,
  onToggleExpanded
}: OpportunityCardProps) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(id)
  }, [])

  const elInfo = useMemo(() => {
    const cgpaOk = studentCgpa >= op.eligibility.cgpa
    const backlogOk = studentBacklogs <= op.eligibility.backlogs

    const branchUpper = studentBranch.trim().toUpperCase()
    const cleanBranches = op.eligibility.branches.map((b) => b.trim().toUpperCase())
    const branchOk =
      cleanBranches.includes("ALL") ||
      cleanBranches.includes("ALL BRANCHES") ||
      cleanBranches.some((b) => b.includes("ALL")) ||
      cleanBranches.includes(branchUpper)

    return {
      eligible: cgpaOk && backlogOk && branchOk,
      cgpaOk,
      backlogOk,
      branchOk
    }
  }, [op.eligibility, studentCgpa, studentBranch, studentBacklogs])
  const dlInfo = useMemo(() => computeDeadlineText(op.deadline, now), [op.deadline, now])
  const isOpportunityActive = op.status === "Pending" && !dlInfo.isExpired
  const slotLabel = op.slot?.trim().toUpperCase() || "—"
  const hasSlot = slotLabel !== "—"

  const [showAllUpdates, setShowAllUpdates] = useState(false)

  const visibleUpdates = useMemo(() => {
    if (showAllUpdates || op.updates.length <= RECENT_UPDATES_LIMIT) {
      return op.updates
    }
    return op.updates.slice(-RECENT_UPDATES_LIMIT)
  }, [op.updates, showAllUpdates])

  const ineligibilityReason = useMemo(() => {
    if (elInfo.eligible) return ""
    const reasons: string[] = []
    if (!elInfo.cgpaOk) reasons.push(`CGPA ${studentCgpa} < ${op.eligibility.cgpa}`)
    if (!elInfo.branchOk) reasons.push(`Branch (${studentBranch}) not in ${op.eligibility.branches.join(", ")}`)
    if (!elInfo.backlogOk) reasons.push(`Backlogs ${studentBacklogs} > ${op.eligibility.backlogs}`)
    return reasons.join(" · ")
  }, [elInfo.eligible, elInfo.cgpaOk, elInfo.branchOk, elInfo.backlogOk, studentCgpa, studentBranch, studentBacklogs, op.eligibility])

  return (
    <div
      onClick={onToggleExpanded}
      className={cn(
        "relative overflow-hidden rounded-xl border bg-card transition-all duration-300 select-none cursor-pointer hover:bg-muted/5",
        elInfo.eligible
          ? "border-border hover:border-foreground/30"
          : "border-dashed border-destructive/40 opacity-95 hover:opacity-100"
      )}
    >
      {isOpportunityActive && dlInfo.progress > 0 && dlInfo.progress < 100 ? (
        <div
          className={cn(
            "absolute top-0 left-0 h-[2px] transition-all duration-300",
            dlInfo.isUrgent ? "bg-red-500" : "bg-primary"
          )}
          style={{ width: `${dlInfo.progress}%` }}
        />
      ) : null}

      <div className="p-3">
        <div className="flex flex-row items-center gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-1.5">
            <span
              aria-label={hasSlot ? `Slot ${slotLabel}` : "No assigned slot"}
              className={cn(
                "-ml-2 h-5 w-7 shrink-0 border-r border-border/60 font-mono text-[9px] font-bold leading-none tabular-nums",
                slotLabel.length === 1 ? "grid place-items-center" : "flex items-center justify-end pr-1",
                hasSlot
                  ? "text-foreground"
                  : "text-muted-foreground/50"
              )}
            >
              <span className={cn(slotLabel.length === 1 ? "translate-x-0" : "-translate-x-1", slotLabel === "C1" && "c1-gold")}>
                {slotLabel}
              </span>
            </span>
            <span className={cn("font-heading font-semibold text-xs text-foreground truncate shrink-0 sm:max-w-none sm:text-sm", isExpanded ? "max-w-none" : "max-w-[55%]")}>
              {elInfo.eligible ? (
                op.company
              ) : (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span className="cursor-default">{op.company}</span>
                  </TooltipTrigger>
                  <TooltipContent>
                    Ineligible · {ineligibilityReason}
                  </TooltipContent>
                </Tooltip>
              )}
            </span>
            <span className={cn("font-mono text-[9px] text-muted-foreground min-w-0 flex-1 truncate sm:text-[10px]", isExpanded && "hidden sm:inline-flex")}>{op.role}</span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <Badge
              variant={op.type === "FTE" ? "default" : "outline"}
              className={cn(
                "font-mono text-[8px] font-bold px-1 h-3.5 leading-none shrink-0",
                op.type === "Internship" ? "border-indigo-500/30 bg-indigo-500/5 text-indigo-500 dark:text-indigo-400" : "",
                isExpanded && "hidden sm:inline-flex"
              )}
            >
              {op.type}
            </Badge>
          </div>

          <span className="hidden font-mono text-xs font-bold text-foreground shrink-0 ml-1 sm:text-sm">
            {op.type === "Internship"
              ? [formatComp(op.stipend), formatComp(op.ppo_ctc)].filter(Boolean).join(" · ") || "—"
              : formatComp(op.ctc) || "—"}
          </span>

          <div
            className="hidden sm:flex items-center gap-3 shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            {isOpportunityActive ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="flex items-center gap-1 font-mono text-[10px] text-muted-foreground cursor-default">
                    <Clock className={cn("size-3", dlInfo.isUrgent ? "text-red-500 animate-pulse" : "text-muted-foreground")} aria-hidden="true" />
                    <span className={dlInfo.isUrgent ? "text-red-500 font-bold" : ""}>{dlInfo.text}</span>
                  </div>
                </TooltipTrigger>
                <TooltipContent>
                  {new Date(op.deadline).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                </TooltipContent>
              </Tooltip>
            ) : null}

            <Select
              value={op.status}
              onValueChange={(val) => {
                if (val) onStatusChange(op.id, val as Opportunity["status"])
              }}
            >
              <SelectTrigger size="sm" className="h-6 w-[88px] text-[10px] font-mono py-0">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Pending">Pending</SelectItem>
                <SelectItem value="Applied">Applied</SelectItem>
                <SelectItem value="OA">OA</SelectItem>
                <SelectItem value="Interview">Interview</SelectItem>
                <SelectItem value="HR">HR</SelectItem>
                <SelectItem value="Offer">Offer</SelectItem>
                <SelectItem value="Missed">Missed</SelectItem>
                <SelectItem value="Rejected">Rejected</SelectItem>
                <SelectItem value="Ignored">Ignored</SelectItem>
              </SelectContent>
            </Select>

            {op.form_urls.length > 0 ? (
              <a
                href={op.form_urls[0].url}
                target="_blank"
                rel="noopener noreferrer"
                className={cn(
                  buttonVariants({ variant: "ghost", size: "icon-xs" }),
                  "size-6 text-muted-foreground hover:text-foreground"
                )}
                aria-label={op.form_urls[0].label}
                title={op.form_urls[0].label}
              >
                <ExternalLink className="size-3" aria-hidden="true" />
              </a>
            ) : null}

            <ChevronDown
              className={cn(
                "size-3.5 text-muted-foreground/60 shrink-0 transition-transform duration-300",
                isExpanded ? "rotate-180" : "rotate-0"
              )}
              aria-hidden="true"
            />

          </div>

          <div
            className={cn(
              "flex sm:hidden items-center gap-2 shrink-0 transition-all duration-300",
              isExpanded ? "opacity-0 pointer-events-none scale-95" : "opacity-100 scale-100"
            )}
          >
            {isOpportunityActive ? (
              <span className={cn(
                "font-mono text-[9px] font-medium shrink-0",
                dlInfo.isUrgent ? "text-red-500 font-bold animate-pulse" : "text-muted-foreground"
              )}>
                {dlInfo.text.replace(" left", "")}
              </span>
            ) : null}

            <span className="sr-only">Status: {op.status}</span>
            <div
              className={cn("size-2 rounded-full shrink-0", getStatusColorClass(op.status))}
              aria-hidden="true"
            />

            <ChevronDown className="size-3 text-muted-foreground/60 shrink-0" aria-hidden="true" />
          </div>

          {isExpanded && (
            <div
              className="flex sm:hidden items-center gap-3 shrink-0"
              onClick={(e) => e.stopPropagation()}
            >
              <Select
                value={op.status}
                onValueChange={(val) => {
                  if (val) onStatusChange(op.id, val as Opportunity["status"])
                }}
              >
                <SelectTrigger size="sm" className="h-6 text-[10px] font-mono py-0">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Pending">Pending</SelectItem>
                  <SelectItem value="Applied">Applied</SelectItem>
                  <SelectItem value="OA">OA</SelectItem>
                  <SelectItem value="Interview">Interview</SelectItem>
                  <SelectItem value="HR">HR</SelectItem>
                  <SelectItem value="Offer">Offer</SelectItem>
                  <SelectItem value="Missed">Missed</SelectItem>
                  <SelectItem value="Rejected">Rejected</SelectItem>
                  <SelectItem value="Ignored">Ignored</SelectItem>
                </SelectContent>
              </Select>

            {op.form_urls.length > 0 && (
                <a
                  href={op.form_urls[0].url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-6 w-6 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground transition-colors"
                  aria-label={op.form_urls[0].label}
                  title={op.form_urls[0].label}
                >
                  <ExternalLink className="size-3" aria-hidden="true" />
                </a>
              )}
            </div>
          )}
        </div>

        <div
          className={cn(
            "transition-all duration-300 ease-in-out overflow-hidden flex flex-col gap-3 text-xs leading-normal",
            isExpanded 
              ? "max-h-[800px] opacity-100 mt-3 pt-3 border-t border-border/30" 
              : "max-h-0 opacity-0 mt-0 pt-0 border-t-0 pointer-events-none"
          )}
        >
          <div className="flex items-center gap-2 font-mono">
            <span className="text-[10px] text-muted-foreground">Role:</span>
            <span className="text-xs text-foreground font-semibold">{op.role}</span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] text-muted-foreground">
            <span className="flex items-center gap-1">
              <Calendar className="size-3" aria-hidden="true" />
              Posted {new Date(op.postedDate).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
            </span>
            <div className="flex items-center gap-3">
              {op.location && (
                <span className="flex items-center gap-1">
                  <MapPin className="size-3" aria-hidden="true" />
                  {op.location}
                </span>
              )}
              {op.slot && (
                <span className="flex items-center gap-1">
                  <Tag className="size-3" aria-hidden="true" />
                  {op.slot}
                </span>
              )}
            </div>
            {isOpportunityActive ? (
              <span className="flex items-center gap-1.5">
                <Clock className="size-3" aria-hidden="true" />
                Deadline: {new Date(op.deadline).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
              </span>
            ) : null}
          </div>

          <div className="rounded-lg bg-muted/20 border border-border/30 p-2.5 flex items-start justify-between gap-4 font-mono">
            <div className="flex flex-col gap-1">
              <span className="text-[9px] text-muted-foreground uppercase tracking-wider">Criteria</span>
              <span className="text-foreground">
                CGPA &ge; {op.eligibility.cgpa} | Branches: {op.eligibility.branches.join(", ")}
              </span>
            </div>

            <div className="flex items-center gap-1.5 self-center">
              {elInfo.eligible ? (
                <Badge variant="outline" className="border-emerald-500/30 bg-emerald-500/5 text-emerald-600 px-1.5 py-0">
                  <Check className="size-2.5 mr-0.5 text-emerald-500" aria-hidden="true" />
                  <span>Eligible</span>
                </Badge>
              ) : (
                <Badge variant="outline" className="border-destructive/30 bg-destructive/5 text-destructive px-1.5 py-0">
                  <X className="size-2.5 mr-0.5 text-destructive" aria-hidden="true" />
                  <span>
                    {!elInfo.cgpaOk ? "CGPA low" : !elInfo.branchOk ? "Branch mismatch" : "Ineligible"}
                  </span>
                </Badge>
              )}
            </div>
          </div>

          {((op.type === "Internship" && (op.stipend || op.ppo_ctc)) || (op.type === "FTE" && op.ctc)) && (
            <div className="rounded-lg bg-muted/20 border border-border/30 p-2.5 font-mono">
              <span className="text-[9px] text-muted-foreground uppercase tracking-wider">Compensation</span>
              <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-foreground text-[10px]">
                {op.type === "Internship" && op.stipend && (
                  <span>{formatCompDetailed(op.stipend, "Stipend")}</span>
                )}
                {op.type === "FTE" && op.ctc && (
                  <span>{formatCompDetailed(op.ctc, "FTE CTC")}</span>
                )}
                {op.type === "Internship" && op.ppo_ctc && op.ppo_ctc.max > 0 ? (
                  <span>{formatCompDetailed(op.ppo_ctc, "PPO CTC")}</span>
                ) : op.type === "Internship" ? (
                  <span className="text-muted-foreground/60">PPO not mentioned</span>
                ) : null}
              </div>
            </div>
          )}

          {op.notes && (
            <div className="rounded-lg bg-muted/20 border border-border/30 p-2.5 font-mono">
              <span className="text-[9px] text-muted-foreground uppercase tracking-wider">Notes</span>
              <div className="mt-1.5 text-[10px] text-foreground">{op.notes}</div>
            </div>
          )}

          {op.updates.length > 0 && (
            <div className="rounded-lg bg-muted/20 border border-border/30 p-2.5 font-mono">
              <span className="text-[9px] text-muted-foreground uppercase tracking-wider">
                Updates
                {op.updates.length > RECENT_UPDATES_LIMIT && !showAllUpdates && (
                  <span className="ml-1 normal-case text-muted-foreground/70">
                    (showing {RECENT_UPDATES_LIMIT} of {op.updates.length})
                  </span>
                )}
              </span>
              <div className="mt-1.5 flex flex-col gap-1.5">
                {visibleUpdates.map((update, i) => (
                  <div key={i} className="text-[10px] text-foreground leading-relaxed">
                    <span className="text-muted-foreground">
                      {new Date(update.timestamp).toLocaleDateString(undefined, { month: "short", day: "numeric" })}:
                    </span>{" "}
                    {update.note}
                  </div>
                ))}
              </div>
              {op.updates.length > RECENT_UPDATES_LIMIT && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowAllUpdates(v => !v)}
                  aria-expanded={showAllUpdates}
                  className="mt-1.5 h-6 px-1.5 font-mono text-[10px] text-muted-foreground hover:text-foreground"
                >
                  {showAllUpdates ? (
                    <>
                      <ChevronUp className="size-3" aria-hidden="true" />
                      <span>Show less</span>
                    </>
                  ) : (
                    <>
                      <ChevronDown className="size-3" aria-hidden="true" />
                      <span>Show all {op.updates.length} updates</span>
                    </>
                  )}
                </Button>
              )}
            </div>
          )}

          {op.form_urls.length > 1 && (
            <div className="flex flex-wrap gap-1.5">
              {op.form_urls.map((link, i) => (
                <a
                  key={i}
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cn(
                    buttonVariants({ variant: "outline", size: "sm" }),
                    "h-6 gap-1 px-2 font-mono text-[10px] text-muted-foreground hover:text-foreground"
                  )}
                >
                  <span>{link.label}</span>
                  <ExternalLink className="size-2.5" aria-hidden="true" />
                </a>
              ))}
            </div>
          )}

          <div 
            className="flex sm:hidden items-center justify-between border-t border-border/20 pt-2.5 mt-1"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2">
              <span className="font-mono text-[10px] text-muted-foreground">Status:</span>
              <Select
                value={op.status}
                onValueChange={(val) => {
                  if (val) onStatusChange(op.id, val as Opportunity["status"])
                }}
              >
                <SelectTrigger size="sm" className="h-7 text-xs font-mono">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Pending">Pending</SelectItem>
                  <SelectItem value="Applied">Applied</SelectItem>
                  <SelectItem value="OA">OA</SelectItem>
                  <SelectItem value="Interview">Interview</SelectItem>
                  <SelectItem value="HR">HR</SelectItem>
                  <SelectItem value="Offer">Offer</SelectItem>
                  <SelectItem value="Missed">Missed</SelectItem>
                  <SelectItem value="Rejected">Rejected</SelectItem>
                  <SelectItem value="Ignored">Ignored</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center gap-2">
              {op.form_urls.length > 0 && (
                <a
                  href={op.form_urls[0].url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cn(
                    buttonVariants({ variant: "ghost", size: "sm" }),
                    "h-7 gap-1 px-2 font-mono text-[10px] text-muted-foreground hover:text-foreground"
                  )}
                >
                  <span>{op.form_urls[0].label || "Apply"}</span>
                  <ExternalLink className="size-2.5" aria-hidden="true" />
                </a>
              )}

              <Button
                variant="ghost"
                size="icon-xs"
                className="size-7 text-muted-foreground/60 hover:text-foreground shrink-0"
                onClick={onToggleExpanded}
                aria-label="Collapse card"
              >
                <ChevronUp className="size-3.5" aria-hidden="true" />
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
export default OpportunityCard
