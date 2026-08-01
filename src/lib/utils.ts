import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"
import type { Compensation } from "@/types/opportunity"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

const MONTHS_PER_YEAR = 12

export function toYearly(comp: Compensation | null | undefined): number {
  if (!comp) return 0
  const max = typeof comp.max === "number" && isFinite(comp.max) && comp.max > 0
    ? comp.max
    : (typeof comp.min === "number" && isFinite(comp.min) && comp.min > 0 ? comp.min : 0)
  if (max <= 0) return 0
  return comp.interval === "monthly" ? max * MONTHS_PER_YEAR : max
}

export function getSortableCompensation(op: {
  type: "FTE" | "Internship"
  stipend: Compensation | null
  ctc: Compensation | null
  ppo_ctc: Compensation | null
}): number {
  if (op.type === "FTE") {
    return toYearly(op.ctc)
  }
  return toYearly(op.ppo_ctc) || toYearly(op.stipend)
}

const SLOT_RANK: Record<string, number> = {
  C1: 1,
  C2: 2, C: 2,
  B1: 3,
  B2: 4, B: 4,
  A: 5,
}

export function slotRank(slot: string): number {
  if (slot in SLOT_RANK) return SLOT_RANK[slot]
  const match = slot.match(/^([A-Z])(\d*)$/i)
  if (!match) return 9999
  return 1000 + (match[2] || "9").charCodeAt(0)
}
