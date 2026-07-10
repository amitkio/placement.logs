import { Search, SlidersHorizontal, LayoutGrid, LayoutList, ArrowUpDown } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
  SelectGroup
} from "@/components/ui/select"
import { cn } from "@/lib/utils"

interface FiltersBarProps {
  searchQuery: string
  setSearchQuery: (val: string) => void
  typeFilter: string
  setTypeFilter: (val: string) => void
  eligibilityFilter: boolean
  setEligibilityFilter: (val: boolean) => void
  sortBy: string
  setSortBy: (val: string) => void
  isCompact: boolean
  setIsCompact: (updater: boolean | ((prev: boolean) => boolean)) => void
  showMobileFilters: boolean
  setShowMobileFilters: (updater: boolean | ((prev: boolean) => boolean)) => void
  isFilterActive: boolean
}

export function FiltersBar({
  searchQuery,
  setSearchQuery,
  typeFilter,
  setTypeFilter,
  eligibilityFilter,
  setEligibilityFilter,
  sortBy,
  setSortBy,
  isCompact,
  setIsCompact,
  showMobileFilters,
  setShowMobileFilters,
  isFilterActive
}: FiltersBarProps) {
  return (
    <div className="flex flex-col gap-2">
      <div className="relative flex-1">
        <Search className="absolute top-2.5 left-3 size-4 text-muted-foreground pointer-events-none" aria-hidden="true" />
        <Input
          type="text"
          placeholder="Search company or role…"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="pl-9 h-9 text-sm"
          aria-label="Search opportunities"
        />
      </div>

      <div className="flex items-center justify-between gap-2 sm:hidden">
        <Button
          variant={showMobileFilters || isFilterActive ? "secondary" : "outline"}
          size="sm"
          onClick={() => setShowMobileFilters(prev => !prev)}
          className="h-8 gap-1 font-mono text-[10px] flex-1"
        >
          <SlidersHorizontal className="size-3" aria-hidden="true" />
          <span>Filters {isFilterActive ? "•" : ""}</span>
        </Button>

        <Button
          variant="outline"
          size="sm"
          onClick={() => setIsCompact(prev => !prev)}
          className="h-8 gap-1 font-mono text-[10px] flex-1"
        >
          {isCompact ? (
            <>
              <LayoutGrid className="size-3" aria-hidden="true" />
              <span>Detail view</span>
            </>
          ) : (
            <>
              <LayoutList className="size-3" aria-hidden="true" />
              <span>Quick view</span>
            </>
          )}
        </Button>
      </div>

      <div className={cn(
        "flex-wrap items-center gap-2 border-t border-border/20 pt-2 sm:border-t-0 sm:pt-0 sm:flex",
        showMobileFilters ? "flex" : "hidden"
      )}>
        <Select value={typeFilter} onValueChange={(val) => setTypeFilter(val ?? "ALL")}>
          <SelectTrigger className="h-9 text-xs font-mono flex-1 sm:flex-initial">
            <SelectValue placeholder="Type: All">
              {(value) => {
                const labels: Record<string, string> = {
                  ALL: "Type: All",
                  FTE: "Type: FTE",
                  Internship: "Type: Intern"
                }
                return labels[value as string] || `Type: ${value}`
              }}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              <SelectItem value="ALL">All Types</SelectItem>
              <SelectItem value="FTE">Full-Time (FTE)</SelectItem>
              <SelectItem value="Internship">Internship</SelectItem>
            </SelectGroup>
          </SelectContent>
        </Select>

        <Select value={sortBy} onValueChange={(val) => setSortBy(val ?? "deadline")}>
          <SelectTrigger className="h-9 text-xs font-mono flex-1 sm:flex-initial gap-1.5">
            <ArrowUpDown className="size-3 text-muted-foreground" aria-hidden="true" />
            <SelectValue placeholder="Sort">
              {(value) => {
                const labels: Record<string, string> = {
                  deadline: "Deadline",
                  ctc: "High Package",
                  posted: "Posted Date"
                }
                return labels[value as string] || value
              }}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              <SelectItem value="deadline">Sort: Deadline</SelectItem>
              <SelectItem value="ctc">Sort: High Package</SelectItem>
              <SelectItem value="posted">Sort: Posted Date</SelectItem>
            </SelectGroup>
          </SelectContent>
        </Select>

        <Button
          variant={eligibilityFilter ? "default" : "outline"}
          size="sm"
          onClick={() => setEligibilityFilter(!eligibilityFilter)}
          className="h-9 gap-1.5 font-mono text-xs flex-1 sm:flex-initial"
        >
          <SlidersHorizontal className="size-3" aria-hidden="true" />
          <span>{eligibilityFilter ? "Eligible only" : "Eligibility"}</span>
        </Button>

        <div className="hidden sm:flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsCompact(prev => !prev)}
            className="h-9 gap-1.5 font-mono text-xs"
          >
            {isCompact ? (
              <>
                <LayoutGrid className="size-3" aria-hidden="true" />
                <span>Detail view</span>
              </>
            ) : (
              <>
                <LayoutList className="size-3" aria-hidden="true" />
                <span>Quick view</span>
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  )
}
