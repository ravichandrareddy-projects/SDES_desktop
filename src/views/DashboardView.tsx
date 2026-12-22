import { useState, useMemo, useEffect, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import { toast } from "sonner";
import {
  Play, Pause, Zap, Calendar, ArrowRight, AlertTriangle,
  XCircle, Ban, CheckCircle, Circle, Star, Code2, Chrome,
  FolderOpen, Activity, Youtube, FileText,
  Cpu, BookOpen, Globe, RefreshCw, Terminal, PlayCircle, Lock, ShieldCheck,
} from "lucide-react";
import { Ring, HealthRing, MiniLineChart, PulseDot, useCountdownTimer, ArcGauge, ProductivityChart } from "../components/shared";
import GlassSelect from "../components/shared/GlassSelect";
import { motion } from "framer-motion";
import { useTelemetry } from "../context/TelemetryContext";
import { useAnimations } from "../context/AnimationContext";
import {
  openWorkspaceResources, getLatestWorkspaceSnapshot, resumeWorkspace, captureWorkspace,
  resumePreviousTask, startFocusSession, stopFocusSession, completeScheduleBlock,
  launchResource, launchResourcesBatch, checkMobileConnection, errorCode, errorText, formatHealthTime, inTauriShell,
  getHostOsLabel, toAppIconSrc,
  type DashboardResourceItem,
} from "../lib/tauriApi";

const glassCard: React.CSSProperties = {
  background: "rgba(var(--glass-tint-rgb, 13, 22, 38), var(--glass-opacity, 0.42))",
  backdropFilter: "blur(var(--glass-blur, 16px))",
  WebkitBackdropFilter: "blur(var(--glass-blur, 16px))",
  borderRadius: "var(--card-radius, 14px)",
  border: "1px solid rgba(6,182,212,0.18)",
  boxShadow: "0 8px 32px rgba(0, 0, 0, 0.2), inset 0 1px 0 rgba(255,255,255,0.04)",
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
  color: "var(--custom-text-muted, var(--text-muted, #cbd5e1))",
  fontSize: 10.5,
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

function resolveNativeAppIcon(
  item: DashboardResourceItem,
  appIconMap: Record<string, string>,
): string | null {
  const t = (item.resourceType || "").toLowerCase();
  if (
    t.includes("website") ||
    t.includes("url") ||
    t.includes("youtube") ||
    t.includes("video") ||
    t.includes("doc") ||
    t.includes("folder") ||
    t.includes("book") ||
    t.includes("learning")
  ) {
    return null;
  }
  const tail = (item.resourceValue || "").split(/[\\/]/).pop()?.trim().toLowerCase() || "";
  const stem = tail.replace(/\.exe$/, "");
  const label = (item.label || "").trim().toLowerCase();
  return appIconMap[tail] || appIconMap[stem] || appIconMap[label] || null;
}

interface DashboardViewProps {
  onNavigate?: (view: string) => void;
}

export default function DashboardView({ onNavigate }: DashboardViewProps) {
  const { prefs } = useAnimations();
  const {
    loading, summary, violations, health, focusSessionActive,
    refreshingHealth, refresh, refreshHealth, forceRefreshHealth, appIconMap,
  } = useTelemetry();

  const [isPlaying, setIsPlaying] = useState(focusSessionActive);
  const [pausePrompt, setPausePrompt] = useState<{ error: string; noPassword?: boolean } | null>(null);
  const [pauseInput, setPauseInput] = useState("");
  useEffect(() => {
    setIsPlaying(focusSessionActive);
  }, [focusSessionActive]);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [resourceTab, setResourceTab] = useState<"apps" | "websites" | "videos">("apps");
  const [trendPeriod, setTrendPeriod] = useState("7 Days");

  const [showCongrats, setShowCongrats] = useState(false);
  const [congratsData, setCongratsData] = useState<{ completed: string, next: string, score: number } | null>(null);

  const s = summary;
  const h = health;
  const v = violations;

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
  }, [s?.upcomingSchedule]);

  const current = s?.currentTask;
  const { display: timerDisplay, seconds: currentSeconds } = useCountdownTimer(current?.remainingSeconds ?? 0, !isPlaying);
  
  useEffect(() => {
    if (isPlaying && currentSeconds === 0 && (current?.totalSeconds ?? 0) > 0) {
      completeScheduleBlock(Math.round((current?.totalSeconds || 0) / 60), current?.title || "").then(() => {
        stopFocusSession().catch(() => undefined).then(() => {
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

  const handlePlayPause = async (password?: string) => {
    try {
      if (isPlaying) {
        await stopFocusSession(password);
        setPausePrompt(null);
        flash("Focus session paused");
      } else {
        const hasSchedule =
          Boolean(current?.scheduleId) ||
          Boolean(s?.upcomingSchedule?.some((u) => u.status !== "completed"));
        if (!hasSchedule) {
          flash("⚠️ No schedule yet — create a schedule first!");
          onNavigate?.("Schedule");
          return;
        }
        // Phone gate is enforced by the backend only when the user turned on
        // Settings → Integrations → "Require phone to start".
        await startFocusSession(current?.scheduleId ?? undefined);
        flash("Focus session started — enforcement active");
      }
      setIsPlaying(!isPlaying);
      await refresh();
    } catch (e) {
      const code = errorCode(e);
      if (code === "STRICT_MOBILE_REQUIRED") {
        flash("⚠️ Mobile app not connected — open the SDES app on your phone and pair it first.");
      } else if (code === "PASSWORD_REQUIRED" || code === "WRONG_PASSWORD") {
        setPausePrompt({ error: code === "WRONG_PASSWORD" ? "That password is not correct." : "" });
      } else if (code === "NO_EMERGENCY_PASSWORD") {
        setPausePrompt({ error: "", noPassword: true });
      } else {
        flash(`⚠️ ${errorText(e)}`);
      }
    }
  };

  const handleResume = async () => {
    try {
      const result = await resumePreviousTask();
      if (result.restored) {
        flash(result.message || "Workspace restored!");
        return;
      }
      if (result.snapshotAvailable) {
        const snap = await getLatestWorkspaceSnapshot();
        if (snap) {
          const report = await resumeWorkspace(snap.id);
          flash(report?.message || "Workspace snapshot restored!");
          return;
        }
      }
      if (s?.resumeItems?.length) {
        const report = await openWorkspaceResources(s.resumeItems);
        flash(`Restored ${report.launched} saved item(s)!`);
        return;
      }
      if (s?.sessionItems?.length) {
        const report = await openWorkspaceResources(s.sessionItems, current?.scheduleId ?? undefined);
        flash(`Opened ${report.launched} resource(s)!`);
        return;
      }
      flash("⚠️ No previous workspace snapshot captured yet — click Save Snapshot or work with your apps/tabs open first.");
    } catch (e) {
      flash(`⚠️ Resume failed: ${errorText(e)}`);
    }
  };

  const handleCaptureNow = async () => {
    if (!inTauriShell()) {
      flash("⚠️ Snapshot capture requires the Tauri desktop app");
      return;
    }
    try {
      await captureWorkspace();
      await refresh();
      flash("Workspace apps & browser tabs saved for resume");
    } catch (e) {
      flash(`⚠️ Snapshot failed: ${errorText(e)}`);
    }
  };

  const handleLaunchAllResources = async () => {
    if (!inTauriShell()) {
      flash("⚠️ Launching apps & URLs requires the Tauri desktop app");
      return;
    }
    try {
      const items = (s?.recommendedResources ?? []).map(r => ({
        resourceType: r.resourceType,
        resourceValue: r.resourceValue,
      }));
      const report = await launchResourcesBatch(items.length > 0 ? items : undefined, current?.scheduleId ?? undefined);
      if (report.launched > 0) {
        flash(`Launched ${report.launched} resource(s)${report.skippedRunning > 0 ? ` (${report.skippedRunning} already open)` : ""}`);
      } else if (report.skippedRunning > 0) {
        flash("All required apps are already running");
      } else {
        flash("⚠️ No resources available to launch for this block");
      }
    } catch (e) {
      flash(`⚠️ Batch launch failed: ${errorText(e)}`);
    }
  };

  const handleRefreshHealthOnly = async () => {
    if (!inTauriShell()) {
      flash("⚠️ Live PC Health requires the Tauri desktop app");
      return;
    }
    try {
      await refreshHealth();
      flash("Live PC Health refreshed");
    } catch (e) {
      flash(`⚠️ Health refresh failed: ${errorText(e)}`);
    }
  };

  const handleOptimizeMemory = async () => {
    if (!inTauriShell()) {
      flash("⚠️ System optimization requires the Tauri desktop app");
      return;
    }
    try {
      const { clearedFiles } = await forceRefreshHealth();
      flash(
        clearedFiles > 0
          ? `Cleared ${clearedFiles} stale temp file${clearedFiles === 1 ? "" : "s"} & refreshed health`
          : "PC Health refreshed — no stale temp files to clear",
      );
    } catch (e) {
      flash(`⚠️ System refresh failed: ${errorText(e)}`);
    }
  };

  const trendScores = s?.productivityStats?.trend?.scores?.length
    ? s.productivityStats.trend.scores
    : [0, 0, 0, 0, 0, 0, 0, 0];

  const enforcementIcon = (type: string) => {
    if (type === "terminated") return { Icon: XCircle, color: "#ef4444" };
    if (type === "blocked") return { Icon: Ban, color: "#ef4444" };
    return { Icon: AlertTriangle, color: "#eab308" };
  };

  const filteredResources = useMemo(() => {
    if (!s?.recommendedResources) return [];
    return s.recommendedResources.filter(r => {
      const t = r.resourceType.toLowerCase();
      if (resourceTab === "apps") {
        return t === "app" || t.includes("ide") || t.includes("code") || t.includes("toolchain")
          || t.includes("browser") || t.includes("pdf") || t.includes("folder") || t.includes("book");
      }
      if (resourceTab === "websites") {
        return t === "website" || t === "url" || t.includes("website") || t.includes("url")
          || t.includes("doc") || t.includes("github") || t.includes("stackoverflow") || t.includes("learning");
      }
      if (resourceTab === "videos") {
        return t === "youtube" || t.includes("video") || t.includes("course") || t.includes("tutorial");
      }
      return true;
    });
  }, [s?.recommendedResources, resourceTab]);

  const resumePreviewItems = useMemo<DashboardResourceItem[]>(() => {
    if (s?.resumeItems && s.resumeItems.length > 0) return s.resumeItems;
    if (s?.sessionItems && s.sessionItems.length > 0) return s.sessionItems;
    return [];
  }, [s?.resumeItems, s?.sessionItems]);

  const zeroState = !s || (!s.currentTask?.isActive && !s.upcomingSchedule?.length && s.focusScore === 0 && !s.sessionItems?.length);
  const timerTitleText = (zeroState ? "NO ACTIVE SESSION" : (current?.title ?? "No Active Session")).toUpperCase();
  const timerTitleFontSize = timerTitleText.length > 34 ? 13 : timerTitleText.length > 22 ? 15.5 : 19;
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
    <motion.div variants={containerVariants} initial={dAnim === "show" ? "hidden" : false} animate={dAnim} style={{ display: "flex", flexDirection: "column", gap: 12, height: "100%", minHeight: 0, overflow: "hidden", justifyContent: "space-between" }}>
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
      <div style={{ display: "grid", gridTemplateColumns: "repeat(12, minmax(0, 1fr))", gap: 14, minHeight: 0, flex: "1 1 auto", alignItems: "stretch" }}>

        {/* ── LEFT COLUMN (col-span-3) ── */}
        <div data-tour="dashboard-left-col" style={{ gridColumn: "span 3", display: "flex", flexDirection: "column", gap: 12, minHeight: 0, minWidth: 0 }}>

          {/* CARD 1: FOCUS SCORE */}
            <motion.div variants={leftItemVariants} initial="hidden" animate="show" className="dashboard-card" style={{ ...glassCard, flex: "1 1 auto", display: "flex", flexDirection: "column", justifyContent: "space-between" }} onMouseEnter={e => hoverCard(e, true)} onMouseLeave={e => hoverCard(e, false)}>
              <div style={{ padding: "14px 16px", display: "flex", flexDirection: "column", height: "100%", justifyContent: "space-between", gap: 8 }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                  <div style={sectionHeader}>FOCUS SCORE</div>
                  <span style={{
                    fontSize: 9.5,
                    fontWeight: 700,
                    letterSpacing: "0.08em",
                    color: "var(--custom-text-muted, var(--text-muted, #94a3b8))",
                    fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                  }}>
                    / 100
                  </span>
                </div>
                <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 10 }}>
                  <ArcGauge
                    pct={zeroState ? 0 : (s?.focusScore ?? 0)}
                    size={168}
                    stroke={13}
                  >
                    <div style={{ textAlign: "center", transform: "translateY(2px)" }}>
                      <div style={{
                        color: "var(--custom-heading-color, var(--text-white, #fff))",
                        fontSize: 36,
                        fontWeight: 900,
                        fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                        textShadow: "0 0 20px rgba(6,182,212,0.55)",
                        lineHeight: 1,
                      }}>
                        {s?.focusScore ?? 0}
                      </div>
                    </div>
                  </ArcGauge>
                  <div style={{
                    padding: "4px 12px",
                    borderRadius: 999,
                    background: "rgba(6,182,212,0.12)",
                    border: "1px solid rgba(6,182,212,0.28)",
                    color: "#22d3ee",
                    fontSize: 11,
                    letterSpacing: "0.06em",
                    fontWeight: 700,
                    fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                    textAlign: "center",
                    whiteSpace: "nowrap",
                  }}>
                    {s?.focusLabel ?? "Ready to Focus"}
                  </div>
                </div>
                <div style={{ padding: "0 8px" }}>
                  <svg width="100%" height="18" viewBox="0 0 200 24" preserveAspectRatio="none">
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
                  color: "var(--custom-text-muted, var(--text-muted, #cbd5e1))", fontSize: 11.5, textAlign: "center", margin: 0, letterSpacing: "0.02em",
                }}>
                  {zeroState ? "No sessions recorded yet" : (s?.focusMessage ?? "Keep going! You are doing awesome.")}
                </p>
              </div>
            </motion.div>

          {/* CARD 2: RESUME PREVIOUS SESSION */}
            <motion.div variants={leftItemVariants} initial="hidden" animate="show" className="dashboard-card" style={glassCard} onMouseEnter={e => hoverCard(e, true)} onMouseLeave={e => hoverCard(e, false)}>
              <div style={{ padding: "14px 16px" }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
                  <div style={sectionHeader}>RESUME PREVIOUS SESSION</div>
                  <button
                    onClick={() => void handleCaptureNow()}
                    title="Save current open apps, folders & browser tabs now"
                    style={{
                      background: "rgba(6,182,212,0.1)", border: "1px solid rgba(6,182,212,0.25)",
                      borderRadius: 6, padding: "2px 7px", cursor: "pointer",
                      color: "#22d3ee", fontSize: 9.5, fontWeight: 700,
                      fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                    }}
                  >
                    Save
                  </button>
                </div>
                {s?.latestSnapshot && (
                  <div style={{ color: "var(--custom-text-muted, var(--text-muted, #94a3b8))", fontSize: 10, marginTop: 4 }}>
                    {s.latestSnapshot.openApps.length} app(s) • {s.latestSnapshot.openTabs.length} browser tab(s)
                  </div>
                )}
                <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap", paddingBottom: 4 }}>
                  {resumePreviewItems.slice(0, 8).map((item: DashboardResourceItem, i: number) => {
                    const { Icon, color } = resourceIcon(item.resourceType);
                    const appIcon = resolveNativeAppIcon(item, appIconMap);
                    return (
                      <div
                        key={i}
                        title={`${item.label} — ${item.sub}`}
                        className="resource-card"
                        onClick={() => {
                          try { void launchResource(item.resourceType, item.resourceValue); } catch {}
                        }}
                        style={{
                          width: 34, height: 34, borderRadius: 9, background: `${color}15`,
                          border: `1px solid ${color}30`, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer",
                          transition: "all 0.2s ease"
                        }}
                      >
                        {toAppIconSrc(appIcon) ? (
                          <img src={toAppIconSrc(appIcon)} alt={item.label} style={{ width: 20, height: 20, objectFit: "contain" }} />
                        ) : (
                          <Icon size={18} color={color} />
                        )}
                      </div>
                    );
                  })}
                  {resumePreviewItems.length === 0 && (
                    <div style={{ color: "var(--custom-text-muted, var(--text-muted, #94a3b8))", fontSize: 11.5, width: "100%", textAlign: "center", padding: "6px 0" }}>
                      No saved workspace yet — open apps/tabs or click Save
                    </div>
                  )}
                </div>
                <button
                  onClick={() => void handleResume()}
                  className="glow-cyan"
                  style={{
                    width: "100%", marginTop: 8, padding: "8px 0",
                    background: "linear-gradient(135deg, rgba(6,182,212,0.25), rgba(139,92,246,0.15))",
                    border: "1px solid rgba(6,182,212,0.4)", borderRadius: 10,
                    color: "#22d3ee", fontSize: 12.5, fontWeight: 700, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                    letterSpacing: "0.08em", cursor: "pointer",
                    display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
                  }}
                >
                  <Play size={12} fill="#22d3ee" /> Resume Workspace
                </button>
              </div>
            </motion.div>
        </div>

        {/* ── CENTER COLUMN (col-span-5) ── */}
        <div style={{ gridColumn: "span 5", display: "flex", justifyContent: "center", alignItems: "center", minHeight: 0, minWidth: 0 }}>
          <motion.div
            data-tour="dashboard-timer"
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
                <div className="timer-title" title={timerTitleText} style={{ fontSize: timerTitleFontSize }}>
                  {timerTitleText}
                </div>
                <div className="timer-mode" style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <Zap size={11} fill={!zeroState && current?.isActive ? "#22d3ee" : "#94a3b8"} />
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>
                    {zeroState ? "STANDBY" : (current?.modeLabel ?? "DEEP WORK MODE")}
                  </span>
                </div>
                <div className="timer-value">
                  {zeroState ? "00:00:00" : timerDisplay}
                </div>
                <button
                  className="timer-play"
                  onClick={() => void handlePlayPause()}
                  aria-label={isPlaying ? "Pause focus timer" : "Start focus timer"}
                >
                  {isPlaying ? <Pause size={18} color="#fff" fill="#fff" /> : <Play size={18} color="#fff" fill="#fff" />}
                </button>
              </div>
            </div>
          </motion.div>
        </div>

        {/* ── RIGHT COLUMN (col-span-4) ── */}
        <div style={{ gridColumn: "span 4", display: "flex", flexDirection: "column", gap: 12, minHeight: 0, minWidth: 0 }}>

          {/* CARD 4: UPCOMING SCHEDULE */}
          <motion.div variants={rightItemVariants} initial="hidden" animate="show" className="dashboard-card" style={glassCard} onMouseEnter={e => hoverCard(e, true)} onMouseLeave={e => hoverCard(e, false)}>
              <div style={{ padding: "14px 16px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div style={sectionHeader}>UPCOMING SCHEDULE</div>
                  <Calendar size={14} color="#06b6d4" />
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 4, marginTop: 8 }}>
                  {(() => {
                    const activeItems = (zeroState ? [] : s?.upcomingSchedule ?? [])
                      .filter(item => item.status !== "completed")
                      .slice(0, 2);
                    if (activeItems.length > 0) {
                      return activeItems.map((item, i) => {
                        const isCurrent = item.status === "current" || item.status === "in_progress";
                        const isNext = item.status === "next";
                        const nextWhen = isNext && s?.nextTask?.dayOffset === 0 && s?.nextTask?.shortWhen
                          ? `Next · ${s.nextTask.shortWhen}`
                          : "Next";
                        return (
                          <div key={i} style={{
                            padding: "7px 10px", borderRadius: 8,
                            background: isCurrent ? "rgba(6,182,212,0.08)" : isNext ? "rgba(139,92,246,0.06)" : "transparent",
                            borderLeft: `2px solid ${isCurrent ? "#06b6d4" : isNext ? "#8b5cf6" : "transparent"}`,
                          }}>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
                              <div style={{ minWidth: 0 }}>
                                {isCurrent && (
                                  <div style={{ display: "flex", alignItems: "center", gap: 5, marginBottom: 2 }}>
                                    <PulseDot color="#22c55e" />
                                    <span style={{ color: "#22c55e", fontSize: 9.5, letterSpacing: "0.1em", fontWeight: 700 }}>Current</span>
                                  </div>
                                )}
                                {isNext && <div style={{ color: "#a78bfa", fontSize: 9.5, letterSpacing: "0.1em", fontWeight: 700, marginBottom: 2 }}>{nextWhen}</div>}
                                <div style={{ color: "var(--custom-text-primary, #f1f5f9)", fontSize: 12.5, fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{item.task}</div>
                                <div style={{ color: "var(--custom-text-muted, var(--text-muted, #94a3b8))", fontSize: 10, marginTop: 1 }}>{item.time}</div>
                              </div>
                              {item.remaining && (
                                <div style={{ textAlign: "right", flexShrink: 0 }}>
                                  <div style={{ color: "#22d3ee", fontSize: 11.5, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", fontWeight: 700 }}>{item.remaining}</div>
                                  <div style={{ color: "var(--custom-text-muted, var(--text-muted, #94a3b8))", fontSize: 9, letterSpacing: "0.06em" }}>remaining</div>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      });
                    }
                    if (s?.nextTask?.status === "next") {
                      return (
                        <div style={{
                          padding: "7px 10px", borderRadius: 8,
                          background: "rgba(139,92,246,0.06)",
                          borderLeft: "2px solid #8b5cf6",
                        }}>
                          <div style={{ color: "#a78bfa", fontSize: 9.5, letterSpacing: "0.1em", fontWeight: 700, marginBottom: 2 }}>
                            Next · {s.nextTask.smartLabel ?? s.nextTask.shortWhen ?? "Upcoming"}
                          </div>
                          <div style={{ color: "var(--custom-text-primary, #f1f5f9)", fontSize: 12.5, fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {s.nextTask.title}
                          </div>
                          <div style={{ color: "var(--custom-text-muted, var(--text-muted, #94a3b8))", fontSize: 10, marginTop: 1 }}>
                            {s.nextTask.timeRange ?? s.nextTask.startTime ?? ""}
                          </div>
                        </div>
                      );
                    }
                    return (
                      <div style={{ color: "var(--custom-text-muted, var(--text-muted, #94a3b8))", fontSize: 11.5, textAlign: "center", padding: "10px 0" }}>
                        No schedule yet — generate one in Schedule view
                      </div>
                    );
                  })()}
                </div>
                <button
                  className="sdes-btn-ghost"
                  style={{ width: "100%", marginTop: 8, padding: "7px 12px" }}
                  onClick={() => onNavigate?.("Schedule")}
                >
                  View Full Schedule <ArrowRight size={12} />
                </button>
              </div>
            </motion.div>

          {/* CARD 5: PC HEALTH */}
          <motion.div data-tour="dashboard-pc-health" variants={rightItemVariants} initial="hidden" animate="show" className="dashboard-card" style={{ ...glassCard, flex: "1 1 auto", display: "flex", flexDirection: "column", justifyContent: "space-between" }} onMouseEnter={e => hoverCard(e, true)} onMouseLeave={e => hoverCard(e, false)}>
              <div style={{ padding: "14px 16px", display: "flex", flexDirection: "column", height: "100%", justifyContent: "space-between" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                    <Cpu size={13} color="#06b6d4" />
                    <span style={sectionHeader}>PC HEALTH</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleRefreshHealthOnly()}
                    disabled={refreshingHealth}
                    title="Refresh live CPU, RAM, Disk & Uptime"
                    style={{
                      display: "flex", alignItems: "center", gap: 6,
                      background: "transparent", border: "none", padding: "2px 4px", borderRadius: 6,
                      cursor: refreshingHealth ? "wait" : "pointer", outline: "none",
                    }}
                  >
                    <span style={{
                      color: refreshingHealth ? "#06b6d4" : "var(--custom-text-muted, #94a3b8)", fontSize: 10, fontWeight: 700,
                      animation: refreshingHealth ? "spin 1s linear infinite" : "none",
                      display: "inline-flex",
                    }}>
                      <RefreshCw size={12} />
                    </span>
                    <span style={{ color: "var(--custom-text-muted, var(--text-muted, #94a3b8))", fontSize: 10 }}>
                      {refreshingHealth ? "Refreshing..." : formatHealthTime(h?.lastCheckedAt)}
                    </span>
                  </button>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 6, marginTop: 10, marginBottom: 8, justifyItems: "center" }}>
                  <HealthRing pct={h ? Math.round(h.cpuUsagePercent) : 0} label="CPU" color="#06b6d4" />
                  <HealthRing pct={h ? Math.round(h.memoryUsedPercent) : 0} label="RAM" color="#8b5cf6" />
                  <HealthRing pct={h ? Math.round(h.diskUsagePercent) : 0} label="DISK" color="#a855f7" />
                  <div
                    style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 3 }}
                    title={h?.osUptimeLabel ? `Monitor Uptime: ${h.uptimeLabel} · ${getHostOsLabel()} OS Uptime: ${h.osUptimeLabel}` : "Monitor Session Uptime"}
                  >
                    <Ring pct={100} size={62} stroke={6} color={uptimeColor} glow={uptimeColor} bg="#1e293b">
                      <span style={{ color: uptimeColor, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", fontSize: 9.5, fontWeight: 700 }}>{h?.uptimeLabel ?? "—"}</span>
                    </Ring>
                    <span style={{ color: "var(--custom-text-muted, var(--text-muted, #cbd5e1))", fontSize: 10.5, letterSpacing: "0.06em" }}>UPTIME</span>
                  </div>
                </div>
                {(() => {
                  const highCpu = (h?.cpuUsagePercent ?? 0) >= 90;
                  const highMem = (h?.memoryUsedPercent ?? 0) >= 75;
                  const warn = !h || highCpu || highMem;
                  const ramReadout = h && h.memoryTotalBytes > 0
                    ? `${(h.memoryUsedBytes / (1024 ** 3)).toFixed(1)} / ${(h.memoryTotalBytes / (1024 ** 3)).toFixed(1)} GB RAM`
                    : "System monitoring active";
                  return (
                    <div style={{
                      display: "flex", alignItems: "center", gap: 8, padding: "8px 10px", borderRadius: 8,
                      background: warn ? "rgba(234,179,8,0.08)" : "rgba(34,197,94,0.08)",
                      border: `1px solid ${warn ? "rgba(234,179,8,0.22)" : "rgba(34,197,94,0.22)"}`,
                    }}>
                      {warn
                        ? <AlertTriangle size={14} color="#eab308" style={{ flexShrink: 0 }} />
                        : <ShieldCheck size={14} color="#22c55e" style={{ flexShrink: 0 }} />
                      }
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ color: warn ? "#fde047" : "#4ade80", fontSize: 11, fontWeight: 700, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                          {!h ? "No health data available" : highCpu ? "High CPU load detected." : highMem ? "High memory usage detected." : "System running smoothly"}
                        </div>
                        <div style={{ color: warn ? "#fcd34d" : "#86efac", opacity: 0.85, fontSize: 9.5, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                          {!h ? "System monitoring will appear here" : highCpu ? "Consider closing heavy background tasks." : highMem ? `Using ${ramReadout} — consider closing unused apps.` : ramReadout}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleOptimizeMemory()}
                        style={{
                          padding: "5px 10px", borderRadius: 7, flexShrink: 0,
                          background: warn ? "rgba(234,179,8,0.16)" : "rgba(34,197,94,0.14)",
                          border: `1px solid ${warn ? "rgba(234,179,8,0.35)" : "rgba(34,197,94,0.32)"}`,
                          color: warn ? "#fde047" : "#86efac", fontSize: 10.5, fontWeight: 700, cursor: "pointer",
                          fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.04em",
                          transition: "all 0.2s", whiteSpace: "nowrap",
                        }}
                      >
                        Optimize Now
                      </button>
                    </div>
                  );
                })()}
              </div>
            </motion.div>
        </div>
      </div>

      {/* ═══ BOTTOM: 5-COL GRID ═══ */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(5, minmax(0, 1fr))", gap: 14, minHeight: 0, alignItems: "stretch" }}>

        {/* CARD 6a: PRODUCTIVITY TREND */}
        <motion.div variants={bottomItemVariants} initial="hidden" animate="show" className="dashboard-card" style={{ ...glassCard, gridColumn: "span 2", display: "flex", flexDirection: "column", minWidth: 0 }} onMouseEnter={e => hoverCard(e, true)} onMouseLeave={e => hoverCard(e, false)}>
            <div style={{ padding: "14px 16px", display: "flex", flexDirection: "column", height: "100%", justifyContent: "space-between" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div style={sectionHeader}>PRODUCTIVITY TREND</div>
                <GlassSelect
                  value={trendPeriod}
                  options={["7 Days", "30 Days", "90 Days"]}
                  onChange={setTrendPeriod}
                  ariaLabel="Productivity trend period"
                  minWidth={94}
                />
              </div>
              <div style={{ marginTop: 8 }}>
                <ProductivityChart data={zeroState ? [0, 0, 0, 0, 0, 0, 0, 0] : trendScores} />
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 8, marginTop: 10 }}>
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
                    label: "Tasks Done",
                    value: zeroState ? 0 : (s?.productivityStats?.tasksCompleted ?? 26),
                  },
                  {
                    label: "Violations",
                    value: zeroState ? 0 : (s?.productivityStats?.violationsToday ?? 3),
                  },
                ].map((stat, i) => (
                  <div key={i} style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
                    <div style={{ color: "var(--custom-text-muted, var(--text-muted, #cbd5e1))", fontSize: 9.5, letterSpacing: "0.02em", marginBottom: 3, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{stat.label}</div>
                    <div style={{ display: "flex", alignItems: "baseline", gap: 6 }}>
                      <div style={{ color: "var(--custom-heading-color, var(--text-white, #fff))", fontSize: 18, fontWeight: 700, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", lineHeight: 1.1 }}>{stat.value}</div>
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
                  <div style={{ marginTop: 10 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                      <span style={{ color: "var(--custom-text-muted, var(--text-muted, #cbd5e1))", fontSize: 9.5, letterSpacing: "0.04em", fontWeight: 700 }}>DAILY GOAL</span>
                      <span style={{ color: "#22d3ee", fontSize: 9.5, fontWeight: 800 }}>
                        {doneMin} / {goalMin} min · {pct}%
                      </span>
                    </div>
                    <div style={{ height: 5, borderRadius: 999, background: "rgba(255,255,255,0.08)", overflow: "hidden" }}>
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
        <motion.div variants={bottomItemVariants} initial="hidden" animate="show" className="dashboard-card" style={{ ...glassCard, gridColumn: "span 1", overflow: "hidden", display: "flex", flexDirection: "column", minWidth: 0 }} onMouseEnter={e => hoverCard(e, true)} onMouseLeave={e => hoverCard(e, false)}>
            <div style={{ padding: "14px 16px", display: "flex", flexDirection: "column", height: "100%" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
                <div style={{ ...sectionHeader, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>ENFORCEMENT LOG</div>
                <button
                  onClick={() => onNavigate?.("Enforcement")}
                  style={{
                    background: "none", border: "none", color: "#22d3ee", fontSize: 10,
                    fontWeight: 700, cursor: "pointer", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                    letterSpacing: "0.04em", whiteSpace: "nowrap", flexShrink: 0,
                  }}
                >
                  View All
                </button>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 4, marginTop: 10, flex: 1, justifyContent: v.length === 0 ? "center" : "flex-start" }}>
                {v.length === 0 ? (
                  <div style={{ color: "var(--custom-text-muted, var(--text-muted, #94a3b8))", fontSize: 11.5, textAlign: "center", padding: "12px 0" }}>
                    {zeroState ? "No violations recorded" : "All clear — no violations"}
                  </div>
                ) : v.slice(0, 3).map((item, i) => {
                  const { Icon, color } = enforcementIcon(item.type);
                  return (
                    <div key={i} className="enforce-row" style={{
                      display: "flex", alignItems: "center", gap: 8, padding: "5px 4px", minWidth: 0
                    }}>
                      <div style={{
                        width: 26, height: 26, borderRadius: 7, background: `${color}15`,
                        display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
                      }}>
                        <Icon size={13} color={color} />
                      </div>
                      <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 1 }}>
                        <div style={{ color: "var(--custom-text-primary, #f1f5f9)", fontSize: 11.5, fontWeight: 700, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                          {item.type.charAt(0).toUpperCase() + item.type.slice(1)}
                        </div>
                        <div style={{ color: "var(--custom-text-muted, var(--text-muted, #cbd5e1))", fontSize: 9.5, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {item.site || item.label}
                        </div>
                      </div>
                      <span style={{ color: "var(--custom-text-muted, var(--text-muted, #94a3b8))", fontSize: 9.5, whiteSpace: "nowrap", flexShrink: 0 }}>{item.time}</span>
                    </div>
                  );
                })}
              </div>
            </div>
        </motion.div>

        {/* CARD 6c: RECOMMENDED RESOURCES */}
        <motion.div data-tour="dashboard-resources-card" variants={bottomItemVariants} initial="hidden" animate="show" className="dashboard-card" style={{ ...glassCard, gridColumn: "span 1", overflow: "hidden", display: "flex", flexDirection: "column", minWidth: 0 }} onMouseEnter={e => hoverCard(e, true)} onMouseLeave={e => hoverCard(e, false)}>
            <div style={{ padding: "14px 16px", display: "flex", flexDirection: "column", height: "100%", justifyContent: "space-between" }}>
              <div>
                <div style={{ ...sectionHeader, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>RECOMMENDED RESOURCES</div>
                <div style={{ display: "flex", gap: 4, marginTop: 8, marginBottom: 8 }}>
                  {(["apps", "websites", "videos"] as const).map(tab => (
                    <button
                      key={tab}
                      className={`sdes-tab ${resourceTab === tab ? "active" : ""}`}
                      onClick={() => setResourceTab(tab)}
                      style={{ flex: 1, padding: "4px 2px", fontSize: 9.5 }}
                    >
                      {tab.charAt(0).toUpperCase() + tab.slice(1)}
                    </button>
                  ))}
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                  {(filteredResources.length > 0) && filteredResources.slice(0, 4).map((res, i) => {
                    const { Icon, color } = resourceIcon(res.resourceType);
                    const appIcon = resolveNativeAppIcon(res, appIconMap);
                    return (
                      <div key={i} className="resource-card" title={res.sub} onClick={() => {
                        try { void launchResource(res.resourceType, res.resourceValue); } catch {}
                      }} style={{
                        display: "flex", flexDirection: "column", alignItems: "center", gap: 4,
                        padding: "8px 4px", borderRadius: 9,
                        background: "transparent", cursor: "pointer", minWidth: 0,
                      }}>
                        <div style={{
                          width: 32, height: 32, borderRadius: 8, background: `${color}18`,
                          display: "flex", alignItems: "center", justifyContent: "center",
                        }}>
                          {toAppIconSrc(appIcon) ? (
                            <img src={toAppIconSrc(appIcon)} alt={res.label} style={{ width: 18, height: 18, objectFit: "contain" }} />
                          ) : (
                            <Icon size={17} color={color} />
                          )}
                        </div>
                        <span style={{ color: "var(--custom-text-primary, #e2e8f0)", fontSize: 9.5, fontWeight: 600, textAlign: "center", maxWidth: "100%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{res.label}</span>
                      </div>
                    );
                  })}
                  {filteredResources.length === 0 && (
                    <div style={{ gridColumn: "1 / -1", color: "var(--custom-text-muted, var(--text-muted, #94a3b8))", fontSize: 11.5, textAlign: "center", padding: "14px 0" }}>
                      {s?.recommendedResources?.length ? `No ${resourceTab} found` : "No scheduled block resources yet"}
                    </div>
                  )}
                </div>
              </div>
              <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
                <button
                  onClick={() => void handleLaunchAllResources()}
                  style={{
                    flex: 1, padding: "6px 8px", borderRadius: 8, fontSize: 11, fontWeight: 700,
                    fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                    background: "linear-gradient(135deg, rgba(6,182,212,0.22), rgba(139,92,246,0.18))",
                    border: "1px solid rgba(6,182,212,0.4)", color: "#22d3ee",
                    cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 5,
                  }}
                  title="Auto-launch all scheduled apps, folders, and websites together"
                >
                  <Zap size={11} /> Launch All
                </button>
                <button className="sdes-btn-ghost" style={{ padding: "6px 8px", fontSize: 11 }}
                  onClick={() => onNavigate?.("Schedule")}
                  title="Manage schedule & block resources"
                >
                  <ArrowRight size={11} />
                </button>
              </div>
            </div>
          </motion.div>

        {/* CARD 6d: TODAY'S MISSION */}
        <motion.div variants={bottomItemVariants} initial="hidden" animate="show" className="dashboard-card" style={{ ...glassCard, gridColumn: "span 1", overflow: "hidden", display: "flex", flexDirection: "column", minWidth: 0 }} onMouseEnter={e => hoverCard(e, true)} onMouseLeave={e => hoverCard(e, false)}>
            <div style={{ padding: "14px 16px", display: "flex", flexDirection: "column", height: "100%", justifyContent: "space-between" }}>
              <div>
                <div style={sectionHeader}>TODAY'S MISSION</div>
                <div style={{ display: "flex", justifyContent: "center", marginTop: 8, marginBottom: 8 }}>
                  <Ring
                    pct={zeroState ? 0 : (s?.todayMission?.percentComplete ?? 0)}
                    size={76} stroke={7} color="#06b6d4" glow="#06b6d4" bg="rgba(6,182,212,0.08)"
                  >
                    <div style={{ textAlign: "center" }}>
                      <div style={{ color: "var(--custom-heading-color, var(--text-white, #fff))", fontSize: 18, fontWeight: 900, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", lineHeight: 1 }}>
                        {zeroState ? 0 : (s?.todayMission?.percentComplete ?? 0)}%
                      </div>
                      <div style={{ color: "#22d3ee", fontSize: 7.5, letterSpacing: "0.08em", fontWeight: 700, marginTop: 2 }}>COMPLETE</div>
                    </div>
                  </Ring>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                  {(zeroState ? [] : s?.todayMission?.missions ?? []).slice(0, 3).map((m, i) => (
                    <div key={i} style={{ display: "flex", alignItems: "center", gap: 7, padding: "2px 0", minWidth: 0 }}>
                      {m.done
                        ? <CheckCircle size={12} color="#22c55e" style={{ flexShrink: 0 }} />
                        : <Circle size={12} color="#64748b" style={{ flexShrink: 0 }} />}
                      <span style={{
                        color: m.done ? "var(--custom-text-muted, #94a3b8)" : "var(--custom-text-primary, #f1f5f9)",
                        fontSize: 11, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
                      }}>
                        {m.label}
                      </span>
                    </div>
                  ))}
                  {zeroState && (
                    <div style={{ color: "var(--custom-text-muted, var(--text-muted, #94a3b8))", fontSize: 11, textAlign: "center", padding: 6 }}>
                      No missions for today
                    </div>
                  )}
                </div>
              </div>
              {!zeroState && s?.missionEncouragement && (
                <div style={{
                  marginTop: 6, padding: "5px 8px", borderRadius: 7,
                  background: "rgba(34,197,94,0.08)", border: "1px solid rgba(34,197,94,0.2)",
                }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
                    <Star size={11} color="#22c55e" style={{ flexShrink: 0 }} />
                    <span style={{ color: "#86efac", fontSize: 10, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{s.missionEncouragement}</span>
                  </div>
                </div>
              )}
            </div>
          </motion.div>
      </div>

      {pausePrompt && (
        <div style={{ position: "fixed", inset: 0, zIndex: 9999, background: "rgba(0,0,0,0.75)", backdropFilter: "blur(6px)", display: "flex", alignItems: "center", justifyContent: "center" }}
          onClick={() => { setPausePrompt(null); setPauseInput(""); }}>
          <div className="dashboard-card" onClick={e => e.stopPropagation()} style={{ ...glassCard, width: 380, padding: 24 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
              <Lock size={20} color="#f59e0b" />
              <h2 style={{ color: "var(--text-white, #fff)", fontSize: 17, fontWeight: 700, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.05em" }}>Pause focus block?</h2>
            </div>
            {pausePrompt.noPassword ? (
              <>
                <p style={{ color: "var(--text-muted, #94a3b8)", fontSize: 12, lineHeight: 1.6, marginBottom: 16 }}>
                  This block is scheduled, so it can only be paused with an emergency password. You haven't set one yet.
                  Set it in <b>Settings → Security</b> (preferably let a parent or friend choose it).
                </p>
                <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
                  <button className="sdes-btn-ghost" onClick={() => setPausePrompt(null)}>Keep focusing</button>
                  <button className="sdes-btn-primary" onClick={() => { setPausePrompt(null); onNavigate?.("Settings"); }}>Open Settings</button>
                </div>
              </>
            ) : (
              <form onSubmit={e => { e.preventDefault(); void handlePlayPause(pauseInput); setPauseInput(""); }}>
                <p style={{ color: "var(--text-muted, #94a3b8)", fontSize: 12, lineHeight: 1.6, marginBottom: 12 }}>
                  Enter the emergency password to pause. SDES resumes automatically within a minute while the block is still scheduled.
                </p>
                <input autoFocus type="password" value={pauseInput} onChange={e => setPauseInput(e.target.value)} placeholder="Emergency password"
                  style={{ width: "100%", padding: "10px 12px", borderRadius: 9, background: "rgba(8,12,24,0.35)", border: "1px solid rgba(255,255,255,0.12)", color: "var(--text-primary, #e2e8f0)", fontSize: 13, outline: "none", marginBottom: 8 }} />
                {pausePrompt.error && <div style={{ color: "#ef4444", fontSize: 11, marginBottom: 8 }}>{pausePrompt.error}</div>}
                <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 6 }}>
                  <button type="button" className="sdes-btn-ghost" onClick={() => { setPausePrompt(null); setPauseInput(""); }}>Keep focusing</button>
                  <button type="submit" className="sdes-btn-primary">Pause</button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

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
