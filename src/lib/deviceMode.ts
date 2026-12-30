import { useEffect, useState } from "react";

/**
 * SDOES Desktop ecosystem mode.
 * - "desktop_only": laptop + browser extension. No phone needed anywhere (AI bridge, schedules, blocking).
 * - "desktop_and_mobile": laptop + browser extension + Android companion. Phone must be connected
 *   (Wi-Fi LAN or same-account Cloud) before the AI bridge unlocks so BOTH app inventories reach the LLM.
 */
export type EcosystemMode = "desktop_only" | "desktop_and_mobile";

const KEY = "sdes_ecosystem_mode_v1";
const EVENT = "sdes:ecosystem-mode-changed";

export function getEcosystemMode(): EcosystemMode {
  try {
    const v = localStorage.getItem(KEY);
    return v === "desktop_and_mobile" ? "desktop_and_mobile" : "desktop_only";
  } catch {
    return "desktop_only";
  }
}

export function setEcosystemMode(mode: EcosystemMode) {
  try {
    localStorage.setItem(KEY, mode);
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new CustomEvent(EVENT, { detail: mode }));
}

export function useEcosystemMode(): [EcosystemMode, (m: EcosystemMode) => void] {
  const [mode, setMode] = useState<EcosystemMode>(getEcosystemMode());
  useEffect(() => {
    const h = () => setMode(getEcosystemMode());
    window.addEventListener(EVENT, h);
    return () => window.removeEventListener(EVENT, h);
  }, []);
  return [mode, setEcosystemMode];
}
