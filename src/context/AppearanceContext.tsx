import {
  createContext, useContext, useState, useEffect, useCallback, useRef, type ReactNode,
} from "react";
import { getSystemSettings, updateSystemSetting, inTauriShell } from "../lib/tauriApi";

/* ─────────────────────────────────────────────
   Theme Catalogue
───────────────────────────────────────────── */
export interface ThemeOption {
  id: string;
  label: string;
}

export const THEME_OPTIONS: ThemeOption[] = [
  { id: "aurora_night",  label: "Aurora Night" },
  { id: "skinPlain",     label: "Skin Plain" },
  { id: "galaxy",        label: "Galaxy" },
  { id: "seabath",       label: "Sea Bath" },
  { id: "greenForest",   label: "Green Forest" },
  { id: "light",         label: "Light" },
];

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
  borderRadius: number;   // 0–28 px
  subtextColor: string;
  glassBlur: number;      // 0–50 px backdrop-filter blur
  glassOpacity: number;   // 0–100 % card background opacity
  glassTint: string;      // hex colour used as glass card tint
  setTheme: (id: string) => void;
  setFont: (id: string) => void;
  setBg: (id: string) => void;
  setBorderRadius: (v: number) => void;
  setSubtextColor: (color: string) => void;
  saveSubtextColor: () => void;
  setGlassBlur: (v: number) => void;
  setGlassOpacity: (v: number) => void;
  setGlassTint: (color: string) => void;
  titleColor: string;
  setTitleColor: (color: string) => void;
  headingColor: string;
  setHeadingColor: (color: string) => void;
  saveAppearanceSettings: () => void;
}

const DEFAULT: AppearanceState = {
  themeId: "aurora_night",
  fontId: "rajdhani",
  fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
  bgId: "aurora",
  bgUrl: "/background.png",
  borderRadius: 16,
  subtextColor: "#94a3b8",
  glassBlur: 16,
  glassOpacity: 30,
  glassTint: "#0a1e10",
  setTheme: () => {},
  setFont: () => {},
  setBg: () => {},
  setBorderRadius: () => {},
  setSubtextColor: () => {},
  saveSubtextColor: () => {},
  setGlassBlur: () => {},
  setGlassOpacity: () => {},
  setGlassTint: () => {},
  titleColor: "#ffffff",
  setTitleColor: () => {},
  headingColor: "#ffffff",
  setHeadingColor: () => {},
  saveAppearanceSettings: () => {},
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
  // Pre-compute rgba tint from hex for direct use in backgrounds
  const r = parseInt(glassTint.slice(1, 3), 16);
  const g = parseInt(glassTint.slice(3, 5), 16);
  const b = parseInt(glassTint.slice(5, 7), 16);
  root.style.setProperty("--glass-tint-rgb", `${r}, ${g}, ${b}`);
}

