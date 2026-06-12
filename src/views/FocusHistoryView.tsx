import { useState, useMemo } from "react";
import { Clock, Target, CheckCircle, Trophy, Shield, Flame, Play, Calendar, BarChart3, TrendingUp, Brain, ChevronLeft, ChevronRight } from "lucide-react";
import { motion } from "framer-motion";
import { Ring, MiniSparkline } from "../components/shared";
import { useTelemetry } from "../context/TelemetryContext";
import { useAnimations } from "../context/AnimationContext";

interface FocusHistoryViewProps {
  onNavigate?: (view: string) => void;
  showDemo?: boolean;
}

const tabs = ["Overview", "Sessions", "Analytics", "Trends", "Achievements"];

const demoDailyFocus = [
  { label: "Mon", minutes: 270, hours: 4.5 },
  { label: "Tue", minutes: 372, hours: 6.2 },
  { label: "Wed", minutes: 228, hours: 3.8 },
  { label: "Thu", minutes: 480, hours: 8.0 },
  { label: "Fri", minutes: 330, hours: 5.5 },
  { label: "Sat", minutes: 432, hours: 7.2 },
  { label: "Sun", minutes: 408, hours: 6.8 },
];

const demoSessions = [
  { id: 1, task: "Deep Work: Architecture Design", startTime: "09:00", endTime: "11:15", dateStamp: "2026-05-26", status: "completed", duration: "2h 15m", score: 94, distractions: 1 },
  { id: 2, task: "Code Review & Refactoring", startTime: "11:30", endTime: "13:00", dateStamp: "2026-05-26", status: "completed", duration: "1h 30m", score: 88, distractions: 3 },
  { id: 3, task: "Database Optimization", startTime: "14:00", endTime: "15:45", dateStamp: "2026-05-26", status: "completed", duration: "1h 45m", score: 91, distractions: 0 },
  { id: 4, task: "API Integration Testing", startTime: "16:00", endTime: "17:30", dateStamp: "2026-05-25", status: "completed", duration: "1h 30m", score: 85, distractions: 4 },
  { id: 5, task: "UI Component Library", startTime: "08:30", endTime: "10:00", dateStamp: "2026-05-25", status: "completed", duration: "1h 30m", score: 92, distractions: 2 },
];

const demoCalendarActivity = [5, 8, 12, 15, 19, 22, 26];

const demoAchievements = [
  { title: "Deep Focus Master", desc: "Complete 30 deep focus sessions", current: 28, max: 30, color: "#8b5cf6", icon: Brain },
  { title: "Streak Champion", desc: "Maintain 7-day focus streak", current: 7, max: 7, color: "#22c55e", icon: Flame },
  { title: "Task Crusher", desc: "Complete 50 scheduled tasks", current: 42, max: 50, color: "#eab308", icon: CheckCircle },
  { title: "Distraction Free", desc: "Zero distractions in 20 sessions", current: 15, max: 20, color: "#06b6d4", icon: Shield },
];

