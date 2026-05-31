import { invoke } from "@tauri-apps/api/core";
import { openPath, openUrl } from "@tauri-apps/plugin-opener";

export {
  fetchDashboardSummary,
  fetchRecentViolations,
  fetchSystemHealth,
  fetchHealthPollSettings,
  saveHealthPollInterval,
  runningInTauri,
  inTauriShell,
  type DashboardSummary,
  type DashboardCurrentTask,
  type DashboardResourceItem,
  type DashboardScheduleItem,
  type EnforcementLogItem,
  type SystemHealthSnapshot,
  type HealthPollSettings,
} from "./dashboard";

export interface InstalledAppRow {
  id: number;
  exeName: string;
  displayName: string;
  installPath: string | null;
  category: string;
  isWhitelisted: boolean;
  status: string;
  productivity: string;
}

export interface ScheduleBlockPayload {
  id?: number | null;
  task_name: string;
  start_time: string;
  end_time: string;
  date_stamp: string;
  status: string;
}

export interface DayScheduleBlock {
  id: number;
  task_name: string;
  start_time: string;
  end_time: string;
  date_stamp: string;
  status: string;
  resources: Array<{ resourceType: string; resourceValue: string; label?: string }>;
}

export interface AnalyticsSummary {
  dashboard: import("./dashboard").DashboardSummary;
  totalApplications: number;
  whitelistedApplications: number;
  violationsToday: number;
  sessions: Array<{
    id: number;
    task: string;
    startTime: string;
    endTime: string;
    dateStamp: string;
    status: string;
  }>;
  distractionSites: Array<{ site: string; count: number }>;
  totalDistractions: number;
  categoryBreakdown: Array<{ label: string; count: number }>;
  dailyFocus: Array<{ label: string; minutes: number; hours: number }>;
}

export async function fetchInstalledApps(search?: string): Promise<InstalledAppRow[]> {
  return invoke<InstalledAppRow[]>("get_installed_apps", { search: search ?? null });
}

export async function fetchAnalyticsSummary(): Promise<AnalyticsSummary> {
  return invoke<AnalyticsSummary>("get_analytics_summary");
}

export async function fetchDaySchedule(): Promise<DayScheduleBlock[]> {
  return invoke<DayScheduleBlock[]>("get_current_day_schedule");
}

export async function runSystemDiscovery(): Promise<{ apps_discovered: number; message: string }> {
  return invoke("trigger_system_discovery");
}

export interface InitStatus {
  databaseReady: boolean;
  databasePath: string;
  initComplete: boolean;
  initialScanComplete: boolean;
  installedAppCount: number;
  lastDiscoveryAt: string | null;
}

export async function checkInitStatus(): Promise<InitStatus> {
  return invoke<InitStatus>("check_init_status");
}

export async function getSystemSettings(): Promise<Record<string, string>> {
  return invoke<Record<string, string>>("get_system_settings");
}

export async function getLatestWorkspaceSnapshot(): Promise<{
  id: string;
  capturedAt: string;
  payload: unknown;
} | null> {
  return invoke("get_latest_workspace_snapshot");
}

export async function resumeWorkspace(snapshotId: string): Promise<void> {
  return invoke("cmd_resume_workspace", { snapshotId });
}

export async function captureWorkspace(): Promise<string> {
  return invoke<string>("cmd_capture_workspace");
}

export async function generateSchedule(
  goals: string,
  hours: number,
  subjects?: string,
  breakMinutes?: number,
) {
  return invoke("generate_ai_schedule", {
    goals,
    hours,
    subjects: subjects ?? null,
    breakMinutes: breakMinutes ?? null,
  });
}

export async function saveScheduleBlock(block: ScheduleBlockPayload) {
  return invoke("update_schedule_block", { block });
}

export async function toggleAppWhitelist(appId: number, whitelisted: boolean) {
  return invoke("set_app_whitelist", { appId, whitelisted });
}

export async function openResourcePath(path: string) {
  if (path.startsWith("http://") || path.startsWith("https://")) {
    await openUrl(path);
  } else {
    await openPath(path);
  }
}

export async function openWorkspaceResources(
  resources: Array<{ resourceType: string; resourceValue: string }>,
) {
  const priority = ["ide", "documentation_folder", "book_folder", "pdf_viewer", "toolchain"];
  for (const type of priority) {
    const match = resources.find((r) => r.resourceType === type);
    if (match?.resourceValue) {
      await openResourcePath(match.resourceValue);
      return;
    }
  }
  if (resources[0]?.resourceValue) {
    await openResourcePath(resources[0].resourceValue);
  }
}

export async function exportProductivityReport(format: "csv" | "pdf"): Promise<string> {
  return invoke<string>("export_productivity_report", { format });
}

export async function updateAppCategory(
  exeName: string,
  category: string,
  isWhitelisted: boolean,
): Promise<void> {
  return invoke("update_app_category", { exeName, category, isWhitelisted });
}

export async function updateSystemSetting(key: string, value: string): Promise<void> {
  return invoke("update_system_setting", { key, value });
}
