export interface LlmProviderOption {
  id: "chatgpt" | "gemini" | "grok" | "claude" | "kimi";
  name: string;
  tagline: string;
  url: string;
  accent: string;
  badge: string;
}

export const EXTERNAL_LLM_PROVIDERS: LlmProviderOption[] = [
  {
    id: "chatgpt",
    name: "ChatGPT",
    tagline: "OpenAI — fast structured daily schedules",
    url: "https://chatgpt.com/",
    accent: "#10a37f",
    badge: "GPT",
  },
  {
    id: "gemini",
    name: "Gemini",
    tagline: "Google — great for study & YouTube resources",
    url: "https://gemini.google.com/app",
    accent: "#38bdf8",
    badge: "GEM",
  },
  {
    id: "grok",
    name: "Grok",
    tagline: "xAI — direct, no-fluff discipline plans",
    url: "https://grok.com/",
    accent: "#e2e8f0",
    badge: "GRK",
  },
  {
    id: "claude",
    name: "Claude",
    tagline: "Anthropic — deep structured JSON planning",
    url: "https://claude.ai/new",
    accent: "#f59e0b",
    badge: "CLD",
  },
  {
    id: "kimi",
    name: "Kimi",
    tagline: "Moonshot AI — long-context study roadmaps",
    url: "https://www.kimi.com/",
    accent: "#a855f7",
    badge: "KMI",
  },
];

export const QUICK_GOAL_TOPICS = [
  "Python",
  "Generative AI",
  "Core Java",
  "DSA & LeetCode",
  "Web Development",
  "System Design",
  "Exam Prep",
  "Deep Reading",
];

export type DeviceMode = "laptop_strict" | "mobile_allowed" | "both";

export interface ParsedAiBlock {
  task_name: string;
  start_time: string;
  end_time: string;
  category: string;
  device_mode: DeviceMode;
  allowed_apps: string[];
  allowed_websites: string[];
  allowed_files: string[];
  mobile_allowed_apps: string[];
  subtasks: string[];
}

export interface ParsedAiPlan {
  plan_name: string;
  summary?: string;
  blocks: ParsedAiBlock[];
}

export interface AiParseResult {
  plans: ParsedAiPlan[];
  error?: string;
}

