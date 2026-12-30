import { useCallback, useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import {
  HEALTH_POLL_MS,
  TELEMETRY_POLL_MS,
  VIOLATIONS_POLL_MS,
} from "../lib/constants";
import {
  AnalyticsSummary,
  DashboardSummary,
  EnforcementLogItem,
  SystemHealthSnapshot,
  fetchAnalyticsSummary,
  fetchDashboardSummary,
  fetchHealthPollSettings,
  fetchRecentViolations,
  fetchSystemHealth,
  forceSystemRefresh,
  inTauriShell,
  saveHealthPollInterval,
  checkBrowserExtensionConnection,
  fetchInstalledApps,
  getHostOsLabel,
} from "../lib/tauriApi";

export interface ViolatingApp {
  name: string;
  exe_name: string;
  icon_base64?: string;
  seconds_remaining: number;
}

export interface WarningOverlayState {
  focusUntilMs?: number;
  focusTask?: string;
  warnOnly?: boolean;
  active: boolean;
  violatingApps: ViolatingApp[];
  processName: string;
  graceSeconds: number;
  timeRemaining: number;
  message?: string;
}

export interface AppTelemetryState {
  loading: boolean;
  error: string | null;
  isTauri: boolean;
  summary: DashboardSummary | null;
  analytics: AnalyticsSummary | null;
  violations: EnforcementLogItem[];
  health: SystemHealthSnapshot | null;
  healthPollIntervalMinutes: number;
  healthPollMinMinutes: number;
  healthPollMaxMinutes: number;
  warningOverlay: WarningOverlayState;
  focusSessionActive: boolean;
  refreshingHealth: boolean;
  appIconMap: Record<string, string>;
  refresh: () => Promise<void>;
  refreshHealth: () => Promise<void>;
  forceRefreshHealth: () => Promise<{ clearedFiles: number; reclaimedBytes: number }>;
  setHealthPollInterval: (minutes: number) => Promise<void>;
  runDiscovery: () => Promise<string>;
}

const emptySummary = (): DashboardSummary => ({
  focusScore: 0,
  focusLabel: "Ready to Focus",
  focusMessage: "Start and complete a focus session to build your score.",
  currentTask: {
    title: "No Active Session",
    timeRange: null,
    status: "idle",
    mode: "idle",
    modeLabel: "IDLE",
    isActive: false,
    remainingSeconds: 0,
    totalSeconds: 0,
    progressPercent: 0,
    scheduleId: null,
  },
  nextTask: {
    title: "No Upcoming Task",
    startTime: null,
    endTime: null,
    timeRange: null,
    status: "none",
    scheduleId: null,
    dateStamp: null,
    dayOffset: -1,
    startsInSeconds: 0,
    smartLabel: "No upcoming session",
    shortWhen: null,
  },
  isLowEndDevice: false,
  todayMissionStatus: 0,
  todayMission: {
    percentComplete: 0,
    plannedFocusMinutes: 0,
    completedFocusMinutes: 0,
    missions: [],
  },
  missionEncouragement: "Create a schedule and start a focus block to track progress.",
  productivityStats: {
    avgFocusScore: 0,
    totalFocusTime: "0m",
    tasksCompleted: 0,
    violationsToday: 0,
    trend: { scores: [0, 0, 0, 0, 0, 0, 0], labels: [] },
  },
  sessionItems: [],
  recommendedResources: [],
  resumeItems: [],
  latestSnapshot: null,
  upcomingSchedule: [],
  extensionActive: false,
});

type PcHealthEventPayload = {
  cpuUsagePercent: number;
  memoryUsedPercent: number;
  memoryTotalBytes?: number;
  memoryUsedBytes?: number;
  diskUsagePercent?: number;
  uptimeSeconds?: number;
  uptimeLabel?: string;
  osUptimeSeconds?: number;
  osUptimeLabel?: string;
  lastCheckedAt: string;
};

export function useAppTelemetry(): AppTelemetryState {
  const isTauri = inTauriShell();
  const [loading, setLoading] = useState(isTauri);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<DashboardSummary | null>(isTauri ? null : emptySummary());
  const [analytics, setAnalytics] = useState<AnalyticsSummary | null>(null);
  const [violations, setViolations] = useState<EnforcementLogItem[]>([]);
  const [health, setHealth] = useState<SystemHealthSnapshot | null>(null);
  const [healthPollIntervalMinutes, setHealthPollIntervalMinutes] = useState(
    Math.round(HEALTH_POLL_MS / 60_000),
  );
  const [healthPollMinMinutes, setHealthPollMinMinutes] = useState(5);
  const [healthPollMaxMinutes, setHealthPollMaxMinutes] = useState(90);
  const [warningOverlay, setWarningOverlay] = useState<WarningOverlayState>({
    active: false, violatingApps: [], processName: "", graceSeconds: 15, timeRemaining: 15,
  });
  const [focusSessionActive, setFocusSessionActive] = useState(false);
  const [refreshingHealth, setRefreshingHealth] = useState(false);
  const mounted = useRef(true);
  const warningIntervalRef = useRef<number | null>(null);

  const [appIconMap, setAppIconMap] = useState<Record<string, string>>({});

  const refreshAppIconMap = useCallback(async () => {
    if (!inTauriShell()) return;
    try {
      const apps = await fetchInstalledApps();
      const map: Record<string, string> = {};
      for (const app of apps) {
        if (app.iconBase64) {
          const exe = (app.exeName || "").trim().toLowerCase();
          if (exe) {
            map[exe] = app.iconBase64;
            const stem = exe.replace(/\.exe$/, "");
            if (stem && !map[stem]) map[stem] = app.iconBase64;
          }
          const disp = (app.displayName || "").trim().toLowerCase();
          if (disp && !map[disp]) map[disp] = app.iconBase64;
          const tail = (app.installPath || "").split(/[\\/]/).pop()?.trim().toLowerCase() || "";
          if (tail && !map[tail]) map[tail] = app.iconBase64;
        }
      }
      setAppIconMap(map);
    } catch (err) {
      console.error("Failed to fetch app icons mapping:", err);
    }
  }, []);

  const refreshHealth = useCallback(async () => {
    if (!inTauriShell()) return;
    setRefreshingHealth(true);
    try {
      const nextHealth = await fetchSystemHealth();
      if (mounted.current) setHealth(nextHealth);
    } finally {
      if (mounted.current) setRefreshingHealth(false);
    }
  }, []);

  const forceRefreshHealth = useCallback(async () => {
    if (!inTauriShell()) return { clearedFiles: 0, reclaimedBytes: 0 };
    setRefreshingHealth(true);
    try {
      const result = await forceSystemRefresh();
      if (mounted.current) {
        setHealth({
          cpuUsagePercent: result.cpuUsagePercent,
          memoryUsedPercent: result.memoryUsedPercent,
          memoryTotalBytes: result.memoryTotalBytes,
          memoryUsedBytes: result.memoryUsedBytes,
          diskUsagePercent: result.diskUsagePercent,
          uptimeSeconds: result.uptimeSeconds,
          uptimeLabel: result.uptimeLabel,
          osUptimeSeconds: result.osUptimeSeconds,
          osUptimeLabel: result.osUptimeLabel,
          lastCheckedAt: result.lastCheckedAt,
        });
      }
      return {
        clearedFiles: result.clearedFiles ?? 0,
        reclaimedBytes: result.reclaimedBytes ?? 0,
      };
    } finally {
      if (mounted.current) setRefreshingHealth(false);
    }
  }, []);

  const setHealthPollInterval = useCallback(async (minutes: number) => {
    if (!inTauriShell()) return;
    const settings = await saveHealthPollInterval(minutes);
    if (!mounted.current) return;
    setHealthPollIntervalMinutes(settings.intervalMinutes);
    setHealthPollMinMinutes(settings.minMinutes);
    setHealthPollMaxMinutes(settings.maxMinutes);
  }, []);

  const refresh = useCallback(async () => {
    if (!inTauriShell()) {
      setLoading(false);
      setSummary(emptySummary());
      setError("SDOES requires the Tauri desktop app. Run: npm run tauri dev");
      return;
    }

    try {
      const [nextSummary, nextAnalytics, nextViolations, nextHealth, pollSettings] = await Promise.all([
        fetchDashboardSummary(),
        fetchAnalyticsSummary(),
        fetchRecentViolations(12),
        fetchSystemHealth(),
        fetchHealthPollSettings(),
      ]);
      if (!mounted.current) return;
      setSummary(nextSummary);
      setAnalytics(nextAnalytics);
      setViolations(nextViolations);
      setHealth(nextHealth);
      setHealthPollIntervalMinutes(pollSettings.intervalMinutes);
      setHealthPollMinMinutes(pollSettings.minMinutes);
      setHealthPollMaxMinutes(pollSettings.maxMinutes);
      setFocusSessionActive(nextSummary.currentTask?.isActive ?? false);
      setError(null);
      void refreshAppIconMap();
    } catch (err) {
      if (!mounted.current) return;
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      if (mounted.current) setLoading(false);
    }
  }, [refreshAppIconMap]);

  const runDiscovery = useCallback(async () => {
    if (!isTauri) {
      return `Desktop app discovery requires the SDOES ${getHostOsLabel()} desktop runtime.`;
    }
    const { runSystemDiscovery } = await import("../lib/tauriApi");
    const result = await runSystemDiscovery();
    await refresh();
    await refreshAppIconMap();
    return result.message;
  }, [refresh, refreshAppIconMap]);

  useEffect(() => {
    mounted.current = true;
    void refresh();

    if (!isTauri) {
      return () => {
        mounted.current = false;
      };
    }

    const unlisteners: Array<Promise<() => void>> = [];

    unlisteners.push(listen<PcHealthEventPayload>("pc-health-update", (event) => {
      if (!mounted.current) return;
      const payload = event.payload;
      setHealth((prev) => ({
        cpuUsagePercent: payload.cpuUsagePercent,
        memoryUsedPercent: payload.memoryUsedPercent,
        memoryTotalBytes: payload.memoryTotalBytes ?? prev?.memoryTotalBytes ?? 0,
        memoryUsedBytes: payload.memoryUsedBytes ?? prev?.memoryUsedBytes ?? 0,
        diskUsagePercent: payload.diskUsagePercent ?? prev?.diskUsagePercent ?? 0,
        uptimeSeconds: payload.uptimeSeconds ?? prev?.uptimeSeconds ?? 0,
        uptimeLabel: payload.uptimeLabel ?? prev?.uptimeLabel ?? "—",
        osUptimeSeconds: payload.osUptimeSeconds ?? prev?.osUptimeSeconds,
        osUptimeLabel: payload.osUptimeLabel ?? prev?.osUptimeLabel,
        lastCheckedAt: payload.lastCheckedAt,
      }));
    }));

    unlisteners.push(listen<{ message?: string; violating_apps?: any[]; grace_seconds?: number; focus_until_ms?: number; focus_task?: string; warn_only?: boolean }>(
      "warning-animation",
      (event) => {
        if (!mounted.current) return;
        const p = event.payload;
        const rawApps = p.violating_apps ?? [];
        const dedupedMap = new Map<string, ViolatingApp>();
        for (const app of rawApps) {
          const key = (app.exe_name || app.name || "")
            .trim()
            .toLowerCase()
            .replace(/\.(exe|app)$/i, "");
          const existing = dedupedMap.get(key);
          if (!existing || (app.seconds_remaining ?? 999) < existing.seconds_remaining) {
            dedupedMap.set(key, app);
          }
        }
        const apps = Array.from(dedupedMap.values());
        const secs = p.grace_seconds ?? 15;
        const msg = p.message;

        const maxTimeRemaining = apps.reduce((max, app) => Math.max(max, app.seconds_remaining ?? 0), 0) || secs;

        if (warningIntervalRef.current) {
          window.clearInterval(warningIntervalRef.current);
          warningIntervalRef.current = null;
        }
        setWarningOverlay({
          active: true,
          violatingApps: apps,
          focusUntilMs: p.focus_until_ms,
          focusTask: p.focus_task,
          warnOnly: p.warn_only,
          processName: apps.length > 0 ? apps[0].name : "Unknown Process",
          graceSeconds: secs,
          timeRemaining: maxTimeRemaining,
          message: msg,
        });
        warningIntervalRef.current = window.setInterval(() => {
          if (!mounted.current) return;
          setWarningOverlay((prev) => {
            const nextRemaining = prev.timeRemaining - 1;
            const nextApps = prev.violatingApps.map((app) => ({
              ...app,
              seconds_remaining: Math.max(0, app.seconds_remaining - 1),
            }));

            if (nextRemaining <= 0) {
              if (warningIntervalRef.current) {
                window.clearInterval(warningIntervalRef.current);
                warningIntervalRef.current = null;
              }
              return { ...prev, violatingApps: nextApps, timeRemaining: 0 };
            }
            return { ...prev, violatingApps: nextApps, timeRemaining: nextRemaining };
          });
        }, 1000);
      },
    ));

    const clearOverlay = () => {
      if (warningIntervalRef.current) {
        window.clearInterval(warningIntervalRef.current);
        warningIntervalRef.current = null;
      }
      setWarningOverlay({ active: false, violatingApps: [], processName: "", graceSeconds: 15, timeRemaining: 15, message: undefined });
    };

    unlisteners.push(listen("enforcement-violation", () => {
      if (!mounted.current) return;
      clearOverlay();
      void fetchRecentViolations(12)
        .then((data) => {
          if (mounted.current) setViolations(data);
        })
        .catch(() => undefined);
      void fetchDashboardSummary()
        .then((s) => {
          if (mounted.current) setSummary(s);
        })
        .catch(() => undefined);
    }));

    unlisteners.push(listen("enforcement-violation-silent", () => {
      if (!mounted.current) return;
      clearOverlay();
      void fetchRecentViolations(12)
        .then((data) => {
          if (mounted.current) setViolations(data);
        })
        .catch(() => undefined);
      void fetchDashboardSummary()
        .then((s) => {
          if (mounted.current) setSummary(s);
        })
        .catch(() => undefined);
    }));

    unlisteners.push(listen("warning-clear", () => {
      if (mounted.current) {
        clearOverlay();
      }
    }));

    unlisteners.push(listen("focus-session-started", () => {
      if (mounted.current) {
        setFocusSessionActive(true);
        void refresh();
      }
    }));

    unlisteners.push(listen("focus-session-stopped", () => {
      if (mounted.current) {
        clearOverlay();
        setFocusSessionActive(false);
        void refresh();
      }
    }));

    const summaryTimer = window.setInterval(() => {
      void Promise.all([fetchDashboardSummary(), fetchAnalyticsSummary()])
        .then(([s, a]) => {
          if (!mounted.current) return;
          // Merge current extension active status if already retrieved recently
          setSummary((prev) => {
            if (!prev) return s;
            return { ...s, extensionActive: prev.extensionActive };
          });
          setAnalytics(a);
        })
        .catch(() => undefined);
    }, TELEMETRY_POLL_MS);

    const extensionTimer = window.setInterval(() => {
      void checkBrowserExtensionConnection()
        .then((active) => {
          if (!mounted.current) return;
          setSummary((prev) => {
            if (!prev) return prev;
            if (prev.extensionActive === active) return prev;
            return { ...prev, extensionActive: active };
          });
        })
        .catch(() => undefined);
    }, 2500);

    const violationsTimer = window.setInterval(() => {
      void fetchRecentViolations(12)
        .then((data) => {
          if (mounted.current) setViolations(data);
        })
        .catch(() => undefined);
    }, VIOLATIONS_POLL_MS);

    return () => {
      mounted.current = false;
      unlisteners.forEach((p) => p.then((unlisten) => unlisten()));
      window.clearInterval(summaryTimer);
      window.clearInterval(extensionTimer);
      window.clearInterval(violationsTimer);
      if (warningIntervalRef.current) {
        window.clearInterval(warningIntervalRef.current);
      }
    };
  }, [isTauri, refresh]);

  useEffect(() => {
    if (!isTauri) return;

    const healthTimer = window.setInterval(() => {
      void refreshHealth().catch(() => undefined);
    }, healthPollIntervalMinutes * 60_000);

    return () => {
      window.clearInterval(healthTimer);
    };
  }, [isTauri, healthPollIntervalMinutes, refreshHealth]);

  return {
    loading,
    error,
    isTauri,
    summary,
    analytics,
    violations,
    health,
    healthPollIntervalMinutes,
    healthPollMinMinutes,
    healthPollMaxMinutes,
    warningOverlay,
    focusSessionActive,
    refreshingHealth,
    appIconMap,
    refresh,
    refreshHealth,
    forceRefreshHealth,
    setHealthPollInterval,
    runDiscovery,
  };
}

/** @deprecated use useAppTelemetry */
export function useDashboardTelemetry() {
  const telemetry = useAppTelemetry();
  return {
    loading: telemetry.loading,
    error: telemetry.error,
    isTauri: telemetry.isTauri,
    summary: telemetry.summary,
    violations: telemetry.violations,
    health: telemetry.health,
    refresh: telemetry.refresh,
  };
}
