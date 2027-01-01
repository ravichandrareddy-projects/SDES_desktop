import { invoke } from "@tauri-apps/api/core";
import { inTauriShell, type ScheduleBlockPayload } from "./tauriApi";

export interface LocalModelInfo {
  fileName: string;
  path: string;
  sizeBytes: number;
  architecture: string;
  displayName: string;
  hasChatTemplate: boolean;
  compatible: boolean;
  compatibilityNote: string;
  isMuseQ4: boolean;
  isActive: boolean;
}

export interface EgoRuntimeStatus {
  runtimeAvailable: boolean;
  runtimePath: string | null;
  runtimeVersion: string;
  modelsDir: string;
  state: "missing_runtime" | "needs_setup" | "loading" | "ready" | "idle" | "error";
  activeModel: string | null;
  activeModelPath: string | null;
  port: number | null;
  coldStartMs: number | null;
  lastError: string | null;
  museModelBytes: number;
  museModelSha256: string;
}

export interface DownloadProgressEvent {
  downloaded: number;
  total: number;
  percent: number;
  status: "connecting" | "downloading" | "verifying" | "done" | "cancelled" | string;
}

export interface FixedCommitmentInput {
  title: string;
  startTime: string;
  endTime: string;
}

export interface ScheduleQuestionnaire {
  tasks: string;
  availableMinutes: number;
  startTime: string;
  deadline: string;
  fixedCommitments: FixedCommitmentInput[];
  breakMinutes: number;
  breakEveryMinutes: number;
  dateStamp: string;
}

export interface ValidatedScheduleResult {
  needsClarification: boolean;
  clarificationQuestion: string | null;
  blocks: ScheduleBlockPayload[];
  totalMinutes: number;
  repairs: string[];
  warnings: string[];
  elapsedMs: number;
  rawModelJson: string;
  modelFile: string;
}

export interface EgoChatReply {
  message: string;
  tone: string;
  elapsedMs: number;
  modelFile: string;
}

export interface EgoCompatTestResult {
  ok: boolean;
  kind: "chat" | "scheduling";
  elapsedMs: number;
  summary: string;
  detail: string;
}

export interface EgoVoiceInfo {
  name: string;
  culture: string;
  gender: string;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  let val = bytes;
  let i = 0;
  while (val >= 1024 && i < units.length - 1) {
    val /= 1024;
    i++;
  }
  return `${val.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

export async function egoGetStatus(): Promise<EgoRuntimeStatus> {
  if (!inTauriShell()) {
    return {
      runtimeAvailable: false,
      runtimePath: null,
      runtimeVersion: "b13885",
      modelsDir: "",
      state: "missing_runtime",
      activeModel: null,
      activeModelPath: null,
      port: null,
      coldStartMs: null,
      lastError: "Desktop app required for local EGO inference.",
      museModelBytes: 396708000,
      museModelSha256: "23d807f398255d1fb7afbce13e020930b4da2b0c2a48a15299f299bf26f3fab4",
    };
  }
  return invoke<EgoRuntimeStatus>("ego_get_status");
}

export async function egoListModels(): Promise<LocalModelInfo[]> {
  if (!inTauriShell()) return [];
  return invoke<LocalModelInfo[]>("ego_list_models");
}

export async function egoPickGgufFile(): Promise<string | null> {
  return invoke<string | null>("ego_pick_gguf_file");
}

export async function egoImportModel(
  sourcePath: string,
  expectedSha256?: string,
): Promise<LocalModelInfo> {
  return invoke<LocalModelInfo>("ego_import_model", { sourcePath, expectedSha256 });
}

export async function egoSelectModel(modelPath: string): Promise<LocalModelInfo> {
  return invoke<LocalModelInfo>("ego_select_model", { modelPath });
}

export async function egoRemoveModel(modelPath: string): Promise<void> {
  return invoke<void>("ego_remove_model", { modelPath });
}

export async function egoDownloadMuseModel(overrideUrl?: string): Promise<LocalModelInfo> {
  return invoke<LocalModelInfo>("ego_download_muse_model", { overrideUrl });
}

export async function egoCancelDownload(): Promise<void> {
  return invoke<void>("ego_cancel_download");
}

export async function egoStartRuntime(): Promise<EgoRuntimeStatus> {
  return invoke<EgoRuntimeStatus>("ego_start_runtime");
}

export async function egoStopRuntime(): Promise<void> {
  return invoke<void>("ego_stop_runtime");
}

export async function egoCancelRequest(): Promise<void> {
  return invoke<void>("ego_cancel_request");
}

export async function egoChat(message: string): Promise<EgoChatReply> {
  return invoke<EgoChatReply>("ego_chat", { message });
}

export async function egoTestChat(): Promise<EgoCompatTestResult> {
  return invoke<EgoCompatTestResult>("ego_test_chat");
}

export async function egoTestScheduling(): Promise<EgoCompatTestResult> {
  return invoke<EgoCompatTestResult>("ego_test_scheduling");
}

export async function egoGenerateScheduleDraft(
  questionnaire: ScheduleQuestionnaire,
): Promise<ValidatedScheduleResult> {
  return invoke<ValidatedScheduleResult>("ego_generate_schedule_draft", { questionnaire });
}

export async function egoListVoices(): Promise<EgoVoiceInfo[]> {
  if (!inTauriShell()) return [];
  return invoke<EgoVoiceInfo[]>("ego_list_voices");
}

export async function egoSpeak(
  text: string,
  eventKind: "chat" | "block" | "complete" | "preview" = "chat",
  voiceName?: string,
): Promise<boolean> {
  if (!inTauriShell()) return false;
  return invoke<boolean>("ego_speak", { text, eventKind, voiceName });
}

export async function egoStopSpeech(): Promise<void> {
  if (!inTauriShell()) return;
  return invoke<void>("ego_stop_speech");
}
