import {
  createContext, useContext, useState, useEffect, useCallback, useRef, type ReactNode,
} from "react";
import { invoke } from "@tauri-apps/api/core";
import { getSystemSettings, updateSystemSetting, inTauriShell } from "../lib/tauriApi";

const IS_TESTING_BUILD = import.meta.env.VITE_APP_CHANNEL === "testing";
const CUSTOM_BG_STORAGE_KEY = "sdes_custom_bg_dataurl";
const TESTER_LOG_STORAGE_KEY = "sdes_tester_changes_v1";

export interface TesterChangeEntry {
  key: string;
  value: string;
  updatedAt: string;
}

export interface TesterChangesSnapshot {
  app: string;
  exportedAt: string;
  activeTheme: string;
  latestValues: Record<string, string>;
  history: TesterChangeEntry[];
}

/* ─────────────────────────────────────────────
   Theme Catalogue
───────────────────────────────────────────── */
export interface ThemeOption {
  id: string;
  label: string;
  preview: string;
  accent: string;
}

export const THEME_OPTIONS: ThemeOption[] = [
  { id: "greenForest",     label: "Green Forest",     preview: "linear-gradient(135deg, #071f14, #14532d, #22c55e)", accent: "#4ade80" },
  { id: "aurora_night",    label: "Aurora Night",     preview: "linear-gradient(135deg, #04091a, #0e3a5c, #06b6d4)", accent: "#22d3ee" },
  { id: "galaxy",          label: "Galaxy",           preview: "linear-gradient(135deg, #09061f, #3b0764, #a855f7)", accent: "#c084fc" },
  { id: "seabath",         label: "Sea Bath",         preview: "linear-gradient(135deg, #041524, #0c4a6e, #0ea5e9)", accent: "#38bdf8" },
  { id: "skinPlain",       label: "Carbon Matte",     preview: "linear-gradient(135deg, #161413, #292524, #78716c)", accent: "#e89b6e" },
  { id: "light",           label: "Nordic Frost",     preview: "linear-gradient(135deg, #0f172a, #1e3a5f, #7dd3fc)", accent: "#38bdf8" },
  { id: "crimsonNight",    label: "Crimson Ember",    preview: "linear-gradient(135deg, #140507, #4c0519, #e11d48)", accent: "#fb7185" },
  { id: "midnightGold",    label: "Midnight Gold",    preview: "linear-gradient(135deg, #080b18, #271f09, #d97706)", accent: "#fbbf24" },
  { id: "cyberpunkNeon",   label: "Cyberpunk Neon",   preview: "linear-gradient(135deg, #0d0221, #4a044e, #ec4899)", accent: "#f472b6" },
  { id: "synthwaveSunset", label: "Synthwave Sunset", preview: "linear-gradient(135deg, #1a0b2e, #6d28d9, #fb923c)", accent: "#fdba74" },
  { id: "royalEmerald",    label: "Obsidian Emerald", preview: "linear-gradient(135deg, #020806, #064e3b, #10b981)", accent: "#34d399" },
  { id: "arcticSlate",     label: "Arctic Slate",     preview: "linear-gradient(135deg, #0c1220, #1e293b, #60a5fa)", accent: "#93c5fd" },
];

export const DEFAULT_APPEARANCE = {
  themeId: "greenForest",
  fontId: "rajdhani",
  bgId: "aurora",
  borderRadius: 16,
  subtextColor: "#cbd5e1",
  glassStyle: "liquid" as const,
  glassBlur: 16,
  glassOpacity: 42,
  glassTint: "#0a1f12",
  titleColor: "#ffffff",
  headingColor: "#ffffff",
  titlebarBgColor: "transparent",
  sidebarTextColor: "#bbf7d0",
  tabActiveColor: "#4ade80",
  tabTextColor: "#e2e8f0",
  accentColor: "#22c55e",
};

export const AURORA_DEFAULTS = {
  ...DEFAULT_APPEARANCE,
};

