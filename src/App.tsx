import { useState, useEffect } from "react";
import { Toaster } from "sonner";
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
import RulesView from "./views/RulesView";
import { checkInitStatus } from "./lib/tauriApi";
import { inTauriShell, getSystemSettings } from "./lib/tauriApi";
import "./App.css";

const navItems = [
  { icon: LayoutDashboard, label: "Dashboard" },
  { icon: Calendar, label: "Schedule" },
  { icon: History, label: "Focus History" },
  { icon: BarChart2, label: "Reports" },
  { icon: AppWindow, label: "Applications" },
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
      case "Enforcement": return <EnforcementView onNavigate={setActiveNav} />;
      case "Rules": return <RulesView onNavigate={setActiveNav} />;
      case "AI Assignment": return <AiAssignmentView onNavigate={setActiveNav} />;
      case "Settings": return <SettingsView onRescan={() => void runDiscovery()} />;
      default: return <DashboardView onNavigate={setActiveNav} />;
    }
  };

  return (
    <div
      style={{
        width: "100vw",
        height: "100vh",
        overflow: "hidden",
        fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
        position: "relative",
        background: "#030712",
      }}
    >
      {/* Aurora Background */}
      <div style={{
        position: "absolute", inset: 0, zIndex: 0,
        backgroundImage: `url('${bgUrl}')`,
        backgroundSize: "cover",
        backgroundPosition: "center top",
        opacity: 1,
        animation: "aurora-pulse 8s ease-in-out infinite",
      }} />

      {/* Lighter overlay to maintain some contrast for UI elements */}
      <div style={{
        position: "absolute", inset: 0, zIndex: 1,
        background: "linear-gradient(135deg, rgba(3,7,18,0.50) 0%, rgba(5,10,25,0.40) 50%, rgba(3,7,18,0.50) 100%)",
      }} />

      <div style={{
        position: "absolute", inset: 0, zIndex: 2, pointerEvents: "none", overflow: "hidden",
      }}>
        <div style={{
          position: "absolute", width: "100%", height: 1,
          background: "linear-gradient(90deg, transparent, rgba(6,182,212,0.05), transparent)",
          animation: "scan-line 8s linear infinite",
        }} />
      </div>

      {/* Full-Screen Enforcement Warning Overlay */}
      {warningOverlay.active && (
        <div className="fixed inset-0 bg-red-950/85 backdrop-blur-md z-[9999] flex flex-col items-center justify-center gap-4 text-white">
          <AlertTriangle size={64} className="text-red-500 animate-bounce filter drop-shadow-[0_0_20px_rgba(239,68,68,0.6)]" style={{ transform: "translate3d(0, 0, 0)" }} />
          <div className="text-8xl font-black text-red-500 font-mono tracking-widest animate-pulse drop-shadow-[0_0_40px_rgba(239,68,68,0.5)]" style={{ fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", lineHeight: 1 }}>
            {warningOverlay.timeRemaining}s
          </div>
          <div className="text-lg font-bold tracking-widest text-center select-none uppercase px-6" style={{ fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>
            VIOLATION DETECTED: {warningOverlay.processName}. FORCE CLOSING IN {warningOverlay.timeRemaining} SECONDS.
          </div>
        </div>
      )}

      <Toaster
        position="top-right"
        toastOptions={{
          style: {
            background: "rgba(8,13,28,0.95)",
            border: "1px solid rgba(6,182,212,0.25)",
            color: "#e2e8f0",
            borderRadius: 10,
            fontSize: 13,
            fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
            backdropFilter: "blur(20px)",
          },
        }}
      />
      <div style={{ position: "relative", zIndex: 3, display: "flex", flexDirection: "column", height: "100vh" }}>

        {/* ═══ TITLE BAR — Redesigned Glass Cards ═══ */}
        <div style={{
          display: "flex", alignItems: "center", justifyContent: "space-between",
          padding: "6px 8px 6px 8px",
          height: 56,
          background: "rgba(3,7,18,0.55)",
          borderBottom: "1px solid rgba(255,255,255,0.06)",
          flexShrink: 0,
        }}
        data-tauri-drag-region
        >
          {/* Left: Hamburger + Logo Glass Card */}
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <button
              className="win-caption-button"
              onClick={() => setSidebarOpen(o => !o)}
              style={{ marginRight: 4, display: "flex" }}
            >
              <Menu size={18} />
            </button>
            <div style={{
              display: "flex", alignItems: "center", gap: 10,
              background: "rgba(255,255,255,0.04)",
              border: "1px solid rgba(255,255,255,0.08)",
              borderRadius: 14, padding: "6px 16px 6px 8px",
              backdropFilter: "blur(12px)",
            }}>
              <div style={{
                width: 34, height: 34, borderRadius: 10,
                background: "linear-gradient(135deg, rgba(6,182,212,0.3), rgba(168,85,247,0.3))",
                border: "1px solid rgba(6,182,212,0.4)",
                display: "flex", alignItems: "center", justifyContent: "center",
                boxShadow: "0 0 14px rgba(6,182,212,0.3)",
              }}>
                <Shield size={18} color="#06b6d4" />
              </div>
              <div>
                <div style={{ color: "#fff", fontSize: 15, fontWeight: 800, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.06em", lineHeight: 1.1 }}>SDES V3</div>
                <div style={{ color: "#64748b", fontSize: 10, fontWeight: 600, letterSpacing: "0.06em" }}>Focus Engine</div>
              </div>
            </div>
          </div>

          {/* Center: Status Glass Card */}
          <div style={{
            display: "flex", alignItems: "center", gap: 20,
            background: "rgba(255,255,255,0.04)",
            border: "1px solid rgba(255,255,255,0.08)",
            borderRadius: 14, padding: "8px 24px",
            backdropFilter: "blur(12px)",
          }}>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 2 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <Activity size={13} color="#06b6d4" className={focusSessionActive ? "animate-pulse" : ""} />
                <span style={{ color: "#64748b", fontSize: 10, letterSpacing: "0.12em", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", fontWeight: 600, textTransform: "uppercase" }}>Active Mode</span>
              </div>
              <span style={{ color: "#fff", fontSize: 14, fontWeight: 800, letterSpacing: "0.08em", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", textShadow: "0 0 8px rgba(6,182,212,0.3)" }}>{modeLabel}</span>
            </div>
            <div style={{ width: 1, height: 28, background: "rgba(255,255,255,0.08)" }} />
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 2 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <Clock size={13} color="#8b5cf6" />
                <span style={{ color: "#64748b", fontSize: 10, letterSpacing: "0.1em", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", fontWeight: 600, textTransform: "uppercase" }}>Session Time</span>
              </div>
              <span style={{ color: "#fff", fontSize: 15, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", fontWeight: 800, letterSpacing: "0.06em" }}>{sessionTime}</span>
            </div>
            <div style={{ width: 1, height: 28, background: "rgba(255,255,255,0.08)" }} />
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 2 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <Coffee size={13} color="#eab308" />
                <span style={{ color: "#64748b", fontSize: 10, letterSpacing: "0.1em", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", fontWeight: 600, textTransform: "uppercase" }}>Break In</span>
              </div>
              <span style={{ color: "#eab308", fontSize: 15, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", fontWeight: 800, letterSpacing: "0.06em" }}>{breakTime}</span>
            </div>
          </div>

          {/* Right: Icons + Profile Glass Card + Window Controls */}
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <button style={{ background: "none", border: "none", cursor: "pointer", color: "#64748b", padding: 7, borderRadius: 8, transition: "all 0.2s" }}
              onMouseEnter={e => { e.currentTarget.style.color = "#fff"; e.currentTarget.style.background = "rgba(255,255,255,0.06)"; }}
              onMouseLeave={e => { e.currentTarget.style.color = "#64748b"; e.currentTarget.style.background = "none"; }}
            >
              <Bell size={16} />
            </button>
            <button
              onClick={() => setActiveNav("Settings")}
              style={{ background: "none", border: "none", cursor: "pointer", color: "#64748b", padding: 7, borderRadius: 8, transition: "all 0.2s" }}
              onMouseEnter={e => { e.currentTarget.style.color = "#fff"; e.currentTarget.style.background = "rgba(255,255,255,0.06)"; }}
              onMouseLeave={e => { e.currentTarget.style.color = "#64748b"; e.currentTarget.style.background = "none"; }}
            >
              <Settings size={16} />
            </button>

            {/* Profile Pill */}
            <div style={{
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

            {/* Windows Caption Buttons */}
            <div style={{ display: "flex", alignItems: "center", marginLeft: 4, borderLeft: "1px solid rgba(255,255,255,0.08)", paddingLeft: 4 }}>
              <button className="win-caption-button" onClick={() => void windowMinimize()}>
                <Minus size={14} />
              </button>
              <button className="win-caption-button" onClick={() => void windowToggleMaximize()}>
                <Square size={11} />
              </button>
              <button
                className={`win-caption-button ${current?.isActive ? "" : "win-caption-close"}`}
                onClick={() => {
                  if (current?.isActive) {
                    // Schedule is active - prevent closing
                    import("sonner").then(({ toast }) => {
                      toast.error("Cannot close during active session", {
                        description: `Complete or end your current task first: ${current.title}`,
                        duration: 4000,
                      });
                    });
                  } else {
                    void windowClose();
                  }
                }}
                style={current?.isActive ? { opacity: 0.4, cursor: "not-allowed" } : undefined}
                title={current?.isActive ? "Cannot close during active session" : "Close"}
              >
                <XIcon size={15} />
              </button>
            </div>
          </div>
        </div>

        {/* ═══ BODY ═══ */}
        <div style={{ display: "flex", flex: 1, overflow: "hidden" }}>

          {/* ═══ SIDEBAR ═══ */}
          <div className="sdes-sidebar scrollbar-thin" style={{
            width: sidebarOpen ? 190 : 52, flexShrink: 0,
            background: "rgba(3,7,18,0.75)",
            borderRight: "1px solid rgba(255,255,255,0.06)",
            display: "flex", flexDirection: "column",
            transition: "width 0.25s ease",
            overflowX: "hidden",
            overflowY: "auto",
          }}>

            {/* Sidebar Logo */}
            {sidebarOpen && (
              <div style={{
                padding: "20px 16px 16px",
                display: "flex", alignItems: "center", gap: 12,
                borderBottom: "1px solid rgba(255,255,255,0.06)",
              }}>
                <div style={{
                  width: 40, height: 40, borderRadius: 12,
                  background: "linear-gradient(135deg, rgba(6,182,212,0.25), rgba(168,85,247,0.25))",
                  border: "1px solid rgba(6,182,212,0.35)",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  boxShadow: "0 0 18px rgba(6,182,212,0.25)",
                }}>
                  <Shield size={20} color="#06b6d4" />
                </div>
                <div>
                  <div style={{ color: "#fff", fontSize: 16, fontWeight: 800, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.06em", lineHeight: 1.1 }}>SDES V3</div>
                  <div style={{ color: "#64748b", fontSize: 11, fontWeight: 600, letterSpacing: "0.04em" }}>Focus Engine</div>
                </div>
              </div>
            )}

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
                    background: activeNav === label ? "rgba(6,182,212,0.12)" : "transparent",
                    borderLeft: activeNav === label ? "3px solid #06b6d4" : "3px solid transparent",
                    color: activeNav === label ? "#06b6d4" : "#64748b",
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
                      <PulseDot color={focusSessionActive ? "#22c55e" : "#64748b"} />
                      <span style={{ color: focusSessionActive ? "#22c55e" : "#64748b", fontSize: 10, letterSpacing: "0.04em" }}>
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

                {/* Demo Mode Toggle */}
                <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "4px 6px" }}>
                  <Eye size={12} color="#64748b" />
                  <span style={{ color: "#64748b", fontSize: 11, fontWeight: 600, letterSpacing: "0.04em" }}>Demo Mode</span>
                  <ToggleSwitch enabled={isDemoMode} onChange={setDemoMode} />
                </div>

              </div>
            )}
          </div>

          {/* ═══ MAIN CONTENT ═══ */}
          <div style={{ flex: 1, overflow: "hidden auto", padding: "28px 16px 16px 16px" }} className="scrollbar-thin">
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
        <div style={{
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

      </div>
    </div>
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
