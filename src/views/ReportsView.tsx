import { useState } from "react";
import { Calendar, Shield, TrendingUp, Download, Clock3 } from "lucide-react";
import { Glass, FadeIn } from "../components/shared";
import { useTelemetry } from "../context/TelemetryContext";
import { exportProductivityReport, fetchAnalyticsSummary } from "../lib/tauriApi";

const tabs = ["Overview", "Focus Analysis", "Sessions", "Productivity", "Distractions"];

export default function ReportsView() {
  const { analytics, summary, isTauri } = useTelemetry();
  const [activeTab, setActiveTab] = useState("Overview");

  const daily = analytics?.dailyFocus ?? [];
  const maxHours = Math.max(...daily.map((d) => d.hours), 1);
  const distractions = analytics?.distractionSites ?? [];
  const maxDist = Math.max(...distractions.map((d) => d.count), 1);

  const insights = [
    { icon: TrendingUp, text: `Today's focus score: ${summary?.focusScore ?? 100} (${summary?.focusLabel ?? "—"}).` },
    { icon: Clock3, text: `Completed focus time today: ${summary?.productivityStats.totalFocusTime ?? "0m"}.` },
    { icon: Shield, text: `${analytics?.violationsToday ?? 0} violations logged today; ${analytics?.totalDistractions ?? 0} total in database.` },
  ];

  const [exportMsg, setExportMsg] = useState<string | null>(null);

  const handleExport = async (format: "json" | "csv" | "pdf") => {
    if (!isTauri) return;
    setExportMsg(null);
    try {
      if (format === "json") {
        const data = await fetchAnalyticsSummary();
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `sdes-report-${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        URL.revokeObjectURL(url);
        setExportMsg("JSON report downloaded.");
        return;
      }
      const path = await exportProductivityReport(format);
      setExportMsg(`${format.toUpperCase()} saved to ${path}`);
    } catch (err) {
      setExportMsg(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div>
      <FadeIn>
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 10 }}>
          <div>
            <div style={{ color: "#fff", fontSize: 20, fontWeight: 900, fontFamily: "'Orbitron', monospace" }}>REPORTS</div>
            <div style={{ color: "#64748b", fontSize: 12, marginTop: 4 }}>Live insights from SDES SQLite analytics</div>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button onClick={() => void handleExport("json")} style={exportBtn}>
              <Download size={12} /> JSON
            </button>
            <button onClick={() => void handleExport("csv")} style={exportBtn}>
              <Download size={12} /> CSV
            </button>
            <button onClick={() => void handleExport("pdf")} style={exportBtn}>
              <Download size={12} /> PDF
            </button>
          </div>
        </div>
        {exportMsg && (
          <p style={{ color: "#64748b", fontSize: 11, marginBottom: 8 }}>{exportMsg}</p>
        )}
        <div style={{ display: "flex", borderBottom: "1px solid rgba(255,255,255,0.08)", marginBottom: 14, overflowX: "auto" }}>
          {tabs.map((tab) => (
            <button key={tab} onClick={() => setActiveTab(tab)} style={{
              padding: "8px 14px", background: "none", border: "none", cursor: "pointer", whiteSpace: "nowrap",
              color: activeTab === tab ? "#06b6d4" : "#64748b", fontSize: 11, fontWeight: 600,
              borderBottom: activeTab === tab ? "2px solid #06b6d4" : "2px solid transparent",
            }}>{tab}</button>
          ))}
        </div>
      </FadeIn>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <FadeIn delay={100}>
          <Glass className="p-4">
            <div style={{ color: "#94a3b8", fontSize: 11, fontWeight: 700, marginBottom: 12 }}>WEEKLY FOCUS HOURS</div>
            <div style={{ display: "flex", alignItems: "flex-end", gap: 6, height: 140 }}>
              {daily.map((d) => (
                <div key={d.label} style={{ flex: 1, textAlign: "center" }}>
                  <div style={{ color: "#64748b", fontSize: 8, marginBottom: 4 }}>{d.hours}h</div>
                  <div style={{
                    height: `${(d.hours / maxHours) * 100}%`, minHeight: 4,
                    background: "#06b6d4", borderRadius: 4,
                  }} />
                  <div style={{ color: "#334155", fontSize: 8, marginTop: 4 }}>{d.label}</div>
                </div>
              ))}
            </div>
          </Glass>
        </FadeIn>

        <FadeIn delay={150}>
          <Glass className="p-4">
            <div style={{ color: "#94a3b8", fontSize: 11, fontWeight: 700, marginBottom: 12 }}>TOP DISTRACTIONS</div>
            {distractions.length === 0 ? (
              <p style={{ color: "#475569", fontSize: 11, textAlign: "center", padding: 20 }}>No violations logged yet.</p>
            ) : (
              distractions.map((d) => (
                <div key={d.site} style={{ marginBottom: 10 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                    <span style={{ color: "#e2e8f0", fontSize: 11 }}>{d.site}</span>
                    <span style={{ color: "#94a3b8", fontSize: 10 }}>{d.count}</span>
                  </div>
                  <div style={{ height: 5, borderRadius: 3, background: "rgba(255,255,255,0.05)" }}>
                    <div style={{ width: `${(d.count / maxDist) * 100}%`, height: "100%", background: "#ef4444", borderRadius: 3 }} />
                  </div>
                </div>
              ))
            )}
          </Glass>
        </FadeIn>
      </div>

      <FadeIn delay={200}>
        <Glass className="p-4 mt-3">
          <div style={{ color: "#94a3b8", fontSize: 11, fontWeight: 700, marginBottom: 12 }}>AI INSIGHTS</div>
          {insights.map(({ icon: Icon, text }, i) => (
            <div key={i} style={{ display: "flex", gap: 10, padding: "10px 0", borderBottom: "1px solid rgba(255,255,255,0.04)" }}>
              <Icon size={14} color="#06b6d4" style={{ flexShrink: 0, marginTop: 2 }} />
              <span style={{ color: "#cbd5e1", fontSize: 12 }}>{text}</span>
            </div>
          ))}
          <button onClick={() => setActiveTab("Distractions")} style={{
            marginTop: 12, padding: "8px 12px", cursor: "pointer", borderRadius: 8,
            background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)", color: "#94a3b8", fontSize: 11,
          }}>
            <Calendar size={12} style={{ display: "inline", marginRight: 6 }} />
            View distraction breakdown
          </button>
        </Glass>
      </FadeIn>
    </div>
  );
}

const exportBtn: React.CSSProperties = {
  padding: "6px 14px",
  borderRadius: 8,
  cursor: "pointer",
  background: "rgba(6,182,212,0.15)",
  border: "1px solid rgba(6,182,212,0.3)",
  color: "#06b6d4",
  fontSize: 11,
  fontWeight: 700,
  display: "flex",
  alignItems: "center",
  gap: 6,
};
