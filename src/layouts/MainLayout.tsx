import React, { useState, useEffect, useCallback } from "react";
import {
  Settings,
  ChevronDown,
  LayoutDashboard,
  Calendar,
  Clock,
  Sliders,
  Cpu,
  Shield,
  Activity,
  ChevronRight,
  Minus,
  Square,
  X,
  Coffee,
  UserCheck,
  RotateCcw,
  Smartphone,
} from "lucide-react";
import { getSystemSettings, checkMobileConnection } from "../lib/tauriApi";
import MobilePairingModal from "../components/MobilePairingModal";

/* ─────────────────────────────────────────
   GLASS PANEL
   ───────────────────────────────────────── */
function Glass({ children, className = "", style = {} }: { children: React.ReactNode; className?: string; style?: React.CSSProperties }) {
  return (
    <div
      className={`liquid-glass rounded-2xl border border-white/10 ${className}`}
      style={{
        background:
          "linear-gradient(135deg, rgba(255,255,255,0.075), rgba(8,15,35,0.6) 38%, rgba(6,182,212,0.04) 68%, rgba(168,85,247,0.06))",
        backdropFilter: "blur(30px) saturate(170%)",
        WebkitBackdropFilter: "blur(30px) saturate(170%)",
        boxShadow:
          "0 22px 70px rgba(0,0,0,0.5), 0 0 30px rgba(6,182,212,0.05), inset 0 1px 0 rgba(255,255,255,0.15), inset 0 -1px 0 rgba(255,255,255,0.055)",
        position: "relative",
        overflow: "hidden",
        ...style,
      }}
    >
      {children}
    </div>
  );
}

/* ─────────────────────────────────────────
   PULSING DOT
   ───────────────────────────────────────── */
function PulseDot({ color = "#22c55e" }: { color?: string }) {
  return (
    <span className="relative flex h-2 w-2">
      <span
        className="animate-ping absolute inline-flex h-full w-full rounded-full opacity-75"
        style={{ backgroundColor: color }}
      />
      <span
        className="relative inline-flex rounded-full h-2 w-2"
        style={{ backgroundColor: color, boxShadow: `0 0 8px ${color}` }}
      />
    </span>
  );
}

/* ─────────────────────────────────────────
   LIVE TIMER HOOK
   ───────────────────────────────────────── */
function useLiveTimer(init = 6141) {
  const [secs, setSecs] = useState(init);
  useEffect(() => {
    const id = setInterval(() => setSecs(s => Math.max(0, s - 1)), 1000);
    return () => clearInterval(id);
  }, []);
  const h = Math.floor(secs / 3600).toString().padStart(2, "0");
  const m = Math.floor((secs % 3600) / 60).toString().padStart(2, "0");
  const s = (secs % 60).toString().padStart(2, "0");
  return `${h}:${m}:${s}`;
}

interface MainLayoutProps {
  children: React.ReactNode;
  activeNav: string;
  onViewChange: (view: string) => void;
}

