import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from "react";
import { getSystemSettings, updateSystemSetting, inTauriShell } from "../lib/tauriApi";

export type AppTheme = "minimalistObsidian" | "cyberBlue";

interface ThemeState {
  theme: AppTheme;
  setTheme: (t: AppTheme) => void;
}

const ThemeContext = createContext<ThemeState>({ theme: "minimalistObsidian", setTheme: () => {} });

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<AppTheme>("minimalistObsidian");

  useEffect(() => {
    if (!inTauriShell()) return;
    void getSystemSettings().then(s => {
      if (s.app_theme) setThemeState(s.app_theme as AppTheme);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    // Theme classes are managed by AppearanceProvider so body classes
    // (glass-liquid/plain, animations-off, compact-mode) are preserved.
  }, [theme]);

  const setTheme = useCallback((t: AppTheme) => {
    setThemeState(t);
    if (inTauriShell()) {
      updateSystemSetting("app_theme", t).catch(() => {});
    }
  }, []);

  return (
    <ThemeContext.Provider value={{ theme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
