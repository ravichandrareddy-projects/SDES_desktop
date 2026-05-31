import { useState, useEffect } from "react";
import type { LucideIcon } from "lucide-react";
import {
  Calendar, Activity, Code2, Globe, FolderOpen, BookOpen,
  Zap, Play, Pause, AlertTriangle, CheckCircle, Circle,
  ChevronDown, Ban, XCircle, FileText, Link2,
} from "lucide-react";
import { Glass, Ring, HealthRing, MiniLineChart, FadeIn, PulseDot, useCountdownTimer } from "../components/shared";
import { useTelemetry } from "../context/TelemetryContext";
import { openWorkspaceResources, getLatestWorkspaceSnapshot, resumeWorkspace, type DashboardResourceItem } from "../lib/tauriApi";

function resourceIcon(type: string): { Icon: LucideIcon; color: string } {
  switch (type) {
    case "ide":
      return { Icon: Code2, color: "#007acc" };
    case "pdf_viewer":
      return { Icon: BookOpen, color: "#a855f7" };
    case "toolchain":
      return { Icon: Zap, color: "#22c55e" };
    case "documentation":
      return { Icon: Link2, color: "#06b6d4" };
    case "book_folder":
    case "documentation_folder":
      return { Icon: FolderOpen, color: "#fbbf24" };
    case "learning_domain":
      return { Icon: Globe, color: "#4285f4" };
    default:
      return { Icon: FileText, color: "#94a3b8" };
  }
}

