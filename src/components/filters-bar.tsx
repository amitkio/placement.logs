import { Search, SlidersHorizontal, ChevronsDown, ChevronsUp, ArrowUpDown, Check } from "lucide-react"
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
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover"
import { cn } from "@/lib/utils"

interface FiltersBarProps {
  searchQuery: string
  setSearchQuery: (val: string) => void
  typeFilter: string
  setTypeFilter: (val: string) => void
  eligibilityFilter: boolean
  setEligibilityFilter: (val: boolean) => void
  slotFilter: string[]
  setSlotFilter: (updater: string[] | ((prev: string[]) => string[])) => void
  availableSlots: { slots: string[]; hasUnslotted: boolean }
  sortBy: string
  setSortBy: (val: string) => void
  expandAll: boolean
  onToggleExpandAll: () => void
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
  slotFilter,
  setSlotFilter,
  availableSlots,
  sortBy,
  setSortBy,
  expandAll,
  onToggleExpandAll,
  showMobileFilters,
  setShowMobileFilters,
  isFilterActive
}: FiltersBarProps) {
  const toggleSlot = (slot: string) => {
    setSlotFilter(prev =>
      prev.includes(slot) ? prev.filter(s => s !== slot) : [...prev, slot]
    )
  }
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
          onClick={onToggleExpandAll}
          className="h-8 gap-1 font-mono text-[10px] flex-1"
        >
          {expandAll ? (
            <>
              <ChevronsUp className="size-3" aria-hidden="true" />
              <span>Collapse all</span>
            </>
          ) : (
            <>
              <ChevronsDown className="size-3" aria-hidden="true" />
              <span>Expand all</span>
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

        <Popover>
          <PopoverTrigger
            render={(props) => (
              <Button
                {...props}
                variant={slotFilter.length > 0 ? "secondary" : "outline"}
                size="sm"
                className="h-9 gap-1.5 font-mono text-xs flex-1 sm:flex-initial"
              >
                <span>Slot</span>
                {slotFilter.length > 0 && (
                  <span className="text-muted-foreground">· {slotFilter.length}</span>
                )}
              </Button>
            )}
          />
          <PopoverContent align="start" className="w-48 p-1.5">
            <div className="flex flex-col gap-0.5">
              {availableSlots.hasUnslotted && (
                <button
                  type="button"
                  onClick={() => toggleSlot("__NONE__")}
                  className={cn(
                    "flex items-center justify-between rounded-md px-2 py-1.5 text-left text-xs font-mono transition-colors",
                    slotFilter.includes("__NONE__")
                      ? "bg-foreground text-background"
                      : "text-foreground hover:bg-muted"
                  )}
                >
                  <span>None</span>
                  {slotFilter.includes("__NONE__") && <Check className="size-3" aria-hidden="true" />}
                </button>
              )}
              {availableSlots.slots.map(slot => (
                <button
                  key={slot}
                  type="button"
                  onClick={() => toggleSlot(slot)}
                  className={cn(
                    "flex items-center justify-between rounded-md px-2 py-1.5 text-left text-xs font-mono transition-colors",
                    slotFilter.includes(slot)
                      ? "bg-foreground text-background"
                      : "text-foreground hover:bg-muted"
                  )}
                >
                  <span>{slot}</span>
                  {slotFilter.includes(slot) && <Check className="size-3" aria-hidden="true" />}
                </button>
              ))}
              {slotFilter.length > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setSlotFilter([])}
                  className="mt-1 h-7 text-[10px] font-mono"
                >
                  Clear
                </Button>
              )}
            </div>
          </PopoverContent>
        </Popover>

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
            onClick={onToggleExpandAll}
            className="h-9 gap-1.5 font-mono text-xs"
          >
            {expandAll ? (
              <>
                <ChevronsUp className="size-3" aria-hidden="true" />
                <span>Collapse all</span>
              </>
            ) : (
              <>
                <ChevronsDown className="size-3" aria-hidden="true" />
                <span>Expand all</span>
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  )
}
