import { useState, useEffect, useMemo } from "react"
import { Check, X, Clock, Calendar, ExternalLink, ChevronDown, ChevronUp, MapPin, Tag } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button, buttonVariants } from "@/components/ui/button"
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select"
import { Tooltip, TooltipTrigger, TooltipContent } from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"
import type { Opportunity, Compensation } from "@/types/opportunity"

function formatINR(n: number): string {
  if (n >= 1e7) return `${(n / 1e7).toFixed(1)}Cr`
  if (n >= 1e5) return `${(n / 1e5).toFixed(1)}L`
  if (n >= 1e3) return `${(n / 1e3).toFixed(0)}K`
  return String(n)
}

function formatComp(comp: Compensation | null): string {
  if (!comp) return ""
  const range = comp.min === comp.max
    ? `₹${formatINR(comp.max)}`
    : `₹${formatINR(comp.min)} - ₹${formatINR(comp.max)}`
  const suffix = comp.interval === "monthly" ? "/mo" : "/yr"
  return range + suffix
}

function formatCompDetailed(comp: Compensation | null, label: string): string {
  if (!comp) return ""
  const range = comp.min === comp.max
    ? `₹${formatINR(comp.max)}`
    : `₹${formatINR(comp.min)} - ₹${formatINR(comp.max)}`
  const suffix = comp.interval === "monthly" ? "/mo" : "/yr"
  return `${label}: ${range}${suffix}`
}

interface OpportunityCardProps {
  op: Opportunity
  studentCgpa: number
  studentBranch: string
  studentBacklogs: number
  onStatusChange: (id: string, status: Opportunity["status"]) => void
  isCompact?: boolean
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

