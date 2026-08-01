import { logger } from "firebase-functions"
import { z } from "zod"
import { GEMINI_API_KEY } from "./secrets"
import type { GeminiResult, CandidateUrl } from "./types"
import { firestore } from "./admin"

const compensationSchema = z.object({
  min: z.number().nullable().optional().transform(v => v ?? null),
  max: z.number().nullable().optional().transform(v => v ?? null),
  interval: z.enum(["monthly", "yearly"]).nullable().optional().catch(null),
}).nullable().optional().transform(v => v ?? null)

const geminiResponseSchema = z.object({
  is_opportunity: z.boolean().optional().transform(v => v ?? false),
  is_update: z.boolean().optional().transform(v => v ?? false),
  matched_placement_id: z.string().optional().transform(v => v ?? ""),
  company: z.string().optional().transform(v => v ?? ""),
  role: z.string().optional().transform(v => v?.trim() || "Role not specified"),
  type: z.enum(["FTE", "Internship"]).optional().catch("FTE"),
  stipend: compensationSchema,
  ctc: compensationSchema,
  ppo_ctc: compensationSchema,
  location: z.string().optional().transform(v => v ?? ""),
  slot: z.string().optional().transform(v => v ?? ""),
  cgpa: z.number().nullable().optional().transform(v => v ?? null),
  branches: z.array(z.string()).optional().transform(v => {
    if (!v) return []
    const allowed = new Set(["CSE", "CSBS", "ME", "EEE", "ECE", "EV", "EBE", "ALL"])
    return v
      .map(b => b.trim().toUpperCase())
      .filter(b => allowed.has(b))
  }),
  backlogs: z.number().nullable().optional().transform(v => v ?? null),
  form_urls: z.array(z.object({ label: z.string(), url: z.string() })).optional().transform(v => v ?? []),
  deadline: z.string().optional().transform(v => v ?? ""),
  notes: z.string().optional().transform(v => v ?? ""),
  update_notes: z.string().optional().transform(v => v ?? ""),
})