export const THEME_DEFAULTS: Record<string, { titlebarBg: string; sidebarText: string; tabActiveColor: string; tabTextColor: string; glassTint: string }> = {
  aurora_night:    { titlebarBg: "transparent", sidebarText: "#94a3b8", tabActiveColor: "#22d3ee", tabTextColor: "#cbd5e1", glassTint: "#0d1626" },
  skinPlain:       { titlebarBg: "transparent", sidebarText: "#b8a89f", tabActiveColor: "#e89b6e", tabTextColor: "#c7b9b0", glassTint: "#201c1a" },
  galaxy:          { titlebarBg: "transparent", sidebarText: "#d8b4fe", tabActiveColor: "#c084fc", tabTextColor: "#cbd5e1", glassTint: "#120c2d" },
  seabath:         { titlebarBg: "transparent", sidebarText: "#a5f3fc", tabActiveColor: "#22d3ee", tabTextColor: "#cbd5e1", glassTint: "#051d30" },
  greenForest:     { titlebarBg: "transparent", sidebarText: "#bbf7d0", tabActiveColor: "#4ade80", tabTextColor: "#e2e8f0", glassTint: "#0a1f12" },
  light:           { titlebarBg: "transparent", sidebarText: "#e2e8f0", tabActiveColor: "#38bdf8", tabTextColor: "#e2e8f0", glassTint: "#0f1e35" },
  crimsonNight:    { titlebarBg: "transparent", sidebarText: "#fecdd3", tabActiveColor: "#fb7185", tabTextColor: "#ffe4e6", glassTint: "#22070d" },
  midnightGold:    { titlebarBg: "transparent", sidebarText: "#fde68a", tabActiveColor: "#fbbf24", tabTextColor: "#fef3c7", glassTint: "#1b1508" },
  cyberpunkNeon:   { titlebarBg: "transparent", sidebarText: "#f5d0fe", tabActiveColor: "#f472b6", tabTextColor: "#fae8ff", glassTint: "#1b0629" },
  synthwaveSunset: { titlebarBg: "transparent", sidebarText: "#fed7aa", tabActiveColor: "#fb923c", tabTextColor: "#ffedd5", glassTint: "#23102d" },
  royalEmerald:    { titlebarBg: "transparent", sidebarText: "#a7f3d0", tabActiveColor: "#34d399", tabTextColor: "#d1fae5", glassTint: "#041610" },
  arcticSlate:     { titlebarBg: "transparent", sidebarText: "#bfdbfe", tabActiveColor: "#60a5fa", tabTextColor: "#dbeafe", glassTint: "#111c2f" },
};

/* ─────────────────────────────────────────────
   Font Catalogue  (10 popular fonts)
───────────────────────────────────────────── */
export interface FontOption {
  id: string;
  label: string;
  family: string;         // value used in CSS font-family
  preview: string;        // sample text rendered in that font
  category: "sans" | "mono" | "display";
}
export const FONT_OPTIONS: FontOption[] = [
  { id: "alegreya",    label: "Alegreya",          family: "'Alegreya', serif",               preview: "Aa Bb 01", category: "display" },
  { id: "baskerville", label: "Baskerville",       family: "'Baskerville', serif",            preview: "Aa Bb 01", category: "display" },
  { id: "courier",     label: "Courier Prime",     family: "'Courier Prime', monospace",      preview: "Aa Bb 01", category: "mono" },
  { id: "dm",          label: "DM Sans",           family: "'DM Sans', sans-serif",           preview: "Aa Bb 01", category: "sans" },
  { id: "exo",         label: "Exo 2",             family: "'Exo 2', sans-serif",             preview: "Aa Bb 01", category: "sans" },
  { id: "fira",        label: "Fira Code",         family: "'Fira Code', monospace",          preview: "Aa Bb 01", category: "mono" },
  { id: "georgia",     label: "Georgia",           family: "Georgia, serif",                  preview: "Aa Bb 01", category: "display" },
  { id: "helvetica",   label: "Helvetica Neue",    family: "'Helvetica Neue', sans-serif",    preview: "Aa Bb 01", category: "sans" },
  { id: "inter",       label: "Inter",             family: "'Inter', sans-serif",             preview: "Aa Bb 01", category: "sans" },
  { id: "jakarta",     label: "Plus Jakarta Sans", family: "'Plus Jakarta Sans', sans-serif", preview: "Aa Bb 01", category: "sans" },
  { id: "kumbh",       label: "Kumbh Sans",        family: "'Kumbh Sans', sans-serif",        preview: "Aa Bb 01", category: "sans" },
  { id: "lato",        label: "Lato",              family: "'Lato', sans-serif",              preview: "Aa Bb 01", category: "sans" },
  { id: "montserrat",  label: "Montserrat",        family: "'Montserrat', sans-serif",        preview: "Aa Bb 01", category: "sans" },
  { id: "nunito",      label: "Nunito",            family: "'Nunito', sans-serif",            preview: "Aa Bb 01", category: "sans" },
  { id: "outfit",      label: "Outfit",            family: "'Outfit', sans-serif",            preview: "Aa Bb 01", category: "sans" },
  { id: "poppins",     label: "Poppins",           family: "'Poppins', sans-serif",           preview: "Aa Bb 01", category: "sans" },
  { id: "quicksand",   label: "Quicksand",         family: "'Quicksand', sans-serif",         preview: "Aa Bb 01", category: "sans" },
  { id: "rajdhani",    label: "Rajdhani",          family: "'Rajdhani', sans-serif",          preview: "Aa Bb 01", category: "display" },
  { id: "sora",        label: "Sora",              family: "'Sora', sans-serif",              preview: "Aa Bb 01", category: "sans" },
  { id: "times",       label: "Times New Roman",   family: "'Times New Roman', serif",        preview: "Aa Bb 01", category: "display" },
  { id: "ubuntu",      label: "Ubuntu",            family: "'Ubuntu', sans-serif",            preview: "Aa Bb 01", category: "sans" },
  { id: "verdana",     label: "Verdana",           family: "Verdana, sans-serif",             preview: "Aa Bb 01", category: "sans" },
  { id: "work",        label: "Work Sans",         family: "'Work Sans', sans-serif",         preview: "Aa Bb 01", category: "sans" },
  { id: "xanh",        label: "Xanh Mono",         family: "'Xanh Mono', monospace",          preview: "Aa Bb 01", category: "mono" },
  { id: "yrsa",        label: "Yrsa",              family: "'Yrsa', serif",                   preview: "Aa Bb 01", category: "display" },
  { id: "zilla",       label: "Zilla Slab",        family: "'Zilla Slab', serif",             preview: "Aa Bb 01", category: "display" },
];

