import { useState, useMemo, useEffect, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import { toast } from "sonner";
import {
  Play, Pause, Zap, Calendar, ArrowRight, AlertTriangle,
  XCircle, Ban, CheckCircle, Circle, Star, Code2, Chrome,
  FolderOpen, Activity, Youtube, FileText,
  Cpu, BookOpen, Globe, RefreshCw, Terminal,
} from "lucide-react";
import { Ring, HealthRing, MiniLineChart, PulseDot, useCountdownTimer, ArcGauge, ProductivityChart } from "../components/shared";
import { motion } from "framer-motion";
import { useTelemetry } from "../context/TelemetryContext";
import { useDemoMode, DEMO_SUMMARY, DEMO_HEALTH, DEMO_VIOLATIONS } from "../context/DemoModeContext";
import { useAnimations } from "../context/AnimationContext";
import {
  openWorkspaceResources, getLatestWorkspaceSnapshot, resumeWorkspace,
  resumePreviousTask, startFocusSession, stopFocusSession, completeScheduleBlock,
  launchResource, checkMobileConnection,
  type DashboardResourceItem,
} from "../lib/tauriApi";

const glassCard: React.CSSProperties = {
  background: "rgba(255,255,255,0.05)",
  backdropFilter: "blur(12px)",
  WebkitBackdropFilter: "blur(12px)",
  borderRadius: 14,
  border: "1px solid rgba(6,182,212,0.18)",
  boxShadow: "0 8px 32px rgba(0, 0, 0, 0.2), inset 0 1px 0 rgba(255,255,255,0.04)",
  padding: 20,
};

const containerVariants = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { staggerChildren: 0.1 } },
  static: { opacity: 1 },
} as const;

const leftItemVariants = {
  hidden: { x: -50, opacity: 0 },
  show: { x: 0, opacity: 1, transition: { type: "spring", stiffness: 100, damping: 15 } },
  static: { x: 0, opacity: 1 },
} as const;

const rightItemVariants = {
  hidden: { x: 50, opacity: 0 },
  show: { x: 0, opacity: 1, transition: { type: "spring", stiffness: 100, damping: 15 } },
  static: { x: 0, opacity: 1 },
} as const;

const bottomItemVariants = {
  hidden: { y: 50, opacity: 0 },
  show: { y: 0, opacity: 1, transition: { type: "spring", stiffness: 100, damping: 15 } },
  static: { y: 0, opacity: 1 },
} as const;

const centerTimerVariants = {
  hidden: { scale: 0.8, opacity: 0 },
  show: {
    scale: 1, opacity: 1,
    transition: { type: "spring", stiffness: 100, damping: 15, delay: 0.3 },
  },
  static: { scale: 1, opacity: 1 },
} as const;

const sectionHeader: React.CSSProperties = {
  color: "var(--text-secondary, #94a3b8)",
  fontSize: 11,
  fontWeight: 700,
  letterSpacing: "0.12em",
  fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
};

const resourceIcon = (type: string) => {
  const t = type.toLowerCase();
  if (t.includes("ide") || t.includes("code")) return { Icon: Code2, color: "#007acc" };
  if (t.includes("chrome") || t.includes("browser")) return { Icon: Chrome, color: "#4285f4" };
  if (t.includes("youtube") || t.includes("video")) return { Icon: Youtube, color: "#ff0000" };
  if (t.includes("folder") || t.includes("book")) return { Icon: FolderOpen, color: "#fbbf24" };
  if (t.includes("doc") || t.includes("pdf")) return { Icon: FileText, color: "#22c55e" };
  if (t.includes("website") || t.includes("url")) return { Icon: Globe, color: "#8b5cf6" };
  if (t.includes("learn") || t.includes("course")) return { Icon: BookOpen, color: "#06b6d4" };
  return { Icon: Activity, color: "#8b5cf6" };
};

interface DashboardViewProps {
  onNavigate?: (view: string) => void;
}

