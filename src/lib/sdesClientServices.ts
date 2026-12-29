import { invoke } from "@tauri-apps/api/core";
import { inTauriShell } from "./tauriApi";

export interface UpdateCheckResult {
  current_version: string;
  latest_version: string;
  update_available: boolean;
  notes: string;
  date: string;
  download_url: string;
}

export interface UpdateProgressEvent {
  downloaded: number;
  total: number;
  percent: number;
  status: string;
}

export interface SdesAuthSession {
  uid: string;
  email: string;
  display_name: string;
  provider: string;
  access_token: string;
  refresh_token: string;
  signed_in_at: string;
}

export const SDES_WEBSITE_ORIGIN = "https://sdes-website.vercel.app";

export async function checkAppUpdate(): Promise<UpdateCheckResult> {
  if (!inTauriShell()) {
    return {
      current_version: "0.2.0",
      latest_version: "0.2.0",
      update_available: false,
      notes: "",
      date: "",
      download_url: "",
    };
  }
  return invoke<UpdateCheckResult>("check_app_update");
}

export async function downloadAndInstallUpdate(downloadUrl: string): Promise<string> {
  return invoke<string>("download_and_install_update", { downloadUrl });
}

export async function startBrowserLogin(siteUrl?: string): Promise<SdesAuthSession> {
  return invoke<SdesAuthSession>("start_browser_login", {
    siteUrl: siteUrl ?? SDES_WEBSITE_ORIGIN,
  });
}

export async function getAuthSession(): Promise<SdesAuthSession | null> {
  if (!inTauriShell()) return null;
  return invoke<SdesAuthSession | null>("get_auth_session");
}

export async function clearAuthSession(): Promise<void> {
  if (!inTauriShell()) return;
  await invoke("clear_auth_session");
}