/* ─────────────────────────────────────────────
   Background Catalogue
───────────────────────────────────────────── */
export interface BgOption {
  id: string;
  label: string;
  url: string;       // path served from /public
}

export const BG_OPTIONS: BgOption[] = [
  { id: "aurora",    label: "Aurora",       url: "/background.png" },
  { id: "home",      label: "Home",         url: "/allscreensImages/home screen.png" },
  { id: "schedule",  label: "Schedule",     url: "/allscreensImages/schadule screen.png" },
  { id: "focus",     label: "Focus",        url: "/allscreensImages/focus history.png" },
  { id: "reports",   label: "Reports",      url: "/allscreensImages/reports screen.png" },
  { id: "apps",      label: "Applications", url: "/allscreensImages/applications screen.png" },
  { id: "settings",  label: "Settings",     url: "/allscreensImages/settings screen.png" },
];

/* ─────────────────────────────────────────────
   Context Types
───────────────────────────────────────────── */
export interface AppearanceState {
  themeId: string;
  fontId: string;
  fontFamily: string;
  bgId: string;
  bgUrl: string;
  customBgUrl: string | null;
  setCustomBg: (dataUrl: string | null) => void;
  testerChangesCount: number;
  testerChangesPath: string;
  getTesterChangesJson: () => string;
  clearTesterChanges: () => void;
  borderRadius: number;   // 0–28 px
  subtextColor: string;
  glassStyle: "liquid" | "plain";
  glassBlur: number;      // 0–50 px backdrop-filter blur
  glassOpacity: number;   // 0–100 % card background opacity
  glassTint: string;      // hex colour used as glass card tint
  setTheme: (id: string) => void;
  setFont: (id: string) => void;
  setBg: (id: string) => void;
  setBorderRadius: (v: number) => void;
  setGlassStyle: (style: "liquid" | "plain") => void;
  setSubtextColor: (color: string) => void;
  saveSubtextColor: () => void;
  setGlassBlur: (v: number) => void;
  setGlassOpacity: (v: number) => void;
  setGlassTint: (color: string) => void;
  titleColor: string;
  setTitleColor: (color: string) => void;
  headingColor: string;
  setHeadingColor: (color: string) => void;
  titlebarBgColor: string;
  setTitlebarBgColor: (color: string) => void;
  sidebarTextColor: string;
  setSidebarTextColor: (color: string) => void;
  tabActiveColor: string;
  setTabActiveColor: (color: string) => void;
  tabTextColor: string;
  setTabTextColor: (color: string) => void;
  saveAppearanceSettings: () => void;
  resetToDefault: () => void;
}

const DEFAULT: AppearanceState = {
  themeId: AURORA_DEFAULTS.themeId,
  fontId: AURORA_DEFAULTS.fontId,
  fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
  bgId: AURORA_DEFAULTS.bgId,
  bgUrl: "/background.png",
  customBgUrl: null,
  setCustomBg: () => {},
  testerChangesCount: 0,
  testerChangesPath: "",
  getTesterChangesJson: () => "{}",
  clearTesterChanges: () => {},
  borderRadius: AURORA_DEFAULTS.borderRadius,
  subtextColor: AURORA_DEFAULTS.subtextColor,
  glassStyle: AURORA_DEFAULTS.glassStyle,
  glassBlur: AURORA_DEFAULTS.glassBlur,
  glassOpacity: AURORA_DEFAULTS.glassOpacity,
  glassTint: AURORA_DEFAULTS.glassTint,
  setTheme: () => {},
  setFont: () => {},
  setBg: () => {},
  setBorderRadius: () => {},
  setGlassStyle: () => {},
  setSubtextColor: () => {},
  saveSubtextColor: () => {},
  setGlassBlur: () => {},
  setGlassOpacity: () => {},
  setGlassTint: () => {},
  titleColor: AURORA_DEFAULTS.titleColor,
  setTitleColor: () => {},
  headingColor: AURORA_DEFAULTS.headingColor,
  setHeadingColor: () => {},
  titlebarBgColor: AURORA_DEFAULTS.titlebarBgColor,
  setTitlebarBgColor: () => {},
  sidebarTextColor: AURORA_DEFAULTS.sidebarTextColor,
  setSidebarTextColor: () => {},
  tabActiveColor: AURORA_DEFAULTS.tabActiveColor,
  setTabActiveColor: () => {},
  tabTextColor: AURORA_DEFAULTS.tabTextColor,
  setTabTextColor: () => {},
  saveAppearanceSettings: () => {},
  resetToDefault: () => {},
};

