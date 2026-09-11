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
  iconBase64?: string | null;
}

export interface ScheduleBlockPayload {
  id?: number | null;
  task_name: string;
  start_time: string;
  end_time: string;
  date_stamp: string;
  status: string;
  template_id?: string | null;
}

export type TickStatus = "pending" | "done" | "missed";

export interface DayScheduleBlock {
  id: number;
  task_name: string;
  start_time: string;
  end_time: string;
  date_stamp: string;
  status: string;
  tick_status: TickStatus;
  focus_seconds: number;
  template_id?: string | null;
  resources: Array<{ resourceType: string; resourceValue: string; label?: string }>;
  permitted_apps: string[];
  permitted_urls: string[];
}

/* ── Focus Templates ── */

export interface FocusTemplate {
  id: string;
  name: string;
  description: string;
  icon: string;
  color: string;
  apps: string[];
  websites: string[];
  suggested_blocks: Array<{ task_name: string; start_time: string; end_time: string }>;
}

export async function listFocusTemplates(): Promise<FocusTemplate[]> {
  return invoke<FocusTemplate[]>("list_focus_templates");
}

export async function applyTemplateToBlock(scheduleId: number, templateId: string): Promise<void> {
  return invoke("apply_template_to_block", { scheduleId, templateId });
}

export async function setBlockAllowlist(
  scheduleId: number,
  apps: string[],
  urls: string[],
): Promise<void> {
  return invoke("set_block_allowlist", { scheduleId, apps, urls });
}

/* ── Schedule History (system ticks) ── */

export interface HistoryBlock {
  id: number;
  task_name: string;
  start_time: string;
  end_time: string;
  status: string;
  tick_status: TickStatus;
  focus_seconds: number;
  template_id?: string | null;
}

export interface HistoryDay {
  date: string;
  blocks: HistoryBlock[];
  blocks_done: number;
  blocks_missed: number;
  blocks_total: number;
  focus_minutes: number;
}