export function buildSdesMasterPrompt(options: {
  llmName: string;
  selectedTopics?: string[];
  dailyHoursNote?: string;
  customGoal?: string;
  desktopApps?: string[];
  mobileApps?: string[];
  desktopOnly?: boolean;
}): string {
  const desktopOnly = !!options.desktopOnly;
  const topics = (options.selectedTopics || []).filter(Boolean);
  const hours = (options.dailyHoursNote || "").trim();
  const custom = (options.customGoal || "").trim();
  const desktopApps = (options.desktopApps || []).filter(Boolean).slice(0, 80);
  const mobileApps = desktopOnly ? [] : (options.mobileApps || []).filter(Boolean).slice(0, 80);

  const userContextLines: string[] = [];
  if (topics.length > 0) userContextLines.push(`- Topics I want to prepare: ${topics.join(", ")}`);
  if (hours) userContextLines.push(`- My available time: ${hours}`);
  if (custom) userContextLines.push(`- Extra notes: ${custom}`);

  const userContextBlock =
    userContextLines.length > 0
      ? `\nOptional notes the user already provided:\n${userContextLines.join("\n")}\n(Still ask any missing questions about their daily routine, exact time slots, and laptop vs. mobile rules before building plans.)\n`
      : `\nThe user has NOT provided their routine or goals yet — start STEP 1 right now!\n`;

  const inventoryLines: string[] = [];
  inventoryLines.push(`- Default SDES Browser: Google Chrome (chrome.exe / google-chrome)`);
  if (desktopApps.length > 0) {
    inventoryLines.push(`- Desktop Installed Apps (${desktopApps.length}): ${desktopApps.join(", ")}`);
  }
  if (mobileApps.length > 0) {
    inventoryLines.push(`- Mobile Downloaded Apps (${mobileApps.length}): ${mobileApps.join(", ")}`);
  }
  const inventoryBlock = `\nCONNECTED DEVICE APP INVENTORY (choose allowed_apps and mobile_allowed_apps ONLY from these real installed apps — everything else will be strictly blocked by SDES):\n${inventoryLines.join("\n")}\n`;

  return `You are acting as the AI Schedule Coach for the SDES (Strict Discipline Enforcement System) app.

Why I am here:
SDES is an indie focus & distraction-blocking app that does not bundle a paid AI API yet due to budget constraints, so it redirected me here and I chose ${options.llmName} as my core planner.

CRITICAL RULE FOR YOUR FIRST REPLY:
- Do NOT generate a schedule and do NOT output any JSON yet!
- First, greet me briefly, confirm you received my ${desktopOnly ? "Laptop installed apps list" : "connected Laptop + Mobile installed apps list"}, and IMMEDIATELY ask me:
  1. What subjects, skills, or work I want to focus on today/this week
  2. My daily routine & exact available time slots (morning, afternoon, evening, breaks)
${desktopOnly ? "  3. Which websites, tutorials, and documents I need (everything else will be blocked on my laptop and browser)" : "  3. Which sessions require my laptop (where SDES should STRICTLY lock my phone) vs. which sessions allow mobile study"}
- Wait for my answers before proposing any schedule.

STEP 2 — Propose 2 to 3 Different Plans (only AFTER I answer):
- Give me 2 to 3 distinct schedule options in plain, readable text so I can compare, tweak, and pick my favorite plan.

STEP 3 — Final SDES Import JSON (only AFTER I pick a plan):
- Once I choose a plan, output ONE fenced \`\`\`json block matching this exact field schema (replace all <placeholders> with my real plan and pick exact app names from my Connected Device App Inventory below):

\`\`\`json
{
  "schema": "SDES_SCHEDULE_V1",
  "plan_name": "<chosen plan name>",
  "blocks": [
    {
      "task_name": "<block title>",
      "start_time": "HH:mm",
      "end_time": "HH:mm",
      "category": "<Deep Work | Coding | Learning | Review | Break>",
      "device_mode": "${desktopOnly ? "laptop_strict" : "<laptop_strict | mobile_allowed | both>"}",
      "allowed_apps": ["<pick exact desktop apps from inventory>"],
      "allowed_websites": ["<only domains or URLs needed for this block>"],
      "allowed_files": ["<only file names, extensions, or folders needed>"],
      "mobile_allowed_apps": ${desktopOnly ? "[]" : '["<empty [] when laptop_strict, else exact mobile package names from inventory>"]'},
      "subtasks": ["<short milestone 1>", "<short milestone 2>"]
    }
  ]
}
\`\`\`

Schema rules for Step 3:
- Use 24-hour "HH:mm" for "start_time" and "end_time".
- Keep Google Chrome as the default browser when web docs/tutorials are needed.
- ${desktopOnly ? 'This is a LAPTOP-ONLY setup: always use "device_mode": "laptop_strict" and "mobile_allowed_apps": [].' : 'Set "device_mode" to "laptop_strict" whenever the block is laptop-only (keep "mobile_allowed_apps": [] so the phone stays strictly locked), "mobile_allowed" for phone study, or "both".'}
- Pick ONLY the exact apps from the inventory below — SDES blocks every other app automatically.
${inventoryBlock}${userContextBlock}`;
}

function normalizeTimeHHMM(raw: unknown): string {
  const s = String(raw || "").trim();
  // 24h HH:mm or H:mm
  const m24 = s.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (m24) {
    const h = Math.min(23, Math.max(0, parseInt(m24[1], 10)));
    const m = Math.min(59, Math.max(0, parseInt(m24[2], 10)));
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  }
  // 12h h:mm AM/PM
  const m12 = s.match(/^(\d{1,2}):(\d{2})\s*(am|pm)$/i);
  if (m12) {
    let h = parseInt(m12[1], 10);
    const m = Math.min(59, Math.max(0, parseInt(m12[2], 10)));
    const ampm = m12[3].toLowerCase();
    if (ampm === "pm" && h < 12) h += 12;
    if (ampm === "am" && h === 12) h = 0;
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  }
  return "09:00";
}

function normalizeDeviceMode(raw: unknown): DeviceMode {
  const s = String(raw || "").trim().toLowerCase();
  if (
    s === "laptop_strict" ||
    s === "laptop-strict" ||
    s === "laptop" ||
    s === "desktop_only" ||
    s === "desktop_strict"
  ) {
    return "laptop_strict";
  }
  if (s === "mobile_allowed" || s === "mobile-allowed" || s === "mobile" || s === "mobile_ok") {
    return "mobile_allowed";
  }
  return "both";
}

function toStringList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((v) => String(v ?? "").trim())
    .filter((v) => v.length > 0);
}

function parseBlock(raw: Record<string, unknown>): ParsedAiBlock | null {
  const taskName = String(raw.task_name ?? raw.taskName ?? raw.title ?? "").trim();
  if (!taskName) return null;
  const startTime = normalizeTimeHHMM(raw.start_time ?? raw.startTime ?? "09:00");
  const endTime = normalizeTimeHHMM(raw.end_time ?? raw.endTime ?? "10:00");
  const deviceMode = normalizeDeviceMode(raw.device_mode ?? raw.deviceMode);
  const mobileAllowed =
    deviceMode === "laptop_strict"
      ? []
      : toStringList(raw.mobile_allowed_apps ?? raw.mobileAllowedApps);

  return {
    task_name: taskName,
    start_time: startTime,
    end_time: endTime,
    category: String(raw.category ?? "Deep Work").trim() || "Deep Work",
    device_mode: deviceMode,
    allowed_apps: toStringList(raw.allowed_apps ?? raw.allowedApps ?? raw.permitted_apps),
    allowed_websites: toStringList(
      raw.allowed_websites ?? raw.allowedWebsites ?? raw.permitted_urls ?? raw.websites,
    ),
    allowed_files: toStringList(raw.allowed_files ?? raw.allowedFiles ?? raw.files),
    mobile_allowed_apps: mobileAllowed,
    subtasks: toStringList(raw.subtasks ?? raw.tasks),
  };
}