const AppearanceContext = createContext<AppearanceState>(DEFAULT);

/* ─────────────────────────────────────────────
   Apply CSS variables to :root instantly
───────────────────────────────────────────── */
function applyCssVars(
  fontFamily: string,
  borderRadius: number,
  subtextColor: string,
  glassBlur: number,
  glassOpacity: number,
  glassTint: string,
  titleColor: string,
  headingColor: string,
  titlebarBgColor: string,
  sidebarTextColor: string,
  tabActiveColor: string,
  tabTextColor: string,
) {
  const root = document.documentElement;
  root.style.setProperty("--app-font", fontFamily);
  root.style.setProperty("--card-radius", `${borderRadius}px`);
  root.style.setProperty("--text-muted", subtextColor);
  root.style.setProperty("--text-secondary", subtextColor);
  root.style.setProperty("--text-primary", titleColor);
  root.style.setProperty("--text-white", headingColor);
  root.style.setProperty("--glass-blur", `${glassBlur}px`);
  root.style.setProperty("--glass-opacity", String(glassOpacity / 100));
  root.style.setProperty("--glass-tint", glassTint);
  root.style.setProperty("--titlebar-bg", titlebarBgColor);
  root.style.setProperty("--sidebar-text", sidebarTextColor);
  root.style.setProperty("--tab-active-color", tabActiveColor);
  root.style.setProperty("--tab-text-color", tabTextColor);

  // Set explicit custom variables to override theme overrides in CSS
  root.style.setProperty("--custom-text-primary", titleColor);
  root.style.setProperty("--custom-heading-color", headingColor);
  root.style.setProperty("--custom-text-muted", subtextColor);
  root.style.setProperty("--custom-sidebar-text", sidebarTextColor);
  root.style.setProperty("--custom-tab-active-color", tabActiveColor);
  root.style.setProperty("--custom-tab-text-color", tabTextColor);
  
  // Pre-compute rgba tint from hex for direct use in backgrounds
  const r = parseInt(glassTint.slice(1, 3), 16);
  const g = parseInt(glassTint.slice(3, 5), 16);
  const b = parseInt(glassTint.slice(5, 7), 16);
  root.style.setProperty("--glass-tint-rgb", `${r}, ${g}, ${b}`);

  // Pre-compute rgba for tab active color
  try {
    const hex = tabActiveColor.startsWith("#") ? tabActiveColor : "#06b6d4";
    const r2 = parseInt(hex.slice(1, 3), 16) || 6;
    const g2 = parseInt(hex.slice(3, 5), 16) || 182;
    const b2 = parseInt(hex.slice(5, 7), 16) || 212;
    root.style.setProperty("--tab-active-color-rgb", `${r2}, ${g2}, ${b2}`);
  } catch {
    root.style.setProperty("--tab-active-color-rgb", "6, 182, 212");
  }
}

