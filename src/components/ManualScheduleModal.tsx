import { useState, useEffect, useMemo } from "react";
import { X, Plus, Clock, Trash2, Edit2, Check, Laptop, Globe, Sparkles, Search, RefreshCw } from "lucide-react";
import {
  fetchDaySchedule,
  saveScheduleBlock,
  fetchInstalledApps,
  loadManualAssessment,
  setBlockAllowlist,
  runSystemDiscovery,
  inTauriShell,
  getHostOsLabel,
  toAppIconSrc,
  type DayScheduleBlock,
  type InstalledAppRow,
} from "../lib/tauriApi";
import { suggestResourcesForTask } from "../lib/appSuggestions";
import TimePickerInput from "./shared/TimePickerInput";

interface ManualScheduleModalProps {
  onClose: () => void;
  onSaved: () => void;
  initialEditBlockId?: number | null;
}

const format12h = (hhmm: string) => {
  if (!hhmm) return "";
  const [h, m] = hhmm.split(":").map(Number);
  const ampm = h >= 12 ? "PM" : "AM";
  return `${((h % 12) || 12).toString().padStart(2, "0")}:${m.toString().padStart(2, "0")} ${ampm}`;
};

export default function ManualScheduleModal({ onClose, onSaved, initialEditBlockId }: ManualScheduleModalProps) {
  const [blocks, setBlocks] = useState<DayScheduleBlock[]>([]);
  const [taskName, setTaskName] = useState("");
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [dayChoice, setDayChoice] = useState<"today" | "tomorrow">("today");
  const [editingId, setEditingId] = useState<number | null>(initialEditBlockId || null);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);
  const [deletingBlock, setDeletingBlock] = useState<DayScheduleBlock | null>(null);
  const [installedApps, setInstalledApps] = useState<InstalledAppRow[]>([]);
  const [selectedApps, setSelectedApps] = useState<Set<string>>(new Set());
  const [userEditedApps, setUserEditedApps] = useState(false);
  const [urls, setUrls] = useState<string[]>([]);
  const [urlInput, setUrlInput] = useState("");
  const [appSearch, setAppSearch] = useState("");
  const [scanningApps, setScanningApps] = useState(false);

  const suggestions = useMemo(
    () => suggestResourcesForTask(taskName, installedApps),
    [taskName, installedApps],
  );

  // Auto-preselect task-matched apps while typing a new block until user customizes manually
  useEffect(() => {
    if (editingId || userEditedApps || !taskName.trim()) return;
    if (suggestions.suggestedApps.length > 0) {
      setSelectedApps(new Set(suggestions.suggestedApps.slice(0, 4).map(a => a.exeName)));
    }
    if (suggestions.suggestedUrls.length > 0 && urls.length === 0) {
      setUrls(suggestions.suggestedUrls.slice(0, 3));
    }
  }, [taskName, editingId, userEditedApps, suggestions, urls.length]);

  const toggleApp = (exeName: string) => {
    setUserEditedApps(true);
    setSelectedApps(prev => {
      const next = new Set(prev);
      if (next.has(exeName)) next.delete(exeName);
      else next.add(exeName);
      return next;
    });
  };

  const addUrl = (raw?: string) => {
    const src = (raw ?? urlInput).trim().toLowerCase();
    if (!src) return;
    let domain = src.replace(/^https?:\/\//, "").split("/")[0].split("?")[0];
    if (domain && !urls.includes(domain)) {
      setUrls(prev => [...prev, domain]);
    }
    if (!raw) setUrlInput("");
  };

  const handleScanAppsNow = async () => {
    if (!inTauriShell()) return;
    setScanningApps(true);
    try {
      await runSystemDiscovery();
      const refreshed = await fetchInstalledApps();
      setInstalledApps(refreshed || []);
      flash(`Scanned ${refreshed?.length ?? 0} ${getHostOsLabel()} desktop apps`);
    } catch (e) {
      flash(`App scan failed: ${e}`);
    } finally {
      setScanningApps(false);
    }
  };

  const flash = (m: string) => {
    setMsg(m);
    setTimeout(() => setMsg(null), 2500);
  };

  const getDateStampForChoice = (choice: "today" | "tomorrow") => {
    const d = new Date();
    if (choice === "tomorrow") d.setDate(d.getDate() + 1);
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  };

  const loadBlocks = async (choice: "today" | "tomorrow" = dayChoice) => {
    try {
      const targetDate = getDateStampForChoice(choice);
      const [dayBlocks, appsList] = await Promise.all([
        fetchDaySchedule(targetDate),
        inTauriShell() ? fetchInstalledApps().catch(() => []) : Promise.resolve([]),
      ]);
      setBlocks(dayBlocks);
      setInstalledApps(appsList || []);
      if (initialEditBlockId) {
        const found = dayBlocks.find(b => b.id === initialEditBlockId);
        if (found) {
          setEditingId(found.id);
          setTaskName(found.task_name);
          // Normalize to HH:MM for the input[type="time"]
          const normTime = (t: string) => t ? t.substring(0, 5) : "";
          setStartTime(normTime(found.start_time || ""));
          setEndTime(normTime(found.end_time || ""));
          try {
            const existing = await loadManualAssessment(found.id);
            setSelectedApps(new Set(existing.apps || []));
            setUrls(existing.urls || []);
            setUserEditedApps(true);
          } catch { /* empty */ }
        }
      }
    } catch { /* empty */ }
    setLoading(false);
  };

  useEffect(() => {
    void loadBlocks(dayChoice);
  }, [initialEditBlockId, dayChoice]);

  const handleSaveBlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskName.trim()) {
      flash("Please enter a task name");
      return;
    }
    if (!startTime || !endTime) {
      flash("Please select start and end times");
      return;
    }

    setSaving(true);
    const targetDate = getDateStampForChoice(dayChoice);

    try {
      const savedId = await saveScheduleBlock({
        id: editingId,
        task_name: taskName,
        start_time: startTime,
        end_time: endTime,
        date_stamp: targetDate,
        status: "scheduled",
      });
      if (savedId && (selectedApps.size > 0 || urls.length > 0)) {
        await setBlockAllowlist(savedId, Array.from(selectedApps), urls);
      }
      flash(editingId ? "Schedule block & apps updated" : "Schedule block & selected apps added");
      setTaskName("");
      setStartTime("");
      setEndTime("");
      setEditingId(null);
      setSelectedApps(new Set());
      setUrls([]);
      setUserEditedApps(false);
      await loadBlocks();
      onSaved();
    } catch (err) {
      flash(`Failed to save: ${err}`);
    }
    setSaving(false);
  };

  const handleEditClick = (block: DayScheduleBlock) => {
    setEditingId(block.id);
    setTaskName(block.task_name);
    const normTime = (t: string) => t ? t.substring(0, 5) : "";
    setStartTime(normTime(block.start_time || ""));
    setEndTime(normTime(block.end_time || ""));
    setUserEditedApps(true);
    void loadManualAssessment(block.id)
      .then(existing => {
        setSelectedApps(new Set(existing.apps || []));
        setUrls(existing.urls || []);
      })
      .catch(() => {});
  };

  const handleDeleteClick = (block: DayScheduleBlock) => {
    setDeletingBlock(block);
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setTaskName("");
    setStartTime("");
    setEndTime("");
    setSelectedApps(new Set());
    setUrls([]);
    setUserEditedApps(false);
  };

  return (
    <div style={{
      position: "fixed", inset: 0, zIndex: 9999,
      display: "flex", alignItems: "center", justifyContent: "center",
      background: "rgba(0,0,0,0.7)", backdropFilter: "blur(8px)",
    }}>
      <div style={{
        width: 600, maxHeight: "90vh", display: "flex", flexDirection: "column",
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
            <div style={{ color: "#8b5cf6", fontSize: 14, fontWeight: 700, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.06em" }}>
              Manual Schedule Builder
            </div>
            <div style={{ color: "var(--text-muted, #64748b)", fontSize: 11, marginTop: 2 }}>
              Create or modify your timeline block by block for today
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
            background: "rgba(139,92,246,0.1)", border: "1px solid rgba(139,92,246,0.25)",
            color: "#c4b5fd", fontSize: 12, fontWeight: 600, textAlign: "center",
          }}>
            {msg}
          </div>
        )}

        <div style={{ flex: 1, overflow: "auto", padding: "20px 24px", display: "flex", flexDirection: "column", gap: 20 }} className="scrollbar-thin">
          {/* Add / Edit Form */}
          <form onSubmit={handleSaveBlock} style={{
            padding: 16, borderRadius: 12, border: "1px solid rgba(255,255,255,0.05)",
            background: "rgba(255,255,255,0.02)", display: "flex", flexDirection: "column", gap: 12
          }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <Plus size={14} color="#8b5cf6" />
                <span style={{ color: "#fff", fontSize: 11, fontWeight: 700, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.08em" }}>
                  {editingId ? "Edit Schedule Block" : "Add New Schedule Block"}
                </span>
              </div>
              <div style={{ display: "inline-flex", borderRadius: 8, background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)", padding: 2, gap: 2 }}>
                {(["today", "tomorrow"] as const).map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setDayChoice(opt)}
                    style={{
                      padding: "3px 10px",
                      borderRadius: 6,
                      border: "none",
                      cursor: "pointer",
                      fontSize: 10,
                      fontWeight: 700,
                      letterSpacing: "0.06em",
                      textTransform: "uppercase",
                      background: dayChoice === opt ? "rgba(6,182,212,0.22)" : "transparent",
                      color: dayChoice === opt ? "#22d3ee" : "#94a3b8",
                    }}
                  >
                    {opt === "today" ? "Today" : "Tomorrow"}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1.45fr 1fr 1fr", gap: 10 }}>
              <div>
                <label style={{ color: "#94a3b8", fontSize: 10, letterSpacing: "0.06em", display: "block", marginBottom: 4 }}>TASK / SUBJECT NAME</label>
                <input
                  className="sdes-input"
                  placeholder="e.g. Python & DSA"
                  value={taskName}
                  onChange={e => setTaskName(e.target.value)}
                  style={{ width: "100%", padding: "9px 12px" }}
                />
              </div>
              <div>
                <label style={{ color: "#94a3b8", fontSize: 10, letterSpacing: "0.06em", display: "block", marginBottom: 4 }}>START TIME</label>
                <TimePickerInput
                  ariaLabel="Start time"
                  value={startTime}
                  onChange={setStartTime}
                  placeholder="04:30 PM"
                />
              </div>
              <div>
                <label style={{ color: "#94a3b8", fontSize: 10, letterSpacing: "0.06em", display: "block", marginBottom: 4 }}>END TIME</label>
                <TimePickerInput
                  ariaLabel="End time"
                  value={endTime}
                  onChange={setEndTime}
                  relativeTo={startTime}
                  placeholder="05:30 PM"
                />
              </div>
            </div>

            {/* Task-matched Laptop App Suggestions & Selector */}
            <div style={{
              padding: 12, borderRadius: 10,
              background: "rgba(6,182,212,0.05)", border: "1px solid rgba(6,182,212,0.18)",
              display: "flex", flexDirection: "column", gap: 10,
            }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <Sparkles size={13} color="#06b6d4" />
                  <span style={{ color: "#22d3ee", fontSize: 11, fontWeight: 700, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.05em" }}>
                    RECOMMENDED APPS ({suggestions.taskCategoryLabel.toUpperCase()})
                  </span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <span style={{ color: "#94a3b8", fontSize: 10 }}>
                    {selectedApps.size} app(s) · {urls.length} URL(s)
                  </span>
                  {installedApps.length === 0 && inTauriShell() && (
                    <button
                      type="button"
                      onClick={() => void handleScanAppsNow()}
                      disabled={scanningApps}
                      style={{
                        background: "rgba(6,182,212,0.15)", border: "1px solid rgba(6,182,212,0.3)",
                        borderRadius: 6, padding: "2px 8px", color: "#22d3ee", fontSize: 10, cursor: "pointer",
                        display: "flex", alignItems: "center", gap: 4,
                      }}
                    >
                      <RefreshCw size={10} className={scanningApps ? "animate-spin" : ""} /> Scan Apps
                    </button>
                  )}
                </div>
              </div>

              {suggestions.suggestedApps.length > 0 ? (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {suggestions.suggestedApps.map(app => {
                    const checked = selectedApps.has(app.exeName);
                    return (
                      <button
                        type="button"
                        key={app.exeName}
                        onClick={() => toggleApp(app.exeName)}
                        style={{
                          display: "inline-flex", alignItems: "center", gap: 6,
                          padding: "5px 9px", borderRadius: 7, cursor: "pointer",
                          background: checked ? "rgba(6,182,212,0.22)" : "rgba(255,255,255,0.04)",
                          border: checked ? "1px solid rgba(6,182,212,0.55)" : "1px solid rgba(255,255,255,0.08)",
                          color: checked ? "#fff" : "#94a3b8", fontSize: 11, fontWeight: 600,
                        }}
                      >
                        {toAppIconSrc(app.iconBase64) ? (
                          <img src={toAppIconSrc(app.iconBase64)} alt="" style={{ width: 14, height: 14, objectFit: "contain" }} />
                        ) : (
                          <Laptop size={12} color={checked ? "#22d3ee" : "#64748b"} />
                        )}
                        {app.displayName || app.exeName}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div style={{ color: "#94a3b8", fontSize: 10.5 }}>
                  {installedApps.length === 0
                    ? "No desktop apps indexed yet — click Scan Apps or search below once scanned."
                    : "Type a task name (e.g. Python, Writing, Study, Design) to get smart app suggestions."}
                </div>
              )}

              {/* Search all installed apps on laptop */}
              {installedApps.length > 0 && (
                <div>
                  <div style={{ position: "relative" }}>
                    <Search size={12} color="#64748b" style={{ position: "absolute", left: 8, top: 8 }} />
                    <input
                      value={appSearch}
                      onChange={e => setAppSearch(e.target.value)}
                      placeholder="Pick any other installed app on this laptop…"
                      className="sdes-input"
                      style={{ width: "100%", padding: "5px 8px 5px 26px", fontSize: 11 }}
                    />
                  </div>
                  {appSearch.trim() && (
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 5, marginTop: 6, maxHeight: 84, overflowY: "auto" }}>
                      {installedApps
                        .filter(a => `${a.displayName} ${a.exeName}`.toLowerCase().includes(appSearch.toLowerCase()))
                        .slice(0, 12)
                        .map(app => {
                          const checked = selectedApps.has(app.exeName);
                          return (
                            <button
                              type="button"
                              key={`all-${app.exeName}`}
                              onClick={() => toggleApp(app.exeName)}
                              style={{
                                display: "inline-flex", alignItems: "center", gap: 5,
                                padding: "4px 8px", borderRadius: 6, cursor: "pointer",
                                background: checked ? "rgba(139,92,246,0.22)" : "rgba(255,255,255,0.03)",
                                border: checked ? "1px solid rgba(139,92,246,0.5)" : "1px solid rgba(255,255,255,0.07)",
                                color: checked ? "#fff" : "#cbd5e1", fontSize: 10.5,
                              }}
                            >
                              {app.displayName || app.exeName}
                            </button>
                          );
                        })}
                    </div>
                  )}
                </div>
              )}

              {/* Suggested + Custom Websites */}
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
                <Globe size={12} color="#8b5cf6" />
                {urls.map((u, idx) => (
                  <span key={`${u}-${idx}`} style={{
                    display: "inline-flex", alignItems: "center", gap: 4,
                    padding: "3px 7px", borderRadius: 6, fontSize: 10.5,
                    background: "rgba(139,92,246,0.16)", border: "1px solid rgba(139,92,246,0.35)", color: "#ddd6fe",
                  }}>
                    {u}
                    <button
                      type="button"
                      onClick={() => setUrls(prev => prev.filter((_, i) => i !== idx))}
                      style={{ background: "none", border: "none", color: "#a78bfa", cursor: "pointer", padding: 0, lineHeight: 1 }}
                    >
                      ×
                    </button>
                  </span>
                ))}
                <input
                  value={urlInput}
                  onChange={e => setUrlInput(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === "Enter") { e.preventDefault(); addUrl(); }
                  }}
                  placeholder="+ add domain (google.com)"
                  className="sdes-input"
                  style={{ width: 150, padding: "4px 8px", fontSize: 10.5 }}
                />
                {urlInput.trim() && (
                  <button type="button" onClick={() => addUrl()} style={{
                    background: "rgba(139,92,246,0.2)", border: "1px solid rgba(139,92,246,0.4)",
                    borderRadius: 6, padding: "4px 8px", color: "#e9d5ff", fontSize: 10.5, cursor: "pointer",
                  }}>Add</button>
                )}
              </div>
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 4 }}>
              {editingId && (
                <button
                  type="button"
                  onClick={handleCancelEdit}
                  className="sdes-btn-ghost"
                  style={{ padding: "6px 14px", fontSize: 11 }}
                >
                  Cancel Edit
                </button>
              )}
              <button
                type="submit"
                disabled={saving}
                style={{
                  padding: "8px 18px", borderRadius: 8,
                  background: "linear-gradient(135deg, rgba(139,92,246,0.3), rgba(6,182,212,0.2))",
                  border: "1px solid rgba(139,92,246,0.5)",
                  color: "#c4b5fd", fontSize: 11, fontWeight: 700,
                  fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.06em",
                  cursor: "pointer", display: "flex", alignItems: "center", gap: 6,
                  transition: "all 0.2s ease",
                }}
              >
                {editingId ? <Check size={12} /> : <Plus size={12} />}
                {saving ? "Saving…" : editingId ? "Update Block" : "Add to Timeline"}
              </button>
            </div>
          </form>

          {/* Timeline list */}
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
              <Clock size={14} color="#06b6d4" />
              <span style={{ color: "#06b6d4", fontSize: 11, fontWeight: 700, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.08em" }}>
                Current Timeline Blocks
              </span>
              <span style={{ color: "var(--text-muted, #475569)", fontSize: 10, marginLeft: "auto" }}>
                {blocks.length} blocks
              </span>
            </div>

            {loading ? (
              <div style={{ textAlign: "center", padding: 24, color: "var(--text-muted, #475569)", fontSize: 12 }}>Loading timeline…</div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {blocks.length === 0 ? (
                  <div style={{
                    textAlign: "center", padding: "30px 0",
                    border: "1px dashed rgba(255,255,255,0.05)", borderRadius: 10,
                    color: "var(--text-muted, #475569)", fontSize: 12
                  }}>
                    No schedule blocks created yet.
                  </div>
                ) : (
                  blocks.map(block => (
                    <div
                      key={block.id}
                      style={{
                        display: "flex", alignItems: "center", gap: 12,
                        padding: "10px 14px", borderRadius: 10,
                        background: "rgba(255,255,255,0.03)",
                        border: "1px solid rgba(255,255,255,0.05)",
                      }}
                    >
                      <div style={{
                        width: 24, height: 24, borderRadius: "50%",
                        background: "rgba(6,182,212,0.1)",
                        display: "flex", alignItems: "center", justifyContent: "center",
                      }}>
                        <Clock size={12} color="#06b6d4" />
                      </div>

                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ color: "#e2e8f0", fontSize: 12, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {block.task_name}
                        </div>
                        <div style={{ color: "var(--text-muted, #64748b)", fontSize: 10, display: "flex", gap: 6, marginTop: 1 }}>
                          <span>{format12h(block.start_time)}</span>
                          <span>–</span>
                          <span>{format12h(block.end_time)}</span>
                        </div>
                      </div>

                      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                        <button
                          onClick={() => handleEditClick(block)}
                          style={{
                            width: 28, height: 28, borderRadius: 6,
                            background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.06)",
                            cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center",
                            color: "#94a3b8", transition: "all 0.15s"
                          }}
                          onMouseEnter={e => { e.currentTarget.style.background = "rgba(6,182,212,0.12)"; e.currentTarget.style.color = "#06b6d4"; }}
                          onMouseLeave={e => { e.currentTarget.style.background = "rgba(255,255,255,0.04)"; e.currentTarget.style.color = "#94a3b8"; }}
                        >
                          <Edit2 size={12} />
                        </button>
                        <button
                          onClick={() => void handleDeleteClick(block)}
                          style={{
                            width: 28, height: 28, borderRadius: 6,
                            background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.06)",
                            cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center",
                            color: "#94a3b8", transition: "all 0.15s"
                          }}
                          onMouseEnter={e => { e.currentTarget.style.background = "rgba(239,68,68,0.12)"; e.currentTarget.style.color = "#ef4444"; }}
                          onMouseLeave={e => { e.currentTarget.style.background = "rgba(255,255,255,0.04)"; e.currentTarget.style.color = "#94a3b8"; }}
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div style={{
          display: "flex", alignItems: "center", justifyContent: "flex-end",
          padding: "14px 24px", borderTop: "1px solid rgba(255,255,255,0.06)",
        }}>
          <button onClick={onClose} style={{
            padding: "8px 24px", borderRadius: 8,
            background: "linear-gradient(135deg, rgba(139,92,246,0.3), rgba(6,182,212,0.2))",
            border: "1px solid rgba(139,92,246,0.5)",
            color: "#c4b5fd", fontSize: 12, fontWeight: 700, cursor: "pointer",
            fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.06em",
          }}
            onMouseEnter={e => { e.currentTarget.style.boxShadow = "0 0 20px rgba(139,92,246,0.25)"; }}
            onMouseLeave={e => { e.currentTarget.style.boxShadow = "none"; }}
          >
            Done Builder
          </button>
        </div>
      </div>

      {deletingBlock && (
        <div style={{
          position: "fixed", inset: 0, zIndex: 10000,
          display: "flex", alignItems: "center", justifyContent: "center",
          background: "rgba(0,0,0,0.7)", backdropFilter: "blur(12px)",
          WebkitBackdropFilter: "blur(12px)"
        }}>
          <div style={{
            width: 400, padding: 24, borderRadius: 16,
            background: "rgba(8,15,35,0.85)", backdropFilter: "blur(32px)",
            WebkitBackdropFilter: "blur(32px)",
            border: "1px solid rgba(239,68,68,0.3)",
            boxShadow: "0 24px 80px rgba(0,0,0,0.6), inset 0 1px 0 rgba(255,255,255,0.06)",
            textAlign: "center"
          }}>
            <div style={{
              width: 56, height: 56, borderRadius: "50%",
              background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.25)",
              display: "flex", alignItems: "center", justifyContent: "center",
              margin: "0 auto 16px"
            }}>
              <Trash2 size={24} color="#ef4444" />
            </div>
            <h3 style={{
              color: "#fff", fontSize: 16, fontWeight: 700,
              fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.05em",
              marginBottom: 8
            }}>
              Delete Schedule Block?
            </h3>
            <p style={{
              color: "#94a3b8", fontSize: 12, lineHeight: 1.6,
              marginBottom: 24, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)"
            }}>
              Are you sure you want to delete <strong style={{ color: "#fff" }}>"{deletingBlock.task_name}"</strong>?<br />
              This will remove the block from today's focus timeline.
            </p>
            <div style={{ display: "flex", gap: 12, justifyContent: "center" }}>
              <button
                onClick={() => setDeletingBlock(null)}
                style={{
                  padding: "8px 20px", borderRadius: 8,
                  background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)",
                  color: "#cbd5e1", fontSize: 12, fontWeight: 600, cursor: "pointer",
                  fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", minWidth: 100,
                  transition: "all 0.2s"
                }}
                onMouseEnter={e => e.currentTarget.style.background = "rgba(255,255,255,0.08)"}
                onMouseLeave={e => e.currentTarget.style.background = "rgba(255,255,255,0.04)"}
              >
                Cancel
              </button>
              <button
                onClick={async () => {
                  const block = deletingBlock;
                  setDeletingBlock(null);
                  try {
                    await saveScheduleBlock({
                      id: block.id,
                      task_name: block.task_name,
                      start_time: block.start_time,
                      end_time: block.end_time,
                      date_stamp: block.date_stamp,
                      status: "deleted",
                    });
                    flash("Block deleted");
                    await loadBlocks();
                    onSaved();
                  } catch (err) {
                    flash(`Failed to delete: ${err}`);
                  }
                }}
                style={{
                  padding: "8px 20px", borderRadius: 8,
                  background: "linear-gradient(135deg, rgba(239,68,68,0.3), rgba(220,38,38,0.2))",
                  border: "1px solid rgba(239,68,68,0.5)",
                  color: "#fca5a5", fontSize: 12, fontWeight: 700, cursor: "pointer",
                  fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", minWidth: 100,
                  boxShadow: "0 0 16px rgba(239,68,68,0.15)",
                  transition: "all 0.2s"
                }}
                onMouseEnter={e => {
                  e.currentTarget.style.boxShadow = "0 0 24px rgba(239,68,68,0.3)";
                  e.currentTarget.style.transform = "translateY(-1px)";
                }}
                onMouseLeave={e => {
                  e.currentTarget.style.boxShadow = "0 0 16px rgba(239,68,68,0.15)";
                  e.currentTarget.style.transform = "translateY(0)";
                }}
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