  const maxWindow = 10 * 24 * 60 * 60 * 1000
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
  isCompact = false
}: OpportunityCardProps) {
  const [isLocalExpanded, setIsLocalExpanded] = useState(false)
  const [prevCompact, setPrevCompact] = useState(isCompact)

  // Reset expanded state when compact mode changes (without useEffect)
  if (isCompact !== prevCompact) {
    setPrevCompact(isCompact)
    setIsLocalExpanded(false)
  }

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
  const showDetailed = !isCompact || isLocalExpanded
  const isOpportunityActive = op.status === "Pending" && !dlInfo.isExpired

  return (
    <div
      onClick={() => {
        if (isCompact) {
          setIsLocalExpanded(prev => !prev)
        }
      }}
      className={cn(
        "relative overflow-hidden rounded-xl border bg-card transition-all duration-300 select-none",
        elInfo.eligible
          ? "border-border hover:border-foreground/30"
          : "border-destructive/20 opacity-95 hover:opacity-100",
        isCompact ? "cursor-pointer hover:bg-muted/5" : ""
      )}
    >
      {isOpportunityActive && dlInfo.progress > 0 ? (
        <div
          className={cn(
            "absolute top-0 left-0 h-[2px] transition-all duration-300",
            dlInfo.isUrgent ? "bg-amber-500" : "bg-primary"
          )}
          style={{ width: `${dlInfo.progress}%` }}
        />
      ) : null}

      <div className="p-3">
        <div className="flex flex-row items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <div className="shrink-0">
              {elInfo.eligible ? (
                <Check className="size-3.5 text-emerald-500" aria-hidden="true" />
              ) : (
                <X className="size-3.5 text-destructive" aria-hidden="true" />
              )}
            </div>
            
            <div className="flex items-center gap-1.5 min-w-0">
              <span className={cn("font-heading font-semibold text-xs text-foreground truncate shrink-0 sm:max-w-none sm:text-sm", showDetailed ? "max-w-none" : "max-w-[55%]")}>{op.company}</span>
              <span className={cn("font-mono text-[9px] text-muted-foreground min-w-0 flex-1 truncate sm:text-[10px]", showDetailed && "hidden sm:inline-flex")}>{op.role}</span>
              <Badge 
                variant={op.type === "FTE" ? "default" : "outline"} 
                className={cn(
                  "font-mono text-[8px] font-bold px-1 h-3.5 leading-none shrink-0",
                  op.type === "Internship" ? "border-indigo-500/30 bg-indigo-500/5 text-indigo-500 dark:text-indigo-400" : "",
                  showDetailed && "hidden sm:inline"
                )}
              >
                {op.type}
              </Badge>
            </div>

            <span className={cn(
                "font-mono text-xs font-bold text-foreground shrink-0 ml-1 sm:text-sm",
                isCompact ? "hidden" : "inline"
              )}>
              {op.type === "Internship" && op.stipend
                ? formatComp(op.stipend)
                : op.ctc || op.ppo_ctc
                  ? [formatComp(op.ctc), op.ppo_ctc && JSON.stringify(op.ppo_ctc) !== JSON.stringify(op.ctc) ? formatComp(op.ppo_ctc) : ""].filter(Boolean).join(" · ")
                  : formatComp(op.stipend) || "—"}
            </span>
          </div>

          <div 
            className="hidden sm:flex items-center gap-3 shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            {isOpportunityActive ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="flex items-center gap-1 font-mono text-[10px] text-muted-foreground cursor-default">
                    <Clock className={cn("size-3", dlInfo.isUrgent ? "text-amber-500 animate-pulse" : "text-muted-foreground")} aria-hidden="true" />
                    <span className={dlInfo.isUrgent ? "text-amber-500 font-bold" : ""}>{dlInfo.text}</span>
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

            {isCompact ? (
              <ChevronDown 
                className={cn(
                  "size-3.5 text-muted-foreground/60 shrink-0 transition-transform duration-300",
                  isLocalExpanded ? "rotate-180" : "rotate-0"
                )} 
                aria-hidden="true" 
              />
            ) : null}
          </div>

          <div 
            className={cn(
              "flex sm:hidden items-center gap-2 shrink-0 transition-all duration-300",
              showDetailed ? "opacity-0 pointer-events-none scale-95" : "opacity-100 scale-100"
            )}
          >
            {isOpportunityActive ? (
              <span className={cn(
                "font-mono text-[9px] font-medium shrink-0",
                dlInfo.isUrgent ? "text-amber-500 font-bold animate-pulse" : "text-muted-foreground"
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

          {showDetailed && (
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
            showDetailed 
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

          {(op.stipend || op.ctc || op.ppo_ctc) && (
            <div className="rounded-lg bg-muted/20 border border-border/30 p-2.5 font-mono">
              <span className="text-[9px] text-muted-foreground uppercase tracking-wider">Compensation</span>
              <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-foreground text-[10px]">
                {op.stipend && (
                  <span>{formatCompDetailed(op.stipend, op.type === "Internship" ? "Stipend" : "Stipend")}</span>
                )}
                {op.ctc && (
                  <span>{formatCompDetailed(op.ctc, "FTE CTC")}</span>
                )}
                {op.ppo_ctc && (
                  <span>{formatCompDetailed(op.ppo_ctc, "PPO CTC")}</span>
                )}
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
              <span className="text-[9px] text-muted-foreground uppercase tracking-wider">Updates</span>
              <div className="mt-1.5 flex flex-col gap-1.5">
                {op.updates.map((update, i) => (
                  <div key={i} className="text-[10px] text-foreground leading-relaxed">
                    <span className="text-muted-foreground">
                      {new Date(update.timestamp).toLocaleDateString(undefined, { month: "short", day: "numeric" })}:
                    </span>{" "}
                    {update.note}
                  </div>
                ))}
              </div>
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

              {isCompact ? (
                <Button
                  variant="ghost"
                  size="icon-xs"
                  className="size-7 text-muted-foreground/60 hover:text-foreground shrink-0"
                  onClick={() => setIsLocalExpanded(false)}
                  aria-label="Collapse card"
                >
                  <ChevronUp className="size-3.5" aria-hidden="true" />
                </Button>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
export default OpportunityCard
