import { useState, useEffect } from "react"
import { Switch } from "@base-ui/react/switch"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import {
  defaultNotificationPreferences,
  type NotificationPreferences,
} from "@/types/notification"
import { useNotificationPreferences } from "@/hooks/use-notification-preferences"

const HOURS_OPTIONS = [
  { value: 1, label: "1 hour" },
  { value: 2, label: "2 hours" },
  { value: 6, label: "6 hours" },
  { value: 12, label: "12 hours" },
  { value: 24, label: "24 hours" },
  { value: 48, label: "48 hours" },
]

interface Props {
  onClose: () => void
}

export function NotificationPreferences({ onClose }: Props) {
  const { preferences: savedPrefs, updatePreferences } =
    useNotificationPreferences()
  const [prefs, setPrefs] = useState<NotificationPreferences>(
    defaultNotificationPreferences()
  )
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    setPrefs(savedPrefs)
  }, [savedPrefs])

  function handleSave() {
    setSaving(true)
    updatePreferences(prefs).finally(() => {
      setSaving(false)
      onClose()
    })
  }

  function toggleHours(hours: number) {
    setPrefs((prev) => {
      const current = prev.deadlineReminders.hoursBefore
      const next = current.includes(hours)
        ? current.filter((h) => h !== hours)
        : [...current, hours].sort((a, b) => a - b)
      return {
        ...prev,
        deadlineReminders: {
          ...prev.deadlineReminders,
          hoursBefore: next.length > 0 ? next : [24],
        },
      }
    })
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between">
        <Label htmlFor="newPlacements" className="text-foreground">
          New placement notifications
        </Label>
        <Switch.Root
          id="newPlacements"
          checked={prefs.newPlacements}
          onCheckedChange={(checked: boolean) =>
            setPrefs((prev) => ({ ...prev, newPlacements: checked }))
          }
          className={cn(
            "flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring/40",
            prefs.newPlacements
              ? "bg-blue-500"
              : "bg-border"
          )}
        >
          <Switch.Thumb className="block size-4 rounded-full bg-white shadow-sm transition-transform data-checked:translate-x-3.5" />
        </Switch.Root>
      </div>

      <div className="flex items-center justify-between">
        <Label htmlFor="updates" className="text-foreground">
          Placement updates
        </Label>
        <select
          id="updates"
          value={prefs.updates}
          onChange={(e) =>
            setPrefs((prev) => ({
              ...prev,
              updates: e.target.value as NotificationPreferences["updates"],
            }))
          }
          className="h-7 rounded-lg border border-border bg-background px-2 text-xs text-foreground outline-none transition-colors focus-visible:border-blue-500/50 focus-visible:ring-2 focus-visible:ring-blue-500/20"
        >
          <option value="all">All updates</option>
          <option value="applied_only">Applied only</option>
          <option value="none">None</option>
        </select>
      </div>

      <div className="border-t border-border/40" />

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <Label htmlFor="deadlineReminders" className="text-foreground">
            Deadline reminders
          </Label>
          <Switch.Root
            id="deadlineReminders"
            checked={prefs.deadlineReminders.enabled}
            onCheckedChange={(checked: boolean) =>
              setPrefs((prev) => ({
                ...prev,
                deadlineReminders: {
                  ...prev.deadlineReminders,
                  enabled: checked,
                },
              }))
            }
            className={cn(
              "flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring/40",
              prefs.deadlineReminders.enabled
                ? "bg-blue-500"
                : "bg-border"
            )}
          >
            <Switch.Thumb className="block size-4 rounded-full bg-white shadow-sm transition-transform data-checked:translate-x-3.5" />
          </Switch.Root>
        </div>

        {prefs.deadlineReminders.enabled && (
          <div className="flex flex-wrap gap-1.5">
            {HOURS_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => toggleHours(opt.value)}
                className={cn(
                  "rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors",
                  prefs.deadlineReminders.hoursBefore.includes(opt.value)
                    ? "border-blue-500/40 bg-blue-500/10 text-blue-500 dark:text-blue-300"
                    : "border-border text-muted-foreground hover:border-foreground/20"
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex justify-end gap-2 pt-2">
        <Button variant="outline" size="sm" onClick={onClose}>
          Cancel
        </Button>
        <Button size="sm" onClick={handleSave} disabled={saving}>
          {saving ? "Saving..." : "Save"}
        </Button>
      </div>
    </div>
  )
}
