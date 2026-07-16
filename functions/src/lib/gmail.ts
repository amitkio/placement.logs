import { google } from "googleapis"
import { logger } from "firebase-functions"
import { GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN } from "./secrets"

let cachedGmail: ReturnType<typeof google.gmail> | null = null

async function createGmailClient() {
  const auth = new google.auth.OAuth2(
    GMAIL_CLIENT_ID.value(),
    GMAIL_CLIENT_SECRET.value(),
    "https://developers.google.com/oauthplayground"
  )
  auth.setCredentials({ refresh_token: GMAIL_REFRESH_TOKEN.value() })
  return google.gmail({ version: "v1", auth })
}

export async function getGmailClient() {
  if (!cachedGmail) {
    cachedGmail = await createGmailClient()
  }
  return cachedGmail
}

export const PENDING_LABEL_NAME = "Placement Cell/Pending"
export const PROCESSED_LABEL_NAME = "Placement Cell/Processed"

export async function ensureLabel(name: string): Promise<string> {
  const gmail = await getGmailClient()
  const { data } = await gmail.users.labels.list({ userId: "me" })
  const existing = data.labels?.find(l => l.name === name)
  if (existing?.id) return existing.id
  const created = await gmail.users.labels.create({
    userId: "me",
    requestBody: { name, labelListVisibility: "labelShow", messageListVisibility: "show" },
  })
  return created.data.id!
}

export async function gmailCall<T>(fn: (gmail: ReturnType<typeof google.gmail>) => Promise<T>): Promise<T> {
  const gmail = await getGmailClient()
  try {
    return await fn(gmail)
  } catch (err: any) {
    if (err.code === 401 || err.message?.includes("invalid_grant")) {
      logger.error("GMAIL OAUTH TOKEN INVALID — manual rotation required", { err })
      cachedGmail = null
    }
    throw err
  }
}
