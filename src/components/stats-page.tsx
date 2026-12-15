import { useEffect, useState } from "react"
import { doc, getDoc } from "firebase/firestore"
import { ArrowLeft } from "lucide-react"
import { Button } from "@/components/ui/button"
import { ThemeToggle } from "@/components/theme-toggle"
import { PwaLoader } from "@/components/pwa-loader"
import { StatsCharts } from "@/components/stats-charts"
import { db } from "@/lib/firebase"
import type { PlacementStats } from "@/types/stats"

const formatDate = (value: string) =>
  new Date(value).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  })

export function StatsPage({ onBack }: { onBack: () => void }) {
  const [stats, setStats] = useState<PlacementStats | null>(null)
  const [message, setMessage] = useState("")

  useEffect(() => {
    getDoc(doc(db, "stats", "2027"))
      .then((snap) => {
        if (snap.exists()) setStats(snap.data() as PlacementStats)
        else setMessage("Statistics have not been published yet.")
      })
      .catch(() =>
        setMessage(
          "Could not load statistics. Check your connection and try again."
        )
      )
  }, [])

  if (!stats && !message) return <PwaLoader />

  return <StatsLayout stats={stats} message={message} onBack={onBack} />
}

// The page itself, apart from loading, so it can be previewed without signing in.
export function StatsLayout({
  stats,
  message,
  onBack,
}: {
  stats: PlacementStats | null
  message: string
  onBack: () => void
}) {
  return (
    <div className="mx-auto min-h-screen max-w-6xl px-4 pt-8 pb-8 font-sans md:px-8">
      <header className="mb-4 flex flex-row items-center justify-between gap-2 border-b border-border/40 pb-4 sm:mb-8 sm:pb-6">
        <div className="flex flex-col">
          <h1 className="font-heading text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            placement
            <span className="font-light text-muted-foreground">.stats</span>
          </h1>
          <div className="hidden items-center gap-1.5 sm:mt-1 sm:flex md:gap-2">
            <span className="inline-block size-1.5 animate-pulse rounded-full bg-emerald-500" />
            <span className="font-mono text-[9px] tracking-wider text-muted-foreground uppercase sm:text-xs">
              2027 batch
              {stats && ` · updated ${formatDate(stats.generatedAt)}`}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-1.5 sm:gap-3">
          <ThemeToggle />
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={onBack}
            className="inline-flex text-muted-foreground hover:text-foreground sm:h-8 sm:w-auto sm:border sm:border-input sm:px-3"
          >
            <ArrowLeft data-icon="inline-start" />
            <span className="sr-only sm:not-sr-only">Back</span>
          </Button>
        </div>
      </header>

      {stats ? (
        <StatsCharts stats={stats} />
      ) : (
        <p className="py-12 text-center text-sm text-muted-foreground">
          {message}
        </p>
      )}
    </div>
  )
}
