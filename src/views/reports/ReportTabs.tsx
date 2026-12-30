/**
 * Content for the Reports sub-tabs (everything except "Overview").
 * Uses the same derived `data` object as the Overview, plus live telemetry
 * and the schedule history for the selected date range.
 */
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import {
  Activity, AlertTriangle, CheckCircle, Clock, Cpu, Globe, HardDrive, MemoryStick,
  Sparkles, Timer, XCircle, AppWindow,
} from "lucide-react";
import { useTelemetry } from "../../context/TelemetryContext";
import { fetchScheduleHistory, formatHealthTime, type HistoryDay } from "../../lib/tauriApi";

export interface ReportData {
  kpis: Array<{ title: string; value: string }>;
  timeDist: Array<{ label: string; value: number; color: string }>;
  scoreTrend: Array<{ day: string; score: number }>;
  productivity: Array<{ label: string; value: string }>;
  tasks: Array<{ name: string; time: string; pct: number }>;
  websites: Array<{ name: string; count: number; pct: number }>;
  distractions: Array<{ label: string; count: number; pct: number; color: string }>;
  insights: Array<{ type: string; text: string }>;
}

const card: CSSProperties = {
  background: "rgba(255,255,255,0.04)",
  border: "1px solid rgba(255,255,255,0.08)",
  borderRadius: 14,
  padding: 18,
  backdropFilter: "blur(14px)",
};
const title: CSSProperties = {
  color: "var(--text-white, #fff)", fontSize: 12, fontWeight: 700, letterSpacing: "0.1em",
  textTransform: "uppercase", marginBottom: 14, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
};
const muted: CSSProperties = { color: "var(--text-muted, #64748b)", fontSize: 12 };

function Card({ heading, children, style }: { heading: string; children: ReactNode; style?: CSSProperties }) {
  return (
    <div className="dashboard-card" style={{ ...card, ...style }}>
      <div style={title}>{heading}</div>
      {children}
    </div>
  );
}

function Bar({ label, pct, right, color = "#06b6d4" }: { label: string; pct: number; right: string; color?: string }) {
  return (
    <div style={{ marginBottom: 12 }}>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 5 }}>
        <span style={{ color: "var(--text-primary, #e2e8f0)" }}>{label}</span>
        <span style={{ color: "var(--text-muted, #94a3b8)" }}>{right}</span>
      </div>
      <div style={{ height: 6, borderRadius: 3, background: "rgba(255,255,255,0.06)" }}>
        <div style={{ width: `${Math.max(0, Math.min(100, pct))}%`, height: "100%", borderRadius: 3, background: color, transition: "width .4s" }} />
      </div>
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return <div style={{ ...muted, padding: "24px 0", textAlign: "center" }}>{text}</div>;
}

const grid2: CSSProperties = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 16 };

/** Inclusive YYYY-MM-DD range for a label like "Last 7 days". */
export function rangeDates(range: string): { from: string; to: string } {
  const to = new Date();
  const from = new Date();
  if (range === "Last 30 days") from.setDate(to.getDate() - 29);
  else if (range === "This month") from.setDate(1);
  else from.setDate(to.getDate() - 6);
  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  return { from: iso(from), to: iso(to) };
}

