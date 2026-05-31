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
  inTauriShell,
  saveHealthPollInterval,
} from "../lib/tauriApi";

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
  warningMessage: string | null;
  focusSessionActive: boolean;
  refresh: () => Promise<void>;
  refreshHealth: () => Promise<void>;
  setHealthPollInterval: (minutes: number) => Promise<void>;
  runDiscovery: () => Promise<string>;
}

const emptySummary = (): DashboardSummary => ({
  focusScore: 100,
  focusLabel: "Optimal Focus",
  focusMessage: "Generate a schedule to begin tracking.",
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
    timeRange: null,
    status: "none",
  },
  todayMissionStatus: 0,
  todayMission: {
    percentComplete: 0,
    plannedFocusMinutes: 0,
    completedFocusMinutes: 0,
    missions: [],
  },
  missionEncouragement: "Run system discovery and generate your AI schedule.",
  productivityStats: {
    avgFocusScore: 100,
    totalFocusTime: "0m",
    tasksCompleted: 0,
    violationsToday: 0,
    trend: { scores: [100, 100, 100, 100, 100, 100, 100], labels: [] },
  },
  sessionItems: [],
  recommendedResources: [],
  upcomingSchedule: [],
});

type PcHealthEventPayload = {
  cpuUsagePercent: number;
  memoryUsedPercent: number;
  memoryTotalBytes?: number;
  memoryUsedBytes?: number;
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
  const [warningMessage, setWarningMessage] = useState<string | null>(null);
  const [focusSessionActive, setFocusSessionActive] = useState(false);
  const mounted = useRef(true);

  const refreshHealth = useCallback(async () => {
    if (!inTauriShell()) return;
    const nextHealth = await fetchSystemHealth();
    if (mounted.current) setHealth(nextHealth);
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
      setError("SDES requires the Tauri desktop app. Run: npm run tauri dev");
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
    } catch (err) {
      if (!mounted.current) return;
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      if (mounted.current) setLoading(false);
    }
  }, []);

  const runDiscovery = useCallback(async () => {
    const { runSystemDiscovery } = await import("../lib/tauriApi");
    const result = await runSystemDiscovery();
    await refresh();
    return result.message;
  }, [refresh]);

  useEffect(() => {
    mounted.current = true;
    void refresh();

    if (!isTauri) {
      return () => {
        mounted.current = false;
      };
    }

    let unlistenHealth: (() => void) | undefined;
    let unlistenWarning: (() => void) | undefined;
    let unlistenViolation: (() => void) | undefined;
    let unlistenSessionStart: (() => void) | undefined;
    let unlistenSessionStop: (() => void) | undefined;

    void listen<PcHealthEventPayload>("pc-health-update", (event) => {
      if (!mounted.current) return;
      const payload = event.payload;
      setHealth((prev) => ({
        cpuUsagePercent: payload.cpuUsagePercent,
        memoryUsedPercent: payload.memoryUsedPercent,
        memoryTotalBytes: payload.memoryTotalBytes ?? prev?.memoryTotalBytes ?? 0,
        memoryUsedBytes: payload.memoryUsedBytes ?? prev?.memoryUsedBytes ?? 0,
        diskUsagePercent: prev?.diskUsagePercent ?? 0,
        uptimeSeconds: prev?.uptimeSeconds ?? 0,
        uptimeLabel: prev?.uptimeLabel ?? "—",
        lastCheckedAt: payload.lastCheckedAt,
      }));
    }).then((fn) => {
      unlistenHealth = fn;
    });

    void listen<{ message?: string; process_name?: string; grace_seconds?: number }>(
      "warning-animation",
      (event) => {
        if (!mounted.current) return;
        const p = event.payload;
        const name = p.process_name ?? "Unknown process";
        const secs = p.grace_seconds ?? 15;
        setWarningMessage(p.message ?? `Close ${name} within ${secs}s or it will be terminated.`);
        window.setTimeout(() => {
          if (mounted.current) setWarningMessage(null);
        }, (secs + 2) * 1000);
      },
    ).then((fn) => {
      unlistenWarning = fn;
    });

    void listen("enforcement-violation", () => {
      if (!mounted.current) return;
      setWarningMessage(null);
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
    }).then((fn) => {
      unlistenViolation = fn;
    });

    void listen("focus-session-started", () => {
      if (mounted.current) setFocusSessionActive(true);
    }).then((fn) => {
      unlistenSessionStart = fn;
    });

    void listen("focus-session-stopped", () => {
      if (mounted.current) setFocusSessionActive(false);
    }).then((fn) => {
      unlistenSessionStop = fn;
    });

    const summaryTimer = window.setInterval(() => {
      void Promise.all([fetchDashboardSummary(), fetchAnalyticsSummary()])
        .then(([s, a]) => {
          if (!mounted.current) return;
          setSummary(s);
          setAnalytics(a);
        })
        .catch(() => undefined);
    }, TELEMETRY_POLL_MS);

    const violationsTimer = window.setInterval(() => {
      void fetchRecentViolations(12)
        .then((data) => {
          if (mounted.current) setViolations(data);
        })
        .catch(() => undefined);
    }, VIOLATIONS_POLL_MS);

    return () => {
      mounted.current = false;
      unlistenHealth?.();
      unlistenWarning?.();
      unlistenViolation?.();
      unlistenSessionStart?.();
      unlistenSessionStop?.();
      window.clearInterval(summaryTimer);
      window.clearInterval(violationsTimer);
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
    warningMessage,
    focusSessionActive,
    refresh,
    refreshHealth,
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
