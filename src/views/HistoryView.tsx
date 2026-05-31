import { useState } from "react";
import { Calendar, TrendingUp, Target, Shield, Play, ChevronRight } from "lucide-react";
import { Glass, FadeIn, MiniSparkline } from "../components/shared";
import { useTelemetry } from "../context/TelemetryContext";

const tabs = ["Overview", "Sessions", "Analytics", "Trends", "Achievements"];

export default function HistoryView() {
  const { analytics, summary, loading } = useTelemetry();
  const [activeTab, setActiveTab] = useState("Overview");

  const daily = analytics?.dailyFocus ?? [];
  const maxHours = Math.max(...daily.map((d) => d.hours), 1);
  const sessions = analytics?.sessions ?? [];
  const trend = summary?.productivityStats.trend.scores ?? [];

  const stats = [
    { label: "Total Focus Time", value: analytics?.dashboard.productivityStats.totalFocusTime ?? "0m", spark: daily.map((d) => d.minutes) },
    { label: "Total Sessions", value: String(sessions.length), spark: trend },
    { label: "Average Focus Score", value: String(analytics?.dashboard.productivityStats.avgFocusScore ?? 100), spark: trend },
    { label: "Violations Today", value: String(analytics?.violationsToday ?? 0), spark: trend },
  ];

  if (loading && !analytics) {
    return <Glass className="p-8" style={{ textAlign: "center", color: "#64748b" }}>Loading focus history…</Glass>;
  }

  return (
    <div>
      <FadeIn>
        <div style={{ marginBottom: 14 }}>
          <div style={{ color: "#fff", fontSize: 20, fontWeight: 900, fontFamily: "'Orbitron', monospace" }}>FOCUS HISTORY</div>
          <div style={{ color: "#64748b", fontSize: 12, marginTop: 4 }}>Track your focus sessions from SQLite schedule data</div>
        </div>
        <div style={{ display: "flex", borderBottom: "1px solid rgba(255,255,255,0.08)", marginBottom: 14 }}>
          {tabs.map((tab) => (
            <button key={tab} onClick={() => setActiveTab(tab)} style={{
              padding: "8px 16px", background: "none", border: "none", cursor: "pointer",
              color: activeTab === tab ? "#06b6d4" : "#64748b", fontSize: 12, fontWeight: 600,
              borderBottom: activeTab === tab ? "2px solid #06b6d4" : "2px solid transparent",
            }}>{tab}</button>
          ))}
        </div>
      </FadeIn>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-3">
        {stats.map((stat, i) => (
          <FadeIn key={stat.label} delay={100 + i * 50}>
            <Glass className="p-4">
              <div style={{ color: "#94a3b8", fontSize: 10, marginBottom: 6 }}>{stat.label}</div>
              <div style={{ color: "#fff", fontSize: 22, fontWeight: 900, fontFamily: "'Orbitron', monospace" }}>{stat.value}</div>
              <MiniSparkline data={stat.spark.length ? stat.spark : [0]} />
            </Glass>
          </FadeIn>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <FadeIn delay={200}>
          <Glass className="p-4">
            <div style={{ color: "#94a3b8", fontSize: 11, fontWeight: 700, marginBottom: 12 }}>7-DAY FOCUS</div>
            <div style={{ display: "flex", alignItems: "flex-end", gap: 8, height: 120 }}>
              {daily.map((d) => (
                <div key={d.label} style={{ flex: 1, textAlign: "center" }}>
                  <div style={{
                    height: `${(d.hours / maxHours) * 100}%`, minHeight: 4,
                    background: "linear-gradient(180deg, #06b6d4, #a855f7)", borderRadius: 4, marginBottom: 4,
                  }} />
                  <div style={{ color: "#334155", fontSize: 8 }}>{d.label}</div>
                </div>
              ))}
            </div>
          </Glass>
        </FadeIn>

        <FadeIn delay={250}>
          <Glass className="p-4">
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 12 }}>
              <div style={{ color: "#94a3b8", fontSize: 11, fontWeight: 700 }}>RECENT SESSIONS</div>
              <Calendar size={14} color="#06b6d4" />
            </div>
            {sessions.length === 0 ? (
              <p style={{ color: "#475569", fontSize: 11, textAlign: "center", padding: 20 }}>No sessions recorded yet.</p>
            ) : (
              sessions.slice(0, 8).map((s) => (
                <div key={s.id} style={{ padding: "10px 0", borderBottom: "1px solid rgba(255,255,255,0.04)" }}>
                  <div style={{ color: "#e2e8f0", fontSize: 12, fontWeight: 700 }}>{s.task}</div>
                  <div style={{ color: "#475569", fontSize: 10 }}>{s.dateStamp} · {s.startTime} – {s.endTime}</div>
                </div>
              ))
            )}
            <button onClick={() => setActiveTab("Sessions")} style={{
              width: "100%", marginTop: 10, padding: "8px 0", cursor: "pointer",
              background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)",
              borderRadius: 8, color: "#94a3b8", fontSize: 11,
            }}>
              View All Sessions <ChevronRight size={12} />
            </button>
          </Glass>
        </FadeIn>
      </div>

      <FadeIn delay={300}>
        <Glass className="p-4 mt-3">
          <div style={{ color: "#94a3b8", fontSize: 11, fontWeight: 700, marginBottom: 10 }}>ACHIEVEMENTS (LIVE)</div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            {[
              { icon: Target, label: "Focus Score", progress: `${summary?.focusScore ?? 100}/100`, color: "#a855f7" },
              { icon: Shield, label: "Violations Blocked", progress: String(analytics?.totalDistractions ?? 0), color: "#f59e0b" },
              { icon: TrendingUp, label: "Mission Progress", progress: `${summary?.todayMissionStatus ?? 0}%`, color: "#22c55e" },
              { icon: Play, label: "Sessions Logged", progress: String(sessions.length), color: "#06b6d4" },
            ].map(({ icon: Icon, label, progress, color }) => (
              <div key={label} style={{ padding: 10, borderRadius: 8, background: "rgba(255,255,255,0.03)" }}>
                <Icon size={14} color={color} />
                <div style={{ color: "#e2e8f0", fontSize: 11, fontWeight: 700, marginTop: 6 }}>{label}</div>
                <div style={{ color, fontSize: 12, fontFamily: "'Orbitron', monospace" }}>{progress}</div>
              </div>
            ))}
          </div>
        </Glass>
      </FadeIn>
    </div>
  );
}
