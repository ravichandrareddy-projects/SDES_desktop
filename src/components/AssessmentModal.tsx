import { useState, useEffect } from "react";
import { X, Plus, Search, Globe, Laptop, CheckSquare, Square } from "lucide-react";

import {
  fetchInstalledApps,
  saveManualAssessment,
  loadManualAssessment,
  fetchDaySchedule,
  toAppIconSrc,
  type InstalledAppRow,
  type DayScheduleBlock,
} from "../lib/tauriApi";

const format12h = (hhmm: string) => {
  if (!hhmm) return "";
  const [h, m] = hhmm.split(":").map(Number);
  const ampm = h >= 12 ? "PM" : "AM";
  return `${((h % 12) || 12).toString().padStart(2, "0")}:${m.toString().padStart(2, "0")} ${ampm}`;
};

interface AssessmentModalProps {
  scheduleId: number | null;
  taskName: string;
  onClose: () => void;
  onSaved: () => void;
}

export default function AssessmentModal({ scheduleId, taskName, onClose, onSaved }: AssessmentModalProps) {
  const [schedules, setSchedules] = useState<DayScheduleBlock[]>([]);
  const [activeScheduleId, setActiveScheduleId] = useState<number | null>(scheduleId);
  const [activeTaskName, setActiveTaskName] = useState<string>(taskName);

  const [apps, setApps] = useState<InstalledAppRow[]>([]);
  const [search, setSearch] = useState("");
  const [selectedApps, setSelectedApps] = useState<Set<string>>(new Set());
  const [urls, setUrls] = useState<string[]>([]);
  const [urlInput, setUrlInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const flash = (m: string) => { setMsg(m); setTimeout(() => setMsg(null), 2500); };

  useEffect(() => {
    void (async () => {
      try {
        const installed = await fetchInstalledApps();
        setApps(installed as InstalledAppRow[]);
        
        const list = await fetchDaySchedule();
        setSchedules(list);

        // Set initial active values based on scheduleId or fallback to first schedule block
        const initId = scheduleId || (list.length > 0 ? list[0].id : null);
        if (initId) {
          setActiveScheduleId(initId);
          const matching = list.find(s => s.id === initId);
          if (matching) {
            setActiveTaskName(matching.task_name);
          }
        }
      } catch { /* empty */ }
      setLoading(false);
    })();
  }, [scheduleId, taskName]);

  // Load manual assessment when activeScheduleId changes
  useEffect(() => {
    if (!activeScheduleId) return;
    void (async () => {
      try {
        const prev = await loadManualAssessment(activeScheduleId);
        setSelectedApps(new Set(prev.apps));
        setUrls(prev.urls);
      } catch { /* empty */ }
    })();
  }, [activeScheduleId]);

  const toggleApp = (exeName: string) => {
    setSelectedApps(prev => {
      const next = new Set(prev);
      if (next.has(exeName)) next.delete(exeName);
      else next.add(exeName);
      return next;
    });
  };

  const addUrl = () => {
    const trimmed = urlInput.trim().toLowerCase();
    if (!trimmed) return;
    let domain = trimmed;
    if (domain.startsWith("http://")) domain = domain.slice(7);
    if (domain.startsWith("https://")) domain = domain.slice(8);
    domain = domain.split("/")[0].split("?")[0];
    if (domain && !urls.includes(domain)) {
      setUrls(prev => [...prev, domain]);
    }
    setUrlInput("");
  };

  const removeUrl = (idx: number) => {
    setUrls(prev => prev.filter((_, i) => i !== idx));
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") { e.preventDefault(); addUrl(); }
  };

  const handleSave = async () => {
    if (!activeScheduleId) { flash("No schedule selected"); return; }
    setSaving(true);
    try {
      await saveManualAssessment(activeScheduleId, Array.from(selectedApps), urls);
      flash("Assessment saved successfully!");
      setTimeout(() => onSaved(), 800);
    } catch (e) {
      flash(`Save failed: ${e}`);
    }
    setSaving(false);
  };

  const filteredApps = apps.filter(a => {
    if (!search) return true;
    const q = search.toLowerCase();
    return a.displayName.toLowerCase().includes(q) || a.exeName.toLowerCase().includes(q);
  });

  return (
    <div style={{
      position: "fixed", inset: 0, zIndex: 9999,
      display: "flex", alignItems: "center", justifyContent: "center",
      background: "rgba(0,0,0,0.7)", backdropFilter: "blur(8px)",
    }}>
      <div style={{
        width: 640, maxHeight: "85vh", display: "flex", flexDirection: "column",
        background: "rgba(8,15,35,0.85)", backdropFilter: "blur(32px)",
        WebkitBackdropFilter: "blur(32px)",
        border: "1px solid rgba(255,255,255,0.1)", borderRadius: 20,
        boxShadow: "0 24px 80px rgba(0,0,0,0.6), inset 0 1px 0 rgba(255,255,255,0.06)",
        overflow: "hidden",
      }}>
        {/* Header */}
        <div style={{
          display: "flex", alignItems: "center", justifyContent: "space-between",
          padding: "18px 24px", borderBottom: "1px solid rgba(255,255,255,0.06)",
        }}>
          <div>
            <div style={{ color: "#06b6d4", fontSize: 14, fontWeight: 700, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.06em" }}>
              Manual Focus Customization
            </div>
            <div style={{ color: "var(--text-muted, #64748b)", fontSize: 11, marginTop: 2 }}>
              Assigning for: <span style={{ color: "#cbd5e1" }}>{activeTaskName || "No active block"}</span>
            </div>
          </div>
          <button onClick={onClose} style={{
            width: 32, height: 32, borderRadius: 8,
            background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.08)",
            cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center",
            color: "var(--text-muted, #64748b)", transition: "all 0.2s",
          }}
            onMouseEnter={e => { e.currentTarget.style.background = "rgba(255,255,255,0.1)"; e.currentTarget.style.color = "#fff"; }}
            onMouseLeave={e => { e.currentTarget.style.background = "rgba(255,255,255,0.05)"; e.currentTarget.style.color = "#64748b"; }}
          >
            <X size={16} />
          </button>
        </div>

        {msg && (
          <div style={{
            margin: "8px 24px 0", padding: "8px 14px", borderRadius: 8,
            background: "rgba(6,182,212,0.1)", border: "1px solid rgba(6,182,212,0.25)",
            color: "#06b6d4", fontSize: 12, fontWeight: 600, textAlign: "center",
          }}>
            {msg}
          </div>
        )}

        <div style={{ flex: 1, overflow: "auto", padding: "16px 24px", display: "flex", flexDirection: "column", gap: 20 }}>
          {/* Choose Schedule Dropdown */}
          <div style={{
            padding: 14, borderRadius: 12, border: "1px solid rgba(255,255,255,0.06)",
            background: "rgba(255,255,255,0.02)", display: "flex", flexDirection: "column", gap: 8
          }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <label style={{
                color: "#06b6d4", fontSize: 11, fontWeight: 700,
                fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.08em"
              }}>
                CHOOSE SCHEDULE BLOCK TO CUSTOMIZE
              </label>
              <span style={{ color: "#8b5cf6", fontSize: 10, fontWeight: 700 }}>
                {schedules.length} Blocks Available
              </span>
            </div>
            {schedules.length === 0 ? (
              <div style={{ color: "#94a3b8", fontSize: 12, padding: "8px 0" }}>
                No schedule blocks created. Please create a schedule block first.
              </div>
            ) : (
              <select
                value={activeScheduleId || ""}
                onChange={e => {
                  const idVal = Number(e.target.value);
                  setActiveScheduleId(idVal);
                  const matching = schedules.find(s => s.id === idVal);
                  if (matching) {
                    setActiveTaskName(matching.task_name);
                  }
                }}
                style={{
                  width: "100%", padding: "10px 14px", borderRadius: 8,
                  background: "rgba(8,15,35,0.9)", border: "1px solid rgba(255,255,255,0.1)",
                  color: "#cbd5e1", fontSize: 12, outline: "none",
                  fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", cursor: "pointer"
                }}
              >
                {schedules.map(s => (
                  <option key={s.id} value={s.id} style={{ background: "#080f23", color: "#cbd5e1" }}>
                    {s.task_name} ({format12h(s.start_time)} – {format12h(s.end_time)})
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Section 1: Desktop Application Whitelist */}
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
              <Laptop size={14} color="#8b5cf6" />
              <span style={{ color: "#8b5cf6", fontSize: 11, fontWeight: 700, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.08em" }}>
                Desktop Application Whitelist
              </span>
              <span style={{ color: "var(--text-muted, #475569)", fontSize: 10, marginLeft: "auto" }}>
                {selectedApps.size} selected
              </span>
            </div>

            <div style={{ position: "relative", marginBottom: 10 }}>
              <Search size={13} color="#475569" style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)" }} />
              <input
                value={search} onChange={e => setSearch(e.target.value)}
                placeholder="Search applications…"
                style={{
                  width: "100%", padding: "8px 10px 8px 32px", borderRadius: 8,
                  background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)",
                  color: "#cbd5e1", fontSize: 12, outline: "none", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                }}
              />
            </div>

            {loading ? (
              <div style={{ textAlign: "center", padding: 24, color: "var(--text-muted, #475569)", fontSize: 12 }}>Loading applications…</div>
            ) : (
              <div style={{ maxHeight: 260, overflow: "auto", borderRadius: 8, border: "1px solid rgba(255,255,255,0.05)" }}>
                {filteredApps.length === 0 ? (
                  <div style={{ textAlign: "center", padding: 24, color: "var(--text-muted, #475569)", fontSize: 12 }}>No applications found</div>
                ) : (
                  filteredApps.slice(0, 60).map(app => {
                    const checked = selectedApps.has(app.exeName);
                    return (
                      <div key={app.id}
                        onClick={() => toggleApp(app.exeName)}
                        style={{
                          display: "flex", alignItems: "center", gap: 10,
                          padding: "8px 12px", cursor: "pointer",
                          borderBottom: "1px solid rgba(255,255,255,0.03)",
                          background: checked ? "rgba(139,92,246,0.06)" : "transparent",
                          transition: "background 0.15s",
                        }}
                        onMouseEnter={e => { if (!checked) e.currentTarget.style.background = "rgba(255,255,255,0.03)"; }}
                        onMouseLeave={e => { if (!checked) e.currentTarget.style.background = "transparent"; }}
                      >
                        <div style={{ flexShrink: 0 }}>
                          {checked
                            ? <CheckSquare size={16} color="#8b5cf6" fill="#8b5cf6" />
                            : <Square size={16} color="#475569" />}
                        </div>
                        {toAppIconSrc(app.iconBase64) ? (
                          <img src={toAppIconSrc(app.iconBase64)} alt={app.displayName}
                            style={{ width: 20, height: 20, objectFit: "contain", flexShrink: 0 }} />
                        ) : (
                          <div style={{ width: 20, height: 20, borderRadius: 4, background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                            <Laptop size={11} color="#64748b" />
                          </div>
                        )}
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ color: "#e2e8f0", fontSize: 12, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {app.displayName}
                          </div>
                          <div style={{ color: "var(--text-muted, #475569)", fontSize: 10 }}>{app.exeName}</div>
                        </div>
                        <span style={{
                          padding: "1px 8px", borderRadius: 10, fontSize: 9, fontWeight: 700,
                          color: checked ? "#8b5cf6" : "#475569",
                          background: checked ? "rgba(139,92,246,0.12)" : "rgba(255,255,255,0.04)",
                          border: `1px solid ${checked ? "rgba(139,92,246,0.3)" : "rgba(255,255,255,0.06)"}`,
                        }}>
                          {checked ? "Allowed" : "Blocked"}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>

          {/* Section 2: Browser URL Whitelist */}
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
              <Globe size={14} color="#06b6d4" />
              <span style={{ color: "#06b6d4", fontSize: 11, fontWeight: 700, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.08em" }}>
                Browser URL Whitelist
              </span>
            </div>

            <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
              <input
                value={urlInput} onChange={e => setUrlInput(e.target.value)} onKeyDown={handleKeyDown}
                placeholder="Enter domain (e.g. github.com)"
                style={{
                  flex: 1, padding: "8px 12px", borderRadius: 8,
                  background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)",
                  color: "#cbd5e1", fontSize: 12, outline: "none", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                }}
              />
              <button onClick={addUrl} style={{
                padding: "8px 16px", borderRadius: 8, cursor: "pointer",
                background: "rgba(6,182,212,0.15)", border: "1px solid rgba(6,182,212,0.3)",
                color: "#06b6d4", fontSize: 11, fontWeight: 700, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                display: "flex", alignItems: "center", gap: 4, whiteSpace: "nowrap",
                transition: "all 0.2s",
              }}
                onMouseEnter={e => { e.currentTarget.style.background = "rgba(6,182,212,0.25)"; }}
                onMouseLeave={e => { e.currentTarget.style.background = "rgba(6,182,212,0.15)"; }}
              >
                <Plus size={13} /> Add URL
              </button>
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, minHeight: 36 }}>
              {urls.length === 0 ? (
                <span style={{ color: "var(--text-muted, #475569)", fontSize: 11, padding: 8 }}>No domains added yet</span>
              ) : (
                urls.map((url, idx) => (
                  <div key={idx} style={{
                    display: "flex", alignItems: "center", gap: 6,
                    padding: "5px 8px 5px 12px", borderRadius: 20,
                    background: "rgba(6,182,212,0.08)", border: "1px solid rgba(6,182,212,0.2)",
                    backdropFilter: "blur(12px)",
                  }}>
                    <Globe size={11} color="#06b6d4" />
                    <span style={{ color: "#e2e8f0", fontSize: 11, fontWeight: 600 }}>{url}</span>
                    <button onClick={() => removeUrl(idx)} style={{
                      width: 18, height: 18, borderRadius: "50%",
                      border: "none", cursor: "pointer",
                      background: "rgba(255,255,255,0.08)", color: "#94a3b8",
                      display: "flex", alignItems: "center", justifyContent: "center",
                      fontSize: 10, padding: 0, lineHeight: 1,
                      transition: "all 0.15s",
                    }}
                      onMouseEnter={e => { e.currentTarget.style.background = "rgba(239,68,68,0.3)"; e.currentTarget.style.color = "#ef4444"; }}
                      onMouseLeave={e => { e.currentTarget.style.background = "rgba(255,255,255,0.08)"; e.currentTarget.style.color = "#94a3b8"; }}
                    >
                      <X size={10} />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div style={{
          display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 10,
          padding: "14px 24px", borderTop: "1px solid rgba(255,255,255,0.06)",
        }}>
          <button onClick={onClose} style={{
            padding: "8px 20px", borderRadius: 8,
            background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)",
            color: "#94a3b8", fontSize: 12, fontWeight: 600, cursor: "pointer",
            fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.04em",
          }}>
            Cancel
          </button>
          <button onClick={() => void handleSave()} disabled={saving || !activeScheduleId} style={{
            padding: "8px 24px", borderRadius: 8,
            background: "linear-gradient(135deg, rgba(139,92,246,0.3), rgba(6,182,212,0.2))",
            border: "1px solid rgba(139,92,246,0.5)",
            color: "#c4b5fd", fontSize: 12, fontWeight: 700, cursor: "pointer",
            fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.06em",
            opacity: saving || !activeScheduleId ? 0.5 : 1,
            transition: "all 0.2s",
          }}
            onMouseEnter={e => { if (!saving && activeScheduleId) e.currentTarget.style.boxShadow = "0 0 20px rgba(139,92,246,0.25)"; }}
            onMouseLeave={e => { e.currentTarget.style.boxShadow = "none"; }}
          >
            {saving ? "Saving…" : "Save Assessment"}
          </button>
        </div>
      </div>
    </div>
  );
}