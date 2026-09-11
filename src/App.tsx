import { useState, useEffect, useRef } from "react";
import { Toaster } from "sonner";
import { listen } from "@tauri-apps/api/event";
import {
  Bell,
  Settings,
  ChevronDown,
  Calendar,
  Activity,
  Shield,
  LayoutDashboard,
  Clock,
  History,
  BarChart2,
  AppWindow,
  Zap,
  ChevronRight,
  Coffee,
  AlertTriangle,
  Minus,
  Square,
  XIcon,
  Eye,
  Menu,
  BookOpen,
  FolderSearch,
  Smartphone,
} from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { Glass, PulseDot, useCountdownTimer, ToggleSwitch } from "./components/shared";
import { TelemetryProvider, useTelemetry } from "./context/TelemetryContext";
import { DemoModeProvider, useDemoMode } from "./context/DemoModeContext";
import { AnimationProvider, useAnimations } from "./context/AnimationContext";
import { useAppearance } from "./context/AppearanceContext";
import DashboardView from "./views/DashboardView";
import ScheduleView from "./views/ScheduleView";
import FocusHistoryView from "./views/FocusHistoryView";
import ReportsView from "./views/ReportsView";
import ApplicationsView from "./views/ApplicationsView";
import SettingsView from "./views/SettingsView";
import OnboardingView from "./views/OnboardingView";
import AiAssignmentView from "./views/AiAssignmentView";
import EnforcementView from "./views/EnforcementView";
import FilesView from "./views/FilesView";
import RulesView from "./views/RulesView";
import MobilePairingModal from "./views/MobilePairingModal";
import UpdateModal from "./components/shared/UpdateModal";
import WhatsNewModal from "./components/shared/WhatsNewModal";
import { check as checkTauriUpdate } from "@tauri-apps/plugin-updater";
import { checkInitStatus } from "./lib/tauriApi";
import { verifyPassword } from "./lib/tauriApi";
import { inTauriShell, getSystemSettings } from "./lib/tauriApi";
import "./App.css";
import "./themes/themes.css";

const navItems = [
  { icon: LayoutDashboard, label: "Dashboard" },
  { icon: Calendar, label: "Schedule" },
    { icon: History, label: "Focus History" },
  { icon: BarChart2, label: "Reports" },
  { icon: AppWindow, label: "Applications" },
  { icon: FolderSearch, label: "Files" },
  { icon: Shield, label: "Enforcement" },
  { icon: Settings, label: "Settings" },
  { icon: BookOpen, label: "Rules" },
];

async function windowMinimize() {
  try {
    const { getCurrentWindow } = await import("@tauri-apps/api/window");
    await getCurrentWindow().minimize();
  } catch {}
}

async function windowToggleMaximize() {
  try {
    const { getCurrentWindow } = await import("@tauri-apps/api/window");
    await getCurrentWindow().toggleMaximize();
  } catch {}
}

async function windowClose() {
  try {
    const { getCurrentWindow } = await import("@tauri-apps/api/window");
    await getCurrentWindow().close();
  } catch {}
}

async function startResize(e: React.MouseEvent, direction: any) {
  e.preventDefault();
  try {
    const { getCurrentWindow } = await import("@tauri-apps/api/window");
    await (getCurrentWindow() as any).startResizeDragging(direction);
  } catch {}
}

const pageVariants = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.25, ease: "easeOut" } },
  exit: { opacity: 0, y: -8, transition: { duration: 0.15, ease: "easeIn" } },
} as const;

