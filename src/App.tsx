import { useState, useEffect } from "react";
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
} from "lucide-react";
import { Glass, PulseDot, useCountdownTimer } from "./components/shared";
import { TelemetryProvider, useTelemetry } from "./context/TelemetryContext";
import DashboardView from "./views/DashboardView";
import ScheduleView from "./views/ScheduleView";
import HistoryView from "./views/HistoryView";
import ReportsView from "./views/ReportsView";
import ApplicationsView from "./views/ApplicationsView";
import SettingsView from "./views/SettingsView";
import OnboardingView from "./views/OnboardingView";
import { checkInitStatus } from "./lib/tauriApi";
import { inTauriShell } from "./lib/tauriApi";
import "./App.css";

const navItems = [
  { icon: LayoutDashboard, label: "Dashboard" },
  { icon: Calendar, label: "Schedule" },
  { icon: History, label: "Focus History" },
  { icon: BarChart2, label: "Reports" },
  { icon: AppWindow, label: "Applications" },
  { icon: Settings, label: "Settings" },
];

function AppShell() {
  const { summary, refresh, runDiscovery, focusSessionActive } = useTelemetry();
  const current = summary?.currentTask;
  const { display: sessionTime } = useCountdownTimer(current?.remainingSeconds ?? 0, false);
  const breakBlock = summary?.upcomingSchedule.find((s) => s.task.toLowerCase().includes("break"));
  const { display: breakTime } = useCountdownTimer(
    breakBlock?.remaining ? parseRemaining(breakBlock.remaining) : 0,
    false,
  );
  const [activeNav, setActiveNav] = useState("Dashboard");
  const [clock, setClock] = useState("");
  const [dateStr, setDateStr] = useState("");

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
      case "Dashboard": return <DashboardView />;
      case "Schedule": return <ScheduleView onNavigate={setActiveNav} />;
      case "Focus History": return <HistoryView />;
      case "Reports": return <ReportsView />;
      case "Applications": return <ApplicationsView />;
      case "Settings": return <SettingsView onRescan={() => void runDiscovery()} />;
      default: return <DashboardView />;
    }
  };

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Orbitron:wght@400;600;700;900&family=Rajdhani:wght@400;500;600;700&family=Share+Tech+Mono&display=swap');

        @keyframes ping {
          75%, 100% { transform: scale(2); opacity: 0; }
        }
        @keyframes aurora-pulse {
          0%, 100% { opacity: 0.7; }
          50% { opacity: 1; }
        }
        @keyframes rotate-ring {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @keyframes glow-pulse {
          0%, 100% { box-shadow: 0 0 20px #06b6d455, 0 0 40px #06b6d422; }
          50% { box-shadow: 0 0 30px #06b6d488, 0 0 60px #a855f744; }
        }
        @keyframes text-glow {
          0%, 100% { text-shadow: 0 0 10px #06b6d4, 0 0 20px #06b6d466; }
          50% { text-shadow: 0 0 20px #06b6d4, 0 0 40px #a855f766, 0 0 60px #06b6d433; }
        }
        @keyframes scan-line {
          0% { transform: translateY(-100%); }
          100% { transform: translateY(100vh); }
        }

        * { box-sizing: border-box; margin: 0; padding: 0; }

        :root {
          --cyan: #06b6d4;
          --purple: #a855f7;
          --green: #22c55e;
          --amber: #f59e0b;
          --red: #ef4444;
          --panel-bg: rgba(8,15,35,0.55);
          --border: rgba(255,255,255,0.08);
        }

        body { overflow: hidden; }

        .scrollbar-thin::-webkit-scrollbar { width: 4px; }
        .scrollbar-thin::-webkit-scrollbar-track { background: transparent; }
        .scrollbar-thin::-webkit-scrollbar-thumb { background: #06b6d433; border-radius: 2px; }

        .nav-item:hover { background: rgba(6,182,212,0.1); }
        .nav-item.active { background: rgba(6,182,212,0.15); border-left: 2px solid #06b6d4; }

        .glow-cyan { animation: glow-pulse 2.5s ease-in-out infinite; }
        .timer-glow { animation: text-glow 2s ease-in-out infinite; }

        .enforce-row:hover { background: rgba(255,255,255,0.04); }
        .resource-card:hover { background: rgba(6,182,212,0.12); border-color: rgba(6,182,212,0.4); transform: translateY(-2px); }
        .resource-card { transition: all 0.2s ease; }

        .outer-ring {
          position: absolute; inset: -8px; border-radius: 50%;
          border: 1px solid rgba(6,182,212,0.2);
          animation: rotate-ring 12s linear infinite;
        }
        .outer-ring::before {
          content: ''; position: absolute; top: 4px; left: 50%; width: 6px; height: 6px;
          background: #06b6d4; border-radius: 50%; transform: translateX(-50%);
          box-shadow: 0 0 8px #06b6d4;
        }
      `}</style>

      <div
        style={{
          width: "100vw",
          height: "100vh",
          overflow: "hidden",
          fontFamily: "'Rajdhani', sans-serif",
          position: "relative",
          background: "#030712",
        }}
      >
        {/* Aurora Background */}
        <div style={{
          position: "absolute", inset: 0, zIndex: 0,
          backgroundImage: `url('/background.png')`,
          backgroundSize: "cover",
          backgroundPosition: "center top",
          opacity: 0.55,
          animation: "aurora-pulse 8s ease-in-out infinite",
        }} />

        <div style={{
          position: "absolute", inset: 0, zIndex: 1,
          background: "linear-gradient(135deg, rgba(3,7,18,0.82) 0%, rgba(5,10,25,0.65) 50%, rgba(3,7,18,0.82) 100%)",
        }} />

        <div style={{
          position: "absolute", inset: 0, zIndex: 2, pointerEvents: "none", overflow: "hidden",
        }}>
          <div style={{
            position: "absolute", width: "100%", height: 1,
            background: "linear-gradient(90deg, transparent, rgba(6,182,212,0.08), transparent)",
            animation: "scan-line 8s linear infinite",
          }} />
        </div>

        <div style={{ position: "relative", zIndex: 3, display: "flex", flexDirection: "column", height: "100vh" }}>

          {/* TITLE BAR */}
          <div style={{
            display: "flex", alignItems: "center", padding: "0 16px",
            height: 40, background: "rgba(3,7,18,0.7)", borderBottom: "1px solid rgba(255,255,255,0.06)",
            flexShrink: 0,
          }}>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              {["#ef4444", "#fbbf24", "#22c55e"].map((c, i) => (
                <div key={i} style={{ width: 12, height: 12, borderRadius: "50%", background: c, opacity: 0.8 }} />
              ))}
            </div>
            <div style={{ flex: 1, display: "flex", justifyContent: "center", alignItems: "center", gap: 24 }}>
              <Glass className="px-4 py-1" style={{ display: "flex", alignItems: "center", gap: 8, background: "rgba(6,182,212,0.08)" }}>
                <Activity size={12} color="#06b6d4" />
                <span style={{ color: "#94a3b8", fontSize: 10, letterSpacing: "0.12em", fontFamily: "'Rajdhani', sans-serif" }}>ACTIVE MODE</span>
                <span style={{ color: "#06b6d4", fontSize: 11, fontWeight: 700, letterSpacing: "0.1em", fontFamily: "'Orbitron', monospace" }}>{modeLabel}</span>
              </Glass>
              <Glass className="px-4 py-1" style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <Clock size={12} color="#a855f7" />
                <span style={{ color: "#94a3b8", fontSize: 10, letterSpacing: "0.1em" }}>SESSION TIME</span>
                <span style={{ color: "#fff", fontSize: 11, fontFamily: "'Share Tech Mono', monospace", fontWeight: 700 }}>{sessionTime}</span>
              </Glass>
              <Glass className="px-4 py-1" style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <Coffee size={12} color="#f59e0b" />
                <span style={{ color: "#94a3b8", fontSize: 10, letterSpacing: "0.1em" }}>BREAK IN</span>
                <span style={{ color: "#f59e0b", fontSize: 11, fontFamily: "'Share Tech Mono', monospace", fontWeight: 700 }}>{breakTime}</span>
              </Glass>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <button style={{ background: "none", border: "none", cursor: "pointer", color: "#94a3b8", padding: 4, borderRadius: 6 }}>
                <Bell size={16} />
              </button>
              <button
                onClick={() => setActiveNav("Settings")}
                style={{ background: "none", border: "none", cursor: "pointer", color: "#94a3b8", padding: 4, borderRadius: 6 }}
              >
                <Settings size={16} />
              </button>
              <Glass className="px-3 py-1" style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <div style={{ width: 24, height: 24, borderRadius: "50%", background: "linear-gradient(135deg, #06b6d4, #a855f7)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 700, color: "#fff" }}>V</div>
                <div>
                  <div style={{ color: "#64748b", fontSize: 9, letterSpacing: "0.1em" }}>Welcome back,</div>
                  <div style={{ color: "#fff", fontSize: 11, fontWeight: 700, letterSpacing: "0.05em", fontFamily: "'Orbitron', monospace" }}>VALTOOY</div>
                </div>
                <ChevronDown size={12} color="#64748b" />
              </Glass>
            </div>
          </div>

          {/* BODY */}
          <div style={{ display: "flex", flex: 1, overflow: "hidden" }}>

            {/* SIDEBAR */}
            <div style={{
              width: 180, flexShrink: 0,
              background: "rgba(3,7,18,0.75)",
              borderRight: "1px solid rgba(255,255,255,0.06)",
              display: "flex", flexDirection: "column",
              padding: "16px 0",
            }}>
              <div style={{ padding: "0 16px 16px", borderBottom: "1px solid rgba(255,255,255,0.06)", marginBottom: 8 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <div style={{
                    width: 36, height: 36, borderRadius: 10,
                    background: "linear-gradient(135deg, rgba(6,182,212,0.3), rgba(168,85,247,0.3))",
                    border: "1px solid rgba(6,182,212,0.4)",
                    display: "flex", alignItems: "center", justifyContent: "center",
                    boxShadow: "0 0 16px rgba(6,182,212,0.3)",
                  }}>
                    <Shield size={18} color="#06b6d4" />
                  </div>
                  <div>
                    <div style={{ color: "#fff", fontSize: 14, fontWeight: 700, fontFamily: "'Orbitron', monospace", letterSpacing: "0.05em" }}>SDES V3</div>
                    <div style={{ color: "#06b6d4", fontSize: 10, letterSpacing: "0.1em" }}>Focus Engine</div>
                  </div>
                </div>
              </div>

              <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 2, padding: "0 8px" }}>
                {navItems.map(({ icon: Icon, label }) => (
                  <button
                    key={label}
                    className={`nav-item ${activeNav === label ? "active" : ""}`}
                    onClick={() => setActiveNav(label)}
                    style={{
                      display: "flex", alignItems: "center", gap: 10, padding: "9px 10px",
                      borderRadius: 8, border: "none", cursor: "pointer",
                      background: activeNav === label ? "rgba(6,182,212,0.15)" : "transparent",
                      borderLeft: activeNav === label ? "2px solid #06b6d4" : "2px solid transparent",
                      color: activeNav === label ? "#06b6d4" : "#64748b",
                      fontSize: 13, fontFamily: "'Rajdhani', sans-serif", fontWeight: 600,
                      letterSpacing: "0.04em", transition: "all 0.2s ease", textAlign: "left",
                    }}
                  >
                    <Icon size={15} />
                    {label}
                  </button>
                ))}
              </div>

              <div style={{ padding: "12px 8px 0", borderTop: "1px solid rgba(255,255,255,0.06)", marginTop: 8 }}>
                <Glass className="p-3" style={{ background: "rgba(6,182,212,0.06)" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <Shield size={14} color="#06b6d4" />
                    <div>
                      <div style={{ color: "#fff", fontSize: 11, fontWeight: 700, letterSpacing: "0.05em" }}>SDES Guardian</div>
                      <div style={{ display: "flex", alignItems: "center", gap: 5, marginTop: 2 }}>
                        <PulseDot color={focusSessionActive ? "#22c55e" : "#64748b"} />
                        <span style={{ color: focusSessionActive ? "#22c55e" : "#64748b", fontSize: 10, letterSpacing: "0.06em" }}>
                          {focusSessionActive ? "Enforcing Focus" : "Standby — Free Mode"}
                        </span>
                      </div>
                    </div>
                  </div>
                </Glass>
                <button
                  onClick={() => void runDiscovery().then(() => refresh())}
                  style={{
                    width: "100%", marginTop: 8, padding: "9px 12px",
                    background: "linear-gradient(135deg, rgba(6,182,212,0.2), rgba(168,85,247,0.2))",
                    border: "1px solid rgba(6,182,212,0.3)", borderRadius: 10, cursor: "pointer",
                    display: "flex", alignItems: "center", justifyContent: "space-between",
                    color: "#06b6d4", fontSize: 12, fontWeight: 700, fontFamily: "'Rajdhani', sans-serif",
                    letterSpacing: "0.06em",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <Zap size={13} />
                    Quick Actions
                  </div>
                  <ChevronRight size={13} />
                </button>
              </div>
            </div>

            {/* MAIN CONTENT */}
            <div style={{ flex: 1, overflow: "hidden auto", padding: "12px 14px" }} className="scrollbar-thin">
              {renderView()}
            </div>
          </div>

          {/* STATUS BAR */}
          <div style={{
            display: "flex", alignItems: "center", justifyContent: "space-between",
            padding: "0 20px", height: 28,
            background: "rgba(3,7,18,0.85)", borderTop: "1px solid rgba(255,255,255,0.06)",
            flexShrink: 0,
          }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <PulseDot color="#22c55e" />
              <span style={{ color: "#475569", fontSize: 10, letterSpacing: "0.08em" }}>All systems operational</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
              <Activity size={11} color="#06b6d4" />
              <span style={{ color: "#334155", fontSize: 10, letterSpacing: "0.04em" }}>Stay focused. Your future is being built.</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
                <Clock size={11} color="#475569" />
                <span style={{ color: "#475569", fontSize: 10, fontFamily: "'Share Tech Mono', monospace" }}>{clock}</span>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
                <Calendar size={11} color="#475569" />
                <span style={{ color: "#475569", fontSize: 10, fontFamily: "'Share Tech Mono', monospace" }}>{dateStr}</span>
              </div>
            </div>
          </div>

        </div>
      </div>
    </>
  );
}

function parseRemaining(hms: string): number {
  const [h, m, s] = hms.split(":").map(Number);
  return (h || 0) * 3600 + (m || 0) * 60 + (s || 0);
}

function App() {
  return (
    <TelemetryProvider>
      <BootGate />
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
          fontFamily: "'Rajdhani', sans-serif",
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
