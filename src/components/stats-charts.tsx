import { useState, type ReactNode } from "react"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"
import type { CompanyStat, Headcount, PlacementStats } from "@/types/stats"

// The site's own accents: indigo is its highlight, amber its "pending" colour.
// Full-time is always indigo and internship always amber.
const FULL_TIME = "bg-indigo-500 dark:bg-indigo-400"
const INTERN = "bg-amber-500 dark:bg-amber-400"

// Same rule as the import script: a drive that mentions placement is one.
const driveKind = (c: CompanyStat) =>
  /placement/i.test(c.type) ? "placement" : "internship"

const percent = (part: number, whole: number) =>
  whole ? Math.round((part / whole) * 100) : 0
const lpa = (value: number | null) => (value == null ? "—" : `${value} LPA`)
const monthLabel = (month: string) =>
  new Date(`${month}-01T00:00:00`).toLocaleDateString("en-IN", {
    month: "short",
    year: "2-digit",
  })

function Hint({
  label,
  children,
}: {
  label: string
  children: React.ReactElement
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

function Legend({ items }: { items: Array<[string, string]> }) {
  return (
    <div className="flex flex-wrap gap-4 font-mono text-[10px] text-muted-foreground">
      {items.map(([label, color]) => (
        <span key={label} className="flex items-center gap-1.5">
          <span className={cn("size-2.5 rounded-sm", color)} />
          {label}
        </span>
      ))}
    </div>
  )
}

function Panel({
  title,
  description,
  children,
}: {
  title: string
  description?: string
  children: ReactNode
}) {
  return (
    <Card className="bg-muted/10 ring-border/60">
      <CardHeader>
        <CardTitle className="text-sm font-semibold">{title}</CardTitle>
        {description && (
          <CardDescription className="font-mono text-[10px] leading-relaxed">
            {description}
          </CardDescription>
        )}
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-4">
        {children}
      </CardContent>
    </Card>
  )
}

// Hairline-ruled heading, like the dashboard's tab bar.
function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4 md:gap-6">
      <h2 className="border-b border-border/40 pb-2 font-mono text-xs font-medium tracking-wider text-muted-foreground uppercase">
        {title}
      </h2>
      {children}
    </section>
  )
}

function Tile({
  label,
  value,
  detail,
  accent,
}: {
  label: string
  value: string | number
  detail: string
  accent?: boolean
}) {
  return (
    <Card className="bg-muted/10">
      <CardHeader className="pb-1">
        <CardDescription className="font-mono text-xs tracking-wider uppercase">
          {label}
        </CardDescription>
        <CardTitle
          className={cn("text-2xl font-semibold", accent && "text-indigo-500")}
        >
          {value}
        </CardTitle>
        <CardDescription className="mt-1 font-mono text-[10px]">
          {detail}
        </CardDescription>
      </CardHeader>
    </Card>
  )
}

type Group = Headcount & { name: string }

// Anyone with an offer of either kind, as a share of the group.
const offerShare = (g: Group) => (g.fullTime + g.internOnly) / g.total
const byOfferShare = (a: Group, b: Group) => offerShare(b) - offerShare(a)

function ShareBars({ groups }: { groups: Group[] }) {
  return (
    <>
      <Legend
        items={[
          ["Full-time", FULL_TIME],
          ["Internship only", INTERN],
          ["No offer in mails", "bg-muted"],
        ]}
      />
      <div className="flex flex-col gap-2">
        {[...groups].sort(byOfferShare).map((g) => (
          <div
            key={g.name}
            className="grid grid-cols-[5.5rem_1fr_6.5rem] items-center gap-2 text-xs"
          >
            <span className="truncate font-mono text-muted-foreground">
              {g.name}
            </span>
            <Hint
              label={`${g.name}: ${g.fullTime} full-time, ${g.internOnly} internship only, ${g.total} students`}
            >
              <div
                tabIndex={0}
                className="flex h-3 gap-0.5 overflow-hidden rounded-r-sm bg-muted"
              >
                <div
                  className={FULL_TIME}
                  style={{ width: `${(g.fullTime / g.total) * 100}%` }}
                />
                <div
                  className={INTERN}
                  style={{ width: `${(g.internOnly / g.total) * 100}%` }}
                />
              </div>
            </Hint>
            <span className="text-right font-mono whitespace-nowrap tabular-nums">
              {percent(g.fullTime + g.internOnly, g.total)}%
              <span className="ml-1 text-[10px] text-muted-foreground">
                ({percent(g.fullTime, g.total)}+{percent(g.internOnly, g.total)}
                )
              </span>
            </span>
          </div>
        ))}
      </div>
    </>
  )
}

