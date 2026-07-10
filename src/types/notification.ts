export interface DeadlineReminderPreferences {
  enabled: boolean
  hoursBefore: number[]
}

export interface NotificationPreferences {
  newPlacements: boolean
  updates: "all" | "applied_only" | "none"
  deadlineReminders: DeadlineReminderPreferences
}

export interface StoredNotification {
  id: string
  title: string
  body: string
  type: "new_placement" | "update_placement" | "deadline_reminder"
  placementId?: string
  company?: string
  role?: string
  read: boolean
  timestamp: number
}

export function defaultNotificationPreferences(): NotificationPreferences {
  return {
    newPlacements: true,
    updates: "all",
    deadlineReminders: {
      enabled: true,
      hoursBefore: [24, 6, 2],
    },
  }
}