/* ─────────────────────────────────────────────
   Provider
───────────────────────────────────────────── */
export function AppearanceProvider({ children }: { children: ReactNode }) {
  const [themeId, setThemeIdVal]      = useState("aurora_night");
  const [fontId, setFontId]           = useState("rajdhani");
  const [bgId, setBgId]               = useState("aurora");
  const [borderRadius, setRadiusVal]  = useState(16);
  const [subtextColor, setSubtextCol] = useState("#94a3b8");
  const [glassBlur, setGlassBlurVal]  = useState(16);
  const [glassOpacity, setGlassOpVal] = useState(30);
  const [glassTint, setGlassTintVal]  = useState("#0a1e10");
  const [titleColor, setTitleColorVal] = useState("#ffffff");
  const [headingColor, setHeadingColorVal] = useState("#ffffff");

  const currentFont = FONT_OPTIONS.find(f => f.id === fontId) ?? FONT_OPTIONS[0];
  const currentBg   = BG_OPTIONS.find(b => b.id === bgId) ?? BG_OPTIONS[0];

  /* ── Load from backend on mount ── */
  useEffect(() => {
    if (!inTauriShell()) return;
    void getSystemSettings().then(s => {
      if (s.app_theme_id) setThemeIdVal(s.app_theme_id);
      if (s.app_font_id) setFontId(s.app_font_id);
      if (s.app_bg_id)   setBgId(s.app_bg_id);
      if (s.card_radius)   setRadiusVal(Number(s.card_radius));
      if (s.subtext_color) setSubtextCol(s.subtext_color);
      if (s.glass_blur !== undefined)   setGlassBlurVal(Number(s.glass_blur));
      if (s.glass_opacity !== undefined) setGlassOpVal(Number(s.glass_opacity));
      if (s.glass_tint)    setGlassTintVal(s.glass_tint);
      if (s.title_color)   setTitleColorVal(s.title_color);
      if (s.heading_color) setHeadingColorVal(s.heading_color);
    }).catch(() => {});
  }, []);

  /* ── Apply CSS vars whenever values change ── */
  useEffect(() => {
    applyCssVars(currentFont.family, borderRadius, subtextColor, glassBlur, glassOpacity, glassTint, titleColor, headingColor);
  }, [currentFont.family, borderRadius, subtextColor, glassBlur, glassOpacity, glassTint, titleColor, headingColor]);

  /* ── Apply theme body class whenever theme changes ── */
  useEffect(() => {
    // Remove any old theme-* classes
    document.body.className = document.body.className
      .replace(/\btheme-\S+/g, '')
      .trim();
    // Add new theme class (aurora_night is the default, no class needed)
    if (themeId && themeId !== 'aurora_night') {
      document.body.classList.add(`theme-${themeId}`);
    }
  }, [themeId]);

  /* ── Persist helpers with per-key debounce ── */
  const persistTimers = useRef<Record<string, NodeJS.Timeout>>({});
  
  const persist = useCallback((key: string, value: string) => {
    if (inTauriShell()) {
      if (persistTimers.current[key]) {
        clearTimeout(persistTimers.current[key]);
      }
      persistTimers.current[key] = setTimeout(() => {
        updateSystemSetting(key, value).catch(() => {});
        delete persistTimers.current[key];
      }, 300);
    }
  }, []);

  const setTheme = useCallback((id: string) => {
    setThemeIdVal(id);
    persist("app_theme_id", id);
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
  }, [persist]);

  const setTitleColor = useCallback((color: string) => {
    setTitleColorVal(color);
    persist("title_color", color);
  }, [persist]);

  const setHeadingColor = useCallback((color: string) => {
    setHeadingColorVal(color);
    persist("heading_color", color);
  }, [persist]);

  const saveAppearanceSettings = useCallback(() => {
    persist("app_theme_id", themeId);
    persist("app_font_id", fontId);
    persist("app_bg_id", bgId);
    persist("card_radius", String(borderRadius));
    persist("subtext_color", subtextColor);
    persist("glass_blur", String(glassBlur));
    persist("glass_opacity", String(glassOpacity));
    persist("glass_tint", glassTint);
    persist("title_color", titleColor);
    persist("heading_color", headingColor);
  }, [persist, themeId, fontId, bgId, borderRadius, subtextColor, glassBlur, glassOpacity, glassTint, titleColor, headingColor]);

  return (
    <AppearanceContext.Provider value={{
      themeId,
      fontId,
      fontFamily: currentFont.family,
      bgId,
      bgUrl: currentBg.url,
      borderRadius,
      subtextColor,
      glassBlur,
      glassOpacity,
      glassTint,
      titleColor,
      headingColor,
      setTheme,
      setFont,
      setBg,
      setBorderRadius,
      setSubtextColor,
      saveSubtextColor,
      setGlassBlur,
      setGlassOpacity,
      setGlassTint,
      setTitleColor,
      setHeadingColor,
      saveAppearanceSettings,
    }}>
      {children}
    </AppearanceContext.Provider>
  );
}

export function useAppearance(): AppearanceState {
  return useContext(AppearanceContext);
}