// "CSE A", "CSE B" and "CSE C" are sections of one branch.
function branchTotals(classes: PlacementStats["classes"]): Group[] {
  const branches = new Map<string, Group>()
  for (const c of classes) {
    const name = c.name.replace(/ [A-Z]$/, "")
    const sum = branches.get(name) ?? {
      name,
      total: 0,
      fullTime: 0,
      internOnly: 0,
    }
    sum.total += c.total
    sum.fullTime += c.fullTime
    sum.internOnly += c.internOnly
    branches.set(name, sum)
  }
  return [...branches.values()]
}

// Indigo from dark to light, biggest slice darkest; labels sit in the legend so
// colour never has to carry the identity alone.
const SLICES = [
  [
    "stroke-indigo-700 dark:stroke-indigo-300",
    "bg-indigo-700 dark:bg-indigo-300",
  ],
  [
    "stroke-indigo-600 dark:stroke-indigo-400",
    "bg-indigo-600 dark:bg-indigo-400",
  ],
  ["stroke-indigo-500 dark:stroke-indigo-500", "bg-indigo-500"],
  [
    "stroke-indigo-400 dark:stroke-indigo-600",
    "bg-indigo-400 dark:bg-indigo-600",
  ],
  [
    "stroke-indigo-300 dark:stroke-indigo-700",
    "bg-indigo-300 dark:bg-indigo-700",
  ],
  [
    "stroke-indigo-200 dark:stroke-indigo-800",
    "bg-indigo-200 dark:bg-indigo-800",
  ],
  [
    "stroke-indigo-100 dark:stroke-indigo-900",
    "bg-indigo-100 dark:bg-indigo-900",
  ],
] as const

