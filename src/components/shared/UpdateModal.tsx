import { useEffect, useState } from "react";
import { Download, RefreshCw, X, CheckCircle2, Sparkles, ShieldCheck } from "lucide-react";
import { listen } from "@tauri-apps/api/event";
import { toast } from "sonner";
import {
  checkAppUpdate,
  downloadAndInstallUpdate,
  type UpdateCheckResult,
  type UpdateProgressEvent,
} from "../../lib/sdesClientServices";

interface UpdateModalProps {
  isOpen: boolean;
  onClose: () => void;
  updateInfo?: UpdateCheckResult | null;
}

export default function UpdateModal({ isOpen, onClose, updateInfo }: UpdateModalProps) {
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusText, setStatusText] = useState("");
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setDownloading(false);
      setProgress(0);
      setStatusText("");
      setInstalled(false);
      return;
    }

    let unlisten: (() => void) | null = null;
    void listen<UpdateProgressEvent>("sdes-update-progress", (ev) => {
      const p = ev.payload;
      setProgress(p.percent);
      setStatusText(p.status);
    }).then((fn) => {
      unlisten = fn;
    });

    return () => {
      if (unlisten) unlisten();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleStartUpdate = async () => {
    try {
      setDownloading(true);
      setStatusText("Checking latest release...");
      setProgress(3);

      let info = updateInfo;
      if (!info || !info.download_url) {
        info = await checkAppUpdate();
      }
      if (!info.update_available && !info.download_url) {
        toast.info(`SDOES V3 is already up to date (v${info.current_version}).`);
        setDownloading(false);
        return;
      }

      const result = await downloadAndInstallUpdate(info.download_url);
      setProgress(100);
      setInstalled(true);
      if (result === "installing") {
        setStatusText("Installing silently & restarting SDOES V3...");
        toast.success("Update ready! SDOES V3 will restart automatically.");
      } else {
        setStatusText("Installer downloaded and opened.");
        toast.success("Update package downloaded!", { description: result });
      }
    } catch (err: unknown) {
      console.error("[AutoUpdate Error]", err);
      const msg = err instanceof Error ? err.message : String(err);
      toast.error("Failed to install update", { description: msg });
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
          width: 450,
          maxWidth: "94vw",
          background: "rgba(var(--glass-tint-rgb, 8, 13, 28), 0.96)",
          border: "1.5px solid rgba(var(--tab-active-color-rgb, 74, 222, 128), 0.45)",
          borderRadius: 20,
          boxShadow: "0 16px 48px rgba(0,0,0,0.7), 0 0 32px rgba(var(--tab-active-color-rgb, 74, 222, 128), 0.16)",
          overflow: "hidden",
          position: "relative",
        }}
      >
        <div
          style={{
            height: 4,
            width: "100%",
            background: "linear-gradient(90deg, var(--tab-active-color, #4ade80), #06b6d4, #8b5cf6)",
          }}
        />

        <div style={{ padding: "20px 24px 24px 24px" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <div
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 12,
                  background: "rgba(var(--tab-active-color-rgb, 74, 222, 128), 0.16)",
                  border: "1px solid rgba(var(--tab-active-color-rgb, 74, 222, 128), 0.4)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Sparkles size={20} style={{ color: "var(--tab-active-color, #4ade80)" }} />
              </div>
              <div>
                <div style={{ color: "#fff", fontSize: 16, fontWeight: 800, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.06em" }}>
                  SDOES V3 Auto Update
                </div>
                <div style={{ color: "var(--tab-active-color, #4ade80)", fontSize: 11, fontWeight: 700, letterSpacing: "0.08em" }}>
                  {updateInfo
                    ? `v${updateInfo.current_version} → v${updateInfo.latest_version} AVAILABLE`
                    : "NEW VERSION AVAILABLE"}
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
              In-Place Auto-Update &amp; Restart
              {updateInfo?.date && (
                <span style={{ marginLeft: "auto", color: "#64748b", fontSize: 10.5 }}>{updateInfo.date}</span>
              )}
            </div>
            <p style={{ color: "#cbd5e1", fontSize: 12, lineHeight: 1.5, margin: 0, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>
              {updateInfo?.notes || "A new build of SDOES V3 is ready. It will download, install cleanly in place, and restart automatically."}
            </p>
          </div>

          {downloading && (
            <div style={{ marginBottom: 20 }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "#cbd5e1", fontWeight: 600, marginBottom: 6 }}>
                <span>{statusText}</span>
                <span style={{ color: "var(--tab-active-color, #4ade80)", fontWeight: 800 }}>{progress}%</span>
              </div>
              <div style={{ width: "100%", height: 7, background: "rgba(255,255,255,0.08)", borderRadius: 4, overflow: "hidden" }}>
                <div
                  style={{
                    height: "100%",
                    width: `${progress}%`,
                    background: "linear-gradient(90deg, var(--tab-active-color, #4ade80), #06b6d4)",
                    borderRadius: 4,
                    transition: "width 0.2s ease",
                  }}
                />
              </div>
            </div>
          )}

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
                Later
              </button>
            )}
            <button
              onClick={() => void handleStartUpdate()}
              disabled={downloading}
              style={{
                padding: "10px 20px",
                borderRadius: 10,
                background: "rgba(var(--tab-active-color-rgb, 74, 222, 128), 0.22)",
                border: "1px solid rgba(var(--tab-active-color-rgb, 74, 222, 128), 0.55)",
                color: "#fff",
                fontSize: 12,
                fontWeight: 800,
                fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                letterSpacing: "0.06em",
                cursor: downloading ? "not-allowed" : "pointer",
                display: "flex",
                alignItems: "center",
                gap: 8,
              }}
            >
              {installed ? (
                <>
                  <CheckCircle2 size={16} /> Restarting...
                </>
              ) : downloading ? (
                <>
                  <RefreshCw size={16} className="animate-spin" /> Updating...
                </>
              ) : (
                <>
                  <Download size={16} /> Update &amp; Restart Now
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
