import { defineSecret } from "firebase-functions/params"

export const GMAIL_CLIENT_ID = defineSecret("GMAIL_CLIENT_ID")
export const GMAIL_CLIENT_SECRET = defineSecret("GMAIL_CLIENT_SECRET")
export const GMAIL_REFRESH_TOKEN = defineSecret("GMAIL_REFRESH_TOKEN")
export const GEMINI_API_KEY = defineSecret("GEMINI_API_KEY")
