import { Card, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { cn } from "@/lib/utils"

interface StatsOverviewProps {
  forYou: number
  pipelineApplied: number
  pipelineInterviewing: number
  pipelineOffers: number
  expiringSoon: number
  newThisWeek: number
}

export function StatsOverview({ forYou, pipelineApplied, pipelineInterviewing, pipelineOffers, expiringSoon, newThisWeek }: StatsOverviewProps) {
  const pipelineTotal = pipelineApplied + pipelineInterviewing + pipelineOffers

  return (
    <>
      {/* Mobile view stats: A simple horizontal flat bar */}
      <div className="mb-4 flex items-center justify-between rounded-lg border border-border/60 bg-muted/10 px-3 py-2 font-mono text-[10px] sm:hidden">
        <div className="flex gap-4">
          <div>
            <span className="text-muted-foreground mr-1">For you:</span>
            <span className="font-bold text-foreground">{forYou}</span>
          </div>
          <div className="border-l border-border/40 h-3.5 my-auto shrink-0" />
          <div>
            <span className="text-muted-foreground mr-1">Pipeline:</span>
            <span className="font-bold text-indigo-500">{pipelineTotal}</span>
          </div>
          <div className="border-l border-border/40 h-3.5 my-auto shrink-0" />
          <div>
            <span className="text-muted-foreground mr-1">New:</span>
            <span className="font-bold text-foreground">{newThisWeek}</span>
          </div>
        </div>
        {expiringSoon > 0 ? (
          <div className="text-amber-500 font-bold animate-pulse">
            {expiringSoon} expiring
          </div>
        ) : null}
      </div>

      {/* Desktop view stats: Grid of cards */}
      <section className="mb-8 hidden grid-cols-2 gap-4 sm:grid sm:grid-cols-4">
        <Card className="bg-muted/10">
          <CardHeader className="pb-1">
            <CardDescription className="text-xs font-mono uppercase tracking-wider">For you</CardDescription>
            <CardTitle className="text-2xl font-semibold">{forYou}</CardTitle>
          </CardHeader>
        </Card>

        <Card className="bg-muted/10">
          <CardHeader className="pb-1">
            <CardDescription className="text-xs font-mono uppercase tracking-wider">Pipeline</CardDescription>
            <CardTitle className="text-2xl font-semibold text-indigo-500">
              {pipelineTotal}
            </CardTitle>
            <CardDescription className="text-[10px] font-mono text-muted-foreground mt-1">
              Applied {pipelineApplied} · Int {pipelineInterviewing} · Offer {pipelineOffers}
            </CardDescription>
          </CardHeader>
        </Card>

        <Card className="bg-muted/10">
          <CardHeader className="pb-1">
            <CardDescription className="text-xs font-mono uppercase tracking-wider">Expiring soon</CardDescription>
            <CardTitle className={cn("text-2xl font-semibold", expiringSoon > 0 ? "text-amber-500" : "")}>
              {expiringSoon}
            </CardTitle>
          </CardHeader>
        </Card>

        <Card className="bg-muted/10">
          <CardHeader className="pb-1">
            <CardDescription className="text-xs font-mono uppercase tracking-wider">New this week</CardDescription>
            <CardTitle className="text-2xl font-semibold">{newThisWeek}</CardTitle>
          </CardHeader>
        </Card>
      </section>
    </>
  )
}
