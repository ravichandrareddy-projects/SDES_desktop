/**
 * SDOES (Strict Discipline Obsessed EGO System) — Centralized Firebase Configuration
 *
 * Edit `c:\Users\Admin\Desktop\SDOES\sdes_firebase_config.json` and run
 * `.\apply_firebase_config.ps1` (or edit `src/lib/firebaseConfig.json` directly),
 * OR paste your Firebase config JSON directly inside the SDOES Account / Pairing UI.
 */
import bundledConfig from "./firebaseConfig.json";

export interface SdesFirebaseConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  measurementId: string;
  /** Optional GA4 Measurement Protocol API secret (Firebase Console -> Analytics -> Data Streams -> Measurement Protocol API secrets) */
  analyticsApiSecret?: string;
  /** Optional Google OAuth Web Client ID for 1-click Google Sign-In */
  googleWebClientId?: string;
}

const RUNTIME_STORAGE_KEY = "sdes_firebase_runtime_config_v1";

export const MASTER_CONFIG_HINT_PATH =
  "C:\\Users\\Admin\\Desktop\\SDOES\\sdes_firebase_config.json";

export const DESKTOP_CONFIG_HINT_PATH =
  "C:\\Users\\Admin\\Desktop\\SDOES\\sdes_tm_yes\\src\\lib\\firebaseConfig.json";

function normalizeConfig(raw: Partial<SdesFirebaseConfig> | null | undefined): SdesFirebaseConfig {
  return {
    apiKey: String(raw?.apiKey ?? "").trim(),
    authDomain: String(raw?.authDomain ?? "").trim(),
    projectId: String(raw?.projectId ?? "").trim(),
    storageBucket: String(raw?.storageBucket ?? "").trim(),
    messagingSenderId: String(raw?.messagingSenderId ?? "").trim(),
    appId: String(raw?.appId ?? "").trim(),
    measurementId: String(raw?.measurementId ?? "").trim(),
    analyticsApiSecret: String(raw?.analyticsApiSecret ?? "").trim(),
    googleWebClientId: String(raw?.googleWebClientId ?? "").trim(),
  };
}

export function getBundledFirebaseConfig(): SdesFirebaseConfig {
  return normalizeConfig(bundledConfig as Partial<SdesFirebaseConfig>);
}

export function getRuntimeFirebaseConfig(): SdesFirebaseConfig | null {
  try {
    const raw = localStorage.getItem(RUNTIME_STORAGE_KEY);
    if (!raw) return null;
    return normalizeConfig(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function getEffectiveFirebaseConfig(): SdesFirebaseConfig {
  const runtime = getRuntimeFirebaseConfig();
  const bundled = getBundledFirebaseConfig();
  if (runtime && runtime.apiKey && runtime.projectId) {
    return runtime;
  }
  return bundled;
}

export function isFirebaseConfigured(cfg?: SdesFirebaseConfig): boolean {
  const c = cfg ?? getEffectiveFirebaseConfig();
  return Boolean(
    c.apiKey &&
      c.projectId &&
      !c.apiKey.startsWith("YOUR_") &&
      !c.projectId.startsWith("YOUR_"),
  );
}

/**
 * Parses either raw JSON (`{"apiKey":"..."}`) or a pasted Firebase Console JS snippet
 * (`const firebaseConfig = { apiKey: "...", projectId: "..." };`).
 */
export function parseFirebaseConfigSnippet(input: string): SdesFirebaseConfig | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  // 1. Direct JSON parse
  try {
    const parsed = JSON.parse(trimmed);
    const normalized = normalizeConfig(parsed);
    if (normalized.apiKey && normalized.projectId) return normalized;
  } catch {
    // Fall through to JS object snippet extractor
  }

  // 2. Extract key: "value" pairs from Firebase Console JS snippet
  const keys: (keyof SdesFirebaseConfig)[] = [
    "apiKey",
    "authDomain",
    "projectId",
    "storageBucket",
    "messagingSenderId",
    "appId",
    "measurementId",
    "analyticsApiSecret",
    "googleWebClientId",
  ];
  const out: Partial<SdesFirebaseConfig> = {};
  for (const k of keys) {
    const re = new RegExp(`["']?${k}["']?\\s*:\\s*["']([^"']+)["']`);
    const m = trimmed.match(re);
    if (m?.[1]) {
      out[k] = m[1].trim();
    }
  }
  const normalized = normalizeConfig(out);
  if (normalized.apiKey && normalized.projectId) return normalized;
  return null;
}

export function saveRuntimeFirebaseConfig(config: SdesFirebaseConfig): void {
  localStorage.setItem(RUNTIME_STORAGE_KEY, JSON.stringify(normalizeConfig(config)));
}

export function clearRuntimeFirebaseConfig(): void {
  localStorage.removeItem(RUNTIME_STORAGE_KEY);
}