function BranchPie({ groups }: { groups: Group[] }) {
  const slices = groups
    .filter((g) => g.fullTime > 0)
    .sort((a, b) => b.fullTime - a.fullTime)
  const total = slices.reduce((sum, g) => sum + g.fullTime, 0)
  const offsets = slices.map(
    (_, i) =>
      -slices
        .slice(0, i)
        .reduce((sum, g) => sum + (g.fullTime / total) * 100, 0)
  )
  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row sm:justify-center sm:gap-8">
      <div className="relative size-40 shrink-0">
        <svg viewBox="0 0 40 40" className="size-full -rotate-90">
          <circle
            cx="20"
            cy="20"
            r="15.9155"
            fill="none"
            strokeWidth="7"
            className="stroke-muted"
          />
          {slices.map((g, i) => {
            const share = (g.fullTime / total) * 100
            const offset = offsets[i]
            return (
              <Hint
                key={g.name}
                label={`${g.name}: ${g.fullTime} of ${total} full-time students (${percent(g.fullTime, total)}%)`}
              >
                <circle
                  tabIndex={0}
                  cx="20"
                  cy="20"
                  r="15.9155"
                  fill="none"
                  strokeWidth="7"
                  strokeDasharray={`${Math.max(share - 0.8, 0.1)} ${100 - Math.max(share - 0.8, 0.1)}`}
                  strokeDashoffset={offset}
                  className={SLICES[Math.min(i, SLICES.length - 1)][0]}
                />
              </Hint>
            )
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-semibold tabular-nums">{total}</span>
          <span className="font-mono text-[10px] text-muted-foreground">
            full-time
          </span>
        </div>
      </div>
      <ul className="flex flex-col gap-1.5 text-xs">
        {slices.map((g, i) => (
          <li key={g.name} className="flex items-center gap-2">
            <span
              className={cn(
                "size-2.5 shrink-0 rounded-sm",
                SLICES[Math.min(i, SLICES.length - 1)][1]
              )}
            />
            <span className="w-24 font-mono text-muted-foreground">
              {g.name}
            </span>
            <span className="font-mono tabular-nums">
              {g.fullTime}{" "}
              <span className="text-muted-foreground">
                ({percent(g.fullTime, total)}%)
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Bars({
  data,
}: {
  data: Array<{ name: string; value: number; label: string }>
}) {
  const max = Math.max(1, ...data.map((d) => d.value))
  return (
    <div className="flex flex-col gap-2">
      {data.map((d) => (
        <div
          key={d.name}
          className="grid grid-cols-[7rem_1fr] items-center gap-2 text-xs"
        >
          <span
            className="truncate font-mono text-muted-foreground"
            title={d.name}
          >
            {d.name}
          </span>
          <div className="flex items-center gap-2">
            <div
              className={cn("h-3 rounded-r-sm", FULL_TIME)}
              style={{ width: `${(d.value / max) * 75}%` }}
            />
            <span className="font-mono whitespace-nowrap tabular-nums">
              {d.label}
            </span>
          </div>
        </div>
      ))}
    </div>
  )
}

function SplitBars({
  rows,
  names = ["Full-time", "Internship"],
}: {
  rows: Array<{ name: string; fullTime: number; internship: number }>
  names?: [string, string]
}) {
  const max = Math.max(1, ...rows.map((l) => l.fullTime + l.internship))
  return (
    <>
      <Legend
        items={[
          [names[0], FULL_TIME],
          [names[1], INTERN],
        ]}
      />
      <div className="flex flex-col gap-2">
        {rows.map((l) => (
          <div
            key={l.name}
            className="grid grid-cols-[7rem_1fr] items-center gap-2 text-xs"
          >
            <span className="truncate font-mono text-muted-foreground">
              {l.name}
            </span>
            <Hint
              label={`${l.name}: ${l.fullTime} ${names[0].toLowerCase()}, ${l.internship} ${names[1].toLowerCase()}`}
            >
              <div tabIndex={0} className="flex items-center gap-2">
                <div
                  className="flex h-3 gap-0.5 overflow-hidden rounded-r-sm"
                  style={{
                    width: `${((l.fullTime + l.internship) / max) * 70}%`,
                  }}
                >
                  {l.fullTime > 0 && (
                    <div className={FULL_TIME} style={{ flex: l.fullTime }} />
                  )}
                  {l.internship > 0 && (
                    <div className={INTERN} style={{ flex: l.internship }} />
                  )}
                </div>
                <span className="font-mono whitespace-nowrap tabular-nums">
                  {l.fullTime + l.internship}
                  <span className="text-muted-foreground">
                    {" "}
                    ({l.fullTime} + {l.internship})
                  </span>
                </span>
              </div>
            </Hint>
          </div>
        ))}
      </div>
    </>
  )
}

// Running totals; both series are counts of offers, so they share one axis.
function Cumulative({ months }: { months: PlacementStats["months"] }) {
  const first = Math.max(
    0,
    months.findIndex((m) => m.fullTime + m.internship > 0)
  )
  const shown = months.slice(first)
  const points = shown.map(({ month }, i) => {
    const soFar = shown.slice(0, i + 1)
    return {
      month,
      fullTime: soFar.reduce((sum, m) => sum + m.fullTime, 0),
      internship: soFar.reduce((sum, m) => sum + m.internship, 0),
    }
  })
  const { fullTime, internship } = points.at(-1) ?? {
    fullTime: 0,
    internship: 0,
  }
  const peak = Math.max(1, fullTime, internship)
  const step =
    [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500].find((n) => peak / n <= 4) ??
    1000
  const max = Math.ceil(peak / step) * step
  const ticks = Array.from({ length: max / step + 1 }, (_, i) => i * step)
  const x = (i: number) =>
    points.length > 1 ? (i / (points.length - 1)) * 100 : 50
  const y = (value: number) => 100 - (value / max) * 100
  const series = [
    {
      key: "fullTime",
      name: "Full-time",
      line: "stroke-indigo-500 dark:stroke-indigo-400",
      dot: FULL_TIME,
      total: fullTime,
    },
    {
      key: "internship",
      name: "Internship",
      line: "stroke-amber-500 dark:stroke-amber-400",
      dot: INTERN,
      total: internship,
    },
  ] as const

  return (
    <>
      <Legend items={series.map((s) => [`${s.name} (${s.total})`, s.dot])} />
      <div className="pt-2 pr-4 pl-10">
        <div className="relative h-44 border-b">
          {ticks.slice(1).map((t) => (
            <div
              key={t}
              className="absolute inset-x-0 border-t border-border/40"
              style={{ top: `${y(t)}%` }}
            >
              <span className="absolute right-full mr-2 -translate-y-1/2 font-mono text-[10px] text-muted-foreground tabular-nums">
                {t}
              </span>
            </div>
          ))}
          <span className="absolute top-full right-full mr-2 -translate-y-1/2 font-mono text-[10px] text-muted-foreground tabular-nums">
            0
          </span>
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 size-full overflow-visible"
            aria-hidden="true"
          >
            {series.map((s) => (
              <polyline
                key={s.key}
                points={points
                  .map((p, i) => `${x(i)},${y(p[s.key])}`)
                  .join(" ")}
                fill="none"
                strokeWidth={2}
                vectorEffect="non-scaling-stroke"
                className={s.line}
              />
            ))}
          </svg>
          {points.map((p, i) => (
            <Hint
              key={p.month}
              label={`By ${monthLabel(p.month)}: ${p.fullTime} full-time, ${p.internship} internship`}
            >
              <div
                tabIndex={0}
                className="absolute inset-y-0 w-8 -translate-x-1/2"
                style={{ left: `${x(i)}%` }}
              >
                {series.map((s) => (
                  <span
                    key={s.key}
                    className={cn(
                      "absolute left-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-card",
                      s.dot
                    )}
                    style={{ top: `${y(p[s.key])}%` }}
                  />
                ))}
              </div>
            </Hint>
          ))}
        </div>
        <div className="mt-1 flex justify-between font-mono text-[10px] text-muted-foreground">
          <span>{points[0] && monthLabel(points[0].month)}</span>
          <span>
            {points.length > 1 && monthLabel(points[points.length - 1].month)}
          </span>
        </div>
      </div>
    </>
  )
}

// Each column is a CGPA: its height is every drive that CGPA meets, and the
// bright top part is the drives whose cutoff is exactly that value. Columns only
// grow left to right, so 8.5 visibly includes everything 8 does.
function CgpaCurve({ levels }: { levels: PlacementStats["cgpa"]["levels"] }) {
  const total = levels.reduce((sum, l) => sum + l.drives, 0)
  if (!total) return null
  const columns = levels.map((l, i) => {
    const before = levels.slice(0, i).reduce((sum, p) => sum + p.drives, 0)
    return { ...l, before, open: before + l.drives }
  })
  const median = columns.find((c) => c.open >= total / 2)!.min
  const share = (min: number) =>
    Math.round(((columns.find((c) => c.min === min)?.open ?? 0) / total) * 100)
  const atSeven = columns.filter((c) => c.min <= 7).at(-1)

  return (
    <>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="text-3xl font-semibold text-indigo-500">
          {median || "None"}
        </span>
        <span className="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">
          CGPA · median cutoff
        </span>
      </div>
      <p className="font-mono text-[10px] text-muted-foreground">
        Half of the drives ask for {median} or less. {share(0)}% ask for no
        minimum
        {atSeven
          ? `, and ${Math.round((atSeven.open / total) * 100)}% are open at a 7`
          : ""}
        .
      </p>
      <Legend
        items={[
          ["Added at this cutoff", FULL_TIME],
          [
            "Already open at a lower cutoff",
            "bg-indigo-500/25 dark:bg-indigo-400/25",
          ],
        ]}
      />
      <div className="overflow-x-auto">
        <div className="flex h-52 items-stretch gap-2">
          {columns.map((c) => (
            <Hint
              key={c.min}
              label={`CGPA ${c.min || "none"}: meets ${c.open} of ${total} drives, ${c.drives} of them ask for exactly this`}
            >
              <div
                tabIndex={0}
                className="flex min-w-0 flex-1 flex-col items-center justify-end gap-1"
              >
                <span className="font-mono text-[10px] font-semibold tabular-nums">
                  {c.open}
                </span>
                <div
                  className="flex w-full max-w-10 flex-col-reverse overflow-hidden rounded-t"
                  style={{ height: `${(c.open / total) * 70}%` }}
                >
                  <div
                    className="bg-indigo-500/25 dark:bg-indigo-400/25"
                    style={{ flex: c.before }}
                  />
                  <div
                    className={cn("mb-0.5", FULL_TIME)}
                    style={{ flex: c.drives }}
                  />
                </div>
                <span
                  className={cn(
                    "font-mono text-[10px] whitespace-nowrap",
                    c.min === median
                      ? "font-semibold text-indigo-500"
                      : "text-muted-foreground"
                  )}
                >
                  {c.min || "None"}
                </span>
                <span className="font-mono text-[10px] whitespace-nowrap text-muted-foreground">
                  +{c.drives}
                </span>
              </div>
            </Hint>
          ))}
        </div>
      </div>
      <p className="font-mono text-[10px] text-muted-foreground">
        Bar height is drives you can apply to at that CGPA; +n is how many set
        exactly that cutoff.
      </p>
    </>
  )
}

function ClassChart({ classes }: { classes: PlacementStats["classes"] }) {
  const ranked = [...classes].sort(byOfferShare)
  return (
    <Panel
      title="Class-wise"
      description="Share of students with any offer, split in brackets as full-time + internship only. Students with several offers count once. Sorted by the total."
    >
      <ShareBars groups={classes} />
      <Table className="text-xs [&_td]:px-1.5 sm:[&_td]:px-2 [&_th]:px-1.5 sm:[&_th]:px-2">
        <TableHeader className="font-mono text-[9px] tracking-wider uppercase sm:text-[10px]">
          <TableRow>
            <TableHead>Class</TableHead>
            <TableHead className="text-right">Total</TableHead>
            <TableHead className="text-right">Full-time</TableHead>
            <TableHead className="text-right">Intern</TableHead>
            <TableHead className="text-right">Median</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {ranked.map((c) => (
            <TableRow key={c.name}>
              <TableCell>{c.name}</TableCell>
              <TableCell className="text-right tabular-nums">
                {c.total}
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {c.fullTime}
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {c.internOnly}
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {c.medianLpa == null ? "—" : c.medianLpa}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <p className="font-mono text-[10px] text-muted-foreground">
        Intern = internship offers only. Median is the best full-time package in
        LPA.
      </p>
    </Panel>
  )
}

interface Column {
  label: string
  segments: Array<{ name: string; value: number; color: string }>
}

function Columns({ data }: { data: Column[] }) {
  const total = (column: Column) =>
    column.segments.reduce((sum, s) => sum + s.value, 0)
  const max = Math.max(1, ...data.map(total))
  return (
    <div className="mt-auto">
      <div className="flex h-44 items-stretch gap-1 sm:gap-2">
        {data.map((column) => (
          <Hint
            key={column.label}
            label={`${column.label}: ${column.segments.map((s) => `${s.value} ${s.name}`).join(", ")}`}
          >
            <div
              tabIndex={0}
              className="flex min-w-9 flex-1 flex-col items-center justify-end gap-1"
            >
              <span className="font-mono text-[10px] tabular-nums">
                {total(column)}
              </span>
              <div
                className="flex w-full max-w-10 flex-col-reverse gap-0.5 overflow-hidden rounded-t"
                style={{ height: `${(total(column) / max) * 75}%` }}
              >
                {column.segments
                  .filter((s) => s.value > 0)
                  .map((s) => (
                    <div
                      key={s.name}
                      className={s.color}
                      style={{ flex: s.value }}
                    />
                  ))}
              </div>
              <span className="font-mono text-[9px] whitespace-nowrap text-muted-foreground sm:text-[10px]">
                {column.label}
              </span>
            </div>
          </Hint>
        ))}
      </div>
    </div>
  )
}

// One row per month, every bar the same length: reads as "what share of the
// companies announced that month went where", with the count inside.
function OutcomeRows({ data }: { data: Column[] }) {
  return (
    <div className="flex flex-col gap-2">
      {data.map((row, i) => {
        const total = row.segments.reduce((sum, s) => sum + s.value, 0)
        if (total === 0) return null
        return (
          <Hint
            key={row.label}
            label={`${row.label}: ${row.segments.map((s) => `${s.value} ${s.name}`).join(", ")}`}
          >
            <div
              tabIndex={0}
              className={`grid grid-cols-[3.5rem_1fr_2.25rem] items-center gap-3 ${
                i === 0 ? "mb-1 border-b border-border/40 pb-3" : ""
              }`}
            >
              <span className="font-mono text-xs text-muted-foreground">
                {row.label}
              </span>
              <div className="flex h-5 gap-0.5 overflow-hidden rounded-sm">
                {row.segments
                  .filter((s) => s.value > 0)
                  .map((s) => (
                    <div
                      key={s.name}
                      className={`${s.color} flex items-center justify-center font-mono text-[10px] text-white tabular-nums`}
                      style={{ flex: s.value }}
                    >
                      {s.value / total >= 0.08 ? s.value : ""}
                    </div>
                  ))}
              </div>
              <span className="text-right font-mono text-xs tabular-nums">
                {total}
              </span>
            </div>
          </Hint>
        )
      })}
    </div>
  )
}

// A few drives were announced long before the season started. Fold the months
// before April 2026 into one "Earlier" column so the chart isn't mostly gaps.
function announcementColumns(
  months: PlacementStats["months"],
  segments: (group: PlacementStats["months"]) => Column["segments"]
): Column[] {
  const SEASON_START = "2026-04"
  const column = (label: string, group: PlacementStats["months"]): Column => ({
    label,
    segments: segments(group),
  })
  const earlier = months.filter((m) => m.month < SEASON_START)
  const season = months.filter((m) => m.month >= SEASON_START)
  const earlierDrives = earlier.some(
    (m) => m.placementDrives + m.internshipDrives > 0
  )
  return [
    ...(earlierDrives ? [column("Earlier", earlier)] : []),
    ...season.map((m) => column(monthLabel(m.month), [m])),
  ]
}

const sumOf = (
  group: PlacementStats["months"],
  key: keyof PlacementStats["months"][number]
) => group.reduce((sum, m) => sum + (m[key] as number), 0)

// Greys for "nothing happened" so the one coloured segment is the good news.
const NONE_SELECTED = "bg-muted-foreground/60"
const NO_COMMUNICATION = "bg-muted-foreground/25"

function TopRecruiters({ companies }: { companies: CompanyStat[] }) {
  const top = companies
    .filter((c) => c.ftOffers > 0)
    .sort((a, b) => b.ftOffers - a.ftOffers || a.name.localeCompare(b.name))
    .slice(0, 12)
  const max = top[0]?.ftOffers ?? 1
  return (
    <Panel title="Top recruiters" description="By number of full-time offers.">
      <div className="flex flex-col gap-2">
        {top.map((c) => (
          <div
            key={c.name}
            className="grid grid-cols-[9rem_1fr] items-center gap-2 text-xs sm:grid-cols-[14rem_1fr]"
          >
            <span
              className="truncate font-mono text-muted-foreground"
              title={c.name}
            >
              {c.name}
            </span>
            <div className="flex items-center gap-2">
              <div
                className={cn("h-3 rounded-r-sm", FULL_TIME)}
                style={{ width: `${(c.ftOffers / max) * 90}%` }}
              />
              <span className="font-mono tabular-nums">{c.ftOffers}</span>
            </div>
          </div>
        ))}
      </div>
    </Panel>
  )
}

type SortKey =
  | "name"
  | "type"
  | "ftOffers"
  | "internOffers"
  | "ctc"
  | "stipend"
  | "location"
  | "announced"
  | "outcome"

// CTC and stipend are free text ("7 LPA + Other Benefits", "Rs 25,000 per
// month"); sort on the first number in them, with blanks always last.
const firstNumber = (text: string) => {
  const match = text.replace(/,/g, "").match(/\d+(?:\.\d+)?/)
  return match ? Number(match[0]) : null
}

const COLUMNS: Array<{
  key: SortKey
  label: string
  numeric?: boolean
  className?: string
}> = [
  { key: "name", label: "Company", className: "min-w-44" },
  { key: "type", label: "Type" },
  { key: "ftOffers", label: "Full-time", numeric: true },
  { key: "internOffers", label: "Intern", numeric: true },
  { key: "ctc", label: "CTC", className: "min-w-36" },
  { key: "stipend", label: "Stipend", className: "min-w-32" },
  { key: "location", label: "Location", className: "min-w-28" },
  { key: "announced", label: "Announced" },
  { key: "outcome", label: "Status", className: "min-w-36" },
]

const TYPES = ["all", "placement", "internship"] as const

function CompanyList({ companies }: { companies: CompanyStat[] }) {
  const [query, setQuery] = useState("")
  const [type, setType] = useState<(typeof TYPES)[number]>("all")
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({
    key: "ftOffers",
    desc: true,
  })
  const needle = query.trim().toLowerCase()

  const value = (c: CompanyStat, key: SortKey) => {
    if (key === "ctc") return c.ctc?.min ?? null
    if (key === "stipend") return firstNumber(c.stipend)
    if (key === "outcome") return c.outcome?.toLowerCase() ?? null
    if (key === "name" || key === "type" || key === "location")
      return c[key].toLowerCase() || null
    return c[key] || null
  }

  const rows = companies
    .filter((c) => type === "all" || driveKind(c) === type)
    .filter((c) =>
      `${c.name} ${c.role} ${c.location}`.toLowerCase().includes(needle)
    )
    .sort((a, b) => {
      const x = value(a, sort.key)
      const y = value(b, sort.key)
      if (x == null || y == null) return x == null ? (y == null ? 0 : 1) : -1
      const order = x < y ? -1 : x > y ? 1 : 0
      return (
        (sort.desc ? -order : order) ||
        b.ftOffers - a.ftOffers ||
        a.name.localeCompare(b.name)
      )
    })

  const sortBy = (key: SortKey) => {
    setSort((s) =>
      s.key === key
        ? { key, desc: !s.desc }
        : { key, desc: key !== "name" && key !== "type" && key !== "location" }
    )
  }

  return (
    <Panel
      title="Companies"
      description={`${rows.length} ${rows.length === 1 ? "company" : "companies"}`}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search company, role or location"
          aria-label="Search companies"
          className="sm:max-w-xs"
        />
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex rounded-md border border-border/60 p-0.5">
            {TYPES.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setType(t)}
                aria-pressed={type === t}
                className={cn(
                  "rounded px-2 py-1 font-mono text-[10px] tracking-wider uppercase transition-colors",
                  type === t
                    ? "bg-foreground text-background"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {t}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="rounded-md border border-border/40">
        <Table className="text-xs">
          <TableHeader className="font-mono text-[10px] tracking-wider uppercase">
            <TableRow>
              {COLUMNS.map((col) => {
                const active = sort.key === col.key
                return (
                  <TableHead
                    key={col.key}
                    aria-sort={
                      active ? (sort.desc ? "descending" : "ascending") : "none"
                    }
                    className={cn(col.numeric && "text-right", col.className)}
                  >
                    <button
                      type="button"
                      onClick={() => sortBy(col.key)}
                      className={cn(
                        "inline-flex items-center gap-1 uppercase hover:text-foreground",
                        active ? "text-foreground" : "text-muted-foreground"
                      )}
                    >
                      {col.label}
                      <span aria-hidden="true" className="w-2 text-[9px]">
                        {active ? (sort.desc ? "▼" : "▲") : ""}
                      </span>
                    </button>
                  </TableHead>
                )
              })}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((c) => (
              <TableRow key={c.name}>
                <TableCell className="min-w-44 whitespace-normal">
                  <div className="font-medium">{c.name}</div>
                  <div className="text-[10px] text-muted-foreground">
                    {c.role}
                  </div>
                </TableCell>
                <TableCell className="font-mono text-[10px] text-muted-foreground uppercase">
                  {driveKind(c)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {c.ftOffers}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {c.internOffers}
                </TableCell>
                <TableCell className="min-w-36 whitespace-normal">
                  {c.ctc
                    ? c.ctc.min === c.ctc.max
                      ? `${c.ctc.min} LPA`
                      : `${c.ctc.min}–${c.ctc.max} LPA`
                    : "—"}
                </TableCell>
                <TableCell className="min-w-32 whitespace-normal">
                  {c.stipend || "—"}
                </TableCell>
                <TableCell className="min-w-28 whitespace-normal">
                  {c.location || "—"}
                </TableCell>
                <TableCell className="font-mono text-[10px] whitespace-nowrap text-muted-foreground">
                  {c.announced
                    ? new Date(`${c.announced}T00:00:00`).toLocaleDateString(
                        "en-IN",
                        { day: "numeric", month: "short", year: "2-digit" }
                      )
                    : "—"}
                </TableCell>
                <TableCell className="min-w-36 text-[11px] whitespace-normal text-muted-foreground">
                  {c.ftOffers + c.internOffers > 0
                    ? "Offers made"
                    : (c.outcome ?? "—")}
                </TableCell>
              </TableRow>
            ))}
            {rows.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={COLUMNS.length}
                  className="py-6 text-center text-muted-foreground"
                >
                  No companies match.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </Panel>
  )
}

export function StatsCharts({ stats }: { stats: PlacementStats }) {
  const { totals, packages, eligibility, cgpa, stipends } = stats
  const drives = totals.companiesAnnounced
  const withOffers = sumOf(stats.months, "drivesWithOffers")
  const noneSelected = sumOf(stats.months, "drivesNoneSelected")
  const noCommunication = sumOf(stats.months, "drivesNoCommunication")
  const driveNames: [string, string] = ["Placement drives", "Internship drives"]
  return (
    <TooltipProvider>
      <div className="flex flex-col gap-8 md:gap-10">
        <div>
          <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <Tile
              label="Full-time"
              value={`${percent(totals.fullTime, totals.students)}%`}
              detail={`${totals.fullTime} of ${totals.students} students`}
              accent
            />
            <Tile
              label="Intern only"
              value={totals.internOnly}
              detail={`${totals.internOffers} internship offers in all`}
            />
            <Tile
              label="Median package"
              value={lpa(packages.median)}
              detail={`Average ${lpa(packages.average)} · Top ${lpa(packages.highest)}`}
            />
            <Tile
              label="Companies hiring"
              value={totals.companiesHiring}
              detail={`${totals.companiesAnnounced} announced`}
            />
          </section>
        </div>
        <Section title="Who got placed">
          <ClassChart classes={stats.classes} />

          <Panel
            title="Branch-wise"
            description="Where the full-time offers went. Sections combined."
          >
            <BranchPie groups={branchTotals(stats.classes)} />
          </Panel>
        </Section>
        <Section title="Pay and where">
          <div className="grid gap-4 md:grid-cols-2 md:gap-6">
            <Panel
              title="Package spread"
              description={`Best full-time package per student, in LPA. ${packages.counted} of ${totals.fullTime} have a stated figure.`}
            >
              <Columns
                data={packages.bands.map((b) => ({
                  label: b.label,
                  segments: [
                    { name: "students", value: b.count, color: FULL_TIME },
                  ],
                }))}
              />
            </Panel>
            <Panel
              title="Monthly stipends"
              description={`Companies by stated stipend in rupees, ranges at the lower end. ${stipends.counted} of ${drives} state one.${
                stipends.medianInternship == null
                  ? ""
                  : ` Median for internship drives: ₹${stipends.medianInternship.toLocaleString("en-IN")}.`
              }`}
            >
              <Legend
                items={[
                  ["Placement drives (training period)", FULL_TIME],
                  [driveNames[1], INTERN],
                ]}
              />
              <Columns
                data={stipends.bands.map((b) => ({
                  label: b.label,
                  segments: [
                    { name: "placement", value: b.placement, color: FULL_TIME },
                    { name: "internship", value: b.internship, color: INTERN },
                  ],
                }))}
              />
            </Panel>
          </div>
          <div className="grid gap-4 md:grid-cols-2 md:gap-6">
            <Panel
              title="Median package by class"
              description="Best full-time package per student."
            >
              <Bars
                data={stats.classes
                  .flatMap((c) =>
                    c.medianLpa == null
                      ? []
                      : [
                          {
                            name: c.name,
                            value: c.medianLpa,
                            label: lpa(c.medianLpa),
                          },
                        ]
                  )
                  .sort((a, b) => b.value - a.value)}
              />
            </Panel>
            <Panel
              title="Job locations"
              description="Offers by stated location. One listing several cities counts under each."
            >
              <SplitBars rows={stats.locations} />
            </Panel>
          </div>
        </Section>
        <Section title="Before applying">
          <div className="grid gap-4 md:grid-cols-2 md:gap-6">
            <Panel
              title="Opportunities by branch"
              description={`Companies each B.Tech branch could apply to, from the announcements. ${eligibility.counted} of ${drives} list their branches.`}
            >
              <SplitBars
                names={driveNames}
                rows={eligibility.branches.map((b) => ({
                  name: b.name,
                  fullTime: b.placement,
                  internship: b.internship,
                }))}
              />
            </Panel>
            <Panel title="CGPA cutoffs">
              <CgpaCurve levels={cgpa.levels} />
            </Panel>
          </div>
        </Section>
        <Section title="Over the season">
          <div className="grid gap-4 md:grid-cols-2 md:gap-6">
            <Panel
              title="Companies announcing by month"
              description="Dated by the announcement mail."
            >
              <Legend
                items={[
                  [driveNames[0], FULL_TIME],
                  [driveNames[1], INTERN],
                ]}
              />
              <Columns
                data={announcementColumns(stats.months, (g) => [
                  {
                    name: "placement",
                    value: sumOf(g, "placementDrives"),
                    color: FULL_TIME,
                  },
                  {
                    name: "internship",
                    value: sumOf(g, "internshipDrives"),
                    color: INTERN,
                  },
                ])}
              />
            </Panel>
            <Panel
              title="Offers by month"
              description="Dated by the results mail."
            >
              <Legend
                items={[
                  ["Full-time", FULL_TIME],
                  ["Internship", INTERN],
                ]}
              />
              <Columns
                data={stats.months
                  .slice(
                    stats.months.findIndex((m) => m.fullTime + m.internship > 0)
                  )
                  .map((m) => ({
                    label: monthLabel(m.month),
                    segments: [
                      {
                        name: "full-time",
                        value: m.fullTime,
                        color: FULL_TIME,
                      },
                      {
                        name: "internship",
                        value: m.internship,
                        color: INTERN,
                      },
                    ],
                  }))}
              />
            </Panel>
          </div>
          <div className="grid gap-4 md:grid-cols-2 md:gap-6">
            <Panel
              title="Offers so far"
              description="Running total of offers over the season."
            >
              <Cumulative months={stats.months} />
            </Panel>
            <Panel
              title="Gender split"
              description="Share of each group with an offer."
            >
              <ShareBars groups={stats.gender} />
              <div className="mt-auto flex flex-col gap-4 border-t border-border/40 pt-5">
                <div className="flex flex-col gap-1.5">
                  <div className="text-sm font-semibold">
                    Offers per student
                  </div>
                  <p className="font-mono text-[10px] leading-relaxed text-muted-foreground">
                    {`Students with at least one offer. ${stats.bothTypes} hold both an internship and a full-time offer.`}
                  </p>
                </div>
                <Bars
                  data={stats.offersPerStudent.map((o) => ({
                    name: `${o.offers} ${o.offers === 1 ? "offer" : "offers"}`,
                    value: o.students,
                    label: `${o.students} students`,
                  }))}
                />
              </div>
            </Panel>
          </div>
          <Panel
            title="Companies announced and what came of them"
            description={`${withOffers} of ${drives} companies have made offers. ${noneSelected} ran a drive and selected no one, and ${noCommunication} have sent nothing since the announcement. Recent months may still be in progress.`}
          >
            <Legend
              items={[
                ["Made offers", FULL_TIME],
                ["Announced, no one selected", NONE_SELECTED],
                ["No communication", NO_COMMUNICATION],
              ]}
            />
            <OutcomeRows
              data={[
                {
                  label: "All",
                  segments: [
                    {
                      name: "made offers",
                      value: withOffers,
                      color: FULL_TIME,
                    },
                    {
                      name: "no one selected",
                      value: noneSelected,
                      color: NONE_SELECTED,
                    },
                    {
                      name: "no communication",
                      value: noCommunication,
                      color: NO_COMMUNICATION,
                    },
                  ],
                },
                ...announcementColumns(stats.months, (g) => [
                  {
                    name: "made offers",
                    value: sumOf(g, "drivesWithOffers"),
                    color: FULL_TIME,
                  },
                  {
                    name: "no one selected",
                    value: sumOf(g, "drivesNoneSelected"),
                    color: NONE_SELECTED,
                  },
                  {
                    name: "no communication",
                    value: sumOf(g, "drivesNoCommunication"),
                    color: NO_COMMUNICATION,
                  },
                ]),
              ]}
            />
          </Panel>
        </Section>
        <Section title="Companies">
          <TopRecruiters companies={stats.companies} />
          <CompanyList companies={stats.companies} />
        </Section>{" "}
      </div>
    </TooltipProvider>
  )
}