function isUsefulUrl(url: string): boolean {
  const lower = url.toLowerCase()
  if (!/^https?:\/\//i.test(url)) return false
  if (lower.includes("unsubscribe") || lower.includes("manage_preferences")) return false
  if (/\.(png|jpe?g|gif|svg|webp|bmp|ico)(\?|$|#)/i.test(lower)) return false
  return true
}

export function extractCandidateUrls(htmlBody: string | null, plainBody: string | null): CandidateUrl[] {
  const candidates: CandidateUrl[] = []
  const seen = new Set<string>()
  const index = /* count */ (function* () { let i = 1; while (true) yield i++ })()

  const addCandidate = (url: string, anchorText: string) => {
    if (!url) return
    const trimmed = url.trim()
    if (seen.has(trimmed) || !isUsefulUrl(trimmed)) return
    seen.add(trimmed)
    candidates.push({ index: index.next().value, url: trimmed, anchorText: anchorText.replace(/\s+/g, " ").trim() })
  }

  if (htmlBody) {
    const anchorRegex = /<a\s+[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi
    let match
    while ((match = anchorRegex.exec(htmlBody)) !== null) {
      const inner = match[2].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim()
      addCandidate(match[1], inner)
    }
  }

  if (plainBody) {
    const urlRegex = /https?:\/\/[^\s<>"')]+/g
    let match
    while ((match = urlRegex.exec(plainBody)) !== null) addCandidate(match[0], "")
  }

  return candidates
}

function validateFormUrls(
  result: any, candidateUrls: CandidateUrl[], emailBody: string
): any {
  if (!result || !Array.isArray(result.form_urls)) return result
  if (candidateUrls.length === 0 && result.form_urls.length > 0) {
    result.form_urls = []
    return result
  }
  const candidateSet = new Set(candidateUrls.map(c => c.url))
  result.form_urls = (result.form_urls as any[]).filter((entry: any) =>
    candidateSet.has(entry.url) || emailBody.includes(entry.url)
  )
  return result
}

function repairTruncatedJson(str: string): string {
  let s = str.trim()
  const quoteCount = (s.match(/"/g) || []).length
  if (quoteCount % 2 !== 0) {
    s += '"'
  }
  let openBraces = (s.match(/\{/g) || []).length - (s.match(/\}/g) || []).length
  let openBrackets = (s.match(/\[/g) || []).length - (s.match(/\]/g) || []).length

  while (openBrackets > 0) { s += "]"; openBrackets-- }
  while (openBraces > 0) { s += "}"; openBraces-- }

  return s
}

function cleanAndParseJson(rawText: string): any {
  let cleaned = rawText.trim()
  if (cleaned.startsWith("```")) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim()
  }

  // Pre-clean any hallucinated runaway digit sequences (10+ digits) by collapsing to 0
  cleaned = cleaned.replace(/\d{10,}/g, "0")

  try {
    return JSON.parse(cleaned)
  } catch (firstErr) {
    // Fallback 1: Replace unescaped control characters (newlines, tabs)
    const sanitized = cleaned
      .replace(/[\r\n]+/g, " ")
      .replace(/\t/g, " ")

    try {
      return JSON.parse(sanitized)
    } catch (secondErr) {
      // Fallback 2: Attempt auto-repair of truncated JSON
      try {
        const repaired = repairTruncatedJson(sanitized)
        return JSON.parse(repaired)
      } catch (thirdErr) {
        logger.error("Failed to parse Gemini JSON output", {
          error: firstErr instanceof Error ? firstErr.message : String(firstErr),
          rawSnippet: rawText.slice(0, 1000),
        })
        throw new Error(`Gemini JSON parsing failed: ${firstErr instanceof Error ? firstErr.message : String(firstErr)}`)
      }
    }
  }
}

export async function parseEmailWithGemini(
  activePlacements: Array<{ id: string; company: string; role: string }>,
  emailBody: string,
  candidateUrls: CandidateUrl[],
  knownThreadPlacement?: { id: string; company: string; role: string }
): Promise<GeminiResult> {
  const apiKey = GEMINI_API_KEY.value()
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${apiKey}`

  const activeContext = activePlacements.map(p => ({ id: p.id, company: p.company, role: p.role }))

  const systemInstruction = [
    "You are an AI parser for a university placement opportunity tracker dashboard.",
    "Your job is to read the raw body text of an incoming placement email and emit a single JSON object matching the responseSchema exactly.",
    "",
    "## FIELD DEFINITIONS",
    "1. is_opportunity: Set to true ONLY if the email is about a specific company recruitment drive, job/internship posting, test/interview schedule, shortlist, or update for a company placement. Set to false for general placement cell notices, preparation materials or repositories (e.g. Prabandha, study drives), webinars, resume tips, or any email that lacks a specific company hiring context. NEVER set is_opportunity to true if there is no specific company associated with the email.",
    "2. update_notes: When is_update is true, write a clear, concise summary (1-3 sentences or key-value pairs) synthesizing all new details from the email. For schedules/tables (e.g. test dates, PPT, interviews), extract the key events clearly (e.g., 'Coding Test: 22nd July 2026 | Pre Placement Talk: 27th July 2026'). NEVER output generic phrases like 'Update received' or raw unparsed table blocks.",
    "",
    "## 🚨 CRITICAL: DETECTING UPDATES (is_update & matched_placement_id) 🚨",
    "1. ALWAYS read the 'Active Placements Context' array at the very bottom of this prompt.",
    "2. Determine if the email is a follow-up/update to an EXISTING opportunity, or a completely NEW opportunity.",
    "3. MATCHING: Set `is_update: true` and `matched_placement_id` ONLY if the email is clearly an update for the EXACT same company AND role. Do NOT match just because the company is the same if it's a completely different role or a new hiring drive.",
    "4. If there are multiple active placements for the same company (e.g. one for FTE, one for Intern), you must carefully pick the correct `id` that matches the role/context of the email.",
    "5. If it is a NEW opportunity, set `is_update: false` and `matched_placement_id: \"\"`.",
    "",
    "## 🚨 CRITICAL: COMPENSATION & NUMBER LIMITS (ctc, stipend, ppo_ctc) 🚨",
    "1. DO NOT HALLUCINATE RUNAWAY ZEROS. Never output a string of repeating zeros like 6000000000000000. If you output a number with more than 8 digits, the system will CRASH.",
    "2. Convert LPA/Lakhs to an actual 6 or 7 digit integer INR: 6 LPA = 600000. 12.5 LPA = 1250000. Do NOT append unnecessary zeros.",
    "3. If compensation is NOT explicitly mentioned in the email (e.g., an email just announcing a test schedule), you MUST leave 'ctc', 'stipend', and 'ppo_ctc' entirely NULL. Do not attempt to guess or output compensation for updates unless new figures are announced.",
    "4. For FTE, populate 'ctc' (stipend/ppo_ctc null). For Internship WITHOUT PPO, populate 'stipend' (ctc/ppo_ctc null). For Internship WITH PPO, populate 'stipend' and 'ppo_ctc' (ctc null).",
    "5. If a single fixed value is given (not a range), set BOTH 'min' and 'max' to that value.",
    "6. Default 'stipend.interval' to 'monthly' if not specified. Default 'ctc.interval' and 'ppo_ctc.interval' to 'yearly' if not specified.",
    "",
    "## BRANCHES GUIDELINES",
    "1. Under the 'branches' field, list only the eligible branches from the allowed list: 'CSE', 'CSBS', 'ME', 'EEE', 'ECE', 'EV', 'EBE'.",
    "2. If the opportunity is open to all branches, use 'ALL'. Do not invent other branch names.",
    "",
    "## EMPLOYMENT TYPE CLASSIFICATION",
    "1. Set type to 'Internship' whenever the email says internship or intern. Trainee/apprenticeship wording, a fixed duration, or monthly pay are supporting signals, but inspect the email carefully because they can also occur in fixed-term employment.",
    "2. Set type to 'FTE' only when the email explicitly describes a full-time, permanent, graduate-engineer, or regular employment role. Do not classify a role as FTE merely because it has a job title or compensation.",
    "3. If the email explicitly says Intern or Internship anywhere, type MUST be 'Internship', even if the message also uses words such as post, offer, or recruitment drive.",
    "",
    "## THREAD UPDATE CONTEXT",
    "1. If KNOWN THREAD PLACEMENT is supplied below, this email belongs to that placement. Set is_opportunity and is_update to true, even when this individual message contains only a deadline, schedule, shortlist, or other incremental update.",
    "2. For a known thread update, extract every changed field from the latest message. Do not require the company or role to be repeated in the message; use the supplied placement context only to identify the update.",
    "",
    "## ROLE EXTRACTION",
    "1. The role field is mandatory for every opportunity and must never be an empty string. Read labelled sections such as Post, Position, Role, Designation, or Job Title, including indented Markdown lines and bullet lists below those labels.",
    "2. When an email lists multiple roles for one drive, preserve every role in role as one concise slash-separated string. Example: 'Full Stack Developer Intern / Machine Learning / Computer Vision Intern'.",
    "3. Do not move explicit job titles into notes while leaving role empty. Notes are only for supporting information that does not fit another structured field.",
    "4. If no role is stated anywhere, use 'Role not specified' rather than an empty string.",
    "",
    "## HARD RULES",
    "1. NO FABRICATION. For every field, if the value is not explicitly present in the email or in the CANDIDATE URLS list, use the schema default.",
    "2. URL HANDLING. For every entry in form_urls, copy the url string verbatim from CANDIDATE URLS. Never invent.",
    "3. OUTPUT FORMAT. Respond with valid JSON object only. No markdown fences. Ensure all quotes within strings are properly escaped.",
    "4. CONCISE NOTES. Keep 'notes' and 'update_notes' concise (under 300 characters). Do NOT dump raw email text or HTML into notes.",
    "",
    "Known Thread Placement: " + JSON.stringify(knownThreadPlacement ?? null),
    "Active Placements Context: " + JSON.stringify(activeContext),
  ].join("\n")

  const candidateBlock = candidateUrls.length > 0
    ? "CANDIDATE URLS:\n" + candidateUrls.map(c => `[${c.index}] ${c.url}`).join("\n") + "\n\n"
    : "CANDIDATE URLS: (none extracted)\n\n"

  const compProp = {
    type: "OBJECT",
    properties: {
      min: { type: "NUMBER", description: "Standard amount in INR integer. E.g. 600000 for 6 LPA" },
      max: { type: "NUMBER", description: "Standard amount in INR integer. E.g. 600000 for 6 LPA" },
      interval: { type: "STRING", enum: ["monthly", "yearly"] },
    },
  }

  const payload = {
    contents: [{ parts: [{ text: candidateBlock + "Parse the following placement email:\n\n" + emailBody }] }],
    systemInstruction: { parts: [{ text: systemInstruction }] },
    generationConfig: {
      responseMimeType: "application/json",
      maxOutputTokens: 2048,
      responseSchema: {
        type: "OBJECT",
        properties: {
          is_opportunity: { type: "BOOLEAN" },
          is_update: { type: "BOOLEAN" },
          matched_placement_id: { type: "STRING" },
          company: { type: "STRING" },
          role: { type: "STRING" },
          type: { type: "STRING", enum: ["FTE", "Internship"] },
          stipend: compProp,
          ctc: compProp,
          ppo_ctc: compProp,
          location: { type: "STRING" },
          slot: { type: "STRING" },
          cgpa: { type: "NUMBER" },
          branches: { type: "ARRAY", items: { type: "STRING", enum: ["CSE", "CSBS", "ME", "EEE", "ECE", "EV", "EBE", "ALL"] } },
          backlogs: { type: "INTEGER" },
          form_urls: {
            type: "ARRAY",
            items: {
              type: "OBJECT",
              properties: { label: { type: "STRING" }, url: { type: "STRING" } },
              required: ["label", "url"],
            },
          },
          deadline: { type: "STRING" },
          notes: { type: "STRING" },
          update_notes: { type: "STRING" },
        },
        required: [
          "is_opportunity", "is_update", "matched_placement_id", "company", "role", "type",
        ],
      },
    },
  }

  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  })

  if (!response.ok) {
    throw new Error(`Gemini API call failed: ${response.status} ${await response.text()}`)
  }

  const responseJson: any = await response.json()
  if (!responseJson.candidates?.[0]?.content?.parts?.[0]?.text) {
    throw new Error("Gemini API returned no candidates: " + JSON.stringify(responseJson))
  }

  const outputText = responseJson.candidates[0].content.parts[0].text
  const jsonParsed = cleanAndParseJson(outputText)
  const parsed = validateFormUrls(jsonParsed, candidateUrls, emailBody)

  return geminiResponseSchema.parse(parsed) as GeminiResult
}