export default function MainLayout({ children, activeNav, onViewChange }: MainLayoutProps) {
  const sessionTime = useLiveTimer(6141);
  const breakTime = useLiveTimer(1059);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [timeStr, setTimeStr] = useState("08:00:00");
  const [dateStr, setDateStr] = useState("26 May 2026");
  const [username, setUsername] = useState("");
  const [mobileConnected, setMobileConnected] = useState(false);
  const [showPairingModal, setShowPairingModal] = useState(false);

  useEffect(() => {
    const loadUser = async () => {
      let un = "";
      if ((window as any).__TAURI_INTERNALS__) {
        try {
          const s = await getSystemSettings();
          un = s.profile_username || "";
        } catch {}
      } else {
        un = localStorage.getItem("profile_username") || "";
      }
      setUsername(un);
    };
    loadUser();
    window.addEventListener("profile_updated", loadUser);
    return () => window.removeEventListener("profile_updated", loadUser);
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      const d = new Date();
      setTimeStr(d.toTimeString().split(" ")[0]);
      
      const options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' };
      setDateStr(d.toLocaleDateString('en-GB', options));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // ── Poll mobile connection every 5 seconds ──────────────────────────────
  const pollMobile = useCallback(async () => {
    try {
      const connected = await checkMobileConnection();
      setMobileConnected(connected);
    } catch {
      setMobileConnected(false);
    }
  }, []);

  useEffect(() => {
    pollMobile();
    const id = setInterval(pollMobile, 5000);
    return () => clearInterval(id);
  }, [pollMobile]);

  const navItems = [
    { icon: LayoutDashboard, label: "Dashboard" },
    { icon: Calendar, label: "Schedule" },
    { icon: Clock, label: "Focus History" },
    { icon: Sliders, label: "Reports" },
    { icon: Cpu, label: "Applications" },
    { icon: Shield, label: "Enforcement" },
    { icon: Settings, label: "Settings" },
  ];

  return (
    <>
      {/* ── GOOGLE FONTS & GLOBAL LAYOUT CSS ── */}
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Orbitron:wght@400;600;700;900&family=Rajdhani:wght@400;500;600;700&family=Share+Tech+Mono&display=swap');

        @keyframes ping {
          75%, 100% { transform: scale(2); opacity: 0; }
        }
        @keyframes aurora-pulse {
          0%, 100% { opacity: 0.52; }
          50% { opacity: 0.75; }
        }
        @keyframes rotate-ring {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @keyframes glow-pulse {
          0%, 100% { box-shadow: 0 0 20px rgba(6, 182, 212, 0.3), 0 0 40px rgba(6, 182, 212, 0.1); }
          50% { box-shadow: 0 0 30px rgba(6, 182, 212, 0.6), 0 0 60px rgba(168, 85, 247, 0.3); }
        }
        @keyframes text-glow {
          0%, 100% { text-shadow: 0 0 10px #06b6d4, 0 0 20px rgba(6, 182, 212, 0.4); }
          50% { text-shadow: 0 0 20px #06b6d4, 0 0 40px rgba(168, 85, 247, 0.4); }
        }
        @keyframes scan-line {
          0% { transform: translateY(-100%); }
          100% { transform: translateY(100vh); }
        }
        @keyframes liquid-sheen {
          0%, 40% { transform: translateX(0) rotate(28deg); opacity: 0; }
          55% { opacity: 0.35; }
          100% { transform: translateX(340%) rotate(28deg); opacity: 0; }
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

        .scrollbar-thin::-webkit-scrollbar { width: 4px; height: 4px; }
        .scrollbar-thin::-webkit-scrollbar-track { background: transparent; }
        .scrollbar-thin::-webkit-scrollbar-thumb { background: rgba(6, 182, 212, 0.2); border-radius: 2px; }
        .scrollbar-thin::-webkit-scrollbar-thumb:hover { background: rgba(6, 182, 212, 0.4); }

        .nav-item:hover { background: rgba(6, 182, 212, 0.08); color: #06b6d4; }
        .nav-item.active { 
          background: rgba(6, 182, 212, 0.12); 
          border-left: 3px solid #06b6d4; 
          color: #06b6d4; 
          text-shadow: 0 0 8px rgba(6, 182, 212, 0.5); 
        }

        .glow-cyan { animation: glow-pulse 2.5s ease-in-out infinite; }
        .timer-glow { animation: text-glow 2s ease-in-out infinite; }

        .liquid-glass::before {
          content: "";
          position: absolute;
          inset: 0;
          border-radius: inherit;
          pointer-events: none;
          background:
            linear-gradient(135deg, rgba(255,255,255,0.18), transparent 28%, transparent 70%, rgba(255,255,255,0.05)),
            radial-gradient(circle at 18% 0%, rgba(255,255,255,0.12), transparent 32%),
            radial-gradient(circle at 100% 100%, rgba(6, 182, 212, 0.12), transparent 36%);
          opacity: 0.76;
          mix-blend-mode: screen;
        }

        .liquid-glass::after {
          content: "";
          position: absolute;
          top: -70%;
          left: -45%;
          width: 58%;
          height: 220%;
          pointer-events: none;
          transform: rotate(28deg);
          background: linear-gradient(90deg, transparent, rgba(255,255,255,0.1), transparent);
          opacity: 0.35;
          animation: liquid-sheen 6s ease-in-out infinite;
        }

        .liquid-glass > * {
          position: relative;
          z-index: 1;
        }

        .win-caption-button {
          width: 44px;
          height: 36px;
          display: grid;
          place-items: center;
          border: 0;
          color: #cbd5e1;
          background: transparent;
          cursor: pointer;
          transition: background 0.16s ease, color 0.16s ease;
        }

        .win-caption-button:hover {
          background: rgba(255,255,255,0.08);
          color: #fff;
        }

        .win-caption-close:hover {
          background: #e81123;
          color: #fff;
        }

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
        
        .enforce-row:hover { background: rgba(255,255,255,0.04); }
        .resource-card:hover { background: rgba(6,182,212,0.12); border-color: rgba(6,182,212,0.4); transform: translateY(-2px); }
        .resource-card { transition: all 0.2s ease; }
      `}</style>

      {/* ── ROOT CONTAINER ── */}
      <div
        className="w-screen h-screen overflow-hidden text-slate-100 select-none relative flex flex-col"
        style={{
          fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
          background: "#030712",
        }}
      >
        {/* Global Aurora Background */}
        <div
          className="absolute inset-0 z-0 pointer-events-none"
          style={{
            backgroundImage: "url('/background.png')",
            backgroundSize: "cover",
            backgroundPosition: "center top",
            opacity: 0.52,
            animation: "aurora-pulse 8s ease-in-out infinite",
          }}
        />

        {/* Global Overlays */}
        <div className="absolute inset-0 z-0 pointer-events-none bg-gradient-to-tr from-[#030712]/90 via-[#060b1e]/75 to-[#030712]/90" />

        {/* Scanlines */}
        <div className="absolute inset-0 z-0 pointer-events-none overflow-hidden">
          <div
            className="absolute w-full h-[1px] bg-gradient-to-r from-transparent via-cyan-500/10 to-transparent"
            style={{ animation: "scan-line 9s linear infinite" }}
          />
        </div>

        {/* ── TITLE BAR / SYSTEM HEADER ── */}
        <div className="relative z-10 flex items-center justify-between px-4 h-[44px] bg-gradient-to-b from-[#080f23]/80 to-[#030712]/60 border-b border-white/10 backdrop-blur-md shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-[20px] h-[20px] rounded-md bg-gradient-to-br from-cyan-500/30 to-purple-500/20 border border-cyan-500/50 flex items-center justify-center shadow-[0_0_10px_rgba(6,182,212,0.3)]">
              <Shield size={11} className="text-cyan-400" />
            </div>
            <div>
              <span className="text-[11px] font-extrabold tracking-widest font-mono text-slate-300">
                SDOES V3
              </span>
              <span className="text-[9px] font-semibold text-slate-500 tracking-wider ml-1.5 hidden sm:inline">
                FOCUS WINDOW SHELL
              </span>
            </div>
          </div>

          {/* Central Active State Header Stats */}
          <div className="flex items-center gap-4 text-xs font-semibold">
            {/* Active Mode */}
            <div className="flex items-center gap-2 bg-cyan-950/30 px-3 py-1 rounded-full border border-cyan-500/20">
              <Activity size={12} className="text-cyan-400 animate-pulse" />
              <span className="text-slate-400 text-[10px] tracking-wider hidden md:inline">ACTIVE MODE:</span>
              <span className="text-cyan-400 font-mono text-[10px] font-bold uppercase tracking-widest shadow-[0_0_8px_rgba(6,182,212,0.4)]">
                DEEP FOCUS
              </span>
            </div>
            {/* Session Time */}
            <div className="hidden md:flex items-center gap-2 bg-[#0f172a]/30 px-3 py-1 rounded-full border border-white/5">
              <Clock size={12} className="text-purple-400" />
              <span className="text-slate-400 text-[10px] tracking-wider">SESSION</span>
              <span className="text-white font-mono text-[10px] font-bold">{sessionTime}</span>
            </div>
            {/* Break In */}
            <div className="hidden lg:flex items-center gap-2 bg-[#0f172a]/30 px-3 py-1 rounded-full border border-white/5">
              <Coffee size={12} className="text-amber-400" />
              <span className="text-slate-400 text-[10px] tracking-wider">BREAK IN</span>
              <span className="text-amber-400 font-mono text-[10px] font-bold">{breakTime}</span>
            </div>
            {/* Time Clock */}
            <div className="flex items-center gap-2 bg-[#0f172a]/40 px-3 py-1 rounded-full border border-white/5">
              <Clock size={12} className="text-cyan-400" />
              <span className="text-slate-300 font-mono text-[10px] font-bold">{timeStr}</span>
            </div>
          </div>

          {/* Window control buttons + Profile welcome */}
          <div className="flex items-center gap-3">
            {/* Profile Dropdown */}
            <div className="relative">
              <button
                onClick={() => setUserDropdownOpen(!userDropdownOpen)}
                className="flex items-center gap-2 px-3 py-1 bg-[#0f172a]/40 border border-white/10 hover:border-white/20 rounded-xl transition-all h-[32px]"
              >
                <div className="w-5 h-5 rounded-full bg-gradient-to-tr from-cyan-400 to-purple-500 flex items-center justify-center font-mono text-[9px] font-bold text-slate-900 border border-cyan-400 shadow-[0_0_10px_rgba(6,182,212,0.3)]">
                  {username ? username.substring(0, 2).toUpperCase() : "?"}
                </div>
                <div className="text-left hidden sm:block">
                  <span className="text-[10px] font-black tracking-widest font-mono text-white leading-none">
                    {username ? username.toUpperCase() : "NO NAME"}
                  </span>
                </div>
                <ChevronDown
                  size={12}
                  className={`text-slate-500 transition-transform duration-300 ${
                    userDropdownOpen ? "rotate-180 text-white" : ""
                  }`}
                />
              </button>

              {userDropdownOpen && (
                <div className="absolute right-0 mt-2 w-48 rounded-xl border border-white/10 bg-[#0a0f21] backdrop-blur-xl shadow-2xl p-1.5 z-50 animate-in fade-in slide-in-from-top-2 duration-200">
                  <div className="px-3 py-2 border-b border-white/5">
                    <span className="block text-[9px] text-slate-500 tracking-wider font-semibold">
                      AUTHENTICATED
                    </span>
                    <span className="text-xs font-bold text-cyan-400 font-mono tracking-wide">
                      LEVEL-4 ACCESS
                    </span>
                  </div>
                  <div className="p-1">
                    <button
                      onClick={() => setUserDropdownOpen(false)}
                      className="w-full text-left px-3 py-2 rounded-lg text-xs font-semibold text-slate-400 hover:bg-white/5 hover:text-white transition-all flex items-center gap-2"
                    >
                      <UserCheck size={12} className="text-cyan-400" />
                      <span>Profile Metrics</span>
                    </button>
                    <button
                      onClick={() => {
                        setUserDropdownOpen(false);
                        window.location.reload();
                      }}
                      className="w-full text-left px-3 py-2 rounded-lg text-xs font-semibold text-slate-400 hover:bg-white/5 hover:text-white transition-all flex items-center gap-2"
                    >
                      <RotateCcw size={12} className="text-purple-400" />
                      <span>Reset Viewport</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Window control caption buttons */}
            <div className="flex items-center border-l border-white/10 pl-2">
              <button className="win-caption-button hover:bg-slate-800/40">
                <Minus size={14} />
              </button>
              <button className="win-caption-button hover:bg-slate-800/40">
                <Square size={11} />
              </button>
              <button className="win-caption-button win-caption-close">
                <X size={15} />
              </button>
            </div>
          </div>
        </div>

        {/* ── BODY LAYOUT (SIDEBAR + MAIN PAGE SCREEN CONTENT) ── */}
        <div className="flex flex-1 overflow-hidden relative z-10">
          
          {/* LEFT RIGID SIDEBAR (188px exactly aligned to Dashboard and Planner) */}
          <div className="w-[188px] shrink-0 bg-gradient-to-b from-[#080f23]/70 to-[#030712]/60 border-r border-white/10 flex flex-col justify-between py-4 backdrop-blur-lg shadow-[inset_-1px_0_0_rgba(255,255,255,0.05),18px_0_60px_rgba(0,0,0,0.24)]">
            <div className="flex flex-col gap-1 px-2">
              <div className="px-3 pb-3 border-b border-white/5 mb-3 flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-cyan-500/25 to-purple-500/25 border border-cyan-500/45 flex items-center justify-center shadow-[0_0_12px_rgba(6,182,212,0.25)]">
                  <Shield size={16} className="text-cyan-400" />
                </div>
                <div>
                  <h3 className="text-xs font-bold text-white font-mono uppercase tracking-wider leading-none">
                    SDOES V3
                  </h3>
                  <span className="text-[9px] text-cyan-400/80 tracking-widest font-semibold uppercase leading-none font-sans">
                    FOCUS SHELL
                  </span>
                </div>
              </div>

              {navItems.map((item) => {
                const IconComp = item.icon;
                const isActive = activeNav === item.label;
                return (
                  <button
                    key={item.label}
                    onClick={() => onViewChange(item.label)}
                    className={`nav-item flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-slate-400 font-semibold text-xs tracking-wider transition-all duration-200 uppercase ${
                      isActive ? "active" : ""
                    }`}
                    style={{
                      fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                    }}
                  >
                    <IconComp size={14} className={isActive ? "text-cyan-400" : "text-slate-500"} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Bottom Guardian widget */}
            <div className="px-2 mt-4 pt-3 border-t border-white/5">
              <div className="p-3 bg-cyan-950/10 hover:border-cyan-500/20 transition-all duration-300 rounded-lg border border-white/5">
                <div className="flex items-center gap-2">
                  <Shield size={14} className="text-cyan-400" />
                  <div>
                    <h4 className="text-[10px] font-bold text-white tracking-widest font-mono">
                      GUARDIAN SHELL
                    </h4>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      <span className="text-[9px] text-emerald-400 font-bold tracking-wider font-mono">
                        ACTIVE & SHIELDED
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Mobile Companion Status */}
              <button
                onClick={() => setShowPairingModal(true)}
                title={mobileConnected ? "Mobile app connected — click to view QR" : "Mobile app disconnected — click to pair"}
                className="w-full mt-2 transition-all duration-300"
                style={{
                  padding: "8px 10px", borderRadius: 10,
                  background: mobileConnected
                    ? "rgba(34,197,94,0.06)"
                    : "rgba(239,68,68,0.06)",
                  border: `1px solid ${mobileConnected ? "rgba(34,197,94,0.3)" : "rgba(239,68,68,0.3)"}`,
                  display: "flex", alignItems: "center", gap: 8,
                  cursor: "pointer",
                }}
                onMouseEnter={e => {
                  e.currentTarget.style.boxShadow = mobileConnected
                    ? "0 0 16px rgba(34,197,94,0.15)"
                    : "0 0 16px rgba(239,68,68,0.15)";
                }}
                onMouseLeave={e => { e.currentTarget.style.boxShadow = "none"; }}
              >
                <Smartphone
                  size={13}
                  color={mobileConnected ? "#22c55e" : "#ef4444"}
                />
                <div style={{ flex: 1, textAlign: "left" }}>
                  <div style={{
                    fontSize: 9, fontWeight: 800, letterSpacing: "0.1em",
                    color: mobileConnected ? "#22c55e" : "#ef4444",
                    fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                  }}>
                    MOBILE LINK
                  </div>
                  <div style={{ fontSize: 8, color: mobileConnected ? "#86efac" : "#fca5a5", marginTop: 1 }}>
                    {mobileConnected ? "Connected — Protected" : "Tap to Pair"}
                  </div>
                </div>
                {/* Live status dot */}
                <span style={{ position: "relative", display: "inline-flex", width: 8, height: 8 }}>
                  {mobileConnected && (
                    <span style={{
                      position: "absolute", inset: 0, borderRadius: "50%",
                      background: "#22c55e", opacity: 0.5,
                      animation: "ping 1.4s cubic-bezier(0,0,0.2,1) infinite",
                    }} />
                  )}
                  <span style={{
                    display: "inline-flex", width: 8, height: 8, borderRadius: "50%",
                    background: mobileConnected ? "#22c55e" : "#ef4444",
                    boxShadow: `0 0 6px ${mobileConnected ? "#22c55e" : "#ef4444"}`,
                  }} />
                </span>
              </button>

              <button
                onClick={() => {
                  alert("SDOES System diagnostic analysis triggered: Secure channels optimized, threat matrices nominal.");
                }}
                className="w-full mt-2.5 py-2 px-3 rounded-lg bg-gradient-to-r from-cyan-500/10 to-purple-500/10 border border-cyan-500/20 hover:border-cyan-500/40 text-cyan-400 hover:text-white font-bold text-[10px] tracking-widest uppercase transition-all duration-300 flex items-center justify-between group"
              >
                <span>CALIBRATE SYSTEM</span>
                <ChevronRight size={10} className="group-hover:translate-x-1 transition-transform" />
              </button>
            </div>
          </div>

          {/* MAIN PAGE CONTAINER (renders child content) */}
          <div className="flex-1 overflow-y-auto scrollbar-thin relative z-10">
            {children}
          </div>
        </div>

        {/* ── STATUS BAR ── */}
        <div className="relative z-10 flex items-center justify-between px-4 h-[28px] bg-[#030712]/90 border-t border-white/5 shrink-0 text-slate-500 text-[10px] tracking-wider font-semibold">
          <div className="flex items-center gap-2">
            <PulseDot color="#22c55e" />
            <span className="font-mono text-slate-400">STATUS: CORE SHIELD SECURE</span>
          </div>
          <div className="hidden sm:flex items-center gap-2">
            <Activity size={11} className="text-cyan-400" />
            <span className="font-sans uppercase text-[9px] text-slate-500 tracking-widest">Stay focused. Your future is being built.</span>
          </div>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-1.5">
              <Clock size={11} className="text-slate-600" />
              <span className="font-mono">{timeStr}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Calendar size={11} className="text-slate-600" />
              <span className="font-mono">{dateStr}</span>
            </div>
          </div>
        </div>

      </div>

      {/* Mobile Pairing Modal */}
      {showPairingModal && (
        <MobilePairingModal onClose={() => setShowPairingModal(false)} />
      )}
    </>
  );
}