function ResourceRow({ item }: { item: DashboardResourceItem }) {
  const { Icon, color } = resourceIcon(item.resourceType);
  return (
    <div
      style={{
        display: "flex", alignItems: "center", gap: 10, padding: "7px 10px",
        borderRadius: 8, background: "rgba(255,255,255,0.03)",
        border: "1px solid rgba(255,255,255,0.05)",
      }}
    >
      <div style={{ width: 28, height: 28, borderRadius: 6, background: `${color}22`, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <Icon size={14} color={color} />
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ color: "#e2e8f0", fontSize: 12, fontWeight: 600 }}>{item.label}</div>
        <div style={{ color: "#475569", fontSize: 10, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{item.sub}</div>
      </div>
    </div>
  );
}

function formatPollInterval(minutes: number): string {
  if (minutes >= 60) {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
  }
  return `${minutes} min`;
}

export default function DashboardView() {
  const {
    loading, error, isTauri, summary, violations, health,
    refresh, refreshHealth, healthPollIntervalMinutes,
    healthPollMinMinutes, healthPollMaxMinutes, setHealthPollInterval,
    warningMessage,
  } = useTelemetry();
  const [paused, setPaused] = useState(false);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [showHealthSettings, setShowHealthSettings] = useState(false);
  const [draftPollMinutes, setDraftPollMinutes] = useState(healthPollIntervalMinutes);
  const [savingPoll, setSavingPoll] = useState(false);

  useEffect(() => {
    if (!showHealthSettings) {
      setDraftPollMinutes(healthPollIntervalMinutes);
    }
  }, [healthPollIntervalMinutes, showHealthSettings]);

  const current = summary?.currentTask;
  const remainingSeconds = current?.remainingSeconds ?? 0;
  const totalSeconds = current?.totalSeconds ?? 1;
  const { display: sessionTime, seconds: timerSecs } = useCountdownTimer(remainingSeconds, paused);
  const timerPct = current?.isActive && totalSeconds > 0
    ? Math.min(100, ((totalSeconds - timerSecs) / totalSeconds) * 100)
    : 0;

  const focusScore = summary?.focusScore ?? 0;
  const focusLabel = summary?.focusLabel ?? "—";
  const focusMessage = summary?.focusMessage ?? "";
  const schedule = summary?.upcomingSchedule ?? [];
  const missions = summary?.todayMission.missions ?? [];
  const missionPct = summary?.todayMissionStatus ?? 0;
  const missionEncouragement = summary?.missionEncouragement ?? "";
  const sessionItems = summary?.sessionItems ?? [];
  const recommendedResources = summary?.recommendedResources ?? [];
  const productivity = summary?.productivityStats;
  const trendScores = productivity?.trend.scores ?? [];
  const trendLabels = productivity?.trend.labels ?? [];

  const cpuPct = Math.round(health?.cpuUsagePercent ?? 0);
  const ramPct = Math.round(health?.memoryUsedPercent ?? 0);
  const diskPct = Math.round(health?.diskUsagePercent ?? 0);
  const uptimeLabel = health?.uptimeLabel ?? "—";
  const lastChecked = health?.lastCheckedAt ?? "—";
  const highMemory = ramPct >= 75;

  const handleResumeWorkspace = async () => {
    try {
      const snapshot = await getLatestWorkspaceSnapshot();
      if (snapshot?.id) {
        await resumeWorkspace(snapshot.id);
        setActionMsg(`Restored workspace from ${snapshot.capturedAt}.`);
        return;
      }
      if (!sessionItems.length) {
        setActionMsg("No saved workspace snapshot. Capture one after a focus session or assign resources.");
        return;
      }
      await openWorkspaceResources(sessionItems);
      setActionMsg("Opened assigned resources for the current block.");
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : String(err));
    }
  };

  const handleOptimizeHealth = async () => {
    try {
      await refreshHealth();
      setActionMsg("PC health snapshot refreshed.");
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : String(err));
    }
  };

  const handleToggleHealthSettings = () => {
    setDraftPollMinutes(healthPollIntervalMinutes);
    setShowHealthSettings((open) => !open);
  };

  const handleSaveHealthPoll = async () => {
    setSavingPoll(true);
    try {
      await setHealthPollInterval(draftPollMinutes);
      setActionMsg(`PC health checks every ${formatPollInterval(draftPollMinutes)}.`);
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setSavingPoll(false);
    }
  };
  const taskTitle = current?.title ?? "No Active Session";
  const taskTitleLines = taskTitle.toUpperCase().split(" ");
  const modeLabel = current?.modeLabel ?? (current?.mode === "break" ? "BREAK" : "IDLE");

  if (loading && !summary) {
    return (
      <Glass className="p-8" style={{ textAlign: "center" }}>
        <div style={{ color: "#06b6d4", fontFamily: "'Orbitron', monospace", letterSpacing: "0.1em" }}>
          Loading dashboard telemetry…
        </div>
      </Glass>
    );
  }

  return (
    <>
      {error && (
        <div style={{
          marginBottom: 12, padding: "10px 14px", borderRadius: 10,
          background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.35)",
          color: "#fca5a5", fontSize: 12,
        }}>
          {error}
          {isTauri && (
            <button
              onClick={() => void refresh()}
              style={{ marginLeft: 12, color: "#06b6d4", background: "none", border: "none", cursor: "pointer", fontWeight: 700 }}
            >
              Retry
            </button>
          )}
        </div>
      )}

      {warningMessage && (
        <div style={{
          marginBottom: 12, padding: "12px 16px", borderRadius: 10,
          background: "rgba(245,158,11,0.12)", border: "1px solid rgba(245,158,11,0.45)",
          color: "#fcd34d", fontSize: 12, display: "flex", alignItems: "center", gap: 10,
          animation: "glow-pulse 1.5s ease-in-out infinite",
        }}>
          <AlertTriangle size={18} color="#f59e0b" />
          <span>{warningMessage}</span>
        </div>
      )}

      {actionMsg && (
        <div style={{
          marginBottom: 12, padding: "8px 12px", borderRadius: 8,
          background: "rgba(6,182,212,0.08)", border: "1px solid rgba(6,182,212,0.25)",
          color: "#94a3b8", fontSize: 11,
        }}>{actionMsg}</div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[290px_1fr] xl:grid-cols-[290px_1fr_290px] gap-3">
        {/* LEFT COLUMN */}
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <FadeIn delay={100}>
            <Glass className="p-4">
              <div style={{ color: "#94a3b8", fontSize: 11, fontWeight: 700, letterSpacing: "0.12em", marginBottom: 12 }}>FOCUS SCORE</div>
              <div style={{ display: "flex", justifyContent: "center", position: "relative" }}>
                <div style={{ position: "relative" }}>
                  <div className="outer-ring" />
                  <Ring pct={focusScore} size={140} stroke={10} color="#06b6d4" glow="#06b6d4" bg="rgba(6,182,212,0.08)">
                    <div style={{ textAlign: "center" }}>
                      <div style={{
                        color: "#fff", fontSize: 36, fontWeight: 900,
                        fontFamily: "'Orbitron', monospace",
                        textShadow: "0 0 20px #06b6d4",
                      }}>{focusScore}</div>
                      <div style={{ color: "#06b6d4", fontSize: 11, letterSpacing: "0.08em", fontWeight: 600 }}>{focusLabel}</div>
                    </div>
                  </Ring>
                </div>
              </div>
              <div style={{ marginTop: 12 }}>
                <MiniLineChart color="#06b6d4" data={trendScores.length ? trendScores : [focusScore]} />
              </div>
              <p style={{ color: "#64748b", fontSize: 11, textAlign: "center", marginTop: 6, letterSpacing: "0.04em" }}>
                {focusMessage}
              </p>
            </Glass>
          </FadeIn>

          <FadeIn delay={200}>
            <Glass className="p-4">
              <div style={{ color: "#94a3b8", fontSize: 11, fontWeight: 700, letterSpacing: "0.12em", marginBottom: 12 }}>
                WORKSPACE RESOURCES
              </div>
              {sessionItems.length === 0 ? (
                <p style={{ color: "#475569", fontSize: 11, textAlign: "center", padding: "12px 0" }}>
                  {current?.isActive
                    ? "No resources pinned for this block."
                    : "Start a focus block to load assigned tools."}
                </p>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {sessionItems.map((item) => (
                    <ResourceRow key={`${item.resourceType}-${item.resourceValue}`} item={item} />
                  ))}
                </div>
              )}
              <button
                className="glow-cyan"
                onClick={() => void handleResumeWorkspace()}
                style={{
                  width: "100%", marginTop: 14, padding: "10px 0",
                  background: "linear-gradient(135deg, rgba(6,182,212,0.25), rgba(168,85,247,0.15))",
                  border: "1px solid rgba(6,182,212,0.4)",
                  borderRadius: 10,
                  color: "#06b6d4",
                  fontSize: 13, fontWeight: 700,
                  fontFamily: "'Rajdhani', sans-serif", letterSpacing: "0.08em",
                  cursor: "pointer",
                  display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
                }}
              >
                <Play size={13} fill="#06b6d4" />
                Resume Workspace
              </button>
            </Glass>
          </FadeIn>
        </div>

        {/* CENTER COLUMN */}
        <FadeIn delay={0}>
          <Glass style={{
            display: "flex", flexDirection: "column", alignItems: "center",
            justifyContent: "center", padding: "28px 24px",
            height: "100%",
            background: "rgba(5,12,30,0.5)",
            boxShadow: "0 0 60px rgba(6,182,212,0.08), 0 0 120px rgba(168,85,247,0.06), inset 0 1px 0 rgba(255,255,255,0.07)",
          }}>
            <div style={{ color: "#64748b", fontSize: 11, letterSpacing: "0.2em", marginBottom: 8, fontFamily: "'Rajdhani', sans-serif" }}>CURRENT TASK</div>
            <div style={{
              color: "#fff", fontSize: 24, fontWeight: 900, textAlign: "center",
              fontFamily: "'Orbitron', monospace", letterSpacing: "0.06em",
              textShadow: "0 0 30px rgba(255,255,255,0.4)", marginBottom: 16,
            }}>
              {taskTitleLines.map((line, i) => (
                <span key={i}>{line}{i < taskTitleLines.length - 1 && <br />}</span>
              ))}
            </div>

            <div style={{
              padding: "4px 14px", borderRadius: 20,
              background: "rgba(6,182,212,0.15)", border: "1px solid rgba(6,182,212,0.35)",
              color: "#06b6d4", fontSize: 10, fontWeight: 700, letterSpacing: "0.15em",
              display: "flex", alignItems: "center", gap: 6, marginBottom: 24,
            }}>
              <Zap size={10} fill="#06b6d4" />
              {modeLabel}
            </div>

            {current?.timeRange && (
              <div style={{ color: "#475569", fontSize: 11, marginBottom: 12, letterSpacing: "0.06em" }}>
                {current.timeRange}
              </div>
            )}

            <div style={{ position: "relative", marginBottom: 24 }}>
              <svg width={300} height={300} style={{ position: "absolute", inset: "-20px", width: "calc(100% + 40px)", height: "calc(100% + 40px)", pointerEvents: "none" }}>
                <defs>
                  <linearGradient id="outerGlow" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#06b6d4" stopOpacity="0.3" />
                    <stop offset="100%" stopColor="#a855f7" stopOpacity="0.3" />
                  </linearGradient>
                </defs>
                <circle cx="50%" cy="50%" r="48%" fill="none" stroke="url(#outerGlow)" strokeWidth="1" strokeDasharray="4 8" />
              </svg>

              <Ring pct={timerPct} size={240} stroke={12} color="#06b6d4" glow="#06b6d4" bg="rgba(6,182,212,0.06)">
                <div style={{ textAlign: "center" }}>
                  <div
                    className="timer-glow"
                    style={{
                      color: "#fff", fontSize: 42, fontWeight: 900,
                      fontFamily: "'Share Tech Mono', monospace",
                      letterSpacing: "0.05em", lineHeight: 1,
                    }}
                  >
                    {current?.isActive ? sessionTime : "00:00:00"}
                  </div>
                </div>
              </Ring>
            </div>

            <button
              onClick={() => setPaused((p) => !p)}
              style={{
                width: 52, height: 52, borderRadius: "50%",
                background: "rgba(255,255,255,0.07)",
                border: "2px solid rgba(255,255,255,0.2)",
                display: "flex", alignItems: "center", justifyContent: "center",
                cursor: "pointer",
                transition: "all 0.2s",
                boxShadow: "0 0 20px rgba(6,182,212,0.2)",
              }}
            >
              {paused ? <Play size={20} color="#fff" fill="#fff" /> : <Pause size={20} color="#fff" fill="#fff" />}
            </button>
          </Glass>
        </FadeIn>

        {/* RIGHT COLUMN */}
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <FadeIn delay={150}>
            <Glass className="p-4">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
                <div style={{ color: "#94a3b8", fontSize: 11, fontWeight: 700, letterSpacing: "0.12em" }}>UPCOMING SCHEDULE</div>
                <Calendar size={14} color="#06b6d4" />
              </div>
              {schedule.length === 0 ? (
                <p style={{ color: "#475569", fontSize: 11, textAlign: "center", padding: "16px 0" }}>
                  No schedule for today. Generate one via AI onboarding.
                </p>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                  {schedule.map((item) => (
                    <div key={item.scheduleId} style={{
                      padding: "10px 10px",
                      borderRadius: 8,
                      background: item.status === "current" ? "rgba(6,182,212,0.08)" : item.status === "next" ? "rgba(168,85,247,0.06)" : "transparent",
                      borderLeft: `2px solid ${item.status === "current" ? "#06b6d4" : item.status === "next" ? "#a855f7" : "transparent"}`,
                      marginBottom: 4,
                    }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                        <div>
                          {item.status === "current" && (
                            <div style={{ display: "flex", alignItems: "center", gap: 5, marginBottom: 3 }}>
                              <PulseDot color="#22c55e" />
                              <span style={{ color: "#22c55e", fontSize: 10, letterSpacing: "0.1em", fontWeight: 700 }}>Current</span>
                            </div>
                          )}
                          {item.status === "next" && (
                            <div style={{ color: "#a855f7", fontSize: 10, letterSpacing: "0.1em", fontWeight: 700, marginBottom: 3 }}>Next</div>
                          )}
                          <div style={{ color: item.status === "current" ? "#fff" : "#cbd5e1", fontSize: 13, fontWeight: 700 }}>{item.task}</div>
                          <div style={{ color: "#475569", fontSize: 10, marginTop: 2 }}>{item.time}</div>
                        </div>
                        {item.remaining && (
                          <div style={{ textAlign: "right" }}>
                            <div style={{ color: "#06b6d4", fontSize: 12, fontFamily: "'Share Tech Mono', monospace", fontWeight: 700 }}>{item.remaining}</div>
                            <div style={{ color: "#475569", fontSize: 9, letterSpacing: "0.08em" }}>remaining</div>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Glass>
          </FadeIn>

          <FadeIn delay={250}>
            <div
              style={{ cursor: "pointer" }}
              onClick={handleToggleHealthSettings}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  handleToggleHealthSettings();
                }
              }}
            >
            <Glass className="p-4">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                  <Activity size={13} color="#06b6d4" />
                  <span style={{ color: "#94a3b8", fontSize: 11, fontWeight: 700, letterSpacing: "0.12em" }}>PC HEALTH</span>
                </div>
                <div style={{ textAlign: "right" }}>
                  <div style={{ color: "#475569", fontSize: 10 }}>Last checked: {lastChecked}</div>
                  <div style={{ color: "#334155", fontSize: 9, marginTop: 2 }}>
                    Every {formatPollInterval(healthPollIntervalMinutes)} · click to configure
                  </div>
                </div>
              </div>
              <div style={{ display: "flex", justifyContent: "space-around", marginBottom: 14 }}>
                <HealthRing pct={cpuPct} label="CPU" color="#06b6d4" />
                <HealthRing pct={ramPct} label="RAM" color="#a855f7" />
                <HealthRing pct={diskPct} label="DISK" color="#f59e0b" />
                <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 1 }}>
                  <Ring pct={100} size={72} stroke={6} color="#22c55e" glow="#22c55e" bg="#1e293b">
                    <span style={{ color: "#22c55e", fontFamily: "'Orbitron', monospace", fontSize: 10, fontWeight: 700 }}>{uptimeLabel}</span>
                  </Ring>
                  <span style={{ color: "#94a3b8", fontSize: 11, letterSpacing: "0.08em", fontFamily: "'Rajdhani', sans-serif" }}>UPTIME</span>
                </div>
              </div>

              {showHealthSettings && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  style={{
                    marginBottom: 14, padding: "12px 14px", borderRadius: 10,
                    background: "rgba(6,182,212,0.06)", border: "1px solid rgba(6,182,212,0.18)",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                    <span style={{ color: "#cbd5e1", fontSize: 11, fontWeight: 700 }}>Check interval</span>
                    <span style={{ color: "#06b6d4", fontSize: 12, fontFamily: "'Orbitron', monospace", fontWeight: 700 }}>
                      {formatPollInterval(draftPollMinutes)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={healthPollMinMinutes}
                    max={healthPollMaxMinutes}
                    step={1}
                    value={draftPollMinutes}
                    onChange={(e) => setDraftPollMinutes(Number(e.target.value))}
                    style={{ width: "100%", accentColor: "#06b6d4", cursor: "pointer" }}
                  />
                  <div style={{ display: "flex", justifyContent: "space-between", marginTop: 4, marginBottom: 10 }}>
                    <span style={{ color: "#475569", fontSize: 9 }}>{healthPollMinMinutes} min</span>
                    <span style={{ color: "#475569", fontSize: 9 }}>{healthPollMaxMinutes} min (1h 30m)</span>
                  </div>
                  <div style={{ display: "flex", gap: 8 }}>
                    <button
                      onClick={() => void handleSaveHealthPoll()}
                      disabled={savingPoll || draftPollMinutes === healthPollIntervalMinutes}
                      style={{
                        flex: 1, padding: "7px 10px", borderRadius: 7, cursor: savingPoll ? "wait" : "pointer",
                        background: "rgba(6,182,212,0.18)", border: "1px solid rgba(6,182,212,0.35)",
                        color: "#06b6d4", fontSize: 10, fontWeight: 700, opacity: draftPollMinutes === healthPollIntervalMinutes ? 0.5 : 1,
                      }}
                    >
                      {savingPoll ? "Saving…" : "Save interval"}
                    </button>
                    <button
                      onClick={() => void refreshHealth()}
                      style={{
                        padding: "7px 12px", borderRadius: 7, cursor: "pointer",
                        background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.1)",
                        color: "#e2e8f0", fontSize: 10, fontWeight: 700,
                      }}
                    >
                      Refresh now
                    </button>
                  </div>
                </div>
              )}

              {highMemory && (
                <div style={{
                  display: "flex", alignItems: "center", justifyContent: "space-between",
                  padding: "10px 12px", borderRadius: 8,
                  background: "rgba(245,158,11,0.08)", border: "1px solid rgba(245,158,11,0.2)",
                }}>
                  <div style={{ display: "flex", alignItems: "flex-start", gap: 8 }}>
                    <AlertTriangle size={14} color="#f59e0b" style={{ marginTop: 1, flexShrink: 0 }} />
                    <div>
                      <div style={{ color: "#fcd34d", fontSize: 11, fontWeight: 700 }}>High memory usage detected ({ramPct}%).</div>
                      <div style={{ color: "#92400e", fontSize: 10 }}>Consider closing unnecessary apps.</div>
                    </div>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleOptimizeHealth();
                    }}
                    style={{
                      padding: "5px 12px", borderRadius: 6, background: "rgba(255,255,255,0.06)",
                      border: "1px solid rgba(255,255,255,0.1)", color: "#e2e8f0",
                      fontSize: 10, fontWeight: 700, cursor: "pointer", whiteSpace: "nowrap",
                      fontFamily: "'Rajdhani', sans-serif", letterSpacing: "0.06em",
                    }}
                  >
                    Refresh Health
                  </button>
                </div>
              )}
            </Glass>
            </div>
          </FadeIn>
        </div>
      </div>

      {/* BOTTOM GRID */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 mt-3">
        <FadeIn delay={300}>
          <Glass className="p-4" style={{ height: "100%" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
              <div style={{ color: "#94a3b8", fontSize: 11, fontWeight: 700, letterSpacing: "0.12em" }}>PRODUCTIVITY TREND</div>
              <div style={{
                padding: "2px 10px", borderRadius: 6, background: "rgba(255,255,255,0.06)",
                border: "1px solid rgba(255,255,255,0.1)", color: "#94a3b8", fontSize: 10,
                display: "flex", alignItems: "center", gap: 4,
              }}>
                7 Days <ChevronDown size={10} />
              </div>
            </div>
            <div style={{ marginBottom: 8 }}>
              <MiniLineChart color="#06b6d4" data={trendScores.length ? trendScores : [focusScore]} />
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
              {(trendLabels.length ? trendLabels : ["—", "—", "—", "—", "—", "—", "—"]).map((d) => (
                <span key={d} style={{ color: "#334155", fontSize: 8 }}>{d}</span>
              ))}
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 8 }}>
              {[
                { label: "Avg Focus Score", value: String(productivity?.avgFocusScore ?? focusScore) },
                { label: "Focus Time Today", value: productivity?.totalFocusTime ?? "0m" },
                { label: "Tasks Completed", value: String(productivity?.tasksCompleted ?? 0) },
                { label: "Violations Today", value: String(productivity?.violationsToday ?? 0) },
              ].map(({ label, value }) => (
                <div key={label} style={{ padding: "8px 10px", borderRadius: 8, background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.05)" }}>
                  <div style={{ color: "#475569", fontSize: 9, letterSpacing: "0.06em", marginBottom: 3 }}>{label}</div>
                  <div style={{ color: "#fff", fontSize: 16, fontWeight: 700, fontFamily: "'Orbitron', monospace" }}>{value}</div>
                </div>
              ))}
            </div>
          </Glass>
        </FadeIn>

        <FadeIn delay={350}>
          <Glass className="p-4" style={{ height: "100%" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <div style={{ color: "#94a3b8", fontSize: 11, fontWeight: 700, letterSpacing: "0.12em" }}>ENFORCEMENT LOG</div>
            </div>
            {violations.length === 0 ? (
              <p style={{ color: "#475569", fontSize: 11, textAlign: "center", padding: "24px 0" }}>
                No violations logged yet today.
              </p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                {violations.map((item) => (
                  <div key={item.id ?? `${item.site}-${item.time}`} className="enforce-row" style={{
                    display: "flex", alignItems: "center", gap: 8, padding: "8px 6px",
                    borderRadius: 8, cursor: "pointer", transition: "all 0.2s",
                  }}>
                    <div style={{ flexShrink: 0 }}>
                      {item.type === "blocked" && <XCircle size={14} color="#ef4444" />}
                      {item.type === "terminated" && <Ban size={14} color="#ef4444" />}
                      {item.type === "warning" && <AlertTriangle size={14} color="#f59e0b" />}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ color: item.type === "warning" ? "#fcd34d" : "#fca5a5", fontSize: 11, fontWeight: 700 }}>{item.label}</div>
                      <div style={{ color: "#475569", fontSize: 10, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{item.site}</div>
                    </div>
                    <div style={{ color: "#334155", fontSize: 10, flexShrink: 0 }}>{item.time}</div>
                  </div>
                ))}
              </div>
            )}
          </Glass>
        </FadeIn>

        <FadeIn delay={400}>
          <Glass className="p-4" style={{ height: "100%" }}>
            <div style={{ color: "#94a3b8", fontSize: 11, fontWeight: 700, letterSpacing: "0.12em", marginBottom: 12 }}>RECOMMENDED RESOURCES</div>
            {recommendedResources.length === 0 ? (
              <p style={{ color: "#475569", fontSize: 11, textAlign: "center", padding: "24px 0" }}>
                Resources appear when a focus block is active with assigned tools.
              </p>
            ) : (
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                {recommendedResources.slice(0, 4).map((item) => {
                  const { Icon, color } = resourceIcon(item.resourceType);
                  return (
                    <button key={`${item.resourceType}-${item.resourceValue}`} className="resource-card" style={{
                      padding: "14px 10px", borderRadius: 10, cursor: "default",
                      background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)",
                      display: "flex", flexDirection: "column", alignItems: "center", gap: 8,
                    }}>
                      <div style={{ width: 36, height: 36, borderRadius: 8, background: `${color}22`, display: "flex", alignItems: "center", justifyContent: "center", boxShadow: `0 0 12px ${color}44` }}>
                        <Icon size={18} color={color} />
                      </div>
                      <span style={{ color: "#cbd5e1", fontSize: 11, fontWeight: 700, letterSpacing: "0.04em", textAlign: "center" }}>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </Glass>
        </FadeIn>

        <FadeIn delay={450}>
          <Glass className="p-4" style={{ height: "100%" }}>
            <div style={{ color: "#94a3b8", fontSize: 11, fontWeight: 700, letterSpacing: "0.12em", marginBottom: 12 }}>TODAY&apos;S MISSION</div>
            <div style={{ display: "flex", justifyContent: "center", marginBottom: 16 }}>
              <div style={{ position: "relative" }}>
                <Ring pct={missionPct} size={110} stroke={10} color="#06b6d4" glow="#06b6d4" bg="rgba(6,182,212,0.08)">
                  <div style={{ textAlign: "center" }}>
                    <div style={{ color: "#fff", fontSize: 22, fontWeight: 900, fontFamily: "'Orbitron', monospace", textShadow: "0 0 15px #06b6d4" }}>{missionPct}%</div>
                    <div style={{ color: "#64748b", fontSize: 9, letterSpacing: "0.1em" }}>COMPLETE</div>
                  </div>
                </Ring>
              </div>
            </div>
            {missions.length === 0 ? (
              <p style={{ color: "#475569", fontSize: 11, textAlign: "center" }}>No missions scheduled for today.</p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {missions.map(({ label, done }) => (
                  <div key={label} style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 0" }}>
                    {done
                      ? <CheckCircle size={15} color="#22c55e" fill="rgba(34,197,94,0.15)" />
                      : <Circle size={15} color="#475569" />
                    }
                    <span style={{ color: done ? "#94a3b8" : "#e2e8f0", fontSize: 12, fontWeight: 600, textDecoration: done ? "line-through" : "none" }}>
                      {label}
                    </span>
                  </div>
                ))}
              </div>
            )}
            <div style={{
              marginTop: 14, padding: "8px 12px", borderRadius: 8,
              background: "rgba(234,179,8,0.08)", border: "1px solid rgba(234,179,8,0.2)",
              display: "flex", alignItems: "center", gap: 6,
            }}>
              <Zap size={12} color="#fbbf24" fill="#fbbf24" />
              <span style={{ color: "#fcd34d", fontSize: 11, fontWeight: 600 }}>{missionEncouragement}</span>
            </div>
          </Glass>
        </FadeIn>
      </div>
    </>
  );
}
