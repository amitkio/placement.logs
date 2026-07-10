import { cn } from "@/lib/utils"

interface TabCounts {
  all: number
  active: number
  inProcess: number
  offers: number
  missed: number
  rejected: number
}

interface TabNavigationProps {
  activeTab: "ALL" | "ACTIVE" | "IN_PROCESS" | "OFFERS" | "MISSED" | "REJECTED"
  setActiveTab: (tab: "ALL" | "ACTIVE" | "IN_PROCESS" | "OFFERS" | "MISSED" | "REJECTED") => void
  tabCounts: TabCounts
}

export function TabNavigation({
  activeTab,
  setActiveTab,
  tabCounts
}: TabNavigationProps) {
  return (
    <div className="flex border-b border-border/40 font-mono text-xs overflow-x-auto scrollbar-none mb-1">
      <button
        onClick={() => setActiveTab("ALL")}
        className={cn(
          "px-4 py-2 border-b-2 font-medium transition-colors focus-visible:outline-none shrink-0 cursor-pointer",
          activeTab === "ALL" 
            ? "border-primary text-foreground" 
            : "border-transparent text-muted-foreground hover:text-foreground"
        )}
      >
        All <span className="ml-1 text-[10px] opacity-75">({tabCounts.all})</span>
      </button>
      
      <button
        onClick={() => setActiveTab("ACTIVE")}
        className={cn(
          "px-4 py-2 border-b-2 font-medium transition-colors focus-visible:outline-none shrink-0 cursor-pointer",
          activeTab === "ACTIVE" 
            ? "border-primary text-foreground" 
            : "border-transparent text-muted-foreground hover:text-foreground"
        )}
      >
        Active <span className="ml-1 text-[10px] opacity-75">({tabCounts.active})</span>
      </button>

      <button
        onClick={() => setActiveTab("IN_PROCESS")}
        className={cn(
          "px-4 py-2 border-b-2 font-medium transition-colors focus-visible:outline-none shrink-0 cursor-pointer",
          activeTab === "IN_PROCESS" 
            ? "border-primary text-foreground" 
            : "border-transparent text-muted-foreground hover:text-foreground"
        )}
      >
        In Process <span className="ml-1 text-[10px] opacity-75">({tabCounts.inProcess})</span>
      </button>

      <button
        onClick={() => setActiveTab("OFFERS")}
        className={cn(
          "px-4 py-2 border-b-2 font-medium transition-colors focus-visible:outline-none shrink-0 cursor-pointer",
          activeTab === "OFFERS" 
            ? "border-primary text-foreground" 
            : "border-transparent text-muted-foreground hover:text-foreground"
        )}
      >
        Offers <span className="ml-1 text-[10px] opacity-75">({tabCounts.offers})</span>
      </button>

      <button
        onClick={() => setActiveTab("MISSED")}
        className={cn(
          "px-4 py-2 border-b-2 font-medium transition-colors focus-visible:outline-none shrink-0 cursor-pointer",
          activeTab === "MISSED" 
            ? "border-primary text-foreground" 
            : "border-transparent text-muted-foreground hover:text-foreground"
        )}
      >
        Missed <span className="ml-1 text-[10px] opacity-75">({tabCounts.missed})</span>
      </button>

      <button
        onClick={() => setActiveTab("REJECTED")}
        className={cn(
          "px-4 py-2 border-b-2 font-medium transition-colors focus-visible:outline-none shrink-0 cursor-pointer",
          activeTab === "REJECTED" 
            ? "border-primary text-foreground" 
            : "border-transparent text-muted-foreground hover:text-foreground"
        )}
      >
        Rejected <span className="ml-1 text-[10px] opacity-75">({tabCounts.rejected})</span>
      </button>
    </div>
  )
}