export async function fetchScheduleHistory(fromDate: string, toDate: string): Promise<HistoryDay[]> {
  return invoke<HistoryDay[]>("get_schedule_history", { fromDate, toDate });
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

export async function fetchDaySchedule(date?: string): Promise<DayScheduleBlock[]> {
  const blocks = await invoke<DayScheduleBlock[]>("get_current_day_schedule", {
    date: date ?? null,
  });
  return (blocks || []).filter(b => b.status !== "deleted");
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

export async function changePassword(newPassword: string): Promise<void> {
  return invoke("change_password", { newPassword });
}

export async function verifyPassword(password: string): Promise<boolean> {
  return invoke<boolean>("verify_password", { password });
}

export async function factoryReset(): Promise<void> {
  return invoke("factory_reset");
}

export interface AppAssessment {
  app: string;
  reason: string;
}

export interface WorkspaceAssessment {
  productivityScore: number;
  productiveResources: AppAssessment[];
  distractions: AppAssessment[];
  recommendation: string;
}

export async function fetchActiveProcesses(): Promise<string[]> {
  return invoke<string[]>("get_active_processes");
}

export async function assessWorkspaceWithAI(currentTask: string, scannedApps: string[]): Promise<WorkspaceAssessment> {
  return invoke<WorkspaceAssessment>("assess_workspace_with_ai", {
    currentTask,
    scannedApps,
  });
}

/* ── Focus Session Control ── */

export interface FocusSessionStatus {
  isActive: boolean;
  scheduleId: number | null;
  taskName: string | null;
  startedAt: string | null;
}

export async function startFocusSession(scheduleId?: number): Promise<FocusSessionStatus> {
  return invoke<FocusSessionStatus>("start_focus_session", {
    scheduleId: scheduleId ?? null,
  });
}

export async function stopFocusSession(): Promise<FocusSessionStatus> {
  return invoke<FocusSessionStatus>("stop_focus_session");
}

export async function getFocusSessionStatus(): Promise<FocusSessionStatus> {
  return invoke<FocusSessionStatus>("get_focus_session_status");
}

/* ── Focus History & Score ── */

export interface FocusHistoryTrends {
  scores: number[];
  labels: string[];
  dailyMinutes: number[];
}

export async function getFocusHistoryTrends(): Promise<FocusHistoryTrends> {
  return invoke<FocusHistoryTrends>("get_focus_history_trends");
}

export async function modifyFocusScore(delta: number, reason: string): Promise<{ newScore: number }> {
  return invoke<{ newScore: number }>("modify_focus_score", { delta, reason });
}

export async function completeScheduleBlock(durationMinutes: number, taskType: string): Promise<{ focusScore: number }> {
  return invoke<{ focusScore: number }>("complete_schedule_block", { durationMinutes, taskType });
}

/* ── System Scan Stats ── */

export interface SystemScanStats {
  systemAppsProtected: number;
  userAppsScanned: number;
  websitesDetected: number;
}

export async function getSystemScanStats(): Promise<SystemScanStats> {
  return invoke<SystemScanStats>("get_system_scan_stats");
}

/* ── Bulk Schedule Save ── */

export async function saveScheduleBulk(blocks: ScheduleBlockPayload[]): Promise<void> {
  return invoke("save_schedule_bulk", { blocks });
}

/* ── Force System Refresh ── */

export interface ForceRefreshResult {
  cpuUsagePercent: number;
  memoryUsedPercent: number;
  memoryTotalBytes: number;
  memoryUsedBytes: number;
  diskUsagePercent: number;
  uptimeSeconds: number;
  uptimeLabel: string;
  lastCheckedAt: string;
}

export async function forceSystemRefresh(): Promise<ForceRefreshResult> {
  return invoke<ForceRefreshResult>("force_system_refresh");
}

/* ── Resume Previous Task ── */

export interface ResumePreviousTaskResult {
  restored: boolean;
  sessionId?: number;
  startedAt?: string;
  taskName?: string;
  message: string;
  snapshotAvailable?: boolean;
}

export async function resumePreviousTask(): Promise<ResumePreviousTaskResult> {
  return invoke<ResumePreviousTaskResult>("resume_previous_task");
}

/* ── Get Most Recent Session ── */

export interface MostRecentSession {
  id: number | null;
  startedAt: string | null;
  endedAt: string | null;
  taskName: string | null;
}

export async function getMostRecentSession(): Promise<MostRecentSession> {
  return invoke<MostRecentSession>("get_most_recent_session");
}

/* ── Manual Assessment ── */

export interface ManualAssessmentData {
  apps: string[];
  urls: string[];
}

export async function saveManualAssessment(
  scheduleId: number,
  apps: string[],
  urls: string[],
): Promise<void> {
  return invoke("save_manual_assessment", {
    scheduleId,
    apps,
    urls,
  });
}

export async function loadManualAssessment(
  scheduleId: number,
): Promise<ManualAssessmentData> {
  return invoke<ManualAssessmentData>("load_manual_assessment", {
    scheduleId,
  });
}

/* ── Enforcement Live Test ── */

export interface EnforcementTestResult {
  success: boolean;
  scheduleId: number;
  testPid: number;
  message: string;
}

export async function triggerEnforcementTest(): Promise<EnforcementTestResult> {
  return invoke<EnforcementTestResult>("trigger_enforcement_test");
}

/* ── Browser Extension Integration ── */

export async function checkBrowserExtensionConnection(): Promise<boolean> {
  if (typeof window !== "undefined" && window.localStorage?.getItem("MOCK_EXT_CONNECTED") === "true") {
    return true;
  }
  return invoke<boolean>("check_extension_active");
}

/* ── Resource Launcher ── */

export async function launchResource(
  resourceType: string,
  resourceValue: string,
): Promise<void> {
  return invoke("launch_resource", { resourceType, resourceValue });
}

/* ── Mobile Companion Connection ── */

/**
 * Returns true if the Android companion app has pinged this PC
 * within the last 15 seconds.
 */
export async function checkMobileConnection(): Promise<boolean> {
  if (typeof window !== "undefined" && window.localStorage?.getItem("MOCK_MOBILE_CONNECTED") === "true") {
    return true;
  }
  return invoke<boolean>("is_mobile_connected");
}

/**
 * Returns the PC's local network IP address (e.g. "192.168.1.42").
 * Used to generate the QR code for mobile pairing.
 */
export async function getLocalIp(): Promise<string> {
  return invoke<string>("get_local_ip");
}

/* ── File Scanner ── */

export interface FileScanCategory {
  category: string;
  count: number;
  bytes: number;
}

export interface FileEntryLite {
  path: string;
  name: string;
  size_bytes?: number;
  sizeBytes?: number;
  category: string;
  modified_ts?: number;
  modifiedTs?: number;
}

export interface FileScanReport {
  roots: string[];
  totalFiles: number;
  totalBytes: number;
  categories: FileScanCategory[];
  largest: FileEntryLite[];
  junk: FileEntryLite[];
  durationMs: number;
  cancelled?: boolean;
  scannedAt?: string;
}

export async function startFileScan(roots?: string[]): Promise<FileScanReport> {
  return invoke<FileScanReport>("start_file_scan", { roots: roots ?? null });
}

export async function getLatestFileScanReport(): Promise<FileScanReport | null> {
  return invoke<FileScanReport | null>("get_latest_file_scan_report");
}

export async function cancelFileScan(): Promise<void> {
  return invoke("cancel_file_scan");
}
