import { useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import {
  CalendarPlus,
  Download,
  FolderOpen,
  Loader2,
  Send,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
  X,
  AlertTriangle,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import {
  egoCancelDownload,
  egoCancelRequest,
  egoChat,
  egoDownloadMuseModel,
  egoGetStatus,
  egoImportModel,
  egoPickGgufFile,
  egoSpeak,
  egoStopSpeech,
  formatBytes,
  type DownloadProgressEvent,
  type EgoRuntimeStatus,
} from "../lib/egoLocal";

interface ChatLine {
  id: number;
  role: "user" | "ego";
  text: string;
  meta?: string;
}

export default function EgoAiPanel() {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<EgoRuntimeStatus | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(false);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [dlProgress, setDlProgress] = useState<DownloadProgressEvent | null>(null);
  const [messages, setMessages] = useState<ChatLine[]>([
    {
      id: 0,
      role: "ego",
      text: "Hey — I’m EGO. I run right on your laptop. Ask a quick focus question or open Schedule Builder to plan your day.",
    },
  ]);

  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const nextId = useRef(1);

  const refreshStatus = async () => {
    setLoadingStatus(true);
    try {
      const s = await egoGetStatus();
      setStatus(s);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoadingStatus(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    void refreshStatus();
    const timer = window.setTimeout(() => inputRef.current?.focus(), 60);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    const onOpen = () => setOpen(true);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && open) setOpen(false);
    };
    window.addEventListener("sdes:open-ego-ai", onOpen);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("sdes:open-ego-ai", onOpen);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useEffect(() => {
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

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, sending]);

  const handleDownload = async () => {
    setError(null);
    setDownloading(true);
    setDlProgress({ downloaded: 0, total: status?.museModelBytes ?? 396708000, percent: 0, status: "connecting" });
    try {
      const model = await egoDownloadMuseModel();
      toast.success(`EGO model ready: ${model.fileName}`);
      await refreshStatus();
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (!msg.includes("CANCELLED")) setError(msg);
    } finally {
      setDownloading(false);
    }
  };

  const handleImportLocal = async () => {
    setError(null);
    try {
      const picked = await egoPickGgufFile();
      if (!picked) return;
      const model = await egoImportModel(picked);
      toast.success(`Imported ${model.fileName} (${model.architecture})`);
      await refreshStatus();
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setError(msg);
    }
  };

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const text = input.trim();
    if (!text || sending) return;
    setError(null);
    setInput("");
    setMessages((prev) => [...prev, { id: nextId.current++, role: "user", text }]);
    setSending(true);
    try {
      const reply = await egoChat(text);
      setMessages((prev) => [
        ...prev,
        {
          id: nextId.current++,
          role: "ego",
          text: reply.message,
          meta: `${(reply.elapsedMs / 1000).toFixed(1)}s · ${reply.modelFile}`,
        },
      ]);
      void refreshStatus();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (!msg.includes("CANCELLED")) setError(msg);
    } finally {
      setSending(false);
    }
  };

  const needsSetup = status?.state === "needs_setup";
  const missingRuntime = status?.state === "missing_runtime";

  return (
    <>
      {/* Bottom-right emerald EGO AI launcher */}
      <button
        type="button"
        data-tour="ego-ai-launcher"
        aria-label={open ? "Close EGO AI" : "Open EGO AI"}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        style={{
          position: "fixed",
          right: 18,
          bottom: 18,
          zIndex: 9200,
          display: "inline-flex",
          alignItems: "center",
          gap: 8,
          height: 44,
          padding: open ? "0 14px" : "0 16px 0 12px",
          borderRadius: 999,
          border: "1px solid rgba(52, 211, 153, 0.55)",
          background: open
            ? "rgba(6, 78, 59, 0.96)"
            : "linear-gradient(135deg, rgba(16, 185, 129, 0.92), rgba(5, 150, 105, 0.92))",
          color: "#ecfdf5",
          fontWeight: 700,
          fontSize: 13,
          letterSpacing: "0.02em",
          cursor: "pointer",
          boxShadow: "0 10px 30px rgba(0, 0, 0, 0.45), 0 0 22px rgba(16, 185, 129, 0.35)",
          backdropFilter: "blur(14px)",
        }}
      >
        {open ? (
          <>
            <X size={16} /> Close EGO
          </>
        ) : (
          <>
            <span
              style={{
                width: 24,
                height: 24,
                borderRadius: 999,
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                background: "rgba(255,255,255,0.18)",
              }}
            >
              <Sparkles size={14} />
            </span>
            EGO AI
          </>
        )}
      </button>

      {/* Glass Panel — sized cleanly for small laptop screens (960×540+) */}
      {open && (
        <aside
          role="dialog"
          aria-label="EGO AI Local Assistant"
          style={{
            position: "fixed",
            right: 18,
            bottom: 72,
            zIndex: 9201,
            width: "min(380px, calc(100vw - 36px))",
            maxHeight: "min(460px, calc(100vh - 116px))",
            display: "flex",
            flexDirection: "column",
            borderRadius: 18,
            border: "1px solid rgba(52, 211, 153, 0.38)",
            background: "rgba(7, 14, 18, 0.94)",
            backdropFilter: "blur(24px)",
            WebkitBackdropFilter: "blur(24px)",
            boxShadow: "0 24px 70px rgba(0, 0, 0, 0.65), 0 0 32px rgba(16, 185, 129, 0.16)",
            color: "#ecfdf5",
            overflow: "hidden",
          }}
        >
          {/* Header */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "12px 14px",
              borderBottom: "1px solid rgba(52, 211, 153, 0.18)",
              background: "rgba(16, 185, 129, 0.08)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
              <span
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: 10,
                  background: "rgba(16, 185, 129, 0.22)",
                  border: "1px solid rgba(52, 211, 153, 0.45)",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "#6ee7b7",
                }}
              >
                <Sparkles size={15} />
              </span>
              <div>
                <div style={{ fontSize: 13.5, fontWeight: 800, lineHeight: 1.1 }}>
                  EGO AI <span style={{ fontSize: 10, fontWeight: 600, color: "#6ee7b7" }}>LOCAL CPU</span>
                </div>
                <div style={{ fontSize: 10.5, color: "#94a3b8", marginTop: 2 }}>
                  {loadingStatus
                    ? "Checking runtime…"
                    : status?.state === "ready"
                      ? `Ready · ${status.activeModel}`
                      : status?.state === "loading"
                        ? "Loading model…"
                        : needsSetup
                          ? "Setup required"
                          : missingRuntime
                            ? "Runtime missing"
                            : status?.state === "idle"
                              ? `Standby · ${status.activeModel}`
                              : "Attention needed"}
                </div>
              </div>
            </div>
            <div style={{ display: "flex", gap: 6 }}>
              <button
                type="button"
                title="Stop speech"
                aria-label="Stop speech"
                onClick={() => void egoStopSpeech()}
                style={{
                  background: "rgba(255,255,255,0.06)",
                  border: "1px solid rgba(255,255,255,0.1)",
                  color: "#cbd5e1",
                  borderRadius: 8,
                  padding: 5,
                  cursor: "pointer",
                  display: "flex",
                }}
              >
                <VolumeX size={13} />
              </button>
              <button
                type="button"
                title="Refresh status"
                aria-label="Refresh status"
                onClick={() => void refreshStatus()}
                style={{
                  background: "rgba(255,255,255,0.06)",
                  border: "1px solid rgba(255,255,255,0.1)",
                  color: "#cbd5e1",
                  borderRadius: 8,
                  padding: 5,
                  cursor: "pointer",
                  display: "flex",
                }}
              >
                <RefreshCw size={13} />
              </button>
            </div>
          </div>

          {/* Setup state */}
          {needsSetup ? (
            <div style={{ padding: 16, display: "flex", flexDirection: "column", gap: 12 }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: "#ecfdf5" }}>
                Set up EGO on this device
              </div>
              <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.55, color: "#94a3b8" }}>
                Download Muse&apos;s Q4 local model ({formatBytes(status?.museModelBytes ?? 396708000)}).
                Once downloaded, EGO runs completely offline on your CPU — no API key needed.
              </p>

              {downloading && dlProgress && (
                <div style={{ padding: 10, borderRadius: 10, background: "rgba(16,185,129,0.1)", border: "1px solid rgba(52,211,153,0.3)" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11.5, marginBottom: 6 }}>
                    <span style={{ textTransform: "capitalize" }}>{dlProgress.status}…</span>
                    <span>{dlProgress.percent}%</span>
                  </div>
                  <div style={{ height: 6, borderRadius: 99, background: "rgba(255,255,255,0.1)", overflow: "hidden" }}>
                    <div style={{ width: `${dlProgress.percent}%`, height: "100%", background: "#10b981", transition: "width 0.2s" }} />
                  </div>
                  <div style={{ fontSize: 10.5, color: "#94a3b8", marginTop: 5 }}>
                    {formatBytes(dlProgress.downloaded)} / {formatBytes(dlProgress.total)}
                  </div>
                </div>
              )}

              {error && (
                <div style={{ display: "flex", gap: 8, padding: 10, borderRadius: 10, background: "rgba(239,68,68,0.12)", border: "1px solid rgba(239,68,68,0.35)", fontSize: 11.5, color: "#fca5a5" }}>
                  <AlertTriangle size={14} style={{ flexShrink: 0, marginTop: 1 }} />
                  <span>{error}</span>
                </div>
              )}

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {!downloading ? (
                  <button
                    type="button"
                    onClick={() => void handleDownload()}
                    style={{
                      flex: 1,
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 7,
                      padding: "9px 12px",
                      borderRadius: 10,
                      border: "none",
                      background: "#10b981",
                      color: "#022c22",
                      fontWeight: 700,
                      fontSize: 12.5,
                      cursor: "pointer",
                    }}
                  >
                    <Download size={14} /> Download Model
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void egoCancelDownload()}
                    style={{
                      flex: 1,
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 7,
                      padding: "9px 12px",
                      borderRadius: 10,
                      border: "1px solid rgba(239,68,68,0.45)",
                      background: "rgba(239,68,68,0.15)",
                      color: "#fca5a5",
                      fontWeight: 700,
                      fontSize: 12.5,
                      cursor: "pointer",
                    }}
                  >
                    <Square size={12} /> Cancel
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleImportLocal()}
                  disabled={downloading}
                  style={{
                    flex: 1,
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 7,
                    padding: "9px 12px",
                    borderRadius: 10,
                    border: "1px solid rgba(52,211,153,0.4)",
                    background: "rgba(16,185,129,0.1)",
                    color: "#6ee7b7",
                    fontWeight: 600,
                    fontSize: 12.5,
                    cursor: "pointer",
                  }}
                >
                  <FolderOpen size={14} /> Use a local file
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Quick Schedule Builder shortcut */}
              <div style={{ padding: "8px 12px", borderBottom: "1px solid rgba(255,255,255,0.06)", display: "flex", gap: 8 }}>
                <button
                  type="button"
                  onClick={() => {
                    window.dispatchEvent(new CustomEvent("sdes:open-ego-schedule"));
                    setOpen(false);
                  }}
                  style={{
                    flex: 1,
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 6,
                    padding: "7px 10px",
                    borderRadius: 9,
                    border: "1px solid rgba(52,211,153,0.35)",
                    background: "rgba(16,185,129,0.12)",
                    color: "#a7f3d0",
                    fontSize: 11.5,
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  <CalendarPlus size={13} /> Build Schedule with EGO
                </button>
              </div>

              {/* Chat transcript */}
              <div
                ref={listRef}
                style={{
                  flex: 1,
                  minHeight: 150,
                  overflowY: "auto",
                  padding: 12,
                  display: "flex",
                  flexDirection: "column",
                  gap: 9,
                }}
              >
                {missingRuntime && (
                  <div style={{ padding: 10, borderRadius: 10, background: "rgba(245,158,11,0.14)", border: "1px solid rgba(245,158,11,0.35)", fontSize: 11.5, color: "#fde68a" }}>
                    Bundled CPU runtime (`llama-server.exe`) not found in this build. Manual scheduling remains available.
                  </div>
                )}
                {messages.map((m) => (
                  <div
                    key={m.id}
                    style={{
                      alignSelf: m.role === "user" ? "flex-end" : "flex-start",
                      maxWidth: "88%",
                      padding: "8px 11px",
                      borderRadius: 12,
                      background: m.role === "user" ? "rgba(16,185,129,0.22)" : "rgba(255,255,255,0.06)",
                      border: `1px solid ${m.role === "user" ? "rgba(52,211,153,0.35)" : "rgba(255,255,255,0.09)"}`,
                      fontSize: 12.5,
                      lineHeight: 1.5,
                    }}
                  >
                    <div>{m.text}</div>
                    {m.role === "ego" && (
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginTop: 4 }}>
                        <span style={{ fontSize: 10, color: "#64748b" }}>{m.meta || "local"}</span>
                        <button
                          type="button"
                          title="Read aloud"
                          aria-label="Read aloud"
                          onClick={() => void egoSpeak(m.text, "preview")}
                          style={{ background: "none", border: "none", color: "#6ee7b7", cursor: "pointer", padding: 0, display: "inline-flex" }}
                        >
                          <Volume2 size={12} />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
                {sending && (
                  <div style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 11.5, color: "#6ee7b7" }}>
                    <Loader2 size={13} className="animate-spin" /> Thinking locally…
                    <button
                      type="button"
                      onClick={() => void egoCancelRequest()}
                      style={{ marginLeft: 4, background: "rgba(239,68,68,0.15)", border: "1px solid rgba(239,68,68,0.35)", color: "#fca5a5", borderRadius: 6, padding: "2px 7px", fontSize: 10.5, cursor: "pointer" }}
                    >
                      Cancel
                    </button>
                  </div>
                )}
                {error && (
                  <div style={{ padding: 9, borderRadius: 9, background: "rgba(239,68,68,0.12)", border: "1px solid rgba(239,68,68,0.35)", fontSize: 11.5, color: "#fca5a5" }}>
                    {error}
                  </div>
                )}
              </div>

              {/* Input bar */}
              <form
                onSubmit={(e) => void handleSend(e)}
                style={{
                  display: "flex",
                  gap: 8,
                  padding: 10,
                  borderTop: "1px solid rgba(255,255,255,0.08)",
                  background: "rgba(0,0,0,0.28)",
                }}
              >
                <input
                  ref={inputRef}
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Ask EGO (runs offline on CPU)…"
                  style={{
                    flex: 1,
                    padding: "8px 11px",
                    borderRadius: 10,
                    border: "1px solid rgba(52,211,153,0.28)",
                    background: "rgba(255,255,255,0.04)",
                    color: "#f8fafc",
                    fontSize: 12.5,
                    outline: "none",
                  }}
                />
                <button
                  type="submit"
                  disabled={sending || !input.trim()}
                  aria-label="Send message"
                  style={{
                    padding: "0 12px",
                    borderRadius: 10,
                    border: "none",
                    background: sending || !input.trim() ? "rgba(16,185,129,0.28)" : "#10b981",
                    color: "#022c22",
                    cursor: sending || !input.trim() ? "not-allowed" : "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Send size={14} />
                </button>
              </form>
            </>
          )}
        </aside>
      )}
    </>
  );
}
