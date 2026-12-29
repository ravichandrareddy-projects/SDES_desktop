import { invoke, isTauri } from "@tauri-apps/api/core";

export interface DashboardCurrentTask {
  title: string;
  timeRange: string | null;
  status: string;
  mode: string;
  modeLabel?: string;
  isActive: boolean;
  remainingSeconds: number;
  totalSeconds?: number;
  progressPercent?: number;
  scheduleId: number | null;
}

export interface DashboardMission {
  label: string;
  done: boolean;
  scheduleId?: number;
}

export interface DashboardTodayMission {
  percentComplete: number;
  plannedFocusMinutes: number;
  completedFocusMinutes: number;
  missions: DashboardMission[];
}

export interface DashboardScheduleItem {
  task: string;
  time: string;
  status: string;
  remaining: string | null;
  scheduleId: number;
  /** Seconds until the block starts (0 when started/past). */
  startsInSeconds?: number;
}

export interface DashboardResourceItem {
  resourceType: string;
  resourceValue: string;
  label: string;
  sub: string;
}

interface ProductivityTrend {
  scores: number[];
  labels: string[];
}

export interface DashboardProductivityStats {
  avgFocusScore: number;
  totalFocusTime: string;
  tasksCompleted: number;
  violationsToday: number;
  trend: ProductivityTrend;
  trendHistory?: ProductivityTrend;
}

export interface WorkspaceSnapshotPreview {
  id: string;
  capturedAt: string;
  openApps: string[];
  openFolders: string[];
  openTabs: string[];
}

export interface DashboardSummary {
  focusScore: number;
  focusLabel: string;
  focusMessage: string;
  currentTask: DashboardCurrentTask;
  nextTask: {
    title: string;
    startTime: string | null;
    endTime?: string | null;
    timeRange: string | null;
    status: string;
    scheduleId?: number | null;
    dateStamp?: string | null;
    dayOffset?: number;
    startsInSeconds?: number;
    smartLabel?: string;
    shortWhen?: string | null;
  };
  isLowEndDevice?: boolean;
  todayMissionStatus: number;
  todayMission: DashboardTodayMission;
  missionEncouragement: string;
  productivityStats: DashboardProductivityStats;
  sessionItems: DashboardResourceItem[];
  recommendedResources: DashboardResourceItem[];
  resumeItems?: DashboardResourceItem[];
  latestSnapshot?: WorkspaceSnapshotPreview | null;
  upcomingSchedule: DashboardScheduleItem[];
  healthRestartLimitHours?: number;
  dailyGoalMinutes?: number;
  extensionActive?: boolean;
}

export interface EnforcementLogItem {
  id?: number;
  type: "blocked" | "terminated" | "warning" | string;
  label: string;
  site: string;
  time: string;
  scoreDelta?: number;
  createdAt?: string;
}

export interface SystemHealthSnapshot {
  cpuUsagePercent: number;
  memoryUsedPercent: number;
  memoryTotalBytes: number;
  memoryUsedBytes: number;
  diskUsagePercent: number;
  uptimeSeconds: number;
  uptimeLabel: string;
  osUptimeSeconds?: number;
  osUptimeLabel?: string;
  clearedFiles?: number;
  reclaimedBytes?: number;
  lastCheckedAt: string;
}

/** Formats RFC 3339 timestamps cleanly and preserves legacy pre-formatted clock strings. */
export function formatHealthTime(raw?: string | null): string {
  if (!raw) return "—";
  const parsed = new Date(raw);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }
  return raw;
}

export function runningInTauri(): boolean {
  return isTauri();
}

export const inTauriShell = runningInTauri;

export async function fetchDashboardSummary(): Promise<DashboardSummary> {
  return invoke<DashboardSummary>("get_dashboard_summary");
}

export async function fetchRecentViolations(limit = 10): Promise<EnforcementLogItem[]> {
  return invoke<EnforcementLogItem[]>("get_recent_violations", { limit });
}

export async function fetchSystemHealth(): Promise<SystemHealthSnapshot> {
  return invoke<SystemHealthSnapshot>("cmd_get_current_system_health");
}

export interface HealthPollSettings {
  intervalSeconds: number;
  intervalMinutes: number;
  minMinutes: number;
  maxMinutes: number;
  defaultMinutes?: number;
}

export async function fetchHealthPollSettings(): Promise<HealthPollSettings> {
  return invoke<HealthPollSettings>("get_health_poll_settings");
}

export async function saveHealthPollInterval(intervalMinutes: number): Promise<HealthPollSettings> {
  return invoke<HealthPollSettings>("set_health_poll_interval", { intervalMinutes });
}
