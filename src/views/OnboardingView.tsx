import { useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import {
  Shield,
  Scan,
  Chrome,
  CheckCircle,
  AlertTriangle,
  ArrowRight,
  ArrowLeft,
  RefreshCw,
  HardDrive,
  Bell,
  Sliders,
  Sparkles,
  FolderOpen,
  Calendar,
  Zap,
  Lock,
  XCircle,
} from "lucide-react";
import { Glass, FadeIn, PulseDot, ToggleSwitch } from "../components/shared";
import { useEcosystemMode } from "../lib/deviceMode";
import {
  runSystemDiscovery,
  fetchInstalledApps,
  startFileScan,
  cancelFileScan,
  listScanRoots,
  updateSystemSetting,
  changePassword,
  sendTestOsNotification,
  checkBrowserExtensionConnection,
  openExtensionFolder,
  inTauriShell,
  errorText,
  getHostOsLabel,
  getHostNotificationCenterName,
  getHostFileManagerName,
  type InstalledAppRow,
} from "../lib/tauriApi";

interface OnboardingViewProps {
  onComplete: () => void;
}

type OnboardingStep = "welcome" | "discovery" | "preferences" | "extension";

const STEPS: Array<{ id: OnboardingStep; label: string }> = [
  { id: "welcome", label: "Welcome" },
  { id: "discovery", label: "Laptop Scan" },
  { id: "preferences", label: "Rules & Alerts" },
  { id: "extension", label: "Browser Guard" },
];

export default function OnboardingView({ onComplete }: OnboardingViewProps) {
  const [step, setStep] = useState<OnboardingStep>("welcome");
  const [ecoMode, setEcoMode] = useEcosystemMode();

  // Step 2: Apps + Full Laptop File Scan
  const [appsScanning, setAppsScanning] = useState(false);
  const [scanMsg, setScanMsg] = useState("Ready to scan all desktop apps on this PC.");
  const [discoveredApps, setDiscoveredApps] = useState<InstalledAppRow[]>([]);
  const [discoveryError, setDiscoveryError] = useState<string | null>(null);
  const [driveList, setDriveList] = useState<string[]>([]);
  const [fileScanning, setFileScanning] = useState(false);
  const [scannedFilesCount, setScannedFilesCount] = useState(0);
  const [scanCurrentRoot, setScanCurrentRoot] = useState("");
  const [fileReportSummary, setFileReportSummary] = useState<string | null>(null);
  const autoScanTriggeredRef = useRef(false);

  // Step 3: Preferences & Windows Notification Panel
  const [dailyGoalMinutes, setDailyGoalMinutes] = useState("480");
  const [blockLevel, setBlockLevel] = useState<"light" | "moderate" | "strict">("moderate");
  const [autoLaunch, setAutoLaunch] = useState(true);
  const [startupEnabled, setStartupEnabled] = useState(true);
  const [osNotifications, setOsNotifications] = useState(true);
  const [emergencyPass, setEmergencyPass] = useState("");
  const [testAlertStatus, setTestAlertStatus] = useState<string | null>(null);
  const [savingPrefs, setSavingPrefs] = useState(false);

  // Step 4: Extension setup
  const [extStatus, setExtStatus] = useState<"idle" | "checking" | "success" | "error">("idle");
  const [extHint, setExtHint] = useState<string | null>(null);

  const osLabel = getHostOsLabel();
  const notifPanelLabel = getHostNotificationCenterName();
  const fileManagerLabel = getHostFileManagerName();

  const runAppsDiscovery = async () => {
    setDiscoveryError(null);
    if (!inTauriShell()) {
      setScanMsg(`Preview mode: ${osLabel} desktop app & full-drive discovery runs automatically in the Tauri desktop app.`);
      setAppsScanning(false);
      return;
    }
    setAppsScanning(true);
    setScanMsg("Scanning installed desktop applications, shortcuts & system tools…");
    try {
      const res = await runSystemDiscovery();
      setScanMsg(res.message);
      const list = await fetchInstalledApps();
      setDiscoveredApps(list || []);
    } catch (err) {
      setDiscoveryError(err instanceof Error ? err.message : String(err));
      setScanMsg("App discovery completed with warnings.");
    } finally {
      setAppsScanning(false);
    }
  };

  useEffect(() => {
    if (!inTauriShell()) return;
    const unlisteners: Array<() => void> = [];
    void listen<{ scanned_files: number; current_root?: string; phase?: string }>("file-scan-progress", ev => {
      setScannedFilesCount(ev.payload.scanned_files || 0);
      if (ev.payload.current_root) setScanCurrentRoot(ev.payload.current_root);
    }).then(fn => unlisteners.push(fn)).catch(() => {});
    void listen<{ totalFiles?: number; totalBytes?: number; roots?: string[]; cancelled?: boolean }>("file-scan-complete", ev => {
      const mb = Math.round((ev.payload.totalBytes || 0) / (1024 * 1024));
      const count = (ev.payload.totalFiles || 0).toLocaleString();
      const rootsStr = (ev.payload.roots || []).join(", ");
      setFileReportSummary(
        ev.payload.cancelled
          ? `Scan stopped after ${count} files (${mb.toLocaleString()} MB)`
          : `Indexed ${count} files (${mb.toLocaleString()} MB) across ${rootsStr}`,
      );
      setFileScanning(false);
      setScanCurrentRoot("");
    }).then(fn => unlisteners.push(fn)).catch(() => {});
    return () => {
      unlisteners.forEach(fn => {
        try { fn(); } catch { /* noop */ }
      });
    };
  }, []);

  useEffect(() => {
    if (step !== "discovery") return;
    if (!autoScanTriggeredRef.current && discoveredApps.length === 0 && !appsScanning) {
      autoScanTriggeredRef.current = true;
      void runAppsDiscovery();
    }
    if (inTauriShell() && driveList.length === 0) {
      void listScanRoots().then(info => setDriveList(info.fixedDrives || [])).catch(() => {});
    }
  }, [step]);

  const handleFullFileScan = async () => {
    if (!inTauriShell()) {
      setFileReportSummary(`Preview mode: full laptop file indexing runs inside the ${osLabel} desktop app.`);
      return;
    }
    setFileScanning(true);
    setScannedFilesCount(0);
    setScanCurrentRoot("");
    setFileReportSummary("Scanning fixed laptop drives…");
    try {
      const report = await startFileScan({ allDrives: true, includeDev: true });
      const mb = Math.round((report.totalBytes || 0) / (1024 * 1024));
      setFileReportSummary(
        report.cancelled
          ? `Scan stopped after ${report.totalFiles.toLocaleString()} files (${mb.toLocaleString()} MB)`
          : `Indexed ${report.totalFiles.toLocaleString()} files (${mb.toLocaleString()} MB) across ${(report.roots || []).join(", ")}`,
      );
    } catch (e) {
      setFileReportSummary(`File scan warning: ${errorText(e)}`);
    } finally {
      setFileScanning(false);
      setScanCurrentRoot("");
    }
  };

  const handleSendTestAlert = async () => {
    if (!inTauriShell()) {
      setTestAlertStatus(`Preview mode: native ${notifPanelLabel} alerts run inside the desktop app.`);
      return;
    }
    try {
      await sendTestOsNotification(
        "SDOES V3 Notification Panel Verified",
        "External laptop alerts are enabled for sessions, completions, and blocks.",
      );
      setTestAlertStatus(`Sent! Check ${notifPanelLabel}.`);
    } catch (e) {
      setTestAlertStatus(`Notification check failed: ${errorText(e)}`);
    }
  };

  const handleSavePreferences = async () => {
    setSavingPrefs(true);
    try {
      if (inTauriShell()) {
        await Promise.all([
          updateSystemSetting("daily_focus_goal", dailyGoalMinutes),
          updateSystemSetting("distraction_block_level", blockLevel),
          updateSystemSetting("auto_launch_resources", autoLaunch ? "1" : "0"),
          updateSystemSetting("startup_enabled", startupEnabled ? "1" : "0"),
          updateSystemSetting("os_notifications_enabled", osNotifications ? "1" : "0"),
        ]);
        if (emergencyPass.trim().length >= 4) {
          await changePassword(emergencyPass.trim());
        }
      }
      setStep("extension");
    } catch (e) {
      setTestAlertStatus(`Failed saving setting: ${errorText(e)}`);
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleOpenExtensionDir = async () => {
    if (!inTauriShell()) {
      setExtHint(`In desktop mode this opens the bundled sdes-browser-extension folder directly in ${fileManagerLabel}.`);
      return;
    }
    try {
      const path = await openExtensionFolder();
      setExtHint(`Opened: ${path}`);
    } catch (e) {
      setExtHint(errorText(e));
    }
  };

  const handleVerifyExtension = async () => {
    setExtStatus("checking");
    const isConnected = await checkBrowserExtensionConnection();
    if (isConnected) {
      setExtStatus("success");
      setTimeout(() => {
        onComplete();
      }, 1000);
    } else {
      setExtStatus("error");
    }
  };

  const topCategories = (() => {
    const counts: Record<string, number> = {};
    discoveredApps.forEach(a => {
      const c = a.category || "application";
      counts[c] = (counts[c] || 0) + 1;
    });
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);
  })();

  const stepIndex = STEPS.findIndex(s => s.id === step);

  return (
    <div
      className="sdes-onboarding"
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "safe center",
        justifyContent: "center",
        background: "#030712",
        fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
        position: "relative",
        overflow: "auto",
        padding: 20,
      }}
    >
      <div
        style={{
          position: "fixed",
          inset: 0,
          backgroundImage: "url('/background.png')",
          backgroundSize: "cover",
          opacity: 0.42,
        }}
      />
      <div
        style={{
          position: "fixed",
          inset: 0,
          background: "linear-gradient(135deg, rgba(3,7,18,0.92), rgba(5,10,25,0.78))",
        }}
      />

      <FadeIn>
        <Glass
          className="p-7"
          style={{
            position: "relative",
            zIndex: 2,
            width: "min(680px, 95vw)",
            background: "rgba(8,15,35,0.88)",
            border: "1px solid rgba(6,182,212,0.28)",
            overflow: "hidden",
          }}
        >
          {/* Progress Stepper */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 22 }}>
            {STEPS.map((item, idx) => {
              const active = item.id === step;
              const done = idx < stepIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setStep(item.id)}
                  style={{
                    flex: 1,
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    padding: "8px 10px",
                    borderRadius: 10,
                    cursor: "pointer",
                    background: active ? "rgba(6,182,212,0.18)" : done ? "rgba(34,197,94,0.1)" : "rgba(255,255,255,0.03)",
                    border: active ? "1px solid rgba(6,182,212,0.5)" : done ? "1px solid rgba(34,197,94,0.3)" : "1px solid rgba(255,255,255,0.08)",
                    color: active ? "#22d3ee" : done ? "#4ade80" : "#94a3b8",
                    fontSize: 11.5,
                    fontWeight: 700,
                  }}
                >
                  <span style={{
                    width: 20, height: 20, borderRadius: "50%",
                    display: "inline-flex", alignItems: "center", justifyContent: "center",
                    fontSize: 10.5, fontWeight: 800,
                    background: active ? "#06b6d4" : done ? "#22c55e" : "rgba(255,255,255,0.08)",
                    color: active || done ? "#030712" : "#cbd5e1",
                  }}>
                    {done ? "✓" : idx + 1}
                  </span>
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{item.label}</span>
                </button>
              );
            })}
          </div>

          {/* ── STEP 1: WELCOME ── */}
          {step === "welcome" && (
            <FadeIn>
              <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 18 }}>
                <Shield size={32} color="#06b6d4" />
                <div>
                  <div style={{ color: "#fff", fontSize: 23, fontWeight: 900, letterSpacing: "0.06em" }}>
                    WELCOME TO SDOES V3
                  </div>
                  <div style={{ color: "#94a3b8", fontSize: 12.5 }}>
                    Strict Discipline Obsessed EGO System — Guided Setup
                  </div>
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 20 }}>
                {[
                  { icon: HardDrive, color: "#06b6d4", title: "Full Laptop App & File Scan", desc: `Discovers all ${osLabel} desktop apps and indexes files across your drives.` },
                  { icon: Calendar, color: "#8b5cf6", title: "Smart Task-Matched Schedules", desc: "Suggests your matching desktop apps & study URLs as you build each task." },
                  { icon: Zap, color: "#22c55e", title: "Auto-Launch & Focus Shield", desc: "Opens scheduled apps/links automatically and closes unapproved distractions." },
                  { icon: Bell, color: "#f59e0b", title: "Restart Resume & Laptop Alerts", desc: `Restores open apps/tabs after reboot and sends ${notifPanelLabel} alerts.` },
                ].map((pillar) => (
                  <div key={pillar.title} style={{
                    padding: 14, borderRadius: 12,
                    background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)",
                    display: "flex", gap: 12, alignItems: "flex-start",
                  }}>
                    <div style={{
                      width: 34, height: 34, borderRadius: 9, background: `${pillar.color}18`,
                      border: `1px solid ${pillar.color}33`, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
                    }}>
                      <pillar.icon size={17} color={pillar.color} />
                    </div>
                    <div>
                      <div style={{ color: "#fff", fontSize: 13, fontWeight: 700, marginBottom: 3 }}>{pillar.title}</div>
                      <div style={{ color: "#94a3b8", fontSize: 11.5, lineHeight: 1.45 }}>{pillar.desc}</div>
                    </div>
                  </div>
                ))}
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 18 }}>
                {([
                  { id: "desktop_only", title: "Desktop only", desc: "Laptop + browser extension. Everything runs on this PC — no phone needed." },
                  { id: "desktop_and_mobile", title: "Desktop + Mobile", desc: "Also link your Android phone so both devices are locked together." },
                ] as const).map((opt) => {
                  const on = ecoMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setEcoMode(opt.id)}
                      style={{
                        textAlign: "left", padding: 12, borderRadius: 12, cursor: "pointer",
                        background: on ? "rgba(6,182,212,0.16)" : "rgba(255,255,255,0.04)",
                        border: `1px solid ${on ? "rgba(6,182,212,0.6)" : "rgba(255,255,255,0.1)"}`,
                      }}
                    >
                      <div style={{ color: on ? "#22d3ee" : "#fff", fontSize: 13, fontWeight: 800 }}>{opt.title}</div>
                      <div style={{ color: "#94a3b8", fontSize: 11.5, marginTop: 3, lineHeight: 1.4 }}>{opt.desc}</div>
                    </button>
                  );
                })}
              </div>

              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
                <button
                  onClick={onComplete}
                  style={{
                    background: "transparent", border: "1px solid rgba(255,255,255,0.14)", borderRadius: 9,
                    padding: "9px 16px", color: "#94a3b8", fontSize: 12, fontWeight: 600, cursor: "pointer",
                  }}
                >
                  Skip Setup for Now
                </button>
                <button
                  onClick={() => setStep("discovery")}
                  style={{
                    padding: "10px 22px", borderRadius: 10, cursor: "pointer",
                    background: "linear-gradient(135deg, rgba(6,182,212,0.3), rgba(139,92,246,0.28))",
                    border: "1px solid rgba(6,182,212,0.5)", color: "#fff", fontSize: 13, fontWeight: 700,
                    display: "flex", alignItems: "center", gap: 8,
                  }}
                >
                  Start System Discovery <ArrowRight size={15} />
                </button>
              </div>
            </FadeIn>
          )}

          {/* ── STEP 2: APPS + FULL LAPTOP FILE SCAN ── */}
          {step === "discovery" && (
            <FadeIn>
              <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 16 }}>
                <Scan size={28} color="#06b6d4" />
                <div>
                  <div style={{ color: "#fff", fontSize: 21, fontWeight: 900, letterSpacing: "0.06em" }}>
                    LAPTOP APPS &amp; FILES SCAN
                  </div>
                  <div style={{ color: "#94a3b8", fontSize: 12 }}>
                    Detects installed {osLabel} applications for schedule suggestions and optionally indexes all drives
                  </div>
                </div>
              </div>

              {/* Desktop Apps Discovery Card */}
              <div style={{
                padding: 15, borderRadius: 12, marginBottom: 12,
                background: "rgba(6,182,212,0.07)", border: "1px solid rgba(6,182,212,0.24)",
              }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    {appsScanning ? <RefreshCw size={16} color="#06b6d4" className="animate-spin" /> : <PulseDot color="#06b6d4" />}
                    <div>
                      <div style={{ color: "#fff", fontSize: 13.5, fontWeight: 700 }}>
                        {osLabel} Desktop Applications ({discoveredApps.length} loaded)
                      </div>
                      <div style={{ color: "#94a3b8", fontSize: 11.5 }}>{scanMsg}</div>
                    </div>
                  </div>
                  <button
                    onClick={() => void runAppsDiscovery()}
                    disabled={appsScanning}
                    style={{
                      padding: "6px 12px", borderRadius: 8, cursor: "pointer",
                      background: "rgba(6,182,212,0.16)", border: "1px solid rgba(6,182,212,0.35)",
                      color: "#22d3ee", fontSize: 11.5, fontWeight: 700,
                    }}
                  >
                    {appsScanning ? "Scanning…" : "Rescan Apps"}
                  </button>
                </div>
                {topCategories.length > 0 && (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 10 }}>
                    {topCategories.map(([cat, cnt]) => (
                      <span key={cat} style={{
                        padding: "3px 9px", borderRadius: 999, fontSize: 10.5, fontWeight: 700,
                        background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.1)", color: "#e2e8f0",
                      }}>
                        {cat}: {cnt}
                      </span>
                    ))}
                  </div>
                )}
                {discoveryError && <p style={{ color: "#ef4444", fontSize: 11, marginTop: 8 }}>{discoveryError}</p>}
              </div>

              {/* Optional Full-Drive File Indexer */}
              <div style={{
                padding: 15, borderRadius: 12, marginBottom: 18,
                background: "rgba(139,92,246,0.07)", border: "1px solid rgba(139,92,246,0.24)",
              }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ color: "#fff", fontSize: 13.5, fontWeight: 700 }}>
                      Full Laptop File Index {driveList.length > 0 ? `(${driveList.join(", ")})` : "(All Fixed Drives)"}
                    </div>
                    <div style={{ color: "#94a3b8", fontSize: 11.5, marginTop: 2 }}>
                      {fileScanning
                        ? `Scanning… ${scannedFilesCount.toLocaleString()} files indexed`
                        : (fileReportSummary || "Indexes documents, code, PDFs, media, and large junk across your entire laptop.")}
                    </div>
                    {fileScanning && scanCurrentRoot && (
                      <div
                        style={{
                          color: "#64748b",
                          fontSize: 10,
                          fontFamily: "monospace",
                          marginTop: 3,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                        title={scanCurrentRoot}
                      >
                        {scanCurrentRoot}
                      </div>
                    )}
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
                    {fileScanning ? (
                      <button
                        type="button"
                        onClick={() => void cancelFileScan()}
                        style={{
                          padding: "6px 12px", borderRadius: 8, cursor: "pointer", whiteSpace: "nowrap",
                          background: "rgba(239,68,68,0.16)", border: "1px solid rgba(239,68,68,0.38)",
                          color: "#fca5a5", fontSize: 11.5, fontWeight: 700,
                          display: "inline-flex", alignItems: "center", gap: 5,
                        }}
                      >
                        <XCircle size={13} /> Cancel
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleFullFileScan()}
                        style={{
                          padding: "6px 12px", borderRadius: 8, cursor: "pointer", whiteSpace: "nowrap",
                          background: "rgba(139,92,246,0.2)", border: "1px solid rgba(139,92,246,0.4)",
                          color: "#ddd6fe", fontSize: 11.5, fontWeight: 700,
                        }}
                      >
                        {fileReportSummary ? "Rescan Files" : "Scan All Files"}
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                <button
                  onClick={() => setStep("welcome")}
                  style={{
                    padding: "8px 14px", borderRadius: 8, background: "transparent",
                    border: "1px solid rgba(255,255,255,0.14)", color: "#cbd5e1", fontSize: 12, cursor: "pointer",
                    display: "flex", alignItems: "center", gap: 6,
                  }}
                >
                  <ArrowLeft size={14} /> Back
                </button>
                <button
                  onClick={() => setStep("preferences")}
                  style={{
                    padding: "9px 20px", borderRadius: 10, cursor: "pointer",
                    background: "linear-gradient(135deg, rgba(6,182,212,0.3), rgba(139,92,246,0.25))",
                    border: "1px solid rgba(6,182,212,0.5)", color: "#fff", fontSize: 13, fontWeight: 700,
                    display: "flex", alignItems: "center", gap: 8,
                  }}
                >
                  Continue to Rules &amp; Alerts <ArrowRight size={14} />
                </button>
              </div>
            </FadeIn>
          )}

          {/* ── STEP 3: PREFERENCES & EXTERNAL WINDOWS ALERTS ── */}
          {step === "preferences" && (
            <FadeIn>
              <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 16 }}>
                <Sliders size={26} color="#22c55e" />
                <div>
                  <div style={{ color: "#fff", fontSize: 21, fontWeight: 900, letterSpacing: "0.06em" }}>
                    FOCUS RULES &amp; LAPTOP ALERTS
                  </div>
                  <div style={{ color: "#94a3b8", fontSize: 12 }}>
                    Configure your default daily discipline rules, auto-launch, and {notifPanelLabel}
                  </div>
                </div>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 18 }}>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                  <div style={{ padding: 12, borderRadius: 10, background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)" }}>
                    <label style={{ color: "#94a3b8", fontSize: 10.5, fontWeight: 700, display: "block", marginBottom: 6 }}>DAILY FOCUS GOAL</label>
                    <select
                      value={dailyGoalMinutes}
                      onChange={e => setDailyGoalMinutes(e.target.value)}
                      style={{ width: "100%", padding: "7px 10px", borderRadius: 8, background: "rgba(8,15,35,0.95)", color: "#fff", border: "1px solid rgba(255,255,255,0.12)", fontSize: 12 }}
                    >
                      <option value="240">4 hours</option>
                      <option value="360">6 hours</option>
                      <option value="480">8 hours (Recommended)</option>
                      <option value="600">10 hours</option>
                    </select>
                  </div>
                  <div style={{ padding: 12, borderRadius: 10, background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)" }}>
                    <label style={{ color: "#94a3b8", fontSize: 10.5, fontWeight: 700, display: "block", marginBottom: 6 }}>BLOCK STRICTNESS</label>
                    <select
                      value={blockLevel}
                      onChange={e => setBlockLevel(e.target.value as "light" | "moderate" | "strict")}
                      style={{ width: "100%", padding: "7px 10px", borderRadius: 8, background: "rgba(8,15,35,0.95)", color: "#fff", border: "1px solid rgba(255,255,255,0.12)", fontSize: 12 }}
                    >
                      <option value="light">Light (Warn Only)</option>
                      <option value="moderate">Moderate (Grace Period then Close)</option>
                      <option value="strict">Strict (Immediate Enforcement)</option>
                    </select>
                  </div>
                </div>

                {[
                  { label: "Auto-Launch Scheduled Apps & Websites", sub: "Automatically opens required tools when a scheduled block starts", val: autoLaunch, set: setAutoLaunch },
                  { label: `Start SDOES Automatically on ${osLabel} Sign-In`, sub: "Keeps your focus schedule & workspace resume active after reboot", val: startupEnabled, set: setStartupEnabled },
                  { label: `External ${notifPanelLabel} Alerts`, sub: "Pops up native laptop alerts outside SDOES", val: osNotifications, set: setOsNotifications },
                ].map(row => (
                  <div key={row.label} style={{
                    display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12,
                    padding: "10px 12px", borderRadius: 10, background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)",
                  }}>
                    <div>
                      <div style={{ color: "#fff", fontSize: 12.5, fontWeight: 700 }}>{row.label}</div>
                      <div style={{ color: "#94a3b8", fontSize: 11 }}>{row.sub}</div>
                    </div>
                    <ToggleSwitch enabled={row.val} onChange={row.set} />
                  </div>
                ))}

                <div style={{
                  display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10,
                  padding: "10px 12px", borderRadius: 10, background: "rgba(34,197,94,0.06)", border: "1px solid rgba(34,197,94,0.22)",
                }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <Lock size={14} color="#22c55e" />
                    <input
                      type="password"
                      value={emergencyPass}
                      onChange={e => setEmergencyPass(e.target.value)}
                      placeholder="Optional emergency unlock password (min 4 chars)"
                      className="sdes-input"
                      style={{ width: 290, padding: "6px 10px", fontSize: 11.5 }}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleSendTestAlert()}
                    style={{
                      padding: "6px 12px", borderRadius: 8, cursor: "pointer", whiteSpace: "nowrap",
                      background: "rgba(34,197,94,0.16)", border: "1px solid rgba(34,197,94,0.38)",
                      color: "#4ade80", fontSize: 11.5, fontWeight: 700,
                    }}
                  >
                    Send Test Alert
                  </button>
                </div>
                {testAlertStatus && (
                  <div style={{ color: "#22d3ee", fontSize: 11.5, fontWeight: 600 }}>{testAlertStatus}</div>
                )}
              </div>

              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                <button
                  onClick={() => setStep("discovery")}
                  style={{
                    padding: "8px 14px", borderRadius: 8, background: "transparent",
                    border: "1px solid rgba(255,255,255,0.14)", color: "#cbd5e1", fontSize: 12, cursor: "pointer",
                    display: "flex", alignItems: "center", gap: 6,
                  }}
                >
                  <ArrowLeft size={14} /> Back
                </button>
                <button
                  onClick={() => void handleSavePreferences()}
                  disabled={savingPrefs}
                  style={{
                    padding: "9px 20px", borderRadius: 10, cursor: "pointer",
                    background: "linear-gradient(135deg, rgba(6,182,212,0.3), rgba(34,197,94,0.25))",
                    border: "1px solid rgba(6,182,212,0.5)", color: "#fff", fontSize: 13, fontWeight: 700,
                    display: "flex", alignItems: "center", gap: 8,
                  }}
                >
                  {savingPrefs ? "Saving…" : "Save & Connect Browser"} <ArrowRight size={14} />
                </button>
              </div>
            </FadeIn>
          )}

          {/* ── STEP 4: BROWSER EXTENSION & FINISH ── */}
          {step === "extension" && (
            <FadeIn>
              <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 16 }}>
                <Chrome size={28} color="#a855f7" />
                <div>
                  <div style={{ color: "#fff", fontSize: 21, fontWeight: 900, letterSpacing: "0.06em" }}>
                    CONNECT BROWSER COMPANION
                  </div>
                  <div style={{ color: "#94a3b8", fontSize: 12 }}>
                    Enables distracting website blocking and saves open browser tabs for Workspace Resume across restarts
                  </div>
                </div>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 12, marginBottom: 18 }}>
                <div style={{
                  background: "rgba(168,85,247,0.08)",
                  border: "1px solid rgba(168,85,247,0.22)",
                  padding: "14px 16px",
                  borderRadius: 12,
                  display: "flex",
                  gap: 14,
                  alignItems: "flex-start",
                }}>
                  <Sparkles size={20} color="#a855f7" style={{ flexShrink: 0, marginTop: 2 }} />
                  <div style={{ flex: 1 }}>
                    <h4 style={{ color: "#fff", fontSize: 13.5, fontWeight: 700, marginBottom: 4 }}>
                      Load Bundled SDOES Browser Extension
                    </h4>
                    <p style={{ color: "#94a3b8", fontSize: 11.5, lineHeight: 1.5, marginBottom: 10 }}>
                      In <strong style={{ color: "#e2e8f0" }}>Chrome / Edge / Brave</strong>, open <strong style={{ color: "#e2e8f0" }}>chrome://extensions</strong> (or <strong style={{ color: "#e2e8f0" }}>edge://extensions</strong>), enable <strong style={{ color: "#e2e8f0" }}>Developer mode</strong>, click <strong style={{ color: "#e2e8f0" }}>Load unpacked</strong>, select <strong style={{ color: "#e2e8f0" }}>sdes-browser-extension</strong>, and turn on <strong style={{ color: "#e2e8f0" }}>Allow in Incognito</strong>. For Firefox, swap <code style={{ color: "#e2e8f0" }}>manifest.firefox.json</code> to <code style={{ color: "#e2e8f0" }}>manifest.json</code> via <strong style={{ color: "#e2e8f0" }}>about:debugging</strong>.
                    </p>
                    <button
                      onClick={() => void handleOpenExtensionDir()}
                      style={{
                        padding: "6px 12px", borderRadius: 7, background: "rgba(255,255,255,0.08)",
                        border: "1px solid rgba(255,255,255,0.16)", color: "#e2e8f0", fontSize: 11.5, fontWeight: 700,
                        cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6,
                      }}
                    >
                      <FolderOpen size={13} /> Open Extension Folder
                    </button>
                    {extHint && <div style={{ color: "#c4b5fd", fontSize: 11, marginTop: 8 }}>{extHint}</div>}
                  </div>
                </div>

                <div style={{
                  background: "rgba(6,182,212,0.08)",
                  border: "1px solid rgba(6,182,212,0.22)",
                  padding: "14px 16px",
                  borderRadius: 12,
                }}>
                  <h4 style={{ color: "#fff", fontSize: 13.5, fontWeight: 700, marginBottom: 8 }}>Verify Live Connection</h4>

                  {extStatus === "idle" || extStatus === "error" ? (
                    <div style={{ display: "flex", gap: 10 }}>
                      <button
                        onClick={() => void handleVerifyExtension()}
                        style={{
                          flex: 1, padding: "10px", borderRadius: 8, cursor: "pointer",
                          background: "linear-gradient(135deg, rgba(6,182,212,0.25), rgba(168,85,247,0.25))",
                          border: "1px solid rgba(6,182,212,0.45)", color: "#fff", fontSize: 12.5, fontWeight: 700,
                          display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
                        }}
                      >
                        Verify Extension &amp; Finish <ArrowRight size={14} />
                      </button>
                      <button
                        onClick={onComplete}
                        style={{
                          padding: "10px 18px", borderRadius: 8, background: "rgba(255,255,255,0.06)",
                          border: "1px solid rgba(255,255,255,0.16)", color: "#e2e8f0", fontSize: 12.5, fontWeight: 700, cursor: "pointer",
                        }}
                      >
                        Finish Setup Now
                      </button>
                    </div>
                  ) : extStatus === "checking" ? (
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, padding: "10px", background: "rgba(255,255,255,0.04)", borderRadius: 8, color: "#06b6d4", fontSize: 12, fontWeight: 700 }}>
                      <RefreshCw size={14} className="animate-spin" /> Checking connection…
                    </div>
                  ) : (
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, padding: "10px", background: "rgba(34,197,94,0.15)", border: "1px solid rgba(34,197,94,0.3)", borderRadius: 8, color: "#22c55e", fontSize: 13, fontWeight: 700 }}>
                      <CheckCircle size={16} /> Extension Connected! Opening Dashboard…
                    </div>
                  )}

                  {extStatus === "error" && (
                    <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 10, color: "#f59e0b", fontSize: 11.5, fontWeight: 600 }}>
                      <AlertTriangle size={13} /> Extension not detected yet — you can load it later and click Finish Setup Now.
                    </div>
                  )}
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <button
                  onClick={() => setStep("preferences")}
                  style={{
                    padding: "8px 14px", borderRadius: 8, background: "transparent",
                    border: "1px solid rgba(255,255,255,0.14)", color: "#cbd5e1", fontSize: 12, cursor: "pointer",
                    display: "flex", alignItems: "center", gap: 6,
                  }}
                >
                  <ArrowLeft size={14} /> Back
                </button>
                <button
                  onClick={onComplete}
                  style={{
                    background: "none", border: "none", color: "#94a3b8", fontSize: 11.5, cursor: "pointer", textDecoration: "underline",
                  }}
                >
                  Skip for now
                </button>
              </div>
            </FadeIn>
          )}
        </Glass>
      </FadeIn>
    </div>
  );
}