export default function DashboardView({ onNavigate }: DashboardViewProps) {
  const { isDemoMode } = useDemoMode();
  const { prefs } = useAnimations();
  const {
    loading, summary, violations, health, focusSessionActive,
    refreshingHealth, refresh, forceRefreshHealth, appIconMap,
  } = useTelemetry();

  const [isPlaying, setIsPlaying] = useState(focusSessionActive);
  useEffect(() => {
    setIsPlaying(focusSessionActive);
  }, [focusSessionActive]);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [resourceTab, setResourceTab] = useState<"apps" | "websites" | "videos">("apps");
  const [trendPeriod, setTrendPeriod] = useState("7 Days");

  const [showCongrats, setShowCongrats] = useState(false);
  const [congratsData, setCongratsData] = useState<{ completed: string, next: string, score: number } | null>(null);

  const s = useMemo(() => (isDemoMode ? DEMO_SUMMARY : summary), [isDemoMode, summary]);
  const h = useMemo(() => (isDemoMode ? DEMO_HEALTH : health), [isDemoMode, health]);
  const v = useMemo(() => (isDemoMode ? DEMO_VIOLATIONS : violations), [isDemoMode, violations]);

  const restartLimit = s?.healthRestartLimitHours || 4;
  const uptimeHours = (h?.uptimeSeconds || 0) / 3600;
  
  let uptimeColor = "#06b6d4";
  let needsRestart = false;
  if (uptimeHours >= restartLimit) {
    uptimeColor = "#ef4444";
    needsRestart = true;
  } else if (uptimeHours >= restartLimit * 0.75) {
    uptimeColor = "#eab308";
  }

  const hasPromptedRestart = useRef(false);
  const [showRestartPrompt, setShowRestartPrompt] = useState(false);
  useEffect(() => {
    if (needsRestart && !hasPromptedRestart.current) {
      setShowRestartPrompt(true);
      hasPromptedRestart.current = true;
    }
  }, [needsRestart]);

  const prevScheduleRef = useRef(s?.upcomingSchedule);
  useEffect(() => {
    if (isDemoMode) return;
    const currentSchedule = s?.upcomingSchedule;
    if (currentSchedule && prevScheduleRef.current) {
      for (const curr of currentSchedule) {
        if (curr.status === "completed") {
          const prev = prevScheduleRef.current.find(item => item.scheduleId === curr.scheduleId);
          if (prev && prev.status !== "completed") {
            const nextItem = currentSchedule.find(i => i.status === "next" || i.status === "upcoming");
            setCongratsData({
              completed: curr.task,
              next: nextItem ? nextItem.task : "No upcoming tasks",
              score: 5,
            });
            setShowCongrats(true);
            setTimeout(() => setShowCongrats(false), 6000);
            break;
          }
        }
      }
    }
    prevScheduleRef.current = currentSchedule;
  }, [s?.upcomingSchedule, isDemoMode]);

  const current = s?.currentTask;
  const { display: timerDisplay, seconds: currentSeconds } = useCountdownTimer(current?.remainingSeconds ?? 0, !isPlaying);
  
  useEffect(() => {
    if (isPlaying && currentSeconds === 0 && (current?.totalSeconds ?? 0) > 0) {
      completeScheduleBlock(Math.round((current?.totalSeconds || 0) / 60), current?.title || "").then(() => {
        stopFocusSession().then(() => {
          setIsPlaying(false);
          refresh();
        });
      }).catch(e => console.error("Failed to complete block:", e));
    }
  }, [isPlaying, currentSeconds, current?.totalSeconds, current?.title, refresh]);

  const timerPct = current?.totalSeconds
    ? ((current.totalSeconds - current.remainingSeconds) / current.totalSeconds) * 100
    : 0;

  const flash = (msg: string) => {
    if (msg.includes("⚠️") || msg.toLowerCase().includes("error") || msg.toLowerCase().includes("failed")) {
      toast.warning(msg, { duration: 5000 });
    } else {
      toast.success(msg, { duration: 5000 });
    }
    setActionMsg(msg);
    setTimeout(() => setActionMsg(null), 5000);
  };

  const handlePlayPause = async () => {
    try {
      if (isPlaying) {
        await stopFocusSession();
        flash("Focus session paused");
      } else {
        // ── Strict Mobile Gate ─────────────────────────────────────────
        const mobileOk = await checkMobileConnection();
        if (!mobileOk) {
          flash("⚠️ Mobile app not connected — open the SDES app on your phone and pair it first.");
          return;
        }
        await startFocusSession(current?.scheduleId ?? undefined);
        flash("Focus session started — enforcement active");
      }
      setIsPlaying(!isPlaying);
      await refresh();
    } catch (e) {
      const msg = String(e);
      if (msg.includes("STRICT_MOBILE_REQUIRED")) {
        flash("⚠️ Mobile app not connected — open the SDES app on your phone and pair it first.");
      } else {
        flash(`Error: ${e}`);
      }
    }
  };

  const handleResume = async () => {
    try {
      const result = await resumePreviousTask();
      if (result.restored) {
        flash(result.message || "Previous task restored!");
      } else if (result.snapshotAvailable) {
        const snap = await getLatestWorkspaceSnapshot();
        if (snap) {
          await resumeWorkspace(snap.id);
          flash("Workspace snapshot restored!");
        } else {
          flash("No previous session data available");
        }
      } else if (s?.sessionItems?.length) {
        await openWorkspaceResources(s.sessionItems);
        flash("Resources opened!");
      } else {
        flash("No previous task to resume");
      }
    } catch (e) {
      flash(`Resume failed: ${e}`);
    }
  };

  const handleOptimizeMemory = async () => {
    try {
      await forceRefreshHealth();
      flash("System cache cleared & health refreshed");
    } catch {
      flash("System refresh completed");
    }
  };

  const trendScores = isDemoMode 
    ? [50, 65, 52, 90, 60, 75, 52, 86]
    : (s?.productivityStats?.trend?.scores?.length 
        ? s.productivityStats.trend.scores 
        : [0, 0, 0, 0, 0, 0, 0, 0]);

  const enforcementIcon = (type: string) => {
    if (type === "terminated") return { Icon: XCircle, color: "#ef4444" };
    if (type === "blocked") return { Icon: Ban, color: "#ef4444" };
    return { Icon: AlertTriangle, color: "#eab308" };
  };

  const titleLines = useMemo(() => {
    const t = current?.title ?? "No Active Session";
    const words = t.toUpperCase().split(" ");
    if (words.length <= 2) return [t.toUpperCase()];
    const mid = Math.ceil(words.length / 2);
    return [words.slice(0, mid).join(" "), words.slice(mid).join(" ")];
  }, [current?.title]);

  const filteredResources = useMemo(() => {
    if (!s?.recommendedResources) return [];
    return s.recommendedResources.filter(r => {
      const t = r.resourceType.toLowerCase();
      if (resourceTab === "apps") return t === "app" || t.includes("ide") || t.includes("code") || t.includes("toolchain") || t.includes("browser");
      if (resourceTab === "websites") return t === "website" || t === "url" || t.includes("website") || t.includes("url") || t.includes("doc") || t.includes("github") || t.includes("stackoverflow");
      if (resourceTab === "videos") return t === "youtube" || t.includes("video") || t.includes("learn") || t.includes("course");
      return true;
    });
  }, [s?.recommendedResources, resourceTab]);


  const zeroState = !isDemoMode && (!s || (s.focusScore === 0 && !s.sessionItems?.length && !s.upcomingSchedule?.length));
  const dAnim = prefs.globalMotion && prefs.dashboardMotion ? "show" : "static";

  if (loading && !s) {
    return (
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100%", color: "var(--text-muted, #64748b)" }}>
        Loading dashboard…
      </div>
    );
  }

  const hoverCard = (e: React.MouseEvent<HTMLDivElement>, enter: boolean) => {
    const el = e.currentTarget;
    if (enter) {
      el.style.borderColor = "rgba(6,182,212,0.32)";
      el.style.boxShadow = "0 10px 40px rgba(0,0,0,0.35), 0 0 16px rgba(6,182,212,0.08), inset 0 1px 0 rgba(255,255,255,0.08)";
      el.style.transform = "translateY(-1px)";
    } else {
      el.style.borderColor = "rgba(6,182,212,0.18)";
      el.style.boxShadow = "0 8px 32px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.06)";
      el.style.transform = "translateY(0)";
    }
  };

  return (
    <motion.div variants={containerVariants} initial={dAnim === "show" ? "hidden" : false} animate={dAnim} style={{ display: "flex", flexDirection: "column", gap: 16, height: "100%", overflow: "hidden", justifyContent: "space-between" }}>
      {actionMsg && (
        <div style={{
          position: "fixed", top: 48, right: 24, zIndex: 99999,
          padding: "12px 20px", borderRadius: 14,
          background: "rgba(8,13,28,0.95)",
          border: actionMsg.includes("⚠️") ? "1.5px solid rgba(234,179,8,0.6)" : "1.5px solid rgba(6,182,212,0.5)",
          boxShadow: actionMsg.includes("⚠️") ? "0 8px 32px rgba(0,0,0,0.6), 0 0 20px rgba(234,179,8,0.25)" : "0 8px 32px rgba(0,0,0,0.6), 0 0 20px rgba(6,182,212,0.3)",
          color: actionMsg.includes("⚠️") ? "#fde047" : "#06b6d4",
          fontSize: 13, fontWeight: 700,
          fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
          letterSpacing: "0.03em",
          backdropFilter: "blur(20px)",
          WebkitBackdropFilter: "blur(20px)",
          maxWidth: 440,
          display: "flex", alignItems: "center", gap: 10,
          animation: "sdes-slide-in-br 0.35s cubic-bezier(0.34,1.56,0.64,1) both",
        }}>
          {actionMsg}
        </div>
      )}

      {/* ═══ TOP: 12-COL GRID ═══ */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(12, 1fr)", gap: 16, minHeight: 0 }}>

        {/* ── LEFT COLUMN (col-span-3) ── */}
        <div style={{ gridColumn: "span 3", display: "flex", flexDirection: "column", gap: 16, minHeight: 0 }}>

          {/* CARD 1: FOCUS SCORE */}
            <motion.div variants={leftItemVariants} initial="hidden" animate="show" className="dashboard-card" style={glassCard} onMouseEnter={e => hoverCard(e, true)} onMouseLeave={e => hoverCard(e, false)}>
              <div style={{ padding: 20 }}>
                <div style={sectionHeader}>FOCUS SCORE</div>
                <div style={{ display: "flex", justifyContent: "center", position: "relative", marginTop: 20 }}>
                  <div style={{ position: "relative" }}>
                    <ArcGauge
                      pct={zeroState ? 0 : (s?.focusScore ?? 0)}
                      size={180} stroke={14}
                    >
                      <div style={{ textAlign: "center", transform: "translateY(10px)" }}>
                        <div style={{
                          color: "var(--text-white, #fff)", fontSize: 36, fontWeight: 900,
                          fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", textShadow: "0 0 20px #06b6d4",
                          lineHeight: 1
                        }}>
                          {zeroState ? 0 : (s?.focusScore ?? 0)}
                        </div>
                        <div style={{ color: "#06b6d4", fontSize: 13, letterSpacing: "0.05em", fontWeight: 700, marginTop: 4 }}>
                          {zeroState ? "No Data" : (s?.focusLabel ?? "Optimal Focus")}
                        </div>
                      </div>
                    </ArcGauge>
                  </div>
                </div>
                <div style={{ marginTop: 24, padding: "0 10px" }}>
                  <svg width="100%" height="24" viewBox="0 0 200 24" preserveAspectRatio="none">
                    <defs>
                      <linearGradient id="waveGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                        <stop offset="0%" stopColor="#22c55e" />
                        <stop offset="100%" stopColor="#8b5cf6" />
                      </linearGradient>
                    </defs>
                    <path d="M0 12 Q 25 0, 50 12 T 100 12 T 150 12 T 200 12" fill="none" stroke="url(#waveGrad)" strokeWidth="2" strokeLinecap="round" />
                  </svg>
                </div>
                <p style={{
                  color: "var(--text-muted, #94a3b8)", fontSize: 12, textAlign: "center", marginTop: 12, letterSpacing: "0.02em",
                }}>
                  {zeroState ? "No sessions recorded yet" : (s?.focusMessage ?? "Keep going! You are doing awesome.")}
                </p>
              </div>
            </motion.div>

          {/* CARD 2: RESUME PREVIOUS SESSION */}
            <motion.div variants={leftItemVariants} initial="hidden" animate="show" className="dashboard-card" style={glassCard} onMouseEnter={e => hoverCard(e, true)} onMouseLeave={e => hoverCard(e, false)}>
              <div style={{ padding: 20 }}>
                <div style={sectionHeader}>RESUME PREVIOUS SESSION</div>
                <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap", paddingBottom: 6 }}>
                  {(zeroState ? [] : (s?.sessionItems ?? s?.recommendedResources ?? [])).slice(0, 8).map((item: DashboardResourceItem, i: number) => {
                    const { Icon, color } = resourceIcon(item.resourceType);
                    const isApp = item.resourceType.toLowerCase().includes("app") || item.resourceType.toLowerCase().includes("software");
                    const exeKey = item.resourceValue ? item.resourceValue.split(/[\\/]/).pop()?.toLowerCase() || "" : "";
                    const appIcon = isApp && exeKey ? appIconMap[exeKey] : null;
                    return (
                      <div key={i} title={item.label} className="resource-card" onClick={handleResume} style={{
                        width: 38, height: 38, borderRadius: 10, background: `${color}15`,
                        border: `1px solid ${color}30`, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer",
                        transition: "all 0.2s ease"
                      }}>
                        {appIcon ? (
                          <img src={`data:image/png;base64,${appIcon}`} alt={item.label} style={{ width: 22, height: 22, objectFit: "contain" }} />
                        ) : (
                          <Icon size={20} color={color} />
                        )}
                      </div>
                    );
                  })}
                  {zeroState && (
                    <div style={{ color: "var(--text-muted, #475569)", fontSize: 12, width: "100%", textAlign: "center", padding: "12px 0" }}>
                      No previous sessions
                    </div>
                  )}
                </div>
                <button
                  onClick={() => void handleResume()}
                  className="glow-cyan"
                  style={{
                    width: "100%", marginTop: 10, padding: "9px 0",
                    background: "linear-gradient(135deg, rgba(6,182,212,0.25), rgba(139,92,246,0.15))",
                    border: "1px solid rgba(6,182,212,0.4)", borderRadius: 10,
                    color: "#06b6d4", fontSize: 13, fontWeight: 700, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                    letterSpacing: "0.08em", cursor: "pointer",
                    display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
                  }}
                >
                  <Play size={13} fill="#06b6d4" /> Resume Workspace
                </button>
              </div>
            </motion.div>
        </div>

        {/* ── CENTER COLUMN (col-span-5) ── */}
        <div style={{ gridColumn: "span 5", display: "flex", justifyContent: "center", alignItems: "center", minHeight: 0 }}>
          <motion.div
            variants={centerTimerVariants}
            style={{
              width: "100%",
              minHeight: 0,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              background: "transparent",
              border: "none",
              boxShadow: "none",
              padding: 0,
            }}
            className="timer-ring-active"
          >
            <div className="timer-orbit-wrap">
              <div className="timer-orbit-outer" />
              <div className="timer-orbit">
                <span className="timer-orbit-dot" />
              </div>
              <div className="timer-orbit-inner">
                <div className="timer-label">CURRENT TASK</div>
                <div className="timer-title">
                  {zeroState ? (
                    <><span>NO ACTIVE</span><br /><span>SESSION</span></>
                  ) : (
                    titleLines.map((line, i) => (
                      <span key={i}>{line}<br /></span>
                    ))
                  )}
                </div>
                <div className="timer-mode" style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <Zap size={12} fill={!zeroState && current?.isActive ? "#22d3ee" : "#94a3b8"} />
                  {zeroState ? "STANDBY" : (current?.modeLabel ?? "DEEP WORK MODE")}
                </div>
                <div className="timer-value">
                  {zeroState ? "00:00:00" : timerDisplay}
                </div>
                <button
                  className="timer-play"
                  onClick={() => void handlePlayPause()}
                >
                  {isPlaying ? <Pause size={20} color="#fff" fill="#fff" /> : <Play size={20} color="#fff" fill="#fff" />}
                </button>
              </div>
            </div>
          </motion.div>
        </div>

        {/* ── RIGHT COLUMN (col-span-4) ── */}
        <div style={{ gridColumn: "span 4", display: "flex", flexDirection: "column", gap: 16, minHeight: 0 }}>

          {/* CARD 4: UPCOMING SCHEDULE */}
          <motion.div variants={rightItemVariants} initial="hidden" animate="show" className="dashboard-card" style={glassCard} onMouseEnter={e => hoverCard(e, true)} onMouseLeave={e => hoverCard(e, false)}>
              <div style={{ padding: 20 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div style={sectionHeader}>UPCOMING SCHEDULE</div>
                  <Calendar size={14} color="#06b6d4" />
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 2, marginTop: 10 }}>
                  {(zeroState ? [] : s?.upcomingSchedule ?? [])
                    .filter(item => item.status !== "completed")
                    .slice(0, 2)
                    .map((item, i) => {
                    const isCurrent = item.status === "current" || item.status === "in_progress";
                    const isNext = item.status === "next";
                    return (
                      <div key={i} style={{
                        padding: "10px 10px", borderRadius: 8, marginBottom: 4,
                        background: isCurrent ? "rgba(6,182,212,0.08)" : isNext ? "rgba(139,92,246,0.06)" : "transparent",
                        borderLeft: `2px solid ${isCurrent ? "#06b6d4" : isNext ? "#8b5cf6" : "transparent"}`,
                      }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                          <div>
                            {isCurrent && (
                              <div style={{ display: "flex", alignItems: "center", gap: 5, marginBottom: 3 }}>
                                <PulseDot color="#22c55e" />
                                <span style={{ color: "#22c55e", fontSize: 10, letterSpacing: "0.1em", fontWeight: 700 }}>Current</span>
                              </div>
                            )}
                            {isNext && <div style={{ color: "#8b5cf6", fontSize: 10, letterSpacing: "0.1em", fontWeight: 700, marginBottom: 3 }}>Next</div>}
                            <div style={{ color: isCurrent ? "#fff" : "#cbd5e1", fontSize: 13, fontWeight: 700 }}>{item.task}</div>
                            <div style={{ color: "var(--text-muted, #475569)", fontSize: 10, marginTop: 2 }}>{item.time}</div>
                          </div>
                          {item.remaining && (
                            <div style={{ textAlign: "right" }}>
                              <div style={{ color: "#06b6d4", fontSize: 12, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", fontWeight: 700 }}>{item.remaining}</div>
                              <div style={{ color: "var(--text-muted, #475569)", fontSize: 9, letterSpacing: "0.08em" }}>remaining</div>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                  {zeroState && (
                    <div style={{ color: "var(--text-muted, #475569)", fontSize: 12, textAlign: "center", padding: 16 }}>
                      No schedule yet — generate one in Schedule view
                    </div>
                  )}
                </div>
                <button
                  className="sdes-btn-ghost"
                  style={{ width: "100%", marginTop: 8 }}
                  onClick={() => onNavigate?.("Schedule")}
                >
                  View Full Schedule <ArrowRight size={12} />
                </button>
              </div>
            </motion.div>

          {/* CARD 5: PC HEALTH */}
          <motion.div variants={rightItemVariants} initial="hidden" animate="show" className="dashboard-card" style={{ ...glassCard, cursor: "pointer" }} onClick={() => void handleOptimizeMemory()} onMouseEnter={e => hoverCard(e, true)} onMouseLeave={e => hoverCard(e, false)}>
              <div style={{ padding: 20 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                    <Cpu size={13} color="#06b6d4" />
                    <span style={sectionHeader}>PC HEALTH</span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <span style={{
                      color: refreshingHealth ? "#06b6d4" : "#475569", fontSize: 10, fontWeight: 700,
                      animation: refreshingHealth ? "spin 1s linear infinite" : "none",
                      display: "inline-block",
                    }}>
                      <RefreshCw size={12} />
                    </span>
                    <span style={{ color: "var(--text-muted, #475569)", fontSize: 10 }}>
                      {refreshingHealth ? "Refreshing..." : (h?.lastCheckedAt ? new Date(h.lastCheckedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—")}
                    </span>
                  </div>
                </div>
                <div style={{ display: "flex", justifyContent: "space-around", marginTop: 10, marginBottom: 10 }}>
                  <HealthRing pct={h ? Math.round(h.cpuUsagePercent) : 0} label="CPU" color="#06b6d4" />
                  <HealthRing pct={h ? Math.round(h.memoryUsedPercent) : 0} label="RAM" color="#8b5cf6" />
                  <HealthRing pct={h ? Math.round(h.diskUsagePercent) : 0} label="DISK" color="#a855f7" />
                  <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 1 }}>
                    <Ring pct={100} size={72} stroke={6} color={uptimeColor} glow={uptimeColor} bg="#1e293b">
                      <span style={{ color: uptimeColor, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", fontSize: 10, fontWeight: 700 }}>{h?.uptimeLabel ?? "—"}</span>
                    </Ring>
                    <span style={{ color: "var(--text-secondary, #94a3b8)", fontSize: 11, letterSpacing: "0.08em" }}>UPTIME</span>
                  </div>
                </div>
                {(!h || h.memoryUsedPercent >= 75) && (
                  <div style={{
                    display: "flex", alignItems: "center", gap: 8, padding: "10px 12px", borderRadius: 8,
                    background: "rgba(234,179,8,0.08)", border: "1px solid rgba(234,179,8,0.2)",
                  }}>
                    <AlertTriangle size={14} color="#eab308" style={{ flexShrink: 0 }} />
                    <div style={{ flex: 1 }}>
                      <div style={{ color: "#fde047", fontSize: 11, fontWeight: 700 }}>
                        {!h ? "No health data available" : "High memory usage detected."}
                      </div>
                      <div style={{ color: "#a16207", fontSize: 10 }}>
                        {!h ? "System monitoring will appear here" : "Consider closing unnecessary apps."}
                      </div>
                    </div>
                    <button
                      onClick={() => void handleOptimizeMemory()}
                      style={{
                        padding: "6px 12px", borderRadius: 8,
                        background: "rgba(234,179,8,0.15)", border: "1px solid rgba(234,179,8,0.3)",
                        color: "#eab308", fontSize: 11, fontWeight: 700, cursor: "pointer",
                        fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.04em",
                        transition: "all 0.2s",
                      }}
                      onMouseEnter={e => { e.currentTarget.style.background = "rgba(234,179,8,0.25)"; }}
                      onMouseLeave={e => { e.currentTarget.style.background = "rgba(234,179,8,0.15)"; }}
                    >
                      Optimize Now
                    </button>
                  </div>
                )}
              </div>
            </motion.div>
        </div>
      </div>

      {/* ═══ BOTTOM: 5-COL GRID ═══ */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 16 }}>

        {/* CARD 6a: PRODUCTIVITY TREND */}
        <motion.div variants={bottomItemVariants} initial="hidden" animate="show" className="dashboard-card" style={{ ...glassCard, gridColumn: "span 2", display: "flex", flexDirection: "column" }} onMouseEnter={e => hoverCard(e, true)} onMouseLeave={e => hoverCard(e, false)}>
            <div style={{ padding: 14 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div style={sectionHeader}>PRODUCTIVITY TREND</div>
                <select
                  value={trendPeriod}
                  onChange={e => setTrendPeriod(e.target.value)}
                  style={{
                    background: "rgba(8,12,24,0.15)", border: "1px solid rgba(6,182,212,0.18)",
                    borderRadius: 6, padding: "3px 8px", color: "var(--text-secondary, #94a3b8)", fontSize: 10,
                    fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", fontWeight: 600, cursor: "pointer",
                    outline: "none",
                  }}
                >
                  <option>7 Days</option>
                  <option>30 Days</option>
                  <option>90 Days</option>
                </select>
              </div>
              <div style={{ marginTop: 16 }}>
                <ProductivityChart data={zeroState ? [0, 0, 0, 0, 0, 0, 0, 0] : trendScores} />
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 10, marginTop: 16 }}>
                {[
                  {
                    label: "Avg Focus Score",
                    value: zeroState ? 0 : (s?.productivityStats?.avgFocusScore ?? 82),
                  },
                  {
                    label: "Total Focus Time",
                    value: zeroState ? "0h 0m" : (s?.productivityStats?.totalFocusTime ?? "32h 45m"),
                  },
                  {
                    label: "Tasks Completed",
                    value: zeroState ? 0 : (s?.productivityStats?.tasksCompleted ?? 26),
                  },
                  {
                    label: "Violations",
                    value: zeroState ? 0 : (s?.productivityStats?.violationsToday ?? 3),
                  },
                ].map((stat, i) => (
                  <div key={i} style={{ display: "flex", flexDirection: "column" }}>
                    <div style={{ color: "var(--text-muted, #94a3b8)", fontSize: 10, letterSpacing: "0.02em", marginBottom: 6 }}>{stat.label}</div>
                    <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
                      <div style={{ color: "var(--text-white, #fff)", fontSize: 20, fontWeight: 700, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>{stat.value}</div>
                    </div>
                  </div>
                ))}
              </div>
              {/* Daily goal progress (live from Settings → Daily Focus Goal) */}
              {(() => {
                const doneMin = s?.todayMission?.completedFocusMinutes ?? 0;
                const goalMin = s?.dailyGoalMinutes ?? 480;
                const pct = Math.min(100, Math.round((doneMin / Math.max(goalMin, 1)) * 100));
                return (
                  <div style={{ marginTop: 14 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                      <span style={{ color: "var(--text-muted, #94a3b8)", fontSize: 10, letterSpacing: "0.04em", fontWeight: 700 }}>DAILY GOAL</span>
                      <span style={{ color: "#06b6d4", fontSize: 10, fontWeight: 800 }}>
                        {doneMin} / {goalMin} min · {pct}%
                      </span>
                    </div>
                    <div style={{ height: 6, borderRadius: 999, background: "rgba(255,255,255,0.06)", overflow: "hidden" }}>
                      <div style={{
                        height: "100%", borderRadius: 999,
                        width: `${pct}%`,
                        background: "linear-gradient(90deg,#06b6d4,#22c55e)",
                        transition: "width 0.6s ease",
                      }} />
                    </div>
                  </div>
                );
              })()}
            </div>
          </motion.div>

        {/* CARD 6b: ENFORCEMENT LOG */}
        <motion.div variants={bottomItemVariants} initial="hidden" animate="show" className="dashboard-card" style={{ ...glassCard, gridColumn: "span 1", aspectRatio: "1 / 1", overflow: "hidden", display: "flex", flexDirection: "column" }} onMouseEnter={e => hoverCard(e, true)} onMouseLeave={e => hoverCard(e, false)}>
            <div style={{ padding: 14 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div style={sectionHeader}>ENFORCEMENT LOG</div>
                <button
                  onClick={() => onNavigate?.("Enforcement")}
                  style={{
                    background: "none", border: "none", color: "#06b6d4", fontSize: 10,
                    fontWeight: 700, cursor: "pointer", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                    letterSpacing: "0.06em",
                  }}
                >
                  View All
                </button>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 2, marginTop: 8 }}>
                {v.length === 0 ? (
                  <div style={{ color: "var(--text-muted, #475569)", fontSize: 12, textAlign: "center", padding: 20 }}>
                    {zeroState ? "No violations recorded" : "All clear — no violations"}
                  </div>
                ) : v.slice(0, 4).map((item, i) => {
                  const { Icon, color } = enforcementIcon(item.type);
                  return (
                    <div key={i} className="enforce-row" style={{
                      display: "flex", alignItems: "center", gap: 16, padding: "6px 4px"
                    }}>
                      <div style={{
                        width: 32, height: 32, borderRadius: 8, background: `${color}15`,
                        display: "flex", alignItems: "center", justifyContent: "center"
                      }}>
                        <Icon size={16} color={color} />
                      </div>
                      <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 2 }}>
                        <div style={{ color: "var(--text-primary, #e2e8f0)", fontSize: 12, fontWeight: 700 }}>
                          {item.type.charAt(0).toUpperCase() + item.type.slice(1)}
                        </div>
                        <div style={{ color: "var(--text-muted, #94a3b8)", fontSize: 10, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {item.site || item.label}
                        </div>
                      </div>
                      <span style={{ color: "var(--text-muted, #94a3b8)", fontSize: 10 }}>{item.time}</span>
                    </div>
                  );
                })}
              </div>
            </div>
        </motion.div>

        {/* CARD 6c: TOP DISTRACTIONS */}
        <motion.div variants={bottomItemVariants} initial="hidden" animate="show" className="dashboard-card" style={{ ...glassCard, gridColumn: "span 1", aspectRatio: "1 / 1", overflow: "hidden", display: "flex", flexDirection: "column" }} onMouseEnter={e => hoverCard(e, true)} onMouseLeave={e => hoverCard(e, false)}>
            <div style={{ padding: 14 }}>
              <div style={sectionHeader}>RECOMMENDED RESOURCES</div>
              <div style={{ display: "flex", gap: 4, marginTop: 8, marginBottom: 10 }}>
                {(["apps", "websites", "videos"] as const).map(tab => (
                  <button
                    key={tab}
                    className={`sdes-tab ${resourceTab === tab ? "active" : ""}`}
                    onClick={() => setResourceTab(tab)}
                    style={{ flex: 1, padding: "5px 0", fontSize: 10 }}
                  >
                    {tab.charAt(0).toUpperCase() + tab.slice(1)}
                  </button>
                ))}
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                {(isDemoMode && resourceTab === "apps" && filteredResources.length === 0 ? [
                  { label: "VS Code", Icon: Code2, color: "#3b82f6" },
                  { label: "Jupyter", Icon: Terminal, color: "#f97316" },
                  { label: "PyCharm", Icon: Code2, color: "#10b981" },
                  { label: "Anaconda", Icon: Activity, color: "#84cc16" },
                ] : []).map((res, i) => (
                  <div key={`demo-${i}`} className="resource-card" style={{
                    display: "flex", flexDirection: "column", alignItems: "center", gap: 6,
                    padding: "14px 8px", borderRadius: 10,
                    background: "transparent", cursor: "pointer",
                  }}>
                    <div style={{
                      width: 42, height: 42, borderRadius: 10, background: `${res.color}18`,
                      display: "flex", alignItems: "center", justifyContent: "center",
                    }}>
                      <res.Icon size={22} color={res.color} />
                    </div>
                    <span style={{ color: "var(--text-primary, #e2e8f0)", fontSize: 10, fontWeight: 600, textAlign: "center" }}>{res.label}</span>
                  </div>
                ))}

                {(!isDemoMode && !zeroState && filteredResources.length > 0) && filteredResources.slice(0, 4).map((res, i) => {
                  const { Icon, color } = resourceIcon(res.resourceType);
                  const isApp = res.resourceType.toLowerCase().includes("app") || res.resourceType.toLowerCase().includes("software");
                  const exeKey = res.resourceValue ? res.resourceValue.split(/[\\/]/).pop()?.toLowerCase() || "" : "";
                  const appIcon = isApp && exeKey ? appIconMap[exeKey] : null;
                  return (
                    <div key={i} className="resource-card" onClick={() => {
                      try { launchResource(res.resourceType, res.resourceValue); } catch {}
                    }} style={{
                      display: "flex", flexDirection: "column", alignItems: "center", gap: 6,
                      padding: "14px 8px", borderRadius: 10,
                      background: "transparent", cursor: "pointer",
                    }}>
                      <div style={{
                        width: 42, height: 42, borderRadius: 10, background: `${color}18`,
                        display: "flex", alignItems: "center", justifyContent: "center",
                      }}>
                        {appIcon ? (
                          <img src={`data:image/png;base64,${appIcon}`} alt={res.label} style={{ width: 24, height: 24, objectFit: "contain" }} />
                        ) : (
                          <Icon size={22} color={color} />
                        )}
                      </div>
                      <span style={{ color: "var(--text-primary, #e2e8f0)", fontSize: 10, fontWeight: 600, textAlign: "center" }}>{res.label}</span>
                    </div>
                  );
                })}
                {((zeroState && !isDemoMode) || (!isDemoMode && filteredResources.length === 0)) && (
                  <div style={{ gridColumn: "1 / -1", color: "var(--text-muted, #475569)", fontSize: 12, textAlign: "center", padding: 20 }}>
                    {zeroState ? "No resources available" : `No ${resourceTab} found`}
                  </div>
                )}
              </div>
              <button className="sdes-btn-ghost" style={{ width: "100%", marginTop: 8 }}
                onClick={() => onNavigate?.("AI Assignment")}
              >
                Explore All Resources <ArrowRight size={12} />
              </button>
            </div>
          </motion.div>

        {/* CARD 6d: TODAY'S MISSION */}
        <motion.div variants={bottomItemVariants} initial="hidden" animate="show" className="dashboard-card" style={{ ...glassCard, gridColumn: "span 1", aspectRatio: "1 / 1", overflow: "hidden", display: "flex", flexDirection: "column" }} onMouseEnter={e => hoverCard(e, true)} onMouseLeave={e => hoverCard(e, false)}>
            <div style={{ padding: 14 }}>
              <div style={sectionHeader}>TODAY'S MISSION</div>
              <div style={{ display: "flex", justifyContent: "center", marginTop: 8, marginBottom: 10 }}>
                <Ring
                  pct={zeroState ? 0 : (s?.todayMission?.percentComplete ?? 0)}
                  size={100} stroke={8} color="#06b6d4" glow="#06b6d4" bg="rgba(6,182,212,0.08)"
                >
                  <div style={{ textAlign: "center" }}>
                    <div style={{ color: "var(--text-white, #fff)", fontSize: 22, fontWeight: 900, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>
                      {zeroState ? 0 : (s?.todayMission?.percentComplete ?? 0)}%
                    </div>
                    <div style={{ color: "#06b6d4", fontSize: 8, letterSpacing: "0.1em", fontWeight: 700 }}>COMPLETE</div>
                  </div>
                </Ring>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {(isDemoMode && (!s?.todayMission?.missions || s.todayMission.missions.length === 0) ? [
                  { label: "Python Programming", done: true },
                  { label: "DSA - Arrays & Strings", done: true },
                  { label: "Machine Learning Basics", done: false },
                ] : (zeroState ? [] : s?.todayMission?.missions ?? [])).map((m, i) => (
                  <div key={i} style={{ display: "flex", alignItems: "center", gap: 8, padding: "4px 0" }}>
                    {m.done
                      ? <CheckCircle size={14} color="#22c55e" />
                      : <Circle size={14} color="#334155" />}
                    <span style={{
                      color: m.done ? "#94a3b8" : "#e2e8f0",
                      fontSize: 12, fontWeight: 600,
                    }}>
                      {m.label}
                    </span>
                  </div>
                ))}
                {zeroState && (
                  <div style={{ color: "var(--text-muted, #475569)", fontSize: 12, textAlign: "center", padding: 8 }}>
                    No missions for today
                  </div>
                )}
              </div>
              {!zeroState && s?.missionEncouragement && (
                <div style={{
                  marginTop: 12, padding: "8px 12px", borderRadius: 8,
                  background: "rgba(34,197,94,0.06)", border: "1px solid rgba(34,197,94,0.15)",
                }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <Star size={12} color="#22c55e" />
                    <span style={{ color: "#86efac", fontSize: 11, fontWeight: 600 }}>{s.missionEncouragement}</span>
                  </div>
                </div>
              )}
            </div>
          </motion.div>
      </div>

      {showRestartPrompt && (
        <div style={{ position: "fixed", inset: 0, zIndex: 9999, background: "rgba(0,0,0,0.8)", display: "flex", alignItems: "center", justifyContent: "center" }}>
          <div className="dashboard-card" style={{ ...glassCard, width: 400, padding: 24, textAlign: "center" }}>
            <AlertTriangle size={36} color="#ef4444" style={{ margin: "0 auto 16px auto" }} />
            <h2 style={{ color: "var(--text-white, #fff)", marginBottom: 8, fontSize: 18, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>System Restart Recommended</h2>
            <p style={{ color: "var(--text-secondary, #94a3b8)", fontSize: 13, marginBottom: 24 }}>
              Your laptop has been running for over {restartLimit} hours. Would you like to store your previous work and restart now?
            </p>
            <div style={{ display: "flex", gap: 16, justifyContent: "center" }}>
              <button 
                className="sdes-btn-ghost" 
                onClick={() => setShowRestartPrompt(false)}
                style={{ flex: 1, padding: "8px 16px", borderRadius: 8, fontSize: 12, fontWeight: 600 }}
              >
                Ignore
              </button>
              <button 
                onClick={async () => {
                   setShowRestartPrompt(false);
                   flash("Saving workspace and restarting...");
                   try {
                     await invoke("cmd_cache_and_restart", { cache: true });
                   } catch (e) {
                     flash("Error: " + e);
                   }
                }}
                style={{ flex: 1, padding: "8px 16px", borderRadius: 8, background: "#ef4444", color: "var(--text-white, #fff)", fontSize: 12, fontWeight: 700, border: "none", cursor: "pointer" }}
              >
                Store & Restart
              </button>
            </div>
          </div>
        </div>
      )}

      {showCongrats && congratsData && (
        <motion.div
          initial={{ opacity: 0, y: 50, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 50, scale: 0.95 }}
          style={{
            position: "fixed", bottom: 40, right: 40, zIndex: 9999,
            ...glassCard, padding: "20px 24px", width: 340,
            display: "flex", flexDirection: "column", gap: 16,
            border: "1px solid rgba(34,197,94,0.3)",
            boxShadow: "0 12px 40px rgba(0,0,0,0.4), inset 0 1px 0 rgba(255,255,255,0.1)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <div style={{
              width: 40, height: 40, borderRadius: "50%",
              background: "rgba(34,197,94,0.15)",
              display: "flex", alignItems: "center", justifyContent: "center",
              boxShadow: "0 0 15px rgba(34,197,94,0.3)"
            }}>
              <CheckCircle size={22} color="#4ade80" />
            </div>
            <div>
              <div style={{ color: "#4ade80", fontSize: 13, fontWeight: 800, letterSpacing: "0.05em", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>MISSION ACCOMPLISHED</div>
              <div style={{ color: "#f8fafc", fontSize: 16, fontWeight: 700 }}>{congratsData.completed}</div>
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", background: "rgba(255,255,255,0.03)", padding: "8px 12px", borderRadius: 8 }}>
            <span style={{ color: "var(--text-secondary, #94a3b8)", fontSize: 11, fontWeight: 600 }}>Focus Score Increased</span>
            <span style={{ color: "#22d3ee", fontSize: 14, fontWeight: 800 }}>+{congratsData.score}</span>
          </div>
          {congratsData.next !== "No upcoming tasks" && (
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 4 }}>
              <ArrowRight size={14} color="#8b5cf6" />
              <span style={{ color: "#cbd5e1", fontSize: 12 }}>Next up: <strong style={{ color: "var(--text-white, #fff)" }}>{congratsData.next}</strong></span>
            </div>
          )}
        </motion.div>
      )}
    </motion.div>
  );
}
