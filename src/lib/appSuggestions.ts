import type { InstalledAppRow } from "./tauriApi";

export interface TaskAppSuggestions {
  taskCategoryLabel: string;
  suggestedApps: InstalledAppRow[];
  otherApps: InstalledAppRow[];
  suggestedUrls: string[];
}

interface IntentRule {
  label: string;
  taskKeywords: string[];
  appKeywords: string[];
  categories: string[];
  urls: string[];
}

const INTENT_RULES: IntentRule[] = [
  {
    label: "Programming & Development",
    taskKeywords: ["python", "code", "coding", "program", "dev", "web", "react", "typescript", "rust", "java", "api", "dsa", "algorithm", "software", "ml", "ai", "machine learning", "data"],
    appKeywords: ["code", "vscode", "visual studio", "pycharm", "intellij", "idea", "webstorm", "sublime", "notepad++", "cursor", "windsurf", "kate", "gedit", "gnome-text-editor", "python", "anaconda", "jupyter", "terminal", "gnome-terminal", "konsole", "kitty", "alacritty", "ptyxis", "wt", "cmd", "powershell", "git", "postman", "docker", "chrome", "google-chrome", "chromium", "firefox", "msedge", "notepad"],
    categories: ["development", "browser"],
    urls: ["docs.python.org", "github.com", "stackoverflow.com", "google.com", "youtube.com"],
  },
  {
    label: "Study, Reading & Notes",
    taskKeywords: ["study", "read", "book", "exam", "lecture", "notes", "research", "writing", "report", "assignment", "paper", "math", "course"],
    appKeywords: ["notion", "obsidian", "word", "winword", "onenote", "acrobat", "sumatra", "foxit", "evince", "okular", "document viewer", "notepad", "gnome-text-editor", "gedit", "kate", "calc", "gnome-calculator", "chrome", "google-chrome", "chromium", "msedge", "firefox", "anki", "libreoffice"],
    categories: ["office", "productivity", "education", "browser"],
    urls: ["scholar.google.com", "google.com", "youtube.com", "en.wikipedia.org"],
  },
  {
    label: "Design & Creative",
    taskKeywords: ["design", "ui", "ux", "figma", "edit", "video", "photo", "render", "draw", "3d", "graphic"],
    appKeywords: ["figma", "photoshop", "illustrator", "blender", "canva", "gimp", "inkscape", "krita", "kdenlive", "premiere", "davinci", "mspaint", "paint", "chrome", "google-chrome", "firefox", "msedge"],
    categories: ["design", "media", "browser"],
    urls: ["figma.com", "youtube.com", "google.com"],
  },
  {
    label: "Meetings & Planning",
    taskKeywords: ["meeting", "call", "sync", "review", "team", "plan", "planning", "standup", "interview"],
    appKeywords: ["teams", "zoom", "slack", "outlook", "thunderbird", "notion", "chrome", "google-chrome", "firefox", "msedge", "notepad"],
    categories: ["communication", "office", "productivity", "browser"],
    urls: ["calendar.google.com", "google.com"],
  },
];

function scoreAppForTask(app: InstalledAppRow, taskLower: string, matchedRule: IntentRule | null): number {
  const display = (app.displayName || "").toLowerCase();
  const exe = (app.exeName || "").toLowerCase();
  const cat = (app.category || "").toLowerCase();
  if (cat === "system" || cat === "game") return -1;

  let score = 0;
  // Direct name match if user literally wrote the app's name inside their task title
  const words = taskLower.split(/\s+/).filter(w => w.length >= 3);
  for (const w of words) {
    if (display.includes(w) || exe.includes(w)) {
      score += 50;
    }
  }

  if (matchedRule) {
    if (matchedRule.appKeywords.some(kw => display.includes(kw) || exe.includes(kw))) {
      score += 20;
    }
    if (matchedRule.categories.includes(cat)) {
      score += 8;
    }
  } else if (["development", "office", "browser", "design"].includes(cat)) {
    score += 4;
  }

  return score;
}

/**
 * Matches a task name against real installed desktop apps on this laptop
 * and recommends the most relevant apps & study URLs for scheduling.
 */
export function suggestResourcesForTask(
  taskName: string,
  installedApps: InstalledAppRow[],
): TaskAppSuggestions {
  const lower = taskName.trim().toLowerCase();

  if (lower.includes("break") || lower.includes("lunch") || lower.includes("rest")) {
    return {
      taskCategoryLabel: "Break / Recharge",
      suggestedApps: [],
      otherApps: installedApps,
      suggestedUrls: [],
    };
  }

  const matchedRule =
    INTENT_RULES.find(r => r.taskKeywords.some(kw => lower.includes(kw))) ?? null;

  const scored = installedApps
    .map(app => ({ app, score: scoreAppForTask(app, lower, matchedRule) }))
    .filter(x => x.score >= 0)
    .sort((a, b) => b.score - a.score || (a.app.displayName || "").localeCompare(b.app.displayName || ""));

  const suggestedApps = scored.filter(x => x.score >= 15).slice(0, 8).map(x => x.app);
  const pickedSet = new Set(suggestedApps.map(a => a.exeName.toLowerCase()));

  // Fallback top productivity apps if no specific rule matched
  const finalSuggested = suggestedApps.length > 0
    ? suggestedApps
    : scored.filter(x => x.score > 0).slice(0, 6).map(x => x.app);

  finalSuggested.forEach(a => pickedSet.add(a.exeName.toLowerCase()));
  const otherApps = installedApps.filter(a => !pickedSet.has((a.exeName || "").toLowerCase()));

  let suggestedUrls = matchedRule ? [...matchedRule.urls] : ["google.com", "youtube.com"];
  if (lower.includes("python") && !suggestedUrls.includes("docs.python.org")) {
    suggestedUrls.unshift("docs.python.org");
  }
  if ((lower.includes("web") || lower.includes("react") || lower.includes("js")) && !suggestedUrls.includes("developer.mozilla.org")) {
    suggestedUrls.unshift("developer.mozilla.org");
  }
  if (lower.includes("ml") || lower.includes("machine learning")) {
    suggestedUrls = ["scikit-learn.org", "kaggle.com", "colab.research.google.com", "youtube.com"];
  }

  return {
    taskCategoryLabel: matchedRule?.label ?? "General Focus Work",
    suggestedApps: finalSuggested,
    otherApps,
    suggestedUrls,
  };
}