function toTimeStr(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${h}h ${m}m`;
}

const histStagger = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { staggerChildren: 0.07, delayChildren: 0.03 } },
  static: { opacity: 1 },
} as const;
const histDropDown = {
  hidden: { y: -30, opacity: 0 },
  show: { y: 0, opacity: 1, transition: { type: "spring", stiffness: 100, damping: 15 } },
  static: { y: 0, opacity: 1 },
} as const;
const histSlideLeft = {
  hidden: { x: -40, opacity: 0 },
  show: { x: 0, opacity: 1, transition: { type: "spring", stiffness: 100, damping: 15 } },
  static: { x: 0, opacity: 1 },
} as const;
const histSlideRight = {
  hidden: { x: 40, opacity: 0 },
  show: { x: 0, opacity: 1, transition: { type: "spring", stiffness: 100, damping: 15 } },
  static: { x: 0, opacity: 1 },
} as const;

const glassStyle: React.CSSProperties = {
  background: "rgba(255,255,255,0.05)",
  backdropFilter: "blur(0.5px)",
  WebkitBackdropFilter: "blur(0.5px)",
  borderRadius: 14,
  border: "1px solid rgba(6,182,212,0.18)",
  boxShadow: "inset 0 1px 0 rgba(255,255,255,0.04)",
};

const sectionHeaderStyle: React.CSSProperties = {
  color: "var(--text-secondary, #94a3b8)",
  fontSize: 11,
  fontWeight: 700,
  letterSpacing: "0.12em",
  fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
};

export default function FocusHistoryView({ onNavigate, showDemo = false }: FocusHistoryViewProps) {
  const telemetry = useTelemetry();
  const { prefs } = useAnimations();
  const hAnim = prefs.globalMotion && prefs.historyMotion ? "show" : "static";
  const analytics = telemetry.analytics;
  const summary = telemetry.summary;

  const [activeTab, setActiveTab] = useState("Overview");
  const today = new Date();
  const [selectedDate, setSelectedDate] = useState(today.getDate());
  const [calendarMonth, setCalendarMonth] = useState(today.getMonth() + 1);
  const [calendarYear, setCalendarYear] = useState(today.getFullYear());
  const [chartRange, setChartRange] = useState("7 Days");

  const dailyFocus = useMemo(() => {
    if (showDemo) return demoDailyFocus;
    return analytics?.dailyFocus ?? [];
  }, [showDemo, analytics]);

  const sessions = useMemo(() => {
    if (showDemo) return demoSessions;
    return (analytics?.sessions ?? []).map((s: any) => ({
      ...s,
      duration: "—",
      score: 80,
      distractions: 0,
    }));
  }, [showDemo, analytics]);

  const isZeroState = useMemo(() => {
    if (showDemo) return false;
    const sessionsLength = analytics?.sessions?.length ?? 0;
    const tf = summary?.productivityStats?.totalFocusTime;
    return sessionsLength === 0 || !tf || tf === "0h" || tf === "0m";
  }, [showDemo, analytics, summary]);

  const totalFocusTime = useMemo(() => {
    if (showDemo) return "32h 45m";
    if (isZeroState) return "0 hrs focused";
    const tf = summary?.productivityStats?.totalFocusTime ?? "0 hrs focused";
    return tf === "0h" || tf === "0m" ? "0 hrs focused" : tf;
  }, [showDemo, summary, isZeroState]);

  const avgFocusScore = useMemo(() => {
    if (showDemo) return 86;
    if (isZeroState) return "No metrics recorded yet";
    return summary?.productivityStats?.avgFocusScore ?? 0;
  }, [showDemo, summary, isZeroState]);

  const totalSessions = useMemo(() => {
    if (showDemo) return 128;
    if (isZeroState) return 0;
    return analytics?.sessions?.length ?? 0;
  }, [showDemo, analytics, isZeroState]);

  const focusStreak = useMemo(() => {
    if (showDemo) return "15 Days";
    if (isZeroState) return "0 Days";
    return "—";
  }, [showDemo, isZeroState]);


  const calendarDays = useMemo(() => {
    const daysInMonth = new Date(calendarYear, calendarMonth, 0).getDate();
    const firstDay = new Date(calendarYear, calendarMonth - 1, 1).getDay();
    const days: (number | null)[] = [];
    for (let i = 0; i < firstDay; i++) days.push(null);
    for (let d = 1; d <= daysInMonth; d++) days.push(d);
    return days;
  }, [calendarMonth, calendarYear]);

  const selectedDaySummary = useMemo(() => {
    if (showDemo) {
      return { focusTime: "6h 30m", sessions: 4, tasks: "3/4", score: 86 };
    }
    const daySessions = (analytics?.sessions ?? []).filter(
      (s: any) => new Date(s.dateStamp).getDate() === selectedDate,
    );
    const totalMin = daySessions.reduce(
      (acc: number, s: any) => {
        if (s.startTime && s.endTime) {
          const [sh, sm] = s.startTime.split(":").map(Number);
          const [eh, em] = s.endTime.split(":").map(Number);
          return acc + (eh * 60 + em - (sh * 60 + sm));
        }
        return acc;
      },
      0,
    );
    return {
      focusTime: totalMin > 0 ? `${Math.floor(totalMin / 60)}h ${totalMin % 60}m` : "0h",
      sessions: daySessions.length,
      tasks: `${summary?.todayMission?.missions?.filter((m: any) => m.done).length ?? 0}/${summary?.todayMission?.missions?.length ?? 0}`,
      score: summary?.focusScore ?? 0,
    };
  }, [showDemo, analytics, selectedDate, summary]);

  const maxHours = useMemo(() => {
    return Math.max(1, ...dailyFocus.map((d: any) => d.hours ?? 0));
  }, [dailyFocus]);

  const handlePrevMonth = () => {
    if (calendarMonth === 1) { setCalendarMonth(12); setCalendarYear(calendarYear - 1); }
    else setCalendarMonth(calendarMonth - 1);
  };

  const handleNextMonth = () => {
    if (calendarMonth === 12) { setCalendarMonth(1); setCalendarYear(calendarYear + 1); }
    else setCalendarMonth(calendarMonth + 1);
  };

  const tabContent = () => {
    const showSideBySide = activeTab === "Overview";
    if (!showSideBySide) {
      return (
        <motion.div variants={histDropDown} initial={hAnim === "show" ? "hidden" : false} animate={hAnim}>
          <div style={{ color: "var(--text-muted, #64748b)", fontSize: 13, textAlign: "center", padding: "40px 0" }}>
            {activeTab} view — coming soon
          </div>
        </motion.div>
      );
    }

    return (
      <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 12 }}>
        {/* ── LEFT COLUMN ── */}
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {/* KPI Cards */}
          <motion.div variants={histDropDown} initial={hAnim === "show" ? "hidden" : false} animate={hAnim} style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 10 }}>
            {[
              {
                label: "Total Focus Time",
                value: totalFocusTime,
                trend: isZeroState ? null : "▲ 18%",
                trendColor: "#22c55e",
                color: "#06b6d4",
                icon: Clock,
                sparkData: isZeroState ? [0, 0, 0, 0, 0, 0, 0] : dailyFocus.map((d: any) => d.hours ?? 0)
              },
              {
                label: "Avg Focus Score",
                value: typeof avgFocusScore === "number" ? `${avgFocusScore}%` : avgFocusScore,
                trend: isZeroState ? null : "▲ 12%",
                trendColor: "#22c55e",
                color: "#a855f7",
                icon: Shield,
                sparkData: isZeroState ? [0, 0, 0, 0, 0, 0, 0] : [72, 78, 74, 80, 82, 86, typeof avgFocusScore === "number" ? avgFocusScore : 0]
              },
              {
                label: "Total Sessions",
                value: `${totalSessions}`,
                trend: isZeroState ? null : "▲ 24%",
                trendColor: "#22c55e",
                color: "#06b6d4",
                icon: Target,
                sparkData: isZeroState ? [0, 0, 0, 0, 0, 0, 0] : [20, 35, 42, 58, 72, 95, typeof totalSessions === "number" ? totalSessions : 0]
              },
              {
                label: "Focus Streak",
                value: focusStreak,
                trend: isZeroState ? null : "▲ 5%",
                trendColor: "#22c55e",
                color: "#22c55e",
                icon: Flame,
                sparkData: isZeroState ? [0, 0, 0, 0, 0, 0, 0] : [3, 5, 7, 9, 11, 13, 15]
              },
            ].map((card, i) => (
              <motion.div
                key={i}
                variants={histDropDown}
                initial="hidden"
                animate="show"
                style={{
                  ...glassStyle,
                  padding: 14,
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  position: "relative",
                  overflow: "hidden",
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.transform = "scale(1.02)";
                  e.currentTarget.style.boxShadow = `0 12px 40px rgba(0,0,0,0.35), 0 0 24px ${card.color}15, inset 0 1px 0 rgba(255,255,255,0.1)`;
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.transform = "scale(1)";
                  e.currentTarget.style.boxShadow = glassStyle.boxShadow as string;
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                  <div>
                    <div style={{ color: "var(--text-muted, #64748b)", fontSize: 10, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", marginBottom: 4 }}>{card.label}</div>
                    <div style={{ color: "var(--text-white, #fff)", fontSize: 18, fontWeight: 900, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.02em" }}>{card.value}</div>
                    {card.trend && <div style={{ color: card.trendColor, fontSize: 11, fontWeight: 600, marginTop: 2 }}>{card.trend}</div>}
                  </div>
                  <div style={{ opacity: 0.2 }}>
                    <card.icon size={28} color={card.color} />
                  </div>
                </div>
                <div style={{ marginTop: 8, height: 24 }}>
                  <MiniSparkline data={card.sparkData} color={card.color} />
                </div>
                <div
                  style={{
                    position: "absolute",
                    bottom: 0,
                    left: 0,
                    right: 0,
                    height: 2,
                    background: `linear-gradient(90deg, transparent, ${card.color}, transparent)`,
                    opacity: 0.4,
                  }}
                />
              </motion.div>
            ))}
          </motion.div>

          {/* Bar Chart */}
          <motion.div variants={histSlideLeft} initial={hAnim === "show" ? "hidden" : false} animate={hAnim}>
          <motion.div variants={histSlideLeft} initial="hidden" animate="show" className="dashboard-card" style={{ ...glassStyle, padding: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <BarChart3 size={14} color="#06b6d4" />
                <span style={sectionHeaderStyle}>FOCUS TIME OVERVIEW</span>
              </div>
              <select
                value={chartRange}
                onChange={(e) => setChartRange(e.target.value)}
                style={{
                  background: "rgba(255,255,255,0.05)",
                  border: "1px solid rgba(255,255,255,0.1)",
                  borderRadius: 8,
                  color: "var(--text-secondary, #94a3b8)",
                  fontSize: 11,
                  padding: "4px 10px",
                  fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                <option value="7 Days">7 Days</option>
                <option value="14 Days">14 Days</option>
                <option value="30 Days">30 Days</option>
              </select>
            </div>
            {dailyFocus.length > 0 ? (
              <div style={{ display: "flex", alignItems: "flex-end", gap: 8, height: 150, paddingTop: 16 }}>
                {dailyFocus.map((day: any, i: number) => {
                  const hours = day.hours ?? 0;
                  const pct = maxHours > 0 ? (hours / maxHours) * 100 : 0;
                  const displayTime = day.minutes ? toTimeStr(day.minutes) : `${hours.toFixed(1)}h`;
                  return (
                    <div key={i} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 4, height: "100%", justifyContent: "flex-end" }}>
                      <span style={{ color: "#cbd5e1", fontSize: 9, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", fontWeight: 700 }}>{displayTime}</span>
                      <div
                        style={{
                          width: "100%",
                          maxWidth: 36,
                          borderRadius: "6px 6px 0 0",
                          height: `${Math.max(pct, 3)}%`,
                          background: "linear-gradient(180deg, #06b6d4 0%, #a855f7 100%)",
                          transition: "height 0.5s ease",
                          boxShadow: "0 0 12px rgba(6,182,212,0.25)",
                          position: "relative",
                        }}
                      >
                        <div
                          style={{
                            position: "absolute",
                            top: 0,
                            left: 0,
                            right: 0,
                            height: "40%",
                            background: "linear-gradient(180deg, rgba(255,255,255,0.15), transparent)",
                            borderRadius: "6px 6px 0 0",
                          }}
                        />
                      </div>
                      <span style={{ color: "var(--text-muted, #475569)", fontSize: 9, fontWeight: 600, marginTop: 2 }}>{day.label}</span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div style={{ height: 150, display: "flex", alignItems: "center", justifyContent: "center", color: "var(--text-muted, #475569)", fontSize: 12 }}>
                No focus data available
              </div>
            )}
          </motion.div>
          </motion.div>

          {/* Recent Sessions */}
          <motion.div variants={histSlideLeft} initial={hAnim === "show" ? "hidden" : false} animate={hAnim}>
          <motion.div variants={histSlideLeft} initial="hidden" animate="show" className="dashboard-card" style={{ ...glassStyle, padding: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <Clock size={14} color="#a855f7" />
                <span style={sectionHeaderStyle}>RECENT FOCUS SESSIONS</span>
              </div>
              <span style={{ color: "var(--text-muted, #475569)", fontSize: 10, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>{sessions.length} total</span>
            </div>
            <div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "28px 1fr 1fr 1.5fr 1fr 1fr",
                  gap: 8,
                  padding: "6px 10px",
                  color: "var(--text-muted, #475569)",
                  fontSize: 10,
                  fontWeight: 700,
                  letterSpacing: "0.06em",
                  textTransform: "uppercase",
                  borderBottom: "1px solid rgba(255,255,255,0.05)",
                }}
              >
                <span />
                <span>Date</span>
                <span>Duration</span>
                <span>Task</span>
                <span>Score</span>
                <span>Distract</span>
              </div>
              {sessions.slice(0, 5).map((s: any, i: number) => (
                <div
                  key={s.id ?? i}
                  style={{
                    display: "grid",
                    gridTemplateColumns: "28px 1fr 1fr 1.5fr 1fr 1fr",
                    gap: 8,
                    padding: "8px 10px",
                    alignItems: "center",
                    borderBottom: "1px solid rgba(255,255,255,0.05)",
                    transition: "background 0.2s ease",
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(255,255,255,0.03)"; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
                >
                  <button
                    style={{
                      background: "none",
                      border: "1.5px solid rgba(255,255,255,0.2)",
                      borderRadius: "50%",
                      width: 24,
                      height: 24,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      cursor: "pointer",
                      padding: 0,
                      color: "var(--text-secondary, #94a3b8)",
                      transition: "all 0.2s ease",
                    }}
                    onMouseEnter={(e) => { e.currentTarget.style.borderColor = "#06b6d4"; e.currentTarget.style.color = "#06b6d4"; }}
                    onMouseLeave={(e) => { e.currentTarget.style.borderColor = "rgba(255,255,255,0.2)"; e.currentTarget.style.color = "#94a3b8"; }}
                    onClick={() => {}}
                  >
                    <Play size={10} fill="currentColor" />
                  </button>
                  <span style={{ color: "var(--text-secondary, #94a3b8)", fontSize: 11, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>{s.dateStamp}</span>
                  <span style={{ color: "var(--text-primary, #e2e8f0)", fontSize: 11, fontWeight: 600 }}>{s.duration}</span>
                  <span style={{ color: "var(--text-primary, #e2e8f0)", fontSize: 11, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{s.task}</span>
                  <span style={{
                    color: (s.score ?? 0) >= 85 ? "#22c55e" : (s.score ?? 0) >= 70 ? "#eab308" : "#ef4444",
                    fontSize: 12,
                    fontWeight: 700,
                    fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                  }}>
                    {s.score ?? "—"}%
                  </span>
                  <div>
                    <span
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        minWidth: 22,
                        height: 22,
                        borderRadius: 12,
                        padding: "0 6px",
                        fontSize: 10,
                        fontWeight: 700,
                        color: (s.distractions ?? 0) <= 2 ? "#22c55e" : "#ef4444",
                        background: (s.distractions ?? 0) <= 2 ? "rgba(34,197,94,0.15)" : "rgba(239,68,68,0.15)",
                      }}
                    >
                      {s.distractions ?? 0}
                    </span>
                  </div>
                </div>
              ))}
            </div>
            <button
              style={{
                width: "100%",
                marginTop: 12,
                padding: "8px 0",
                background: "none",
                border: "1px solid rgba(6,182,212,0.18)",
                borderRadius: 10,
                color: "#06b6d4",
                fontSize: 12,
                fontWeight: 700,
                letterSpacing: "0.04em",
                cursor: "pointer",
                transition: "all 0.2s ease",
              }}
              onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(6,182,212,0.08)"; e.currentTarget.style.borderColor = "rgba(6,182,212,0.3)"; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = "none"; e.currentTarget.style.borderColor = "rgba(255,255,255,0.08)"; }}
              onClick={() => onNavigate?.("history")}
            >
              View All Sessions &gt;
            </button>
          </motion.div>
          </motion.div>
        </div>

        {/* ── RIGHT COLUMN ── */}
        <motion.div variants={histSlideRight} initial={hAnim === "show" ? "hidden" : false} animate={hAnim} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {/* Calendar */}
          <motion.div variants={histSlideRight} initial="hidden" animate="show" className="dashboard-card" style={{ ...glassStyle, padding: 14 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14 }}>
              <Calendar size={14} color="#06b6d4" />
              <span style={sectionHeaderStyle}>CALENDAR VIEW</span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <button
                style={{ background: "none", border: "none", color: "var(--text-muted, #64748b)", cursor: "pointer", padding: 4, display: "flex", alignItems: "center", borderRadius: 6, transition: "all 0.2s" }}
                onMouseEnter={(e) => { e.currentTarget.style.color = "#06b6d4"; e.currentTarget.style.background = "rgba(6,182,212,0.1)"; }}
                onMouseLeave={(e) => { e.currentTarget.style.color = "#64748b"; e.currentTarget.style.background = "none"; }}
                onClick={handlePrevMonth}
              >
                <ChevronLeft size={16} />
              </button>
              <span style={{ color: "var(--text-primary, #e2e8f0)", fontSize: 13, fontWeight: 700, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.06em" }}>
                {new Date(calendarYear, calendarMonth - 1).toLocaleString("en-US", { month: "long" })} {calendarYear}
              </span>
              <button
                style={{ background: "none", border: "none", color: "var(--text-muted, #64748b)", cursor: "pointer", padding: 4, display: "flex", alignItems: "center", borderRadius: 6, transition: "all 0.2s" }}
                onMouseEnter={(e) => { e.currentTarget.style.color = "#06b6d4"; e.currentTarget.style.background = "rgba(6,182,212,0.1)"; }}
                onMouseLeave={(e) => { e.currentTarget.style.color = "#64748b"; e.currentTarget.style.background = "none"; }}
                onClick={handleNextMonth}
              >
                <ChevronRight size={16} />
              </button>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 2 }}>
              {["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"].map((d) => (
                <div key={d} style={{ textAlign: "center", color: "var(--text-muted, #475569)", fontSize: 9, fontWeight: 700, letterSpacing: "0.06em", padding: "4px 0" }}>{d}</div>
              ))}
              {calendarDays.map((d, i) => {
                const isSelected = d === selectedDate;
                const hasActivity = d !== null && (showDemo ? demoCalendarActivity : []).includes(d);
                return (
                  <button
                    key={i}
                    disabled={d === null}
                    onClick={() => d !== null && setSelectedDate(d)}
                    style={{
                      textAlign: "center",
                      padding: "6px 0",
                      borderRadius: 8,
                      border: isSelected ? "1px solid #06b6d4" : "none",
                      background: isSelected ? "rgba(6,182,212,0.2)" : "none",
                      color: d === null ? "transparent" : isSelected ? "#06b6d4" : "#cbd5e1",
                      fontSize: 12,
                      fontWeight: isSelected ? 800 : 500,
                      fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                      cursor: d === null ? "default" : "pointer",
                      position: "relative",
                      transition: "all 0.2s ease",
                      boxShadow: isSelected ? "0 0 16px rgba(6,182,212,0.3)" : "none",
                      lineHeight: 1,
                    }}
                    onMouseEnter={(e) => {
                      if (d !== null && !isSelected) {
                        e.currentTarget.style.background = "rgba(255,255,255,0.05)";
                      }
                    }}
                    onMouseLeave={(e) => {
                      if (d !== null && !isSelected) {
                        e.currentTarget.style.background = "none";
                      }
                    }}
                  >
                    {d}
                    {hasActivity && (
                      <span
                        style={{
                          display: "block",
                          width: 4,
                          height: 4,
                          borderRadius: "50%",
                          background: "#06b6d4",
                          margin: "3px auto 0",
                          boxShadow: "0 0 4px #06b6d4",
                        }}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </motion.div>

          {/* Day Summary */}
          <motion.div variants={histSlideRight} initial="hidden" animate="show" className="dashboard-card" style={{ ...glassStyle, padding: 14 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14 }}>
              <TrendingUp size={14} color="#22c55e" />
              <span style={sectionHeaderStyle}>DAY SUMMARY — {selectedDate} {new Date(calendarYear, calendarMonth - 1).toLocaleString("en-US", { month: "short" })} {calendarYear}</span>
            </div>
            <div style={{ display: "flex", gap: 16, alignItems: "center" }}>
              <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 10 }}>
                {[
                  { icon: Clock, label: "Focus Time", value: selectedDaySummary.focusTime, color: "#06b6d4" },
                  { icon: Target, label: "Sessions", value: `${selectedDaySummary.sessions}`, color: "#a855f7" },
                  { icon: CheckCircle, label: "Tasks", value: selectedDaySummary.tasks, color: "#22c55e" },
                  { icon: Shield, label: "Focus Score", value: `${selectedDaySummary.score}%`, color: "#eab308" },
                ].map((item, i) => (
                  <div key={i} style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <div
                      style={{
                        width: 30,
                        height: 30,
                        borderRadius: 8,
                        background: `${item.color}15`,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <item.icon size={14} color={item.color} />
                    </div>
                    <span style={{ color: "var(--text-secondary, #94a3b8)", fontSize: 12, fontWeight: 600, flex: 1 }}>{item.label}</span>
                    <span style={{ color: "var(--text-primary, #e2e8f0)", fontSize: 13, fontWeight: 700, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>{item.value}</span>
                  </div>
                ))}
              </div>
              <div style={{ flexShrink: 0, display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
                <Ring pct={selectedDaySummary.score} size={80} stroke={7} color="#06b6d4" glow="#06b6d4">
                  <span style={{ color: "#22c55e", fontSize: 16, fontWeight: 900, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>{selectedDaySummary.score}%</span>
                </Ring>
                <span
                  style={{
                    color: "#22c55e",
                    fontSize: 10,
                    fontWeight: 700,
                    letterSpacing: "0.04em",
                  }}
                >
                  {selectedDaySummary.score >= 80 ? "Excellent" : selectedDaySummary.score >= 60 ? "Good" : "Needs Work"}
                </span>
              </div>
            </div>
          </motion.div>

          {/* Achievements */}
          <motion.div variants={histSlideRight} initial="hidden" animate="show" className="dashboard-card" style={{ ...glassStyle, padding: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <Trophy size={14} color="#eab308" />
                <span style={sectionHeaderStyle}>ACHIEVEMENTS</span>
              </div>
              <button
                style={{ background: "none", border: "none", color: "#06b6d4", fontSize: 10, fontWeight: 700, cursor: "pointer", letterSpacing: "0.04em", padding: 0 }}
                onClick={() => onNavigate?.("history")}
              >
                View All &gt;
              </button>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {(showDemo ? demoAchievements : []).map((ach, i) => {
                const complete = ach.current >= ach.max;
                const pct = Math.min(100, Math.round((ach.current / ach.max) * 100));
                return (
                  <div key={i} style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <div
                      style={{
                        width: 30,
                        height: 30,
                        borderRadius: 10,
                        background: `${ach.color}20`,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        flexShrink: 0,
                      }}
                    >
                      <ach.icon size={16} color={ach.color} />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <span style={{ color: "var(--text-primary, #e2e8f0)", fontSize: 12, fontWeight: 700 }}>{ach.title}</span>
                        <span style={{
                          color: complete ? "#22c55e" : "#94a3b8",
                          fontSize: 11,
                          fontWeight: 700,
                          fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                        }}>
                          {ach.current}/{ach.max}{complete ? " ✔" : ""}
                        </span>
                      </div>
                      <span style={{ color: "var(--text-muted, #64748b)", fontSize: 10, display: "block", marginBottom: 4 }}>{ach.desc}</span>
                      <div
                        style={{
                          width: "100%",
                          height: 4,
                          borderRadius: 2,
                          background: "rgba(8,12,24,0.15)",
                          overflow: "hidden",
                        }}
                      >
                        <div
                          style={{
                            width: `${pct}%`,
                            height: "100%",
                            borderRadius: 2,
                            background: `linear-gradient(90deg, ${ach.color}, ${ach.color}88)`,
                            transition: "width 0.8s ease",
                            boxShadow: `0 0 6px ${ach.color}40`,
                          }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </motion.div>
        </motion.div>
      </div>
    );
  };

  return (
    <motion.div variants={histStagger} initial={hAnim === "show" ? "hidden" : false} animate={hAnim}>
      <div style={{ display: "flex", flexDirection: "column", gap: 12, padding: "0 4px" }}>
        {/* Header */}
        <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 4 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: 10,
                background: "linear-gradient(135deg, #06b6d4, #a855f7)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                boxShadow: "0 0 20px rgba(6,182,212,0.3)",
              }}
            >
              <BarChart3 size={18} color="#fff" />
            </div>
            <div>
              <h1
                style={{
                  color: "var(--text-white, #fff)",
                  fontSize: 18,
                  fontWeight: 900,
                  fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                  letterSpacing: "0.08em",
                  margin: 0,
                  lineHeight: 1.2,
                }}
              >
                FOCUS HISTORY
              </h1>
              <p style={{ color: "var(--text-muted, #64748b)", fontSize: 11, margin: 0, fontWeight: 500 }}>
                Track your focus sessions, productivity and deep work progress
              </p>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div
          style={{
            display: "flex",
            gap: 0,
            borderBottom: "1px solid rgba(255,255,255,0.06)",
          }}
        >
          {tabs.map((tab) => {
            const isActive = activeTab === tab;
            return (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                style={{
                  background: "none",
                  border: "none",
                  padding: "10px 20px",
                  color: isActive ? "#06b6d4" : "#64748b",
                  fontSize: 12,
                  fontWeight: 700,
                  letterSpacing: "0.06em",
                  fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                  cursor: "pointer",
                  borderBottom: isActive ? "2px solid #06b6d4" : "2px solid transparent",
                  transition: "all 0.2s ease",
                  textTransform: "uppercase",
                }}
                onMouseEnter={(e) => {
                  if (!isActive) e.currentTarget.style.color = "#94a3b8";
                }}
                onMouseLeave={(e) => {
                  if (!isActive) e.currentTarget.style.color = "#64748b";
                }}
              >
                {tab}
              </button>
            );
          })}
        </div>

        {/* Tab Content */}
        {tabContent()}
      </div>
    </motion.div>
  );
}
