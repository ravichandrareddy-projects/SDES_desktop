import { useState } from "react";
import { Download, RefreshCw, X, CheckCircle2, Sparkles, ShieldCheck } from "lucide-react";
import { check } from "@tauri-apps/plugin-updater";
import { relaunch } from "@tauri-apps/plugin-process";
import { toast } from "sonner";

interface UpdateModalProps {
  isOpen: boolean;
  onClose: () => void;
  updateInfo?: {
    version: string;
    body?: string;
    date?: string;
  } | null;
  rawUpdateObj?: any;
}

export default function UpdateModal({ isOpen, onClose, updateInfo, rawUpdateObj }: UpdateModalProps) {
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusText, setStatusText] = useState("");
  const [installed, setInstalled] = useState(false);

  if (!isOpen) return null;

  const handleStartUpdate = async () => {
    try {
      setDownloading(true);
      setStatusText("Connecting to update server...");
      setProgress(5);

      let updateToApply = rawUpdateObj;
      if (!updateToApply) {
        updateToApply = await check();
      }

      if (!updateToApply) {
        toast.info("No update object found");
        setDownloading(false);
        return;
      }

      let downloadedBytes = 0;
      let contentLength = 0;

      await updateToApply.downloadAndInstall((event: any) => {
        switch (event.event) {
          case 'Started':
            contentLength = event.data.contentLength || 0;
            setStatusText(`Downloading update package...`);
            setProgress(15);
            break;
          case 'Progress':
            downloadedBytes += event.data.chunkLength;
            if (contentLength > 0) {
              const pct = Math.round((downloadedBytes / contentLength) * 100);
              setProgress(pct);
              setStatusText(`Downloading... ${pct}%`);
            } else {
              setProgress(50);
              setStatusText("Downloading update package...");
            }
            break;
          case 'Finished':
            setProgress(100);
            setStatusText("Download complete! Finalizing installation...");
            break;
        }
      });

      setInstalled(true);
      setStatusText("Update installed successfully! Restarting SDES V3...");
      toast.success("Update installed! Relaunching app...");

      setTimeout(async () => {
        try {
          await relaunch();
        } catch {
          window.location.reload();
        }
      }, 2000);

    } catch (err: any) {
      console.error("[AutoUpdate Error]", err);
      toast.error("Failed to install update", { description: String(err?.message || err) });
      setDownloading(false);
      setStatusText("Update failed. Please try again.");
    }
  };

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 10000,
        background: "rgba(3, 7, 18, 0.75)",
        backdropFilter: "blur(12px)",
        WebkitBackdropFilter: "blur(12px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
      }}
    >
      <div
        style={{
          width: 440,
          background: "rgba(8, 13, 28, 0.95)",
          border: "1.5px solid rgba(6, 182, 212, 0.4)",
          borderRadius: 20,
          boxShadow: "0 16px 48px rgba(0,0,0,0.7), 0 0 32px rgba(6,182,212,0.15)",
          overflow: "hidden",
          position: "relative",
          animation: "sdes-slide-in-br 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)",
        }}
      >
        {/* Glow Header Accent */}
        <div
          style={{
            height: 4,
            width: "100%",
            background: "linear-gradient(90deg, #06b6d4, #8b5cf6, #22c55e)",
          }}
        />

        <div style={{ padding: "20px 24px 24px 24px" }}>
          {/* Header */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <div
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 12,
                  background: "rgba(6, 182, 212, 0.15)",
                  border: "1px solid rgba(6, 182, 212, 0.35)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Sparkles size={20} color="#06b6d4" />
              </div>
              <div>
                <div style={{ color: "#fff", fontSize: 16, fontWeight: 800, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.06em" }}>
                  SDES V3 Auto Update
                </div>
                <div style={{ color: "#06b6d4", fontSize: 11, fontWeight: 700, letterSpacing: "0.08em" }}>
                  VERSION {updateInfo?.version || "3.1.0"} AVAILABLE
                </div>
              </div>
            </div>
            {!downloading && (
              <button
                onClick={onClose}
                style={{
                  background: "rgba(255,255,255,0.06)",
                  border: "1px solid rgba(255,255,255,0.1)",
                  borderRadius: 8,
                  width: 28,
                  height: 28,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "#94a3b8",
                  cursor: "pointer",
                }}
              >
                <X size={14} />
              </button>
            )}
          </div>

          {/* Body content */}
          <div
            style={{
              background: "rgba(255,255,255,0.03)",
              border: "1px solid rgba(255,255,255,0.06)",
              borderRadius: 12,
              padding: "14px 16px",
              marginBottom: 20,
            }}
          >
            <div style={{ color: "#e2e8f0", fontSize: 12, fontWeight: 700, marginBottom: 6, display: "flex", alignItems: "center", gap: 6 }}>
              <ShieldCheck size={14} color="#22c55e" />
              Official Signed Build
            </div>
            <p style={{ color: "#94a3b8", fontSize: 11, lineHeight: 1.5, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>
              {updateInfo?.body || "A new feature and stability update for SDES V3 is ready. Upgrading ensures seamless performance, security rules enforcement, and layout adjustments for all laptop screens."}
            </p>
          </div>

          {/* Progress area */}
          {downloading && (
            <div style={{ marginBottom: 20 }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "#94a3b8", fontWeight: 600, marginBottom: 6 }}>
                <span>{statusText}</span>
                <span style={{ color: "#06b6d4", fontWeight: 800 }}>{progress}%</span>
              </div>
              <div style={{ width: "100%", height: 6, background: "rgba(255,255,255,0.08)", borderRadius: 3, overflow: "hidden" }}>
                <div
                  style={{
                    height: "100%",
                    width: `${progress}%`,
                    background: "linear-gradient(90deg, #06b6d4, #8b5cf6)",
                    borderRadius: 3,
                    transition: "width 0.3s ease",
                  }}
                />
              </div>
            </div>
          )}

          {/* Action buttons */}
          <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
            {!downloading && (
              <button
                onClick={onClose}
                style={{
                  padding: "10px 16px",
                  borderRadius: 10,
                  background: "rgba(255,255,255,0.05)",
                  border: "1px solid rgba(255,255,255,0.1)",
                  color: "#94a3b8",
                  fontSize: 12,
                  fontWeight: 700,
                  fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                  cursor: "pointer",
                }}
              >
                Remind Me Later
              </button>
            )}
            <button
              onClick={() => void handleStartUpdate()}
              disabled={downloading}
              style={{
                padding: "10px 20px",
                borderRadius: 10,
                background: installed
                  ? "linear-gradient(135deg, rgba(34,197,94,0.3), rgba(6,182,212,0.3))"
                  : "linear-gradient(135deg, rgba(6,182,212,0.3), rgba(139,92,246,0.3))",
                border: installed ? "1px solid rgba(34,197,94,0.5)" : "1px solid rgba(6,182,212,0.5)",
                color: installed ? "#22c55e" : "#06b6d4",
                fontSize: 12,
                fontWeight: 800,
                fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                letterSpacing: "0.06em",
                cursor: downloading ? "not-allowed" : "pointer",
                display: "flex",
                alignItems: "center",
                gap: 8,
                boxShadow: "0 0 16px rgba(6,182,212,0.2)",
              }}
            >
              {installed ? (
                <>
                  <CheckCircle2 size={16} /> Relaunching...
                </>
              ) : downloading ? (
                <>
                  <RefreshCw size={16} className="animate-spin" /> Installing...
                </>
              ) : (
                <>
                  <Download size={16} /> Download & Update Now
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