/* ─────────────────────────────────────────────
   Provider
───────────────────────────────────────────── */
export function AppearanceProvider({ children }: { children: ReactNode }) {
  const [themeId, setThemeIdVal]      = useState(DEFAULT_APPEARANCE.themeId);
  const [fontId, setFontId]           = useState(DEFAULT_APPEARANCE.fontId);
  const [bgId, setBgId]               = useState(DEFAULT_APPEARANCE.bgId);
  const [customBgUrl, setCustomBgUrl] = useState<string | null>(() => {
    try { return localStorage.getItem(CUSTOM_BG_STORAGE_KEY); } catch { return null; }
  });
  const [testerChangesPath, setTesterChangesPath] = useState("");
  const [testerChangesCount, setTesterChangesCount] = useState<number>(() => {
    if (!IS_TESTING_BUILD) return 0;
    try {
      const raw = localStorage.getItem(TESTER_LOG_STORAGE_KEY);
      if (!raw) return 0;
      const parsed = JSON.parse(raw) as TesterChangesSnapshot;
      return Object.keys(parsed.latestValues ?? {}).length;
    } catch { return 0; }
  });
  const testerSnapshotRef = useRef<TesterChangesSnapshot>((() => {
    if (IS_TESTING_BUILD) {
      try {
        const raw = localStorage.getItem(TESTER_LOG_STORAGE_KEY);
        if (raw) return JSON.parse(raw) as TesterChangesSnapshot;
      } catch {}
    }
    return {
      app: "SDOES V3 Testing",
      exportedAt: new Date().toISOString(),
      activeTheme: DEFAULT_APPEARANCE.themeId,
      latestValues: {},
      history: [],
    };
  })());
  const testerWriteTimerRef = useRef<NodeJS.Timeout | null>(null);
  const [borderRadius, setRadiusVal]  = useState(DEFAULT_APPEARANCE.borderRadius);
  const [subtextColor, setSubtextCol] = useState(DEFAULT_APPEARANCE.subtextColor);
  const [glassStyle, setGlassStyleVal] = useState<"liquid" | "plain">(DEFAULT_APPEARANCE.glassStyle);
  const [glassBlur, setGlassBlurVal]  = useState(DEFAULT_APPEARANCE.glassBlur);
  const [glassOpacity, setGlassOpVal] = useState(DEFAULT_APPEARANCE.glassOpacity);
  const [glassTint, setGlassTintVal]  = useState(DEFAULT_APPEARANCE.glassTint);
  const [titleColor, setTitleColorVal] = useState(DEFAULT_APPEARANCE.titleColor);
  const [headingColor, setHeadingColorVal] = useState(DEFAULT_APPEARANCE.headingColor);
  const [titlebarBgColor, setTitlebarBgColorVal] = useState(DEFAULT_APPEARANCE.titlebarBgColor);
  const [sidebarTextColor, setSidebarTextColorVal] = useState(DEFAULT_APPEARANCE.sidebarTextColor);
  const [tabActiveColor, setTabActiveColorVal] = useState(DEFAULT_APPEARANCE.tabActiveColor);
  const [tabTextColor, setTabTextColorVal] = useState(DEFAULT_APPEARANCE.tabTextColor);
  const allSettingsRef = useRef<Record<string, string>>({});

  const currentFont = FONT_OPTIONS.find(f => f.id === fontId) ?? FONT_OPTIONS[0];
  const currentBg   = BG_OPTIONS.find(b => b.id === bgId) ?? BG_OPTIONS[0];

  /* ── Load from backend on mount ── */
  useEffect(() => {
    if (!inTauriShell()) return;
    void getSystemSettings().then(s => {
      allSettingsRef.current = s;
      const tid = s.app_theme_id || DEFAULT_APPEARANCE.themeId;
      setThemeIdVal(tid);
      if (s.app_font_id) setFontId(s.app_font_id);
      if (s.app_bg_id)   setBgId(s.app_bg_id);
      if (s.card_radius)   setRadiusVal(Number(s.card_radius));
      if (s.subtext_color) setSubtextCol(s.subtext_color);
      if (s.glass_style === "plain" || s.glass_style === "liquid") setGlassStyleVal(s.glass_style);
      if (s.glass_blur !== undefined)   setGlassBlurVal(Number(s.glass_blur));
      if (s.glass_opacity !== undefined) setGlassOpVal(Number(s.glass_opacity));
      if (s.heading_color) setHeadingColorVal(s.heading_color);
      if (s.title_color)   setTitleColorVal(s.title_color);
      
      const tidLower = tid.toLowerCase();
      const customTitlebarBg = s[`theme_${tidLower}_titlebar_bg`] || s[`theme_${tidLower}_titlebar_bg_color`];
      const customSidebarText = s[`theme_${tidLower}_sidebar_text`] || s[`theme_${tidLower}_sidebar_text_color`];
      const customTabActive = s[`theme_${tidLower}_tab_active`] || s[`theme_${tidLower}_tab_active_color`];
      const customTabText = s[`theme_${tidLower}_tab_text`] || s[`theme_${tidLower}_tab_text_color`];
      const customGlassTint = s[`theme_${tidLower}_glass_tint`] || s.glass_tint;
      const defaults = THEME_DEFAULTS[tid] || THEME_DEFAULTS.greenForest;
      
      setGlassTintVal(customGlassTint || defaults.glassTint);
      setTitlebarBgColorVal(customTitlebarBg || defaults.titlebarBg);
      setSidebarTextColorVal(customSidebarText || defaults.sidebarText);
      setTabActiveColorVal(customTabActive || defaults.tabActiveColor);
      setTabTextColorVal(customTabText || defaults.tabTextColor);
    }).catch(() => {});
  }, []);

  /* ── Apply custom background body class ── */
  useEffect(() => {
    document.body.classList.toggle("has-custom-bg", Boolean(customBgUrl));
  }, [customBgUrl]);

  /* ── Apply glass style body class ── */
  useEffect(() => {
    document.body.classList.remove("glass-liquid", "glass-plain");
    document.body.classList.add(`glass-${glassStyle}`);
  }, [glassStyle]);

  /* ── Apply CSS vars whenever values change ── */
  useEffect(() => {
    applyCssVars(currentFont.family, borderRadius, subtextColor, glassBlur, glassOpacity, glassTint, titleColor, headingColor, titlebarBgColor, sidebarTextColor, tabActiveColor, tabTextColor);
  }, [currentFont.family, borderRadius, subtextColor, glassBlur, glassOpacity, glassTint, titleColor, headingColor, titlebarBgColor, sidebarTextColor, tabActiveColor, tabTextColor]);

  /* ── Apply theme body class whenever theme changes (never clobber unrelated classes) ── */
  useEffect(() => {
    const toRemove = Array.from(document.body.classList).filter(c => c.startsWith("theme-"));
    for (const c of toRemove) document.body.classList.remove(c);
    if (themeId && themeId !== "aurora_night") {
      document.body.classList.add(`theme-${themeId}`);
    }
    const defaults = THEME_DEFAULTS[themeId];
    if (defaults) {
      document.documentElement.style.setProperty("--accent-color", defaults.tabActiveColor);
    }
  }, [themeId]);

  /* ── Tester change recorder (Testing build ONLY) ── */
  const recordTesterChange = useCallback((key: string, value: string) => {
    if (!IS_TESTING_BUILD) return;
    const snap = testerSnapshotRef.current;
    snap.exportedAt = new Date().toISOString();
    if (key === "app_theme_id") snap.activeTheme = value;
    snap.latestValues[key] = value;
    snap.history = [
      ...snap.history.slice(-199),
      { key, value, updatedAt: snap.exportedAt },
    ];
    setTesterChangesCount(Object.keys(snap.latestValues).length);
    const json = JSON.stringify(snap, null, 2);
    try { localStorage.setItem(TESTER_LOG_STORAGE_KEY, json); } catch {}
    if (inTauriShell()) {
      if (testerWriteTimerRef.current) clearTimeout(testerWriteTimerRef.current);
      testerWriteTimerRef.current = setTimeout(() => {
        void invoke<string>("write_tester_changes_file", { json })
          .then((p) => setTesterChangesPath(p))
          .catch(() => {});
      }, 350);
    }
  }, []);

  const getTesterChangesJson = useCallback(() => {
    return JSON.stringify(testerSnapshotRef.current, null, 2);
  }, []);

  const clearTesterChanges = useCallback(() => {
    testerSnapshotRef.current = {
      app: "SDOES V3 Testing",
      exportedAt: new Date().toISOString(),
      activeTheme: themeId,
      latestValues: {},
      history: [],
    };
    setTesterChangesCount(0);
    try { localStorage.removeItem(TESTER_LOG_STORAGE_KEY); } catch {}
    if (IS_TESTING_BUILD && inTauriShell()) {
      void invoke<string>("write_tester_changes_file", {
        json: JSON.stringify(testerSnapshotRef.current, null, 2),
      }).then((p) => setTesterChangesPath(p)).catch(() => {});
    }
  }, [themeId]);

  /* ── Persist helpers with per-key debounce ── */
  const persistTimers = useRef<Record<string, NodeJS.Timeout>>({});
  
  const persist = useCallback((key: string, value: string) => {
    allSettingsRef.current[key] = value;
    recordTesterChange(key, value);
    if (inTauriShell()) {
      if (persistTimers.current[key]) {
        clearTimeout(persistTimers.current[key]);
      }
      persistTimers.current[key] = setTimeout(() => {
        updateSystemSetting(key, value).catch(() => {});
        delete persistTimers.current[key];
      }, 300);
    }
  }, [recordTesterChange]);

  const setCustomBg = useCallback((dataUrl: string | null) => {
    setCustomBgUrl(dataUrl);
    try {
      if (dataUrl) localStorage.setItem(CUSTOM_BG_STORAGE_KEY, dataUrl);
      else localStorage.removeItem(CUSTOM_BG_STORAGE_KEY);
    } catch {}
    recordTesterChange("app_custom_bg", dataUrl ? "[custom image uploaded]" : "cleared");
  }, [recordTesterChange]);

  const setTheme = useCallback((id: string) => {
    setThemeIdVal(id);
    persist("app_theme_id", id);

    // Load theme-specific overrides or defaults
    const idLower = id.toLowerCase();
    const customTitlebarBg = allSettingsRef.current[`theme_${idLower}_titlebar_bg`] || allSettingsRef.current[`theme_${idLower}_titlebar_bg_color`];
    const customSidebarText = allSettingsRef.current[`theme_${idLower}_sidebar_text`] || allSettingsRef.current[`theme_${idLower}_sidebar_text_color`];
    const customTabActive = allSettingsRef.current[`theme_${idLower}_tab_active`] || allSettingsRef.current[`theme_${idLower}_tab_active_color`];
    const customTabText = allSettingsRef.current[`theme_${idLower}_tab_text`] || allSettingsRef.current[`theme_${idLower}_tab_text_color`];
    const defaults = THEME_DEFAULTS[id] || THEME_DEFAULTS.greenForest;

    setTitlebarBgColorVal(customTitlebarBg || defaults.titlebarBg);
    setSidebarTextColorVal(customSidebarText || defaults.sidebarText);
    setTabActiveColorVal(customTabActive || defaults.tabActiveColor);
    setTabTextColorVal(customTabText || defaults.tabTextColor);
    const customGlassTint = allSettingsRef.current[`theme_${idLower}_glass_tint`];
    const nextTint = customGlassTint || defaults.glassTint;
    setGlassTintVal(nextTint);
    document.documentElement.style.setProperty("--accent-color", defaults.tabActiveColor);
    persist("glass_tint", nextTint);
    // Also immediately sync body class so visual transition is instant even before next tick.
    const toRemove = Array.from(document.body.classList).filter(c => c.startsWith("theme-"));
    for (const c of toRemove) document.body.classList.remove(c);
    if (id && id !== "aurora_night") {
      document.body.classList.add(`theme-${id}`);
    }
  }, [persist]);

  const setFont = useCallback((id: string) => {
    setFontId(id);
    persist("app_font_id", id);
  }, [persist]);

  const setBg = useCallback((id: string) => {
    setBgId(id);
    persist("app_bg_id", id);
  }, [persist]);

  const setBorderRadius = useCallback((v: number) => {
    setRadiusVal(v);
    persist("card_radius", String(v));
  }, [persist]);

  const setGlassStyle = useCallback((style: "liquid" | "plain") => {
    setGlassStyleVal(style);
    persist("glass_style", style);
  }, [persist]);

  const setSubtextColor = useCallback((color: string) => {
    setSubtextCol(color);
  }, []);

  const saveSubtextColor = useCallback(() => {
    persist("subtext_color", subtextColor);
  }, [persist, subtextColor]);

  const setGlassBlur = useCallback((v: number) => {
    setGlassBlurVal(v);
    persist("glass_blur", String(v));
  }, [persist]);

  const setGlassOpacity = useCallback((v: number) => {
    setGlassOpVal(v);
    persist("glass_opacity", String(v));
  }, [persist]);

  const setGlassTint = useCallback((color: string) => {
    setGlassTintVal(color);
    persist("glass_tint", color);
    const key = `theme_${themeId.toLowerCase()}_glass_tint`;
    persist(key, color);
    allSettingsRef.current[key] = color;
  }, [persist, themeId]);

  const setTitleColor = useCallback((color: string) => {
    setTitleColorVal(color);
    persist("title_color", color);
  }, [persist]);

  const setHeadingColor = useCallback((color: string) => {
    setHeadingColorVal(color);
    persist("heading_color", color);
  }, [persist]);

  const setTitlebarBgColor = useCallback((color: string) => {
    setTitlebarBgColorVal(color);
    const key = `theme_${themeId.toLowerCase()}_titlebar_bg`;
    persist(key, color);
    allSettingsRef.current[key] = color;
  }, [persist, themeId]);

  const setSidebarTextColor = useCallback((color: string) => {
    setSidebarTextColorVal(color);
    const key = `theme_${themeId.toLowerCase()}_sidebar_text`;
    persist(key, color);
    allSettingsRef.current[key] = color;
  }, [persist, themeId]);

  const setTabActiveColor = useCallback((color: string) => {
    setTabActiveColorVal(color);
    const key = `theme_${themeId.toLowerCase()}_tab_active`;
    persist(key, color);
    allSettingsRef.current[key] = color;
  }, [persist, themeId]);

  const setTabTextColor = useCallback((color: string) => {
    setTabTextColorVal(color);
    const key = `theme_${themeId.toLowerCase()}_tab_text`;
    persist(key, color);
    allSettingsRef.current[key] = color;
  }, [persist, themeId]);

  const saveAppearanceSettings = useCallback(() => {
    const tidLower = themeId.toLowerCase();
    persist("app_theme_id", themeId);
    persist("app_font_id", fontId);
    persist("app_bg_id", bgId);
    persist("card_radius", String(borderRadius));
    persist("subtext_color", subtextColor);
    persist("glass_style", glassStyle);
    persist("glass_blur", String(glassBlur));
    persist("glass_opacity", String(glassOpacity));
    persist("glass_tint", glassTint);
    persist("title_color", titleColor);
    persist("heading_color", headingColor);
    persist(`theme_${tidLower}_titlebar_bg`, titlebarBgColor);
    persist(`theme_${tidLower}_sidebar_text`, sidebarTextColor);
    persist(`theme_${tidLower}_tab_active`, tabActiveColor);
    persist(`theme_${tidLower}_tab_text`, tabTextColor);
    persist(`theme_${tidLower}_glass_tint`, glassTint);
  }, [persist, themeId, fontId, bgId, borderRadius, subtextColor, glassStyle, glassBlur, glassOpacity, glassTint, titleColor, headingColor, titlebarBgColor, sidebarTextColor, tabActiveColor, tabTextColor]);

  const resetToDefault = useCallback(() => {
    setThemeIdVal(DEFAULT_APPEARANCE.themeId);
    setFontId(DEFAULT_APPEARANCE.fontId);
    setBgId(DEFAULT_APPEARANCE.bgId);
    setRadiusVal(DEFAULT_APPEARANCE.borderRadius);
    setSubtextCol(DEFAULT_APPEARANCE.subtextColor);
    setGlassStyleVal(DEFAULT_APPEARANCE.glassStyle);
    setGlassBlurVal(DEFAULT_APPEARANCE.glassBlur);
    setGlassOpVal(DEFAULT_APPEARANCE.glassOpacity);
    setGlassTintVal(DEFAULT_APPEARANCE.glassTint);
    setTitleColorVal(DEFAULT_APPEARANCE.titleColor);
    setHeadingColorVal(DEFAULT_APPEARANCE.headingColor);
    setTitlebarBgColorVal(DEFAULT_APPEARANCE.titlebarBgColor);
    setSidebarTextColorVal(DEFAULT_APPEARANCE.sidebarTextColor);
    setTabActiveColorVal(DEFAULT_APPEARANCE.tabActiveColor);
    setTabTextColorVal(DEFAULT_APPEARANCE.tabTextColor);
    document.documentElement.style.setProperty("--accent-color", DEFAULT_APPEARANCE.accentColor);

    // Restore clean defaults for Green Forest and clear any customized per-theme overrides in memory/DB
    for (const t of THEME_OPTIONS) {
      const k = t.id.toLowerCase();
      const d = THEME_DEFAULTS[t.id] || THEME_DEFAULTS.greenForest;
      allSettingsRef.current[`theme_${k}_titlebar_bg`] = d.titlebarBg;
      allSettingsRef.current[`theme_${k}_sidebar_text`] = d.sidebarText;
      allSettingsRef.current[`theme_${k}_tab_active`] = d.tabActiveColor;
      allSettingsRef.current[`theme_${k}_tab_text`] = d.tabTextColor;
      allSettingsRef.current[`theme_${k}_glass_tint`] = d.glassTint;
      persist(`theme_${k}_titlebar_bg`, d.titlebarBg);
      persist(`theme_${k}_sidebar_text`, d.sidebarText);
      persist(`theme_${k}_tab_active`, d.tabActiveColor);
      persist(`theme_${k}_tab_text`, d.tabTextColor);
      persist(`theme_${k}_glass_tint`, d.glassTint);
    }

    persist("app_theme_id", DEFAULT_APPEARANCE.themeId);
    persist("app_font_id", DEFAULT_APPEARANCE.fontId);
    persist("app_bg_id", DEFAULT_APPEARANCE.bgId);
    persist("card_radius", String(DEFAULT_APPEARANCE.borderRadius));
    persist("subtext_color", DEFAULT_APPEARANCE.subtextColor);
    persist("glass_style", DEFAULT_APPEARANCE.glassStyle);
    persist("glass_blur", String(DEFAULT_APPEARANCE.glassBlur));
    persist("glass_opacity", String(DEFAULT_APPEARANCE.glassOpacity));
    persist("glass_tint", DEFAULT_APPEARANCE.glassTint);
    persist("title_color", DEFAULT_APPEARANCE.titleColor);
    persist("heading_color", DEFAULT_APPEARANCE.headingColor);
    persist("accent_color", DEFAULT_APPEARANCE.accentColor);
  }, [persist]);

  return (
    <AppearanceContext.Provider value={{
      themeId,
      fontId,
      fontFamily: currentFont.family,
      bgId,
      bgUrl: customBgUrl || currentBg.url,
      customBgUrl,
      setCustomBg,
      testerChangesCount,
      testerChangesPath,
      getTesterChangesJson,
      clearTesterChanges,
      borderRadius,
      subtextColor,
      glassStyle,
      glassBlur,
      glassOpacity,
      glassTint,
      titleColor,
      headingColor,
      titlebarBgColor,
      sidebarTextColor,
      tabActiveColor,
      tabTextColor,
      setTheme,
      setFont,
      setBg,
      setBorderRadius,
      setGlassStyle,
      setSubtextColor,
      saveSubtextColor,
      setGlassBlur,
      setGlassOpacity,
      setGlassTint,
      setTitleColor,
      setHeadingColor,
      setTitlebarBgColor,
      setSidebarTextColor,
      setTabActiveColor,
      setTabTextColor,
      saveAppearanceSettings,
      resetToDefault,
    }}>
      {children}
    </AppearanceContext.Provider>
  );
}

export function useAppearance(): AppearanceState {
  return useContext(AppearanceContext);
}