function SessionsTab({ range }: { range: string }) {
  const [days, setDays] = useState<HistoryDay[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const { from, to } = rangeDates(range);
    fetchScheduleHistory(from, to).then(d => { setDays(d); setError(""); }).catch(e => setError(String(e)));
  }, [range]);

  if (error) return <Card heading="Sessions"><Empty text={`Could not load sessions: ${error}`} /></Card>;
  if (!days) return <Card heading="Sessions"><Empty text="Loading…" /></Card>;
  const rows = days.flatMap(d => d.blocks.map(b => ({ ...b, date: d.date })));
  const done = rows.filter(r => r.tick_status === "done").length;
  const missed = rows.filter(r => r.tick_status === "missed").length;
  const minutes = days.reduce((a, d) => a + d.focus_minutes, 0);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12 }}>
        {[
          { label: "Blocks", value: rows.length, color: "#06b6d4" },
          { label: "Done", value: done, color: "#22c55e" },
          { label: "Missed", value: missed, color: "#ef4444" },
          { label: "Focus time", value: `${Math.floor(minutes / 60)}h ${minutes % 60}m`, color: "#a855f7" },
        ].map(k => (
          <div key={k.label} className="dashboard-card" style={{ ...card, padding: 14 }}>
            <div style={muted}>{k.label}</div>
            <div style={{ color: k.color, fontSize: 22, fontWeight: 800 }}>{k.value}</div>
          </div>
        ))}
      </div>
      <Card heading={`Sessions · ${range}`}>
        {rows.length === 0 ? <Empty text="No focus blocks in this period yet." /> : (
          <div style={{ display: "flex", flexDirection: "column" }}>
            {rows.slice().reverse().slice(0, 60).map(r => {
              const st = r.tick_status === "done" ? { c: "#22c55e", t: "DONE", I: CheckCircle }
                : r.tick_status === "missed" ? { c: "#ef4444", t: "MISSED", I: XCircle }
                : { c: "#f59e0b", t: "PENDING", I: Timer };
              return (
                <div key={`${r.date}-${r.id}`} style={{ display: "grid", gridTemplateColumns: "110px 1fr 120px 90px 90px", gap: 8, alignItems: "center", padding: "9px 4px", borderBottom: "1px solid rgba(255,255,255,0.05)", fontSize: 12 }}>
                  <span style={muted}>{r.date}</span>
                  <span style={{ color: "var(--text-primary, #e2e8f0)", fontWeight: 600 }}>{r.task_name}</span>
                  <span style={muted}>{r.start_time} – {r.end_time}</span>
                  <span style={muted}>{Math.round(r.focus_seconds / 60)} min</span>
                  <span style={{ color: st.c, fontWeight: 800, fontSize: 10, letterSpacing: "0.08em", display: "flex", alignItems: "center", gap: 4 }}><st.I size={12} />{st.t}</span>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}

export default function ReportTabs({ tab, data, range, onNavigate }: {
  tab: string;
  data: ReportData | null;
  range: string;
  onNavigate?: (view: string) => void;
}) {
  const { analytics, health, focusSessionActive } = useTelemetry();

  if (tab === "Sessions") return <SessionsTab range={range} />;

  if (tab === "System") {
    const h = health;
    return (
      <div style={grid2}>
        <Card heading="Computer health (live)">
          {!h ? <Empty text="Waiting for the first health reading…" /> : (
            <>
              <Bar label="CPU" pct={h.cpuUsagePercent} right={`${Math.round(h.cpuUsagePercent)}%`} color="#06b6d4" />
              <Bar label="Memory" pct={h.memoryUsedPercent} right={`${Math.round(h.memoryUsedPercent)}% of ${(h.memoryTotalBytes / (1024 ** 3)).toFixed(1)} GB`} color="#a855f7" />
              <Bar label="Disk" pct={h.diskUsagePercent} right={`${Math.round(h.diskUsagePercent)}%`} color="#f59e0b" />
              <div style={{ ...muted, display: "flex", gap: 16, marginTop: 6 }}>
                <span><Clock size={12} style={{ verticalAlign: -2 }} /> Uptime {h.uptimeLabel}</span>
                <span>Checked {formatHealthTime(h.lastCheckedAt)}</span>
              </div>
            </>
          )}
        </Card>
        <Card heading="SDOES engine">
          {[
            { I: Activity, label: "Focus session", value: focusSessionActive ? "Active — enforcement on" : "Idle", ok: true },
            { I: AppWindow, label: "Apps known to SDOES", value: String(analytics?.totalApplications ?? 0), ok: true },
            { I: CheckCircle, label: "Always-allowed apps", value: String(analytics?.whitelistedApplications ?? 0), ok: true },
            { I: AlertTriangle, label: "Blocks today", value: String(analytics?.violationsToday ?? 0), ok: (analytics?.violationsToday ?? 0) === 0 },
          ].map(({ I, label, value, ok }) => (
            <div key={label} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 0", borderBottom: "1px solid rgba(255,255,255,0.05)", fontSize: 12 }}>
              <I size={14} color={ok ? "#22c55e" : "#f59e0b"} />
              <span style={{ color: "var(--text-primary, #e2e8f0)" }}>{label}</span>
              <span style={{ marginLeft: "auto", ...muted }}>{value}</span>
            </div>
          ))}
          <div style={{ ...muted, marginTop: 10, display: "flex", gap: 14 }}>
            <span><Cpu size={12} /> CPU</span><span><MemoryStick size={12} /> RAM</span><span><HardDrive size={12} /> Disk</span>
          </div>
        </Card>
      </div>
    );
  }

  if (!data) {
    return <Card heading={tab}><Empty text="No data yet — complete a focus block and come back." /></Card>;
  }

  switch (tab) {
    case "Focus Analysis":
      return (
        <div style={grid2}>
          <Card heading="Focus score by day">
            {data.scoreTrend.length === 0 ? <Empty text="No scores recorded yet." /> :
              data.scoreTrend.map(p => <Bar key={p.day} label={p.day} pct={p.score} right={`${p.score}`} color={p.score >= 80 ? "#22c55e" : p.score >= 60 ? "#06b6d4" : "#f59e0b"} />)}
          </Card>
          <Card heading="Where your time went">
            {data.timeDist.every(t => t.value === 0) ? <Empty text="Nothing tracked yet." /> :
              data.timeDist.map(t => <Bar key={t.label} label={t.label} pct={t.value} right={`${t.value}%`} color={t.color} />)}
          </Card>
        </div>
      );

    case "Productivity":
      return (
        <div style={grid2}>
          <Card heading="Summary">
            {data.productivity.map(p => (
              <div key={p.label} style={{ display: "flex", justifyContent: "space-between", padding: "9px 0", borderBottom: "1px solid rgba(255,255,255,0.05)", fontSize: 13 }}>
                <span style={muted}>{p.label}</span>
                <span style={{ color: "var(--text-white, #fff)", fontWeight: 700 }}>{p.value}</span>
              </div>
            ))}
          </Card>
          <Card heading="Top tasks">
            {data.tasks.length === 0 ? <Empty text="Finish a focus block to see your top tasks." /> :
              data.tasks.map(t => <Bar key={t.name} label={t.name} pct={t.pct} right={t.time} color="#22c55e" />)}
          </Card>
        </div>
      );

    case "Distractions": {
      const total = data.distractions.reduce((a, d) => a + d.count, 0);
      return (
        <div style={grid2}>
          <Card heading={`Blocked attempts · ${total}`}>
            {total === 0 ? <Empty text="Nothing blocked yet. Nice." /> :
              data.distractions.map(d => <Bar key={d.label} label={d.label} pct={d.pct} right={`${d.count} (${d.pct}%)`} color={d.color} />)}
          </Card>
          <Card heading="What to do">
            <div style={{ ...muted, lineHeight: 1.8 }}>
              • Keep your phone in another room during deep work.<br />
              • Turn on the browser extension's <b>Allow in Incognito</b> so no window is unprotected.<br />
              • If one site keeps showing up, schedule a short break for it instead of fighting it.<br />
              • Raise the block level in Settings → Focus Engine (only possible outside focus blocks).
            </div>
          </Card>
        </div>
      );
    }

    case "Applications": {
      const cats = analytics?.categoryBreakdown ?? [];
      const catTotal = cats.reduce((a, c) => a + c.count, 0);
      const apps = (analytics?.distractionSites ?? []).filter(s => !/^https?:|\.(com|org|net|io|in|tv|co)\b/i.test(s.site));
      const appTotal = apps.reduce((a, s) => a + s.count, 0);
      return (
        <div style={grid2}>
          <Card heading="Apps by category">
            {catTotal === 0 ? <Empty text="Run a scan in Applications to list your apps." /> :
              cats.map(c => <Bar key={c.label} label={c.label} pct={(c.count / catTotal) * 100} right={`${c.count}`} color="#a855f7" />)}
          </Card>
          <Card heading="Apps closed during focus">
            {appTotal === 0 ? <Empty text="No apps had to be closed." /> :
              apps.slice(0, 8).map(a => <Bar key={a.site} label={a.site} pct={(a.count / appTotal) * 100} right={`${a.count}×`} color="#ef4444" />)}
            <button className="sdes-btn-ghost" style={{ marginTop: 10 }} onClick={() => onNavigate?.("Applications")}>Manage apps</button>
          </Card>
        </div>
      );
    }

    case "Websites":
      return (
        <div style={grid2}>
          <Card heading="Most blocked websites">
            {data.websites.length === 0 ? <Empty text="No websites blocked yet." /> :
              data.websites.map(w => <Bar key={w.name} label={w.name} pct={w.pct} right={`${w.count}×`} color="#06b6d4" />)}
          </Card>
          <Card heading="Allow a site for a block">
            <div style={{ ...muted, lineHeight: 1.8 }}>
              Allowed websites are set per focus block. Open <b>Schedule</b>, pick a block and add sites like
              <code style={{ color: "#06b6d4" }}> python.org</code> (covers docs.python.org too) or
              <code style={{ color: "#06b6d4" }}> youtube.com/@coreyms</code> (just that channel).
            </div>
            <button className="sdes-btn-ghost" style={{ marginTop: 10 }} onClick={() => onNavigate?.("Schedule")}><Globe size={12} /> Open Schedule</button>
          </Card>
        </div>
      );

    case "AI Insights":
      return (
        <Card heading="Insights">
          {data.insights.length === 0 ? <Empty text="Insights appear after your first completed blocks." /> :
            data.insights.map((ins, i) => (
              <div key={i} style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: "10px 0", borderBottom: "1px solid rgba(255,255,255,0.05)", fontSize: 13, color: "var(--text-primary, #e2e8f0)", lineHeight: 1.6 }}>
                {ins.type === "warning" ? <AlertTriangle size={15} color="#f59e0b" style={{ flexShrink: 0, marginTop: 3 }} /> : <Sparkles size={15} color="#22c55e" style={{ flexShrink: 0, marginTop: 3 }} />}
                {ins.text}
              </div>
            ))}
          <button className="sdes-btn-ghost" style={{ marginTop: 12 }} onClick={() => onNavigate?.("AI Assignment")}><Sparkles size={12} /> Plan my next blocks with AI</button>
        </Card>
      );

    default:
      return <Card heading={tab}><Empty text="Nothing to show yet." /></Card>;
  }
}