function AppShell() {
  const { summary, refresh, runDiscovery, focusSessionActive, warningOverlay } = useTelemetry();
  const { prefs } = useAnimations();
  const current = summary?.currentTask;
  const { display: sessionTime } = useCountdownTimer(current?.remainingSeconds ?? 0, !current?.isActive);
  const breakBlock = summary?.upcomingSchedule.find((s) => s.task.toLowerCase().includes("break"));
  const { display: breakTime } = useCountdownTimer(
    breakBlock?.remaining ? parseRemaining(breakBlock.remaining) : 0,
    !current?.isActive,
  );
  const [activeNav, setActiveNav] = useState("Dashboard");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [clock, setClock] = useState("");
  const [dateStr, setDateStr] = useState("");
  const [username, setUsername] = useState("");
  const [profilePic, setProfilePic] = useState<string | null>(null);
  const { isDemoMode, setDemoMode } = useDemoMode();
  const { bgUrl } = useAppearance();
  const [warningDismissed, setWarningDismissed] = useState(false);
  const [isMaximized, setIsMaximized] = useState(false);
  const [showMobilePairing, setShowMobilePairing] = useState(false);
  const [autoUpdateObj, setAutoUpdateObj] = useState<any>(null);
  const [showAutoUpdateModal, setShowAutoUpdateModal] = useState(false);

  // ── Live settings: auto-updates gate, accent colour, compact mode, break reminders, lock ──
  const [locked, setLocked] = useState(false);
  const lockCfgRef = useRef<{ passwordSet: boolean; autoLockMin: number }>({ passwordSet: false, autoLockMin: 0 });
  const lastActivityRef = useRef(Date.now());

  useEffect(() => {
    if (!inTauriShell()) return;
    let cancelled = false;
    void (async () => {
      try {
        const s = await getSystemSettings();
        if (cancelled) return;

        // Auto-updates gate
        const autoUpdatesOff = ["0", "false", "no", "off"].includes((s.auto_updates ?? "").trim().toLowerCase());

        // Accent colour (live CSS var)
        if (s.accent_color) {
          document.documentElement.style.setProperty("--accent-color", s.accent_color);
        }

        // Compact mode body class
        const compactOn = ["1", "true", "yes", "on"].includes((s.compact_mode ?? "").trim().toLowerCase());
        document.body.classList.toggle("compact-mode", compactOn);
        (window as any).__sdesAutoUpdatesOff = autoUpdatesOff;
      } catch { /* non-fatal */ }
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!inTauriShell()) return;
    // Break reminder → in-app toast (backend enforces interval/quiet-hours/ON-OFF)
    let unlisten: (() => void) | undefined;
    void listen("break-reminder", (ev: any) => {
      import("sonner").then(({ toast }) => {
        toast.info(ev.payload?.message ?? "Time for a short break ☕", {
          description: `Suggested break length: ${ev.payload?.duration_minutes ?? 15} minutes`,
          duration: 5000,
        });
      });
    }).then(fn => { unlisten = fn; }).catch(() => {});
    return () => { try { unlisten?.(); } catch {} };
  }, []);

  useEffect(() => {
    if (!inTauriShell()) return;
    // Lock overlay arming: needs a configured password + auto_lock_time != Never
    void (async () => {
      try {
        const s = await getSystemSettings();
        const pwdSet = !!s.enforcement_password && !["", "0", "false"].includes(s.enforcement_password.trim().toLowerCase());
        const label = (s.auto_lock_time ?? "Never").trim().toLowerCase();
        const min = /^(\d+)\s*min/.exec(label);
        const autoLockMin = min ? parseInt(min[1], 10) : 0;
        lockCfgRef.current = { passwordSet: pwdSet, autoLockMin };
      } catch { /* non-fatal */ }
    })();

    const bumpActivity = () => {
      lastActivityRef.current = Date.now();
    };
    window.addEventListener("mousemove", bumpActivity);
    window.addEventListener("keydown", bumpActivity);
    window.addEventListener("pointerdown", bumpActivity);

    const iv = setInterval(() => {
      const { passwordSet, autoLockMin } = lockCfgRef.current;
      if (!passwordSet || autoLockMin <= 0 || locked) {
        return;
      }
      if (Date.now() - lastActivityRef.current >= autoLockMin * 60_000) {
        setLocked(true);
      }
    }, 5000);
    return () => {
      clearInterval(iv);
      window.removeEventListener("mousemove", bumpActivity);
      window.removeEventListener("keydown", bumpActivity);
      window.removeEventListener("pointerdown", bumpActivity);
    };
  }, [locked]);

  useEffect(() => {
    if (inTauriShell()) {
      const runAutoUpdateCheck = async () => {
        try {
          if ((window as any).__sdesAutoUpdatesOff === true) return;
          const update = await checkTauriUpdate();
          if (update?.available) {
            setAutoUpdateObj(update);
            setShowAutoUpdateModal(true);
          }
        } catch {}
      };
      const timer = setTimeout(runAutoUpdateCheck, 4000);
      return () => clearTimeout(timer);
    }
  }, []);

  const handleDrag = async (e: React.MouseEvent) => {
    if (e.button === 0) {
      const target = e.target as HTMLElement;
      if (
        target.closest("button") || 
        target.closest("input") || 
        target.closest("select") || 
        target.closest("textarea") ||
        target.closest(".win-caption-button") ||
        target.closest(".profile-pill-interactive")
      ) {
        return;
      }
      try {
        const { getCurrentWindow } = await import("@tauri-apps/api/window");
        await getCurrentWindow().startDragging();
      } catch {}
    }
  };

  const handleDoubleClick = async (e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    if (
      target.closest("button") || 
      target.closest("input") || 
      target.closest("select") || 
      target.closest("textarea") ||
      target.closest(".win-caption-button") ||
      target.closest(".profile-pill-interactive")
    ) {
      return;
    }
    try {
      const { getCurrentWindow } = await import("@tauri-apps/api/window");
      await getCurrentWindow().toggleMaximize();
    } catch {}
  };

  useEffect(() => {
    if (warningOverlay.active) {
      setWarningDismissed(false);
    }
  }, [warningOverlay.active, warningOverlay.processName]);

  useEffect(() => {
    if (inTauriShell()) {
      const checkMaximized = async () => {
        try {
          const { getCurrentWindow } = await import("@tauri-apps/api/window");
          const max = await getCurrentWindow().isMaximized();
          setIsMaximized(max);
        } catch {}
      };
      
      checkMaximized();

      let unlisten: (() => void) | undefined;
      const setupListener = async () => {
        try {
          const { getCurrentWindow } = await import("@tauri-apps/api/window");
          const win = getCurrentWindow();
          const unsub = await win.onResized(() => {
            checkMaximized();
          });
          unlisten = unsub;
        } catch {}
      };
      setupListener();

      const interval = setInterval(checkMaximized, 500);

      return () => {
        unlisten?.();
        clearInterval(interval);
      };
    }
  }, []);

  useEffect(() => {
    const loadUser = async () => {
      let un = "";
      if (inTauriShell()) {
        try {
          const s = await getSystemSettings();
          un = s.profile_username || "";
          const pic = s.profile_pic || null;
          setProfilePic(pic);
        } catch {}
      } else {
        un = localStorage.getItem("profile_username") || "";
        setProfilePic(localStorage.getItem("profile_pic") || null);
      }
      setUsername(un);
    };
    loadUser();
    window.addEventListener("profile_updated", loadUser);
    return () => window.removeEventListener("profile_updated", loadUser);
  }, []);

  useEffect(() => {
    const tick = () => {
      const d = new Date();
      setClock(d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
      setDateStr(d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }));
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  const modeLabel = current?.isActive ? (current.modeLabel ?? "DEEP FOCUS") : "STANDBY";

  const renderView = () => {
    switch (activeNav) {
      case "Dashboard": return <DashboardView onNavigate={setActiveNav} />;
      case "Schedule": return <ScheduleView onNavigate={setActiveNav} />;
      case "Focus History": return <FocusHistoryView onNavigate={setActiveNav} showDemo={isDemoMode} />;
      case "Reports": return <ReportsView showDemo={isDemoMode} onNavigate={setActiveNav} />;
      case "Applications": return <ApplicationsView onNavigate={setActiveNav} />;
      case "Files": return <FilesView />;
      case "Enforcement": return <EnforcementView onNavigate={setActiveNav} />;
      case "Rules": return <RulesView onNavigate={setActiveNav} />;
      case "AI Assignment": return <AiAssignmentView onNavigate={setActiveNav} />;
      case "Settings": return <SettingsView onRescan={() => void runDiscovery()} />;
      default: return <DashboardView onNavigate={setActiveNav} />;
    }
  };

  return (
    <div
      className="sdes-root"
      style={{
        width: "100vw",
        height: "100vh",
        fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
        position: "relative",
        background: "#030712",
      }}
    >
      {/* Absolute Resize Handles for Frameless Window */}
      {inTauriShell() && !isMaximized && (
        <>
          <div style={{ position: "absolute", top: 0, left: 6, right: 6, height: 4, cursor: "n-resize", zIndex: 10000 }} onMouseDown={(e) => startResize(e, "North")} />
          <div style={{ position: "absolute", bottom: 0, left: 6, right: 6, height: 4, cursor: "s-resize", zIndex: 10000 }} onMouseDown={(e) => startResize(e, "South")} />
          <div style={{ position: "absolute", top: 6, bottom: 6, left: 0, width: 4, cursor: "w-resize", zIndex: 10000 }} onMouseDown={(e) => startResize(e, "West")} />
          <div style={{ position: "absolute", top: 6, bottom: 6, right: 0, width: 4, cursor: "e-resize", zIndex: 10000 }} onMouseDown={(e) => startResize(e, "East")} />
          <div style={{ position: "absolute", top: 0, left: 0, width: 6, height: 6, cursor: "nw-resize", zIndex: 10000 }} onMouseDown={(e) => startResize(e, "NorthWest")} />
          <div style={{ position: "absolute", top: 0, right: 0, width: 6, height: 6, cursor: "ne-resize", zIndex: 10000 }} onMouseDown={(e) => startResize(e, "NorthEast")} />
          <div style={{ position: "absolute", bottom: 0, left: 0, width: 6, height: 6, cursor: "sw-resize", zIndex: 10000 }} onMouseDown={(e) => startResize(e, "SouthWest")} />
          <div style={{ position: "absolute", bottom: 0, right: 0, width: 6, height: 6, cursor: "se-resize", zIndex: 10000 }} onMouseDown={(e) => startResize(e, "SouthEast")} />
        </>
      )}

      {/* Aurora Background */}
      <div className="sdes-bg-layer" style={{
        position: "absolute", inset: 0, zIndex: 0,
        backgroundImage: `url('${bgUrl}')`,
        backgroundSize: "100% 100%",
        backgroundPosition: "center",
        backgroundRepeat: "no-repeat",
        opacity: 1,
      }} />

      {/* Violation Warning — Premium Floating Notification (bottom-right, non-blocking) */}
      {warningOverlay.active && !warningDismissed && (
        <div
          style={{
            position: "fixed",
            bottom: 24,
            right: 24,
            width: 420,
            zIndex: 9999,
            background: "rgba(8, 6, 20, 0.82)",
            backdropFilter: "blur(28px)",
            WebkitBackdropFilter: "blur(28px)",
            border: "1.5px solid rgba(239,68,68,0.55)",
            borderRadius: 18,
            boxShadow: "0 8px 48px rgba(239,68,68,0.25), 0 2px 0 rgba(255,255,255,0.04) inset",
            overflow: "hidden",
            animation: "sdes-slide-in-br 0.35s cubic-bezier(0.34,1.56,0.64,1) both",
          }}
        >
          {/* Subtle red grid overlay */}
          <div style={{
            position: "absolute", inset: 0, pointerEvents: "none",
            backgroundImage: "linear-gradient(to bottom,rgba(239,68,68,0.04) 1px,transparent 1px),linear-gradient(to right,rgba(239,68,68,0.04) 1px,transparent 1px)",
            backgroundSize: "18px 18px",
          }} />

          <div style={{ position: "relative", zIndex: 1, padding: "18px 20px 14px" }}>
            {/* Header row */}
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
              <div style={{
                width: 36, height: 36, borderRadius: "50%", flexShrink: 0,
                background: "rgba(239,68,68,0.12)", border: "1px solid rgba(239,68,68,0.35)",
                display: "flex", alignItems: "center", justifyContent: "center",
              }}>
                <AlertTriangle size={20} color="#ef4444" style={{ filter: "drop-shadow(0 0 6px rgba(239,68,68,0.7))", animation: "pulse 2s infinite" }} />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ color: "#ef4444", fontSize: 13, fontWeight: 800, letterSpacing: "0.1em", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>
                  VIOLATION DETECTED
                </div>
                <div style={{ color: "#94a3b8", fontSize: 10, letterSpacing: "0.08em", fontWeight: 600, marginTop: 1 }}>
                  STRICT DISCIPLINE ENFORCER SYSTEM
                </div>
              </div>
              <button
                onClick={() => setWarningDismissed(true)}
                style={{
                  background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.1)",
                  borderRadius: 8, width: 28, height: 28, cursor: "pointer", flexShrink: 0,
                  display: "flex", alignItems: "center", justifyContent: "center", color: "#64748b",
                  transition: "all 0.2s",
                }}
                onMouseEnter={e => { e.currentTarget.style.background = "rgba(239,68,68,0.15)"; e.currentTarget.style.color = "#ef4444"; }}
                onMouseLeave={e => { e.currentTarget.style.background = "rgba(255,255,255,0.06)"; e.currentTarget.style.color = "#64748b"; }}
              >
                <XIcon size={14} />
              </button>
            </div>

            {/* Warning message */}
            <div style={{
              background: "rgba(239,68,68,0.06)", border: "1px solid rgba(239,68,68,0.15)",
              borderRadius: 10, padding: "8px 12px", marginBottom: 10,
              color: "#fca5a5", fontSize: 11, lineHeight: 1.5, fontWeight: 500,
            }}>
              "We are killing these applications in 15 seconds. Please focus on your allowed applications and softwares. Please be focused."
            </div>

            {/* Violating apps list */}
            <div style={{ display: "flex", flexDirection: "column", gap: 6, maxHeight: 180, overflowY: "auto" }}>
              {(warningOverlay as any).violatingApps && (warningOverlay as any).violatingApps.length > 0 ? (
                (warningOverlay as any).violatingApps.map((app: any, idx: number) => (
                  <div key={idx} style={{
                    display: "flex", alignItems: "center", gap: 10,
                    background: "rgba(15,10,35,0.55)", border: "1px solid rgba(255,255,255,0.06)",
                    borderRadius: 10, padding: "8px 10px",
                  }}>
                    {app.icon_base64 ? (
                      <img src={`data:image/png;base64,${app.icon_base64}`} alt={app.name}
                        style={{ width: 32, height: 32, objectFit: "contain", flexShrink: 0, filter: "drop-shadow(0 2px 4px rgba(0,0,0,0.5))" }} />
                    ) : (
                      <div style={{ width: 32, height: 32, borderRadius: 8, background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                        <AppWindow size={16} color="#64748b" />
                      </div>
                    )}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ color: "#e2e8f0", fontSize: 12, fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{app.name}</div>
                      <div style={{ color: "#64748b", fontSize: 10, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{app.exe_name}</div>
                    </div>
                    <div style={{ textAlign: "right", flexShrink: 0 }}>
                      <div style={{ color: "#ef4444", fontSize: 18, fontWeight: 900, fontFamily: "monospace", lineHeight: 1 }}>{app.seconds_remaining}s</div>
                      <div style={{ color: "#64748b", fontSize: 8, letterSpacing: "0.1em", textTransform: "uppercase" }}>terminating</div>
                    </div>
                  </div>
                ))
              ) : (
                <div style={{
                  display: "flex", alignItems: "center", gap: 10,
                  background: "rgba(15,10,35,0.55)", border: "1px solid rgba(255,255,255,0.06)",
                  borderRadius: 10, padding: "8px 10px",
                }}>
                  <div style={{ width: 32, height: 32, borderRadius: 8, background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                    <AppWindow size={16} color="#64748b" />
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ color: "#e2e8f0", fontSize: 12, fontWeight: 700 }}>{warningOverlay.processName}</div>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <div style={{ color: "#ef4444", fontSize: 18, fontWeight: 900, fontFamily: "monospace" }}>{warningOverlay.timeRemaining}s</div>
                    <div style={{ color: "#64748b", fontSize: 8, letterSpacing: "0.1em", textTransform: "uppercase" }}>terminating</div>
                  </div>
                </div>
              )}
            </div>

            {/* Progress bar */}
            <div style={{ width: "100%", height: 3, background: "rgba(239,68,68,0.15)", borderRadius: 4, overflow: "hidden", marginTop: 10 }}>
              <div style={{
                height: "100%", background: "linear-gradient(90deg, #dc2626, #ef4444)",
                borderRadius: 4, transition: "width 1s linear",
                width: `${(warningOverlay.timeRemaining / warningOverlay.graceSeconds) * 100}%`,
              }} />
            </div>
          </div>
        </div>
      )}
      <Toaster
        position="top-right"
        visibleToasts={1}
        expand={false}
        closeButton={false}
        style={{
          top: 48,
          right: 20,
          zIndex: 999999,
        }}
        toastOptions={{
          duration: 5000,
          style: {
            background: "rgba(8,13,28,0.95)",
            border: "1.5px solid rgba(6,182,212,0.45)",
            color: "#e2e8f0",
            borderRadius: 12,
            fontSize: 13,
            fontWeight: 600,
            fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
            backdropFilter: "blur(20px)",
            WebkitBackdropFilter: "blur(20px)",
            boxShadow: "0 8px 32px rgba(0,0,0,0.6), 0 0 20px rgba(6,182,212,0.3)",
            padding: "12px 16px",
          },
        }}
      />
      <div style={{ position: "relative", zIndex: 3, display: "flex", flexDirection: "column", height: "100vh" }}>

        {/* Dedicated 32px Windows 10 Title Bar */}
        {inTauriShell() && (
          <div 
            className="sdes-titlebar"
            style={{
              height: "32px",
              width: "100%",
              background: "#000000",
              borderBottom: "1px solid rgba(255, 255, 255, 0.05)",
              cursor: "default",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              paddingLeft: "12px",
              flexShrink: 0,
              userSelect: "none",
              zIndex: 10001,
            }}
            onMouseDown={handleDrag}
            onDoubleClick={handleDoubleClick}
          >
            {/* Left: App Logo & Title */}
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <Shield size={14} color="#06b6d4" />
              <span style={{ 
                fontSize: "11px", 
                fontWeight: 700, 
                color: "#94a3b8", 
                letterSpacing: "0.12em", 
                fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                textTransform: "uppercase" 
              }}>
                SDES V3 — Secure Discipline Enforcer System
              </span>
            </div>
            
            {/* Center: Empty Space */}
            <div style={{ flex: 1, height: "100%" }} />

            {/* Right: Windows Caption Buttons */}
            <div style={{ display: "flex", height: "100%", alignItems: "stretch" }}>
              <button 
                className="win-caption-button" 
                style={{ height: "100%", width: "46px" }} 
                onClick={() => void windowMinimize()}
              >
                <svg width="10" height="10" viewBox="0 0 10 10" fill="currentColor" style={{ margin: "auto" }}>
                  <rect x="0" y="4.5" width="10" height="1" />
                </svg>
              </button>
              <button 
                className="win-caption-button" 
                style={{ height: "100%", width: "46px" }} 
                onClick={() => void windowToggleMaximize()}
              >
                {isMaximized ? (
                  <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.2" style={{ margin: "auto" }}>
                    <path d="M1.5 2.5h6v6h-6z" />
                    <path d="M3.5 2.5v-2h6v6h-2" />
                  </svg>
                ) : (
                  <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.2" style={{ margin: "auto" }}>
                    <rect x="0.5" y="0.5" width="9" height="9" />
                  </svg>
                )}
              </button>
              <button
                className="win-caption-button win-caption-close"
                style={{ height: "100%", width: "46px" }}
                onClick={async () => {
                  if (current?.isActive) {
                    await windowMinimize();
                    import("sonner").then(({ toast }) => {
                      toast.info("Minimized — session still running", {
                        description: `SDES keeps guarding "${current.title}" in the background.`,
                        duration: 5000,
                      });
                    });
                  } else {
                    void windowClose();
                  }
                }}
                title={current?.isActive ? "Minimize (session running)" : "Close"}
              >
                <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.2" style={{ margin: "auto" }}>
                  <path d="M1 1l8 8M9 1L1 9" />
                </svg>
              </button>
            </div>
          </div>
        )}

         {/* ═══ TITLE BAR — Redesigned Glass Cards ═══ */}
        <div className="sdes-topbar" style={{
          display: "flex", alignItems: "center", justifyContent: "space-between",
          padding: "0px 12px", // normal padding
          height: 56,
          background: "transparent",
          borderBottom: "none",
          flexShrink: 0,
        }}
        onMouseDown={handleDrag}
        onDoubleClick={handleDoubleClick}
        >
          {/* Left: Hamburger + Logo Glass Card */}
          <div style={{ display: "flex", alignItems: "center", gap: 10 }} data-tauri-drag-region>
            <button
              onClick={() => setSidebarOpen(o => !o)}
              style={{
                display: "flex", alignItems: "center", justifyContent: "center",
                width: 42, height: 42,
                background: "rgba(255,255,255,0.04)",
                border: "1px solid rgba(255,255,255,0.08)",
                borderRadius: 14,
                backdropFilter: "blur(12px)",
                color: "#64748b",
                cursor: "pointer",
                transition: "all 0.2s",
                outline: "none",
              }}
              onMouseEnter={e => {
                e.currentTarget.style.color = "#fff";
                e.currentTarget.style.background = "rgba(255,255,255,0.08)";
                e.currentTarget.style.borderColor = "rgba(255,255,255,0.15)";
              }}
              onMouseLeave={e => {
                e.currentTarget.style.color = "#64748b";
                e.currentTarget.style.background = "rgba(255,255,255,0.04)";
                e.currentTarget.style.borderColor = "rgba(255,255,255,0.08)";
              }}
            >
              <Menu size={18} />
            </button>
            <div className="sdes-topbar-chip" style={{
              display: "flex", alignItems: "center", gap: 10,
              background: "rgba(255,255,255,0.04)",
              border: "1px solid rgba(255,255,255,0.08)",
              borderRadius: 14, padding: "6px 16px 6px 8px",
              backdropFilter: "blur(12px)",
            }}
            data-tauri-drag-region
            >
              <div style={{
                width: 34, height: 34, borderRadius: 10,
                background: "linear-gradient(135deg, rgba(6,182,212,0.3), rgba(168,85,247,0.3))",
                border: "1px solid rgba(6,182,212,0.4)",
                display: "flex", alignItems: "center", justifyContent: "center",
                boxShadow: "0 0 14px rgba(6,182,212,0.3)",
              }}
              data-tauri-drag-region
              >
                <Shield size={18} color="#06b6d4" />
              </div>
              <div data-tauri-drag-region>
                <div style={{ color: "#fff", fontSize: 15, fontWeight: 800, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.06em", lineHeight: 1.1 }} data-tauri-drag-region>SDES V3</div>
                <div style={{ color: "#64748b", fontSize: 10, fontWeight: 600, letterSpacing: "0.06em" }} data-tauri-drag-region>Focus Engine</div>
              </div>
            </div>
          </div>

          {/* Center: Status Glass Card */}
          <div className="sdes-topbar-chip" style={{
            display: "flex", alignItems: "center", gap: 20,
            background: "rgba(255,255,255,0.04)",
            border: "1px solid rgba(255,255,255,0.08)",
            borderRadius: 14, padding: "8px 24px",
            backdropFilter: "blur(12px)",
          }}
          data-tauri-drag-region
          >
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 2 }} data-tauri-drag-region>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }} data-tauri-drag-region>
                <Activity size={13} color="#06b6d4" className={focusSessionActive ? "animate-pulse" : ""} />
                <span style={{ color: "#64748b", fontSize: 10, letterSpacing: "0.12em", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", fontWeight: 600, textTransform: "uppercase" }} data-tauri-drag-region>Active Mode</span>
              </div>
              <span style={{ color: "#fff", fontSize: 14, fontWeight: 800, letterSpacing: "0.08em", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", textShadow: "0 0 8px rgba(6,182,212,0.3)" }} data-tauri-drag-region>{modeLabel}</span>
            </div>
            <div style={{ width: 1, height: 28, background: "rgba(255,255,255,0.08)" }} />
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 2 }} data-tauri-drag-region>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }} data-tauri-drag-region>
                <Clock size={13} color="#8b5cf6" />
                <span style={{ color: "#64748b", fontSize: 10, letterSpacing: "0.1em", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", fontWeight: 600, textTransform: "uppercase" }} data-tauri-drag-region>Session Time</span>
              </div>
              <span style={{ color: "#fff", fontSize: 15, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", fontWeight: 800, letterSpacing: "0.06em" }} data-tauri-drag-region>{sessionTime}</span>
            </div>
            <div style={{ width: 1, height: 28, background: "rgba(255,255,255,0.08)" }} />
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 2 }} data-tauri-drag-region>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }} data-tauri-drag-region>
                <Coffee size={13} color="#eab308" />
                <span style={{ color: "#64748b", fontSize: 10, letterSpacing: "0.1em", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", fontWeight: 600, textTransform: "uppercase" }} data-tauri-drag-region>Break In</span>
              </div>
              <span style={{ color: "#eab308", fontSize: 15, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", fontWeight: 800, letterSpacing: "0.06em" }} data-tauri-drag-region>{breakTime}</span>
            </div>
          </div>

          {/* Right: Icons + Profile Glass Card + Window Controls */}
          <div style={{ display: "flex", alignItems: "center", gap: 10, height: "100%" }} data-tauri-drag-region>

            {/* Extension status — subtle, non-blocking chip */}
            <div
              className="sdes-topbar-chip"
              title={summary?.extensionActive ? "Browser extension connected" : "Browser extension not connected"}
              style={{
                display: "flex", alignItems: "center", gap: 7,
                background: "rgba(255,255,255,0.04)",
                border: `1px solid ${summary?.extensionActive ? "rgba(34,197,94,0.25)" : "rgba(255,255,255,0.08)"}`,
                borderRadius: 14, padding: "8px 12px",
                backdropFilter: "blur(12px)",
                transition: "all 0.2s",
              }}
            >
              <span
                className="extension-status-dot"
                style={{
                  width: 8, height: 8, borderRadius: "50%", display: "inline-block",
                  background: summary?.extensionActive ? "#22c55e" : "#64748b",
                  boxShadow: summary?.extensionActive ? "0 0 8px rgba(34,197,94,0.8)" : "none",
                }}
              />
              <span style={{
                color: summary?.extensionActive ? "#22c55e" : "#64748b", fontSize: 9,
                fontWeight: 700, letterSpacing: "0.1em", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
              }}>
                {summary?.extensionActive ? "SHIELD ON" : "SHIELD OFF"}
              </span>
            </div>

            {/* Profile Pill */}
            <div className="sdes-topbar-chip profile-pill-interactive" style={{
              display: "flex", alignItems: "center", gap: 10,
              background: "rgba(255,255,255,0.04)",
              border: "1px solid rgba(255,255,255,0.08)",
              borderRadius: 14, padding: "4px 14px 4px 6px",
              cursor: "pointer",
              transition: "all 0.2s",
              backdropFilter: "blur(12px)",
            }}
              onClick={() => setActiveNav("Settings")}
              onMouseEnter={e => {
                e.currentTarget.style.background = "rgba(255,255,255,0.08)";
                e.currentTarget.style.borderColor = "rgba(255,255,255,0.15)";
              }}
              onMouseLeave={e => {
                e.currentTarget.style.background = "rgba(255,255,255,0.04)";
                e.currentTarget.style.borderColor = "rgba(255,255,255,0.08)";
              }}
            >
              <div style={{
                width: 32, height: 32, borderRadius: "50%",
                background: profilePic ? "transparent" : "linear-gradient(135deg, #06b6d4, #8b5cf6)",
                display: "flex", alignItems: "center", justifyContent: "center",
                fontSize: 13, fontWeight: 700, color: "#fff",
                boxShadow: "0 0 12px rgba(6,182,212,0.3)",
                overflow: "hidden",
              }}>
                {profilePic ? (
                  <img src={profilePic} alt="Profile" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                ) : (
                  username ? username.charAt(0).toUpperCase() : "?"
                )}
              </div>
              <div>
                <div style={{ color: "#64748b", fontSize: 9, letterSpacing: "0.06em", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", fontWeight: 600 }}>Welcome back,</div>
                <div style={{ color: "#fff", fontSize: 13, fontWeight: 800, letterSpacing: "0.05em", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", lineHeight: 1.1 }}>
                  {username ? username.toUpperCase() : "NO NAME"}
                </div>
              </div>
              <ChevronDown size={14} color="#64748b" />
            </div>
          </div>
        </div>

        {/* ═══ BODY ═══ */}
        <div style={{ display: "flex", flex: 1, overflow: "hidden" }}>

          {/* ═══ SIDEBAR ═══ */}
          <div className="sdes-sidebar scrollbar-thin" style={{
            width: sidebarOpen ? 190 : 52, flexShrink: 0,
            display: "flex", flexDirection: "column",
            transition: "width 0.25s ease",
            overflowX: "hidden",
            overflowY: "auto",
          }}>



            {/* Navigation Items */}
            <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 4, padding: sidebarOpen ? "16px 10px" : "16px 6px" }}>
              {navItems.map(({ icon: Icon, label }) => (
                <button
                  key={label}
                  className={`nav-item ${activeNav === label ? "active" : ""}`}
                  onClick={() => setActiveNav(label)}
                  style={{
                    position: "relative",
                    display: "flex", alignItems: "center",
                    gap: sidebarOpen ? 12 : 0,
                    justifyContent: sidebarOpen ? "flex-start" : "center",
                    padding: sidebarOpen ? "10px 14px" : "10px",
                    borderRadius: 10, border: "none", cursor: "pointer",
                    background: activeNav === label ? "rgba(var(--tab-active-color-rgb, 6, 182, 212), 0.12)" : "transparent",
                    borderLeft: activeNav === label ? "3px solid var(--tab-active-color, #06b6d4)" : "3px solid transparent",
                    color: activeNav === label ? "var(--tab-active-color, #06b6d4)" : "var(--sidebar-text, #64748b)",
                    fontSize: 13, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", fontWeight: 600,
                    letterSpacing: "0.04em", transition: "all 0.2s ease", textAlign: "left",
                    width: "100%", outline: "none",
                  }}
                >
                  <Icon size={18} />
                  {sidebarOpen ? label : null}
                  {!sidebarOpen && <span className="nav-tooltip">{label}</span>}
                </button>
              ))}
            </div>

            {/* Bottom Section */}
            {sidebarOpen && (
              <div style={{ padding: "0 10px 12px", display: "flex", flexDirection: "column", gap: 8 }}>
                {/* SDES Guardian */}
                <div style={{
                  display: "flex", alignItems: "center", gap: 10,
                  padding: "10px 12px",
                  borderRadius: 10,
                  background: "rgba(6,182,212,0.06)",
                  border: "1px solid rgba(6,182,212,0.12)",
                }}>
                  <div style={{
                    width: 32, height: 32, borderRadius: 10,
                    background: "linear-gradient(135deg, rgba(6,182,212,0.2), rgba(34,197,94,0.15))",
                    border: "1px solid rgba(6,182,212,0.25)",
                    display: "flex", alignItems: "center", justifyContent: "center",
                  }}>
                    <Shield size={16} color="#06b6d4" />
                  </div>
                  <div>
                    <div style={{ color: "#fff", fontSize: 12, fontWeight: 700, letterSpacing: "0.04em" }}>SDES Guardian</div>
                    <div style={{ display: "flex", alignItems: "center", gap: 5, marginTop: 2 }}>
                      <PulseDot color={focusSessionActive ? "#22c55e" : "var(--sidebar-text, #64748b)"} />
                      <span className="sidebar-muted-text" style={{ color: focusSessionActive ? "#22c55e" : "var(--sidebar-text, #64748b)", fontSize: 10, letterSpacing: "0.04em" }}>
                        {focusSessionActive ? "Active & Protected" : "Standby — Free Mode"}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Quick Actions */}
                <button
                  onClick={() => void runDiscovery().then(() => refresh())}
                  className="glass-btn"
                  style={{
                    width: "100%", padding: "9px 12px",
                    background: "linear-gradient(135deg, rgba(6,182,212,0.2), rgba(139,92,246,0.2))",
                    border: "1px solid rgba(6,182,212,0.3)", borderRadius: 10,
                    display: "flex", alignItems: "center", justifyContent: "space-between",
                    color: "#06b6d4", fontSize: 12, fontWeight: 700, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                    letterSpacing: "0.06em", cursor: "pointer",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <Zap size={13} />
                    Quick Actions
                  </div>
                  <ChevronRight size={13} />
                </button>

                {/* Mobile Pairing Button */}
                <button
                  onClick={() => setShowMobilePairing(true)}
                  className="glass-btn"
                  style={{
                    width: "100%", padding: "9px 12px",
                    background: "linear-gradient(135deg, rgba(34,197,94,0.15), rgba(6,182,212,0.15))",
                    border: "1px solid rgba(34,197,94,0.3)", borderRadius: 10,
                    display: "flex", alignItems: "center", justifyContent: "space-between",
                    color: "#22c55e", fontSize: 12, fontWeight: 700, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                    letterSpacing: "0.06em", cursor: "pointer",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <Shield size={13} />
                    Pair Mobile (Optional)
                  </div>
                  <ChevronRight size={13} />
                </button>

                {/* Browser Extension Status */}
                <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "4px 6px", borderBottom: "1px solid rgba(255,255,255,0.03)", paddingBottom: 6, marginBottom: 4 }}>
                  <Shield size={12} color={summary?.extensionActive ? "#22c55e" : "#ef4444"} />
                  <span className="sidebar-muted-text" style={{ color: "var(--sidebar-text, #64748b)", fontSize: 11, fontWeight: 600, letterSpacing: "0.04em", marginRight: "auto" }}>Extension</span>
                  <span style={{
                    fontSize: 9,
                    fontWeight: 800,
                    letterSpacing: "0.05em",
                    padding: "2px 6px",
                    borderRadius: 4,
                    color: summary?.extensionActive ? "#22c55e" : "#ef4444",
                    background: summary?.extensionActive ? "rgba(34,197,94,0.12)" : "rgba(239,68,68,0.12)",
                    border: summary?.extensionActive ? "1px solid rgba(34,197,94,0.25)" : "1px solid rgba(239,68,68,0.25)"
                  }}>
                    {summary?.extensionActive ? "ACTIVE" : "INACTIVE"}
                  </span>
                </div>

                {/* Demo Mode Toggle */}
                <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "4px 6px" }}>
                  <Eye size={12} color="var(--sidebar-text, #64748b)" />
                  <span className="sidebar-muted-text" style={{ color: "var(--sidebar-text, #64748b)", fontSize: 11, fontWeight: 600, letterSpacing: "0.04em" }}>Demo Mode</span>
                  <ToggleSwitch enabled={isDemoMode} onChange={setDemoMode} />
                </div>

              </div>
            )}
          </div>

          {/* ═══ MAIN CONTENT ═══ */}
          <div style={{ flex: 1, overflow: "hidden auto", padding: "24px 28px 28px 28px" }} className="scrollbar-thin">
            {prefs.globalMotion ? (
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeNav}
                  variants={pageVariants}
                  initial="initial"
                  animate="animate"
                  exit="exit"
                >
                  {renderView()}
                </motion.div>
              </AnimatePresence>
            ) : (
              renderView()
            )}
          </div>
        </div>

        {/* ═══ STATUS BAR ═══ */}
        <div className="sdes-statusbar" style={{
          display: "flex", alignItems: "center", justifyContent: "space-between",
          padding: "0 16px", height: 24,
          background: "rgba(3,7,18,0.85)", borderTop: "1px solid rgba(255,255,255,0.06)",
          flexShrink: 0,
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <PulseDot color="#22c55e" />
            <span style={{ color: "#94a3b8", fontSize: 10, letterSpacing: "0.08em" }}>All systems operational</span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
            <Activity size={11} color="#06b6d4" />
            <span style={{ color: "#94a3b8", fontSize: 10, letterSpacing: "0.04em" }}>Stay focused. Your future is being built.</span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
              <Clock size={11} color="#94a3b8" />
              <span style={{ color: "#94a3b8", fontSize: 10, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>{clock}</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
              <Calendar size={11} color="#94a3b8" />
              <span style={{ color: "#94a3b8", fontSize: 10, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>{dateStr}</span>
            </div>
          </div>
        </div>

        {/* Modals */}
        {showMobilePairing && <MobilePairingModal onClose={() => setShowMobilePairing(false)} />}
        <UpdateModal
          isOpen={showAutoUpdateModal}
          onClose={() => setShowAutoUpdateModal(false)}
          updateInfo={autoUpdateObj ? { version: autoUpdateObj.version, body: autoUpdateObj.body, date: autoUpdateObj.date } : null}
          rawUpdateObj={autoUpdateObj}
        />
        <WhatsNewModal currentVersion="3.0.0" />
        <AnimatePresence>
          {locked && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              style={{
                position: "fixed", inset: 0, zIndex: 10050,
                background: "rgba(5,8,18,0.88)", backdropFilter: "blur(24px)",
                display: "flex", alignItems: "center", justifyContent: "center",
              }}
            >
              <LockOverlay onUnlock={() => setLocked(false)} />
            </motion.div>
          )}
        </AnimatePresence>

      </div>
    </div>
  );
}

function LockOverlay({ onUnlock }: { onUnlock: () => void }) {
  const [pwd, setPwd] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  const tryUnlock = async () => {
    if (!pwd.trim()) return;
    setChecking(true);
    setErr(null);
    try {
      const ok = await verifyPassword(pwd);
      if (ok) onUnlock();
      else setErr("Incorrect password — try again");
    } catch {
      setErr("Verification failed — try again");
    } finally {
      setChecking(false);
      setPwd("");
    }
  };

  return (
    <div
      className="sdes-glass"
      style={{
        width: 380, padding: 32, textAlign: "center",
        background: "rgba(10,15,28,0.95)", border: "1px solid rgba(6,182,212,0.25)",
      }}
      onKeyDown={e => { if (e.key === "Enter") void tryUnlock(); }}
    >
      <div style={{
        width: 52, height: 52, margin: "0 auto 16px", borderRadius: "50%",
        background: "rgba(6,182,212,0.12)", border: "1px solid rgba(6,182,212,0.4)",
        display: "flex", alignItems: "center", justifyContent: "center",
      }}>
        <LockIcon size={24} color="#06b6d4" />
      </div>
      <div style={{ color: "#fff", fontSize: 17, fontWeight: 800, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.06em", marginBottom: 6 }}>
        SDES LOCKED
      </div>
      <div style={{ color: "#94a3b8", fontSize: 11.5, lineHeight: 1.5, marginBottom: 20 }}>
        Enter your enforcement password to continue your focus session.
      </div>
      <input
        autoFocus type="password" value={pwd} disabled={checking}
        onChange={e => setPwd(e.target.value)}
        placeholder="Password"
        style={{
          width: "100%", boxSizing: "border-box", padding: "11px 14px", marginBottom: err ? 8 : 14,
          borderRadius: 10, border: `1px solid ${err ? "rgba(239,68,68,0.5)" : "rgba(255,255,255,0.14)"}`,
          background: "rgba(0,0,0,0.35)", color: "#fff", fontSize: 14, outline: "none",
        }}
      />
      {err && <div style={{ color: "#f87171", fontSize: 11, fontWeight: 600, marginBottom: 10 }}>{err}</div>}
      <button
        onClick={() => void tryUnlock()}
        disabled={checking || !pwd.trim()}
        className="glass-btn"
        style={{
          width: "100%", padding: "11px", borderRadius: 10,
          background: "linear-gradient(135deg,#06b6d4,#3b82f6)", border: "none",
          color: "#fff", fontSize: 13, fontWeight: 800, cursor: pwd.trim() && !checking ? "pointer" : "not-allowed",
          letterSpacing: "0.08em", opacity: pwd.trim() && !checking ? 1 : 0.55,
          fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
        }}
      >
        {checking ? "VERIFYING…" : "UNLOCK"}
      </button>
    </div>
  );
}

function LockIcon({ size, color }: { size: number; color: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  );
}

function parseRemaining(hms: string): number {
  const [h, m, s] = hms.split(":").map(Number);
  return (h || 0) * 3600 + (m || 0) * 60 + (s || 0);
}

function App() {
  return (
    <TelemetryProvider>
      <DemoModeProvider>
        <AnimationProvider>
          <BootGate />
        </AnimationProvider>
      </DemoModeProvider>
    </TelemetryProvider>
  );
}

type BootPhase = "loading" | "onboarding" | "ready";

function BootGate() {
  const [phase, setPhase] = useState<BootPhase>("loading");

  useEffect(() => {
    if (!inTauriShell()) {
      setPhase("ready");
      return;
    }
    void checkInitStatus()
      .then((status) => {
        setPhase(status.initComplete ? "ready" : "onboarding");
      })
      .catch(() => setPhase("ready"));
  }, []);

  if (phase === "loading") {
    return (
      <div
        style={{
          width: "100vw",
          height: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#030712",
          color: "#64748b",
          fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
        }}
      >
        Initializing SDES V3…
      </div>
    );
  }

  if (phase === "onboarding") {
    return <OnboardingView onComplete={() => setPhase("ready")} />;
  }

  return <AppShell />;
}

export default App;
