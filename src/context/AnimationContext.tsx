import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from "react";
import { getSystemSettings, updateSystemSetting, inTauriShell } from "../lib/tauriApi";

export interface AnimationPrefs {
  globalMotion: boolean;
  dashboardMotion: boolean;
  scheduleMotion: boolean;
  reportsMotion: boolean;
  appsMotion: boolean;
  settingsMotion: boolean;
  historyMotion: boolean;
}

const DEFAULTS: AnimationPrefs = {
  globalMotion: true,
  dashboardMotion: true,
  scheduleMotion: true,
  reportsMotion: true,
  appsMotion: true,
  settingsMotion: true,
  historyMotion: true,
};

interface AnimationContextValue {
  prefs: AnimationPrefs;
  updatePref: (key: keyof AnimationPrefs, value: boolean) => void;
}

const AnimationContext = createContext<AnimationContextValue>({
  prefs: DEFAULTS,
  updatePref: () => {},
});

export function AnimationProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState<AnimationPrefs>(DEFAULTS);

  useEffect(() => {
    document.body.classList.toggle("animations-off", !prefs.globalMotion);
    return () => document.body.classList.remove("animations-off");
  }, [prefs.globalMotion]);

  useEffect(() => {
    if (!inTauriShell()) return;
    getSystemSettings()
      .then((s) => {
        const raw = s["animation_prefs"];
        if (raw) {
          try {
            const parsed = JSON.parse(raw);
            setPrefs((prev) => ({ ...prev, ...parsed }));
          } catch {
            /* ignore parse error */
          }
        }
      })
      .catch(() => {});
  }, []);

  const persist = useCallback((next: AnimationPrefs) => {
    if (inTauriShell()) {
      updateSystemSetting("animation_prefs", JSON.stringify(next)).catch(() => {});
    }
  }, []);

  const updatePref = useCallback(
    (key: keyof AnimationPrefs, value: boolean) => {
      setPrefs((prev) => {
        const next = { ...prev, [key]: value };
        persist(next);
        return next;
      });
    },
    [persist],
  );

  return (
    <AnimationContext.Provider value={{ prefs, updatePref }}>
      {children}
    </AnimationContext.Provider>
  );
}

export function useAnimations(): AnimationContextValue {
  const ctx = useContext(AnimationContext);
  if (!ctx) throw new Error("useAnimations must be used within AnimationProvider");
  return ctx;
}
