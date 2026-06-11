import {
  createContext, useContext, useState, useEffect, useCallback, type ReactNode,
} from "react";
import { getSystemSettings, updateSystemSetting, inTauriShell } from "../lib/tauriApi";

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
  fontId: string;
  fontFamily: string;
  bgId: string;
  bgUrl: string;
  borderRadius: number;   // 0–28 px
  subtextColor: string;
  setFont: (id: string) => void;
  setBg: (id: string) => void;
  setBorderRadius: (v: number) => void;
  setSubtextColor: (color: string) => void;
}

const DEFAULT: AppearanceState = {
  fontId: "rajdhani",
  fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
  bgId: "aurora",
  bgUrl: "/background.png",
  borderRadius: 16,
  subtextColor: "#94a3b8",
  setFont: () => {},
  setBg: () => {},
  setBorderRadius: () => {},
  setSubtextColor: () => {},
};

const AppearanceContext = createContext<AppearanceState>(DEFAULT);

/* ─────────────────────────────────────────────
   Apply CSS variables to :root instantly
───────────────────────────────────────────── */
function applyCssVars(
  fontFamily: string,
  borderRadius: number,
  subtextColor: string,
) {
  const root = document.documentElement;
  root.style.setProperty("--app-font", fontFamily);
  root.style.setProperty("--card-radius", `${borderRadius}px`);
  root.style.setProperty("--text-muted", subtextColor);
}

/* ─────────────────────────────────────────────
   Provider
───────────────────────────────────────────── */
export function AppearanceProvider({ children }: { children: ReactNode }) {
  const [fontId, setFontId]           = useState("rajdhani");
  const [bgId, setBgId]               = useState("aurora");
  const [borderRadius, setRadiusVal]  = useState(16);
  const [subtextColor, setSubtextCol] = useState("#94a3b8");

  const currentFont = FONT_OPTIONS.find(f => f.id === fontId) ?? FONT_OPTIONS[0];
  const currentBg   = BG_OPTIONS.find(b => b.id === bgId) ?? BG_OPTIONS[0];

  /* ── Load from backend on mount ── */
  useEffect(() => {
    if (!inTauriShell()) return;
    void getSystemSettings().then(s => {
      if (s.app_font_id) setFontId(s.app_font_id);
      if (s.app_bg_id)   setBgId(s.app_bg_id);
      if (s.card_radius)   setRadiusVal(Number(s.card_radius));
      if (s.subtext_color) setSubtextCol(s.subtext_color);
    }).catch(() => {});
  }, []);

  /* ── Apply CSS vars whenever values change ── */
  useEffect(() => {
    applyCssVars(currentFont.family, borderRadius, subtextColor);
  }, [currentFont.family, borderRadius, subtextColor]);

  /* ── Persist helpers ── */
  const persist = useCallback((key: string, value: string) => {
    if (inTauriShell()) {
      updateSystemSetting(key, value).catch(() => {});
    }
  }, []);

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
    persist("subtext_color", color);
  }, [persist]);

  return (
    <AppearanceContext.Provider value={{
      fontId,
      fontFamily: currentFont.family,
      bgId,
      bgUrl: currentBg.url,
      borderRadius,
      subtextColor,
      setFont,
      setBg,
      setBorderRadius,
      setSubtextColor,
    }}>
      {children}
    </AppearanceContext.Provider>
  );
}

export function useAppearance(): AppearanceState {
  return useContext(AppearanceContext);
}
