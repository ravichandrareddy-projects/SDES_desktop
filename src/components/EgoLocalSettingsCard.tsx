import { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import {
  CheckCircle2,
  Cpu,
  Download,
  FolderOpen,
  Loader2,
  Play,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  AlertTriangle,
} from "lucide-react";
import { toast } from "sonner";
import {
  egoCancelDownload,
  egoDownloadMuseModel,
  egoGetStatus,
  egoImportModel,
  egoListModels,
  egoListVoices,
  egoPickGgufFile,
  egoRemoveModel,
  egoSelectModel,
  egoSpeak,
  egoStopRuntime,
  egoStopSpeech,
  egoTestChat,
  egoTestScheduling,
  formatBytes,
  type DownloadProgressEvent,
  type EgoCompatTestResult,
  type EgoRuntimeStatus,
  type EgoVoiceInfo,
  type LocalModelInfo,
} from "../lib/egoLocal";
import { inTauriShell, updateSystemSetting } from "../lib/tauriApi";

interface Props {
  voiceEnabled: boolean;
  onVoiceEnabledChange: (enabled: boolean) => void;
  voiceName: string;
  onVoiceNameChange: (name: string) => void;
}

export default function EgoLocalSettingsCard({
  voiceEnabled,
  onVoiceEnabledChange,
  voiceName,
  onVoiceNameChange,
}: Props) {
  const [status, setStatus] = useState<EgoRuntimeStatus | null>(null);
  const [models, setModels] = useState<LocalModelInfo[]>([]);
  const [voices, setVoices] = useState<EgoVoiceInfo[]>([]);
  const [downloading, setDownloading] = useState(false);
  const [dlProgress, setDlProgress] = useState<DownloadProgressEvent | null>(null);
  const [testingChat, setTestingChat] = useState(false);
  const [testingSched, setTestingSched] = useState(false);
  const [chatResult, setChatResult] = useState<EgoCompatTestResult | null>(null);
  const [schedResult, setSchedResult] = useState<EgoCompatTestResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = async () => {
    try {
      const [s, m, v] = await Promise.all([
        egoGetStatus(),
        egoListModels(),
        egoListVoices(),
      ]);
      setStatus(s);
      setModels(m);
      setVoices(v);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  useEffect(() => {
    if (!inTauriShell()) return;
    void refresh();
    let unlisten: (() => void) | null = null;
    void listen<DownloadProgressEvent>("sdes-ego-download-progress", (ev) => {
      setDlProgress(ev.payload);
    }).then((fn) => {
      unlisten = fn;
    });
    return () => {
      unlisten?.();
    };
  }, []);

  const handleImport = async () => {
    setError(null);
    try {
      const path = await egoPickGgufFile();
      if (!path) return;
      const info = await egoImportModel(path);
      toast.success(`Imported ${info.fileName} (${info.architecture})`);
      await refresh();
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setError(msg);
      toast.error(msg);
    }
  };

  const handleDownload = async () => {
    setError(null);
    setDownloading(true);
    try {
      const info = await egoDownloadMuseModel();
      toast.success(`Downloaded and verified ${info.fileName}`);
      await refresh();
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (!msg.includes("CANCELLED")) {
        setError(msg);
        toast.error(msg);
      }
    } finally {
      setDownloading(false);
    }
  };

  const handleSelect = async (path: string) => {
    setError(null);
    try {
      const info = await egoSelectModel(path);
      setChatResult(null);
      setSchedResult(null);
      toast.success(`Active model: ${info.fileName}`);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const handleRemove = async (m: LocalModelInfo) => {
    setError(null);
    try {
      await egoRemoveModel(m.path);
      toast.success(`Removed ${m.fileName} from app storage`);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const handleTestChat = async () => {
    setTestingChat(true);
    setError(null);
    try {
      const res = await egoTestChat();
      setChatResult(res);
      toast.success(res.summary);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setTestingChat(false);
    }
  };

  const handleTestSched = async () => {
    setTestingSched(true);
    setError(null);
    try {
      const res = await egoTestScheduling();
      setSchedResult(res);
      toast.success(res.summary);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setTestingSched(false);
    }
  };

  return (
    <div
      style={{
        marginBottom: 16,
        padding: "16px 18px",
        borderRadius: 14,
        border: "1px solid rgba(52, 211, 153, 0.28)",
        background: "rgba(6, 20, 18, 0.45)",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Cpu size={16} color="#34d399" />
          <span style={{ fontSize: 13, fontWeight: 800, color: "#ecfdf5", letterSpacing: "0.04em", textTransform: "uppercase" }}>
            EGO Local AI (Run on this device)
          </span>
        </div>
        <span style={{ fontSize: 11, fontWeight: 700, color: status?.state === "ready" ? "#34d399" : "#94a3b8" }}>
          {status?.runtimeAvailable
            ? `llama.cpp ${status.runtimeVersion} · ${status.state.toUpperCase()}`
            : "Runtime missing"}
        </span>
      </div>

      <p style={{ margin: "0 0 12px", fontSize: 12, color: "#94a3b8", lineHeight: 1.5 }}>
        App-managed CPU inference — no API key or Ollama needed. Importing copies your GGUF into SDOES storage and leaves your original file untouched.
      </p>

      {/* Primary actions */}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
        <button
          type="button"
          onClick={() => void handleImport()}
          style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "7px 12px", borderRadius: 8, border: "1px solid rgba(52,211,153,0.4)", background: "rgba(16,185,129,0.14)", color: "#6ee7b7", fontSize: 12, fontWeight: 700, cursor: "pointer" }}
        >
          <FolderOpen size={13} /> Import GGUF…
        </button>

        {!downloading ? (
          <button
            type="button"
            onClick={() => void handleDownload()}
            style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "7px 12px", borderRadius: 8, border: "1px solid rgba(6,182,212,0.35)", background: "rgba(6,182,212,0.12)", color: "#67e8f9", fontSize: 12, fontWeight: 700, cursor: "pointer" }}
          >
            <Download size={13} /> Download Muse Q4 ({formatBytes(status?.museModelBytes ?? 396708000)})
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void egoCancelDownload()}
            style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "7px 12px", borderRadius: 8, border: "1px solid rgba(239,68,68,0.4)", background: "rgba(239,68,68,0.14)", color: "#fca5a5", fontSize: 12, fontWeight: 700, cursor: "pointer" }}
          >
            <Square size={12} /> Cancel Download
          </button>
        )}

        <button
          type="button"
          disabled={testingChat || !status?.activeModel}
          onClick={() => void handleTestChat()}
          style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "7px 12px", borderRadius: 8, border: "1px solid rgba(255,255,255,0.15)", background: "rgba(255,255,255,0.06)", color: "#e2e8f0", fontSize: 12, fontWeight: 600, cursor: "pointer" }}
        >
          {testingChat ? <Loader2 size={12} className="animate-spin" /> : <Play size={12} />} Test Chat
        </button>

        <button
          type="button"
          disabled={testingSched || !status?.activeModel}
          onClick={() => void handleTestSched()}
          style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "7px 12px", borderRadius: 8, border: "1px solid rgba(255,255,255,0.15)", background: "rgba(255,255,255,0.06)", color: "#e2e8f0", fontSize: 12, fontWeight: 600, cursor: "pointer" }}
        >
          {testingSched ? <Loader2 size={12} className="animate-spin" /> : <CheckCircle2 size={12} />} Test Scheduling
        </button>

        {status?.state === "ready" && (
          <button
            type="button"
            onClick={() => void egoStopRuntime().then(() => { toast.info("Local runtime stopped"); void refresh(); })}
            style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "7px 12px", borderRadius: 8, border: "1px solid rgba(245,158,11,0.4)", background: "rgba(245,158,11,0.12)", color: "#fde68a", fontSize: 12, fontWeight: 600, cursor: "pointer" }}
          >
            <Square size={11} /> Unload RAM
          </button>
        )}
      </div>

      {downloading && dlProgress && (
        <div style={{ marginBottom: 10, fontSize: 11.5, color: "#a7f3d0" }}>
          {dlProgress.status}… {dlProgress.percent}% ({formatBytes(dlProgress.downloaded)} / {formatBytes(dlProgress.total)})
        </div>
      )}

      {error && (
        <div style={{ display: "flex", gap: 7, padding: 9, borderRadius: 9, background: "rgba(239,68,68,0.12)", border: "1px solid rgba(239,68,68,0.35)", fontSize: 11.5, color: "#fca5a5", marginBottom: 10 }}>
          <AlertTriangle size={14} style={{ flexShrink: 0, marginTop: 1 }} />
          <span>{error}</span>
        </div>
      )}

      {(chatResult || schedResult) && (
        <div style={{ display: "grid", gap: 6, marginBottom: 12, fontSize: 11.5 }}>
          {chatResult && (
            <div style={{ padding: "7px 10px", borderRadius: 8, background: "rgba(16,185,129,0.1)", border: "1px solid rgba(52,211,153,0.28)", color: "#a7f3d0" }}>
              <strong>{chatResult.summary}:</strong> {chatResult.detail}
            </div>
          )}
          {schedResult && (
            <div style={{ padding: "7px 10px", borderRadius: 8, background: "rgba(6,182,212,0.1)", border: "1px solid rgba(6,182,212,0.28)", color: "#a5f3fc" }}>
              <strong>{schedResult.summary}:</strong> {schedResult.detail}
            </div>
          )}
        </div>
      )}

      {/* Installed models list */}
      <div style={{ display: "grid", gap: 6, marginBottom: 14 }}>
        {models.length === 0 ? (
          <div style={{ fontSize: 11.5, color: "#64748b", padding: "8px 0" }}>
            No models stored in SDOES yet. Import a GGUF file (e.g. sdoes-ego-q4-speed-variant.gguf) or download Muse Q4.
          </div>
        ) : (
          models.map((m) => (
            <div
              key={m.path}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 8,
                padding: "8px 10px",
                borderRadius: 9,
                background: m.isActive ? "rgba(16,185,129,0.12)" : "rgba(255,255,255,0.03)",
                border: `1px solid ${m.isActive ? "rgba(52,211,153,0.45)" : "rgba(255,255,255,0.08)"}`,
              }}
            >
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 12.5, fontWeight: 700, color: "#f1f5f9", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {m.fileName} {m.isActive && <span style={{ color: "#34d399", fontSize: 10.5 }}>• ACTIVE</span>}
                </div>
                <div style={{ fontSize: 10.5, color: "#94a3b8" }}>
                  {m.architecture} · {formatBytes(m.sizeBytes)} · {m.hasChatTemplate ? "Chat template embedded" : "No chat template"}
                </div>
              </div>
              <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
                {!m.isActive && (
                  <button
                    type="button"
                    onClick={() => void handleSelect(m.path)}
                    style={{ padding: "5px 10px", borderRadius: 7, border: "1px solid rgba(52,211,153,0.35)", background: "rgba(16,185,129,0.1)", color: "#6ee7b7", fontSize: 11, fontWeight: 700, cursor: "pointer" }}
                  >
                    Use
                  </button>
                )}
                <button
                  type="button"
                  title="Remove app-managed model copy"
                  onClick={() => void handleRemove(m)}
                  style={{ padding: "5px 8px", borderRadius: 7, border: "1px solid rgba(239,68,68,0.3)", background: "rgba(239,68,68,0.08)", color: "#f87171", fontSize: 11, cursor: "pointer" }}
                >
                  <Trash2 size={12} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Windows SAPI Voice Settings */}
      <div style={{ paddingTop: 12, borderTop: "1px solid rgba(255,255,255,0.08)", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          {voiceEnabled ? <Volume2 size={15} color="#34d399" /> : <VolumeX size={15} color="#64748b" />}
          <div>
            <div style={{ fontSize: 12.5, fontWeight: 700, color: "#e2e8f0" }}>EGO Voice Output (Windows TTS)</div>
            <div style={{ fontSize: 10.5, color: "#94a3b8" }}>No microphone needed. Speaks short replies, block notices &amp; session completions.</div>
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <select
            value={voiceName}
            onChange={(e) => {
              const v = e.target.value;
              onVoiceNameChange(v);
              void updateSystemSetting("ego_voice_name", v);
            }}
            style={{ padding: "6px 8px", borderRadius: 8, background: "rgba(8,12,24,0.85)", border: "1px solid rgba(255,255,255,0.12)", color: "#e2e8f0", fontSize: 11.5 }}
          >
            <option value="">System Default Voice</option>
            {voices.map((v) => (
              <option key={v.name} value={v.name}>
                {v.name} ({v.culture})
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => void egoSpeak("EGO voice check. Stay focused on your mission.", "preview", voiceName || undefined)}
            style={{ padding: "6px 10px", borderRadius: 8, border: "1px solid rgba(52,211,153,0.35)", background: "rgba(16,185,129,0.1)", color: "#6ee7b7", fontSize: 11.5, fontWeight: 600, cursor: "pointer" }}
          >
            Preview
          </button>
          <button
            type="button"
            onClick={() => {
              const next = !voiceEnabled;
              onVoiceEnabledChange(next);
              if (!next) void egoStopSpeech();
              void updateSystemSetting("ego_voice_enabled", next ? "1" : "0");
              toast.success(next ? "EGO voice enabled" : "EGO voice muted");
            }}
            style={{
              padding: "6px 12px",
              borderRadius: 8,
              border: `1px solid ${voiceEnabled ? "rgba(52,211,153,0.5)" : "rgba(255,255,255,0.16)"}`,
              background: voiceEnabled ? "rgba(16,185,129,0.22)" : "rgba(255,255,255,0.06)",
              color: voiceEnabled ? "#6ee7b7" : "#94a3b8",
              fontSize: 11.5,
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            {voiceEnabled ? "ON" : "OFF"}
          </button>
        </div>
      </div>
    </div>
  );
}