function extractJsonCandidates(input: string): string[] {
  const candidates: string[] = [];
  // 1. All fenced ```json ... ``` or ``` ... ``` blocks
  const fenceRe = /```(?:json)?\s*([\s\S]*?)```/gi;
  let match: RegExpExecArray | null;
  while ((match = fenceRe.exec(input)) !== null) {
    const body = match[1].trim();
    if (body) candidates.push(body);
  }
  // 2. Also scan top-level balanced {...} or [...] objects in case the user pasted raw JSON or prose + JSON
  const trimmed = input.trim();
  if (candidates.length === 0) {
    const firstObj = trimmed.indexOf("{");
    const lastObj = trimmed.lastIndexOf("}");
    if (firstObj !== -1 && lastObj > firstObj) {
      candidates.push(trimmed.slice(firstObj, lastObj + 1));
    }
    const firstArr = trimmed.indexOf("[");
    const lastArr = trimmed.lastIndexOf("]");
    if (firstArr !== -1 && lastArr > firstArr) {
      candidates.push(trimmed.slice(firstArr, lastArr + 1));
    }
  }
  return candidates;
}

function tryJsonParse(raw: string): unknown | null {
  try {
    return JSON.parse(raw);
  } catch {
    // Strip trailing commas before } or ] (common LLM quirk)
    try {
      const cleaned = raw.replace(/,\s*([}\]])/g, "$1");
      return JSON.parse(cleaned);
    } catch {
      return null;
    }
  }
}

/**
 * Fault-tolerant parser for pasted LLM responses.
 * Supports:
 * - Single `SDES_SCHEDULE_V1` JSON object (even surrounded by chat prose / markdown fences)
 * - Multiple fenced plans in one paste (`{ plans: [...] }` or multiple JSON blocks)
 * - Bare array of blocks `[ { task_name, start_time, ... } ]`
 */
export function parseExternalAiSchedule(rawText: string): AiParseResult {
  const text = rawText.trim();
  if (!text) {
    return { plans: [], error: "Paste the JSON schedule from your AI chat first." };
  }

  const candidates = extractJsonCandidates(text);
  const plans: ParsedAiPlan[] = [];

  for (const cand of candidates) {
    const parsed = tryJsonParse(cand);
    if (!parsed || typeof parsed !== "object") continue;

    if (Array.isArray(parsed)) {
      const blocks = parsed
        .filter((x): x is Record<string, unknown> => !!x && typeof x === "object")
        .map(parseBlock)
        .filter((b): b is ParsedAiBlock => b !== null);
      if (blocks.length > 0) {
        plans.push({ plan_name: `AI Plan ${plans.length + 1}`, blocks });
      }
      continue;
    }

    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.plans)) {
      for (let i = 0; i < obj.plans.length; i++) {
        const p = obj.plans[i] as Record<string, unknown>;
        if (!p || typeof p !== "object" || !Array.isArray(p.blocks)) continue;
        const blocks = p.blocks
          .filter((x): x is Record<string, unknown> => !!x && typeof x === "object")
          .map(parseBlock)
          .filter((b): b is ParsedAiBlock => b !== null);
        if (blocks.length > 0) {
          plans.push({
            plan_name: String(p.plan_name ?? p.name ?? `Plan ${i + 1}`),
            summary: p.summary ? String(p.summary) : undefined,
            blocks,
          });
        }
      }
    } else if (Array.isArray(obj.blocks)) {
      const blocks = obj.blocks
        .filter((x): x is Record<string, unknown> => !!x && typeof x === "object")
        .map(parseBlock)
        .filter((b): b is ParsedAiBlock => b !== null);
      if (blocks.length > 0) {
        plans.push({
          plan_name: String(obj.plan_name ?? obj.name ?? `AI Plan ${plans.length + 1}`),
          summary: obj.summary ? String(obj.summary) : undefined,
          blocks,
        });
      }
    }
  }

  if (plans.length === 0) {
    return {
      plans: [],
      error:
        "Could not find a valid SDES_SCHEDULE_V1 JSON block. Ask your LLM to output the final Step 3 JSON block and paste it here.",
    };
  }

  return { plans };
}
