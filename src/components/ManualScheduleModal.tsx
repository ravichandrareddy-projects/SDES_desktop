import { useState, useEffect } from "react";
import { X, Plus, Clock, Trash2, Edit2, Check } from "lucide-react";
import {
  fetchDaySchedule,
  saveScheduleBlock,
  type DayScheduleBlock,
} from "../lib/tauriApi";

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
  const [startHour, setStartHour] = useState("");
  const [startMin, setStartMin] = useState("");
  const [endHour, setEndHour] = useState("");
  const [endMin, setEndMin] = useState("");
  const [editingId, setEditingId] = useState<number | null>(initialEditBlockId || null);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);
  const [deletingBlock, setDeletingBlock] = useState<DayScheduleBlock | null>(null);

  const hoursOptions = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0"));
  const minutesOptions = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, "0"));

  const flash = (m: string) => {
    setMsg(m);
    setTimeout(() => setMsg(null), 2500);
  };

  const loadBlocks = async () => {
    try {
      const dayBlocks = await fetchDaySchedule();
      setBlocks(dayBlocks);
      if (initialEditBlockId) {
        const found = dayBlocks.find(b => b.id === initialEditBlockId);
        if (found) {
          setEditingId(found.id);
          setTaskName(found.task_name);
          const [sh, sm] = (found.start_time || "").split(":");
          setStartHour(sh || "");
          setStartMin(sm || "");
          const [eh, em] = (found.end_time || "").split(":");
          setEndHour(eh || "");
          setEndMin(em || "");
        }
      }
    } catch { /* empty */ }
    setLoading(false);
  };

  useEffect(() => {
    void loadBlocks();
  }, [initialEditBlockId]);

  const handleSaveBlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskName.trim()) {
      flash("Please enter a task name");
      return;
    }
    if (!startHour || !startMin || !endHour || !endMin) {
      flash("Please select start and end times");
      return;
    }

    setSaving(true);
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    const today = `${year}-${month}-${day}`;

    const startTime = `${startHour}:${startMin}`;
    const endTime = `${endHour}:${endMin}`;

    try {
      await saveScheduleBlock({
        id: editingId,
        task_name: taskName,
        start_time: startTime,
        end_time: endTime,
        date_stamp: today,
        status: "scheduled",
      });
      flash(editingId ? "Schedule block updated" : "Schedule block added");
      setTaskName("");
      setStartHour("");
      setStartMin("");
      setEndHour("");
      setEndMin("");
      setEditingId(null);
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
    const [sh, sm] = (block.start_time || "").split(":");
    setStartHour(sh || "");
    setStartMin(sm || "");
    const [eh, em] = (block.end_time || "").split(":");
    setEndHour(eh || "");
    setEndMin(em || "");
  };

  const handleDeleteClick = (block: DayScheduleBlock) => {
    setDeletingBlock(block);
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setTaskName("");
    setStartHour("");
    setStartMin("");
    setEndHour("");
    setEndMin("");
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
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <Plus size={14} color="#8b5cf6" />
              <span style={{ color: "#fff", fontSize: 11, fontWeight: 700, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.08em" }}>
                {editingId ? "Edit Schedule Block" : "Add New Schedule Block"}
              </span>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr 1fr", gap: 10 }}>
              <div>
                <label style={{ color: "#94a3b8", fontSize: 10, letterSpacing: "0.06em", display: "block", marginBottom: 4 }}>TASK / SUBJECT NAME</label>
                <input
                  className="sdes-input"
                  placeholder="e.g. Python & DSA"
                  value={taskName}
                  onChange={e => setTaskName(e.target.value)}
                  style={{ width: "100%", padding: "8px 12px" }}
                />
              </div>
              <div>
                <label style={{ color: "#94a3b8", fontSize: 10, letterSpacing: "0.06em", display: "block", marginBottom: 4 }}>START TIME</label>
                <div style={{ display: "flex", gap: 4 }}>
                  <select
                    className="sdes-input"
                    value={startHour}
                    onChange={e => setStartHour(e.target.value)}
                    style={{ flex: 1, padding: "8px 4px", fontSize: 11, background: "rgba(8,15,35,0.9)", color: "#cbd5e1", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 8, outline: "none", cursor: "pointer" }}
                  >
                    <option value="" disabled style={{ background: "#080f23" }}>HH</option>
                    {hoursOptions.map(h => (
                      <option key={h} value={h} style={{ background: "#080f23" }}>{h}</option>
                    ))}
                  </select>
                  <span style={{ color: "var(--text-muted, #475569)", alignSelf: "center" }}>:</span>
                  <select
                    className="sdes-input"
                    value={startMin}
                    onChange={e => setStartMin(e.target.value)}
                    style={{ flex: 1, padding: "8px 4px", fontSize: 11, background: "rgba(8,15,35,0.9)", color: "#cbd5e1", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 8, outline: "none", cursor: "pointer" }}
                  >
                    <option value="" disabled style={{ background: "#080f23" }}>MM</option>
                    {minutesOptions.map(m => (
                      <option key={m} value={m} style={{ background: "#080f23" }}>{m}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label style={{ color: "#94a3b8", fontSize: 10, letterSpacing: "0.06em", display: "block", marginBottom: 4 }}>END TIME</label>
                <div style={{ display: "flex", gap: 4 }}>
                  <select
                    className="sdes-input"
                    value={endHour}
                    onChange={e => setEndHour(e.target.value)}
                    style={{ flex: 1, padding: "8px 4px", fontSize: 11, background: "rgba(8,15,35,0.9)", color: "#cbd5e1", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 8, outline: "none", cursor: "pointer" }}
                  >
                    <option value="" disabled style={{ background: "#080f23" }}>HH</option>
                    {hoursOptions.map(h => (
                      <option key={h} value={h} style={{ background: "#080f23" }}>{h}</option>
                    ))}
                  </select>
                  <span style={{ color: "var(--text-muted, #475569)", alignSelf: "center" }}>:</span>
                  <select
                    className="sdes-input"
                    value={endMin}
                    onChange={e => setEndMin(e.target.value)}
                    style={{ flex: 1, padding: "8px 4px", fontSize: 11, background: "rgba(8,15,35,0.9)", color: "#cbd5e1", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 8, outline: "none", cursor: "pointer" }}
                  >
                    <option value="" disabled style={{ background: "#080f23" }}>MM</option>
                    {minutesOptions.map(m => (
                      <option key={m} value={m} style={{ background: "#080f23" }}>{m}</option>
                    ))}
                  </select>
                </div>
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
