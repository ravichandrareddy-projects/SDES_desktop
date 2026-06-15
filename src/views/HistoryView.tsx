import { useState, useMemo } from "react";
import {
  History, Clock, CheckCircle, Trophy, Shield, Target, Flame,
} from "lucide-react";
import { Glass, Ring, FadeIn, MiniSparkline } from "../components/shared";
import { useTelemetry } from "../context/TelemetryContext";

const periodTabs = ["All History", "Today", "Last 7 Days"] as const;

export default function HistoryView() {
  const { analytics, summary, violations, loading } = useTelemetry();
  const [activeTab, setActiveTab] = useState<typeof periodTabs[number]>("All History");

  const stats = summary?.productivityStats;

  const filteredSessions = useMemo(() => {
    const sessions = analytics?.sessions ?? [];
    if (activeTab === "All History") return sessions;
    const now = new Date();
    const today = now.toISOString().slice(0, 10);
    if (activeTab === "Today") return sessions.filter((s: { dateStamp: string }) => s.dateStamp === today);
    const weekAgo = new Date(now.getTime() - 7 * 86400000).toISOString().slice(0, 10);
    return sessions.filter((s: { dateStamp: string }) => s.dateStamp >= weekAgo);
  }, [analytics, activeTab]);

  const dailyFocus = analytics?.dailyFocus ?? [];
  const maxHours = Math.max(1, ...dailyFocus.map((d: { hours: number }) => d.hours));

  if (loading) {
    return (
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100%", color: "var(--text-muted, #64748b)" }}>
        Loading history…
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {/* Header */}
      <FadeIn delay={0}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <h2 style={{ color: "#fff", fontSize: 20, fontWeight: 700, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.06em" }}>Focus History</h2>
            <div 
              className="sdes-glass" 
              style={{ 
                display: "flex", 
                gap: 4, 
                padding: "4px 8px", 
              }}
            >
              {periodTabs.map(tab => (
                <button key={tab} className={`sdes-tab ${activeTab === tab ? "active" : ""}`} onClick={() => setActiveTab(tab)}>{tab}</button>
              ))}
            </div>
          </div>
        </div>
      </FadeIn>

      {/* Stats Row */}
      <FadeIn delay={50}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12 }}>
          {[
            { label: "Total Focus Time", value: stats?.totalFocusTime ?? "0h", color: "#06b6d4", sparkData: dailyFocus.map((d: { hours: number }) => d.hours) },
            { label: "Total Sessions", value: filteredSessions.length, color: "#a855f7", sparkData: dailyFocus.map((_: unknown, i: number) => i + 1) },
            { label: "Avg Focus Score", value: stats?.avgFocusScore ?? 0, color: "#22c55e", showRing: true },
            { label: "Violations Today", value: stats?.violationsToday ?? 0, color: "#ef4444", sparkData: [1, 2, 0, 1, 0, 3, stats?.violationsToday ?? 0] },
          ].map((stat, i) => (
            <Glass key={i} className="p-4 stat-card">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div>
                  <div style={{ color: "var(--text-muted, #64748b)", fontSize: 10, letterSpacing: "0.08em", fontWeight: 700, textTransform: "uppercase", marginBottom: 6 }}>{stat.label}</div>
                  <div style={{ color: stat.color, fontSize: 28, fontWeight: 900, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>{stat.value}</div>
                </div>
                {stat.showRing ? (
                  <Ring pct={Number(stat.value)} size={50} stroke={5} color={stat.color} bg={`${stat.color}15`}>
                    <span style={{ color: stat.color, fontSize: 11, fontWeight: 900, fontFamily: "'Orbitron'" }}>{stat.value}</span>
                  </Ring>
                ) : stat.sparkData ? (
                  <div style={{ width: 80 }}>
                    <MiniSparkline data={stat.sparkData} color={stat.color} />
                  </div>
                ) : null}
              </div>
            </Glass>
          ))}
        </div>
      </FadeIn>

      {/* Main Grid */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        {/* 7-Day Focus Chart */}
        <FadeIn delay={100}>
          <Glass className="p-4">
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14 }}>
              <Clock size={14} color="#06b6d4" />
              <span className="section-header">7-DAY FOCUS</span>
            </div>
            {dailyFocus.length > 0 ? (
              <div style={{ display: "flex", alignItems: "flex-end", gap: 8, height: 160, padding: "0 4px" }}>
                {dailyFocus.map((day: { label: string; hours: number; minutes?: number }, i: number) => {
                  const pct = maxHours > 0 ? (day.hours / maxHours) * 100 : 0;
                  return (
                    <div key={i} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
                      <span style={{ color: "#94a3b8", fontSize: 10, fontFamily: "'Share Tech Mono'", fontWeight: 700 }}>
                        {day.hours.toFixed(1)}h
                      </span>
                      <div style={{
                        width: "100%", borderRadius: "6px 6px 0 0", minHeight: 4,
                        height: `${Math.max(pct, 3)}%`,
                        background: `linear-gradient(180deg, #06b6d4 0%, #a855f7 100%)`,
                        transition: "height 0.5s ease",
                        boxShadow: "0 0 8px rgba(6,182,212,0.2)",
                      }} />
                      <span style={{ color: "var(--text-muted, #64748b)", fontSize: 10, fontWeight: 600 }}>{day.label}</span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div style={{ height: 160, display: "flex", alignItems: "center", justifyContent: "center", color: "var(--text-muted, #475569)", fontSize: 12 }}>
                No daily focus data available
              </div>
            )}
          </Glass>
        </FadeIn>

        {/* Recent Sessions */}
        <FadeIn delay={150}>
          <Glass className="p-4">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <History size={14} color="#a855f7" />
                <span className="section-header">RECENT SESSIONS</span>
              </div>
              <span style={{ color: "var(--text-muted, #64748b)", fontSize: 10 }}>{filteredSessions.length} sessions</span>
            </div>
            <div style={{ maxHeight: 240, overflow: "auto" }} className="scrollbar-thin">
              {filteredSessions.length > 0 ? (
                <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  {filteredSessions.slice(0, 10).map((session: { id: number; task: string; dateStamp: string; startTime: string; endTime: string; status: string }, i: number) => (
                    <div key={i} className="table-row" style={{
                      display: "flex", justifyContent: "space-between", alignItems: "center",
                      padding: "10px 12px", borderRadius: 8,
                    }}>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ color: "#e2e8f0", fontSize: 13, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{session.task}</div>
                        <div style={{ color: "var(--text-muted, #475569)", fontSize: 10, marginTop: 2, fontFamily: "'Share Tech Mono'" }}>
                          {session.dateStamp} • {session.startTime} - {session.endTime}
                        </div>
                      </div>
                      <span style={{
                        padding: "2px 10px", borderRadius: 12, fontSize: 10, fontWeight: 700,
                        color: session.status === "completed" ? "#22c55e" : session.status === "break" ? "#f59e0b" : "#06b6d4",
                        background: session.status === "completed" ? "rgba(34,197,94,0.12)" : session.status === "break" ? "rgba(245,158,11,0.12)" : "rgba(6,182,212,0.12)",
                      }}>{session.status.toUpperCase()}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div style={{ textAlign: "center", padding: "40px 0", color: "var(--text-muted, #475569)", fontSize: 12 }}>
                  No sessions for this period
                </div>
              )}
            </div>
            {filteredSessions.length > 10 && (
              <button className="sdes-btn-ghost" style={{ width: "100%", marginTop: 8 }}>
                View All Sessions ({filteredSessions.length})
              </button>
            )}
          </Glass>
        </FadeIn>
      </div>

      {/* Achievements */}
      <FadeIn delay={200}>
        <Glass className="p-4">
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16 }}>
            <Trophy size={14} color="#f59e0b" />
            <span className="section-header">ACHIEVEMENTS (LIVE)</span>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12 }}>
            {[
              {
                label: "Focus Score",
                value: summary?.focusScore ?? 0,
                color: "#06b6d4",
                icon: Shield,
                sub: summary?.focusLabel ?? "—",
              },
              {
                label: "Violations Blocked",
                value: violations.length,
                color: "#ef4444",
                icon: Target,
                sub: violations.length === 0 ? "Clean Record!" : "Keep improving",
              },
              {
                label: "Mission Progress",
                value: `${summary?.todayMission?.percentComplete ?? 0}%`,
                color: "#22c55e",
                icon: CheckCircle,
                sub: `${summary?.todayMission?.missions?.filter((m: { done: boolean }) => m.done).length ?? 0} completed`,
              },
              {
                label: "Sessions Logged",
                value: (analytics?.sessions ?? []).length,
                color: "#a855f7",
                icon: Flame,
                sub: "Total sessions",
              },
            ].map((ach, i) => (
              <div key={i} className="stat-card" style={{ textAlign: "center" }}>
                <div style={{ display: "flex", justifyContent: "center", marginBottom: 8 }}>
                  <div style={{
                    width: 40, height: 40, borderRadius: 10, background: `${ach.color}15`,
                    display: "flex", alignItems: "center", justifyContent: "center",
                  }}>
                    <ach.icon size={20} color={ach.color} />
                  </div>
                </div>
                <div style={{ color: ach.color, fontSize: 24, fontWeight: 900, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>{ach.value}</div>
                <div style={{ color: "#e2e8f0", fontSize: 12, fontWeight: 700, marginTop: 2 }}>{ach.label}</div>
                <div style={{ color: "var(--text-muted, #64748b)", fontSize: 10, marginTop: 2 }}>{ach.sub}</div>
              </div>
            ))}
          </div>
        </Glass>
      </FadeIn>
    </div>
  );
}
