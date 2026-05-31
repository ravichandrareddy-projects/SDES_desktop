import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Search, Filter, Shield,
  Ban, Clock, CheckCircle, Code2, Layout,
} from "lucide-react";
import { Glass, FadeIn } from "../components/shared";
import { useTelemetry } from "../context/TelemetryContext";
import { InstalledAppRow, fetchInstalledApps, toggleAppWhitelist } from "../lib/tauriApi";

const tabs = ["Overview", "Installed Apps", "App Rules", "Usage Analytics", "App Groups"];

export default function ApplicationsView() {
  const { analytics, runDiscovery, refresh, isTauri } = useTelemetry();
  const [activeTab, setActiveTab] = useState("Overview");
  const [search, setSearch] = useState("");
  const [apps, setApps] = useState<InstalledAppRow[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const loadApps = useCallback(async () => {
    if (!isTauri) return;
    const rows = await fetchInstalledApps(search || undefined);
    setApps(rows);
  }, [isTauri, search]);

  useEffect(() => {
    void loadApps();
  }, [loadApps, analytics?.totalApplications]);

  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const app of apps) counts.set(app.category, (counts.get(app.category) ?? 0) + 1);
    const total = apps.length || 1;
    const colors = ["#06b6d4", "#a855f7", "#f59e0b", "#22c55e", "#ef4444", "#64748b"];
    return [...counts.entries()].map(([label, count], i) => ({
      label, value: Math.round((count / total) * 100), color: colors[i % colors.length], count,
    }));
  }, [apps]);

  const stats = [
    { label: "Total Applications", value: String(analytics?.totalApplications ?? apps.length), sub: "Installed", color: "#06b6d4", icon: Layout },
    { label: "Whitelisted", value: String(analytics?.whitelistedApplications ?? 0), sub: "Allowed always", color: "#22c55e", icon: Code2 },
    { label: "Focus Time (Today)", value: analytics?.dashboard.productivityStats.totalFocusTime ?? "0m", sub: "Completed focus", color: "#a855f7", icon: Clock },
    { label: "Violations Today", value: String(analytics?.violationsToday ?? 0), sub: "Enforcement events", color: "#ef4444", icon: Ban },
    { label: "Focus Score", value: String(analytics?.dashboard.focusScore ?? 100), sub: analytics?.dashboard.focusLabel ?? "—", color: "#22c55e", icon: Shield },
  ];

  const handleRescan = async () => {
    try {
      const message = await runDiscovery();
      await loadApps();
      await refresh();
      setMsg(message);
    } catch (err) {
      setMsg(err instanceof Error ? err.message : String(err));
    }
  };

  const handleWhitelist = async (app: InstalledAppRow) => {
    try {
      await toggleAppWhitelist(app.id, !app.isWhitelisted);
      await loadApps();
      setMsg(`${app.displayName} ${app.isWhitelisted ? "removed from" : "added to"} whitelist.`);
    } catch (err) {
      setMsg(err instanceof Error ? err.message : String(err));
    }
  };

  const filteredApps = apps.filter((a) =>
    !search || a.displayName.toLowerCase().includes(search.toLowerCase()) || a.exeName.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <div>
      <FadeIn>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 10 }}>
          <div>
            <div style={{ color: "#fff", fontSize: 20, fontWeight: 900, fontFamily: "'Orbitron', monospace" }}>APPLICATIONS</div>
            <div style={{ color: "#64748b", fontSize: 12, marginTop: 4 }}>Manage, monitor and control all applications</div>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 12px", borderRadius: 8, background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.1)" }}>
              <Search size={12} color="#94a3b8" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search..." style={{ background: "none", border: "none", color: "#e2e8f0", fontSize: 11, outline: "none", width: 120 }} />
            </div>
            <button onClick={() => void handleRescan()} style={{
              padding: "6px 12px", borderRadius: 8, cursor: "pointer",
              background: "rgba(6,182,212,0.15)", border: "1px solid rgba(6,182,212,0.3)", color: "#06b6d4", fontSize: 11, fontWeight: 700,
            }}>
              Rescan System
            </button>
          </div>
        </div>
        {msg && <div style={{ marginBottom: 8, color: "#94a3b8", fontSize: 11 }}>{msg}</div>}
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

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5 mb-3">
        {stats.map((stat, i) => (
          <FadeIn key={stat.label} delay={50 + i * 40}>
            <Glass className="p-3">
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                <span style={{ color: "#94a3b8", fontSize: 9 }}>{stat.label}</span>
                <stat.icon size={12} color={stat.color} />
              </div>
              <div style={{ color: "#fff", fontSize: 22, fontWeight: 900, fontFamily: "'Orbitron', monospace" }}>{stat.value}</div>
              <div style={{ color: "#475569", fontSize: 9, marginTop: 4 }}>{stat.sub}</div>
            </Glass>
          </FadeIn>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[2fr_1fr] gap-3">
        <FadeIn delay={200}>
          <Glass className="p-4">
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 14 }}>
              <div style={{ color: "#94a3b8", fontSize: 11, fontWeight: 700 }}>APPLICATION USAGE</div>
              <button onClick={() => void loadApps()} style={{ padding: "4px 10px", borderRadius: 6, cursor: "pointer", background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.1)", color: "#94a3b8", fontSize: 10 }}>
                <Filter size={10} /> Refresh
              </button>
            </div>
            {filteredApps.length === 0 ? (
              <p style={{ color: "#475569", fontSize: 11, textAlign: "center", padding: 24 }}>
                No apps indexed. Click &quot;Rescan System&quot; to discover installed applications.
              </p>
            ) : (
              filteredApps.slice(0, 20).map((app) => (
                <div key={app.id} onClick={() => setSelectedId(app.id)} style={{
                  display: "grid", gridTemplateColumns: "2fr 80px 100px 30px", gap: 8, padding: "10px 4px",
                  borderBottom: "1px solid rgba(255,255,255,0.04)", cursor: "pointer",
                  background: selectedId === app.id ? "rgba(6,182,212,0.06)" : "transparent",
                }}>
                  <div>
                    <div style={{ color: "#e2e8f0", fontSize: 11, fontWeight: 700 }}>{app.displayName}</div>
                    <div style={{ color: "#475569", fontSize: 9 }}>{app.exeName}</div>
                  </div>
                  <span style={{ color: app.isWhitelisted ? "#22c55e" : "#94a3b8", fontSize: 10 }}>{app.status}</span>
                  <span style={{ color: "#94a3b8", fontSize: 10 }}>{app.category}</span>
                  <button onClick={(e) => { e.stopPropagation(); void handleWhitelist(app); }} style={{ background: "none", border: "none", color: "#06b6d4", cursor: "pointer" }}>
                    <Shield size={12} />
                  </button>
                </div>
              ))
            )}
          </Glass>
        </FadeIn>

        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <FadeIn delay={150}>
            <Glass className="p-4">
              <div style={{ color: "#94a3b8", fontSize: 11, fontWeight: 700, marginBottom: 12 }}>CATEGORIES</div>
              {categories.length === 0 ? (
                <p style={{ color: "#475569", fontSize: 11 }}>Rescan to populate categories.</p>
              ) : categories.map((c) => (
                <div key={c.label} style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                  <span style={{ color: "#94a3b8", fontSize: 10 }}>{c.label}</span>
                  <span style={{ color: "#e2e8f0", fontSize: 10 }}>{c.count}</span>
                </div>
              ))}
            </Glass>
          </FadeIn>
          <FadeIn delay={350}>
            <Glass className="p-4">
              <div style={{ color: "#94a3b8", fontSize: 11, fontWeight: 700, marginBottom: 12 }}>APPLICATION CONTROL</div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                {[
                  { icon: Ban, label: "Rescan Apps", action: handleRescan, color: "#ef4444" },
                  { icon: CheckCircle, label: "Allow Selected", action: async () => { const app = apps.find(a => a.id === selectedId); if (app && !app.isWhitelisted) await handleWhitelist(app); }, color: "#22c55e" },
                  { icon: Shield, label: "Refresh List", action: loadApps, color: "#06b6d4" },
                  { icon: Clock, label: "View Reports", action: () => setActiveTab("Usage Analytics"), color: "#f59e0b" },
                ].map(({ icon: Icon, label, action, color }) => (
                  <button key={label} onClick={() => void action()} style={{
                    padding: "12px 8px", borderRadius: 10, cursor: "pointer",
                    background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)",
                    display: "flex", flexDirection: "column", alignItems: "center", gap: 6,
                  }}>
                    <Icon size={16} color={color} />
                    <span style={{ color: "#cbd5e1", fontSize: 9, fontWeight: 600 }}>{label}</span>
                  </button>
                ))}
              </div>
            </Glass>
          </FadeIn>
        </div>
      </div>
    </div>
  );
}
