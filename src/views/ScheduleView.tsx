import { useCallback, useEffect, useState } from "react";
import type { LucideIcon } from "lucide-react";
import {
  Plus,
  Play, Pause, RotateCcw, Trash2, Edit3,
  Sun, Coffee, BookOpen, Code2, Brain, Dumbbell,
} from "lucide-react";
import { Glass, Ring, FadeIn, PulseDot, useCountdownTimer } from "../components/shared";
import { useTelemetry } from "../context/TelemetryContext";
import {
  DayScheduleBlock,
  fetchDaySchedule,
  generateSchedule,
  saveScheduleBlock,
} from "../lib/tauriApi";

function slotIcon(task: string): { Icon: LucideIcon; color: string; type: string } {
  const lower = task.toLowerCase();
  if (lower.includes("break") || lower.includes("lunch")) return { Icon: Coffee, color: "#f59e0b", type: "break" };
  if (lower.includes("python") || lower.includes("code") || lower.includes("project")) return { Icon: Code2, color: "#06b6d4", type: "focus" };
  if (lower.includes("dsa") || lower.includes("machine") || lower.includes("study")) return { Icon: Brain, color: "#a855f7", type: "focus" };
  if (lower.includes("exercise")) return { Icon: Dumbbell, color: "#22c55e", type: "personal" };
  if (lower.includes("read")) return { Icon: BookOpen, color: "#a855f7", type: "personal" };
  if (lower.includes("morning")) return { Icon: Sun, color: "#f59e0b", type: "personal" };
  return { Icon: Brain, color: "#06b6d4", type: "focus" };
}

function format12h(hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number);
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

interface ScheduleViewProps {
  onNavigate?: (view: string) => void;
}

export default function ScheduleView({ onNavigate }: ScheduleViewProps) {
  const { summary, refresh, isTauri } = useTelemetry();
  const [blocks, setBlocks] = useState<DayScheduleBlock[]>([]);
  const [activeTab, setActiveTab] = useState("Day");
  const [paused, setPaused] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [addGoals, setAddGoals] = useState("Python Programming, DSA");
  const [addSubjects, setAddSubjects] = useState("");
  const [addHours, setAddHours] = useState(8);
  const [addBreakMins, setAddBreakMins] = useState(15);
  const tabs = ["Day", "Week", "Month"];

  const loadBlocks = useCallback(async () => {
    if (!isTauri) return;
    const day = await fetchDaySchedule();
    setBlocks(day);
  }, [isTauri]);

  useEffect(() => {
    void loadBlocks();
  }, [loadBlocks, summary]);

  const current = summary?.currentTask;
  const { display: timer, seconds: timerSecs } = useCountdownTimer(current?.remainingSeconds ?? 0, paused);
  const timerPct = current?.totalSeconds
    ? Math.min(100, ((current.totalSeconds - timerSecs) / current.totalSeconds) * 100)
    : 0;

  const upcoming = summary?.upcomingSchedule ?? [];
  const today = new Date();
  const monthLabel = today.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  const dayLabel = today.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

  const focusSessions = blocks.filter((b) => !b.status.includes("break") && !b.task_name.toLowerCase().includes("break")).length;
  const breaks = blocks.length - focusSessions;
  const completion = summary?.todayMissionStatus ?? 0;
  const focusTime = summary?.productivityStats.totalFocusTime ?? "0m";

  const handleAddSession = async () => {
    if (!showAddForm) {
      setShowAddForm(true);
      return;
    }
    if (!addGoals.trim()) {
      setMsg("Enter at least one goal.");
      return;
    }
    try {
      await generateSchedule(addGoals.trim(), addHours, addSubjects.trim() || undefined, addBreakMins);
      await refresh();
      await loadBlocks();
      setShowAddForm(false);
      setMsg("Schedule generated.");
    } catch (err) {
      setMsg(err instanceof Error ? err.message : String(err));
    }
  };

  const handleEdit = async (block: DayScheduleBlock) => {
    const task_name = window.prompt("Task name:", block.task_name);
    if (!task_name?.trim()) return;
    try {
      await saveScheduleBlock({
        id: block.id,
        task_name: task_name.trim(),
        start_time: block.start_time,
        end_time: block.end_time,
        date_stamp: block.date_stamp,
        status: block.status,
      });
      await refresh();
      await loadBlocks();
      setMsg("Block updated.");
    } catch (err) {
      setMsg(err instanceof Error ? err.message : String(err));
    }
  };

  const handleDelete = async (block: DayScheduleBlock) => {
    if (!window.confirm(`Delete "${block.task_name}"?`)) return;
    try {
      await saveScheduleBlock({
        id: block.id,
        task_name: block.task_name,
        start_time: block.start_time,
        end_time: block.end_time,
        date_stamp: block.date_stamp,
        status: "deleted",
      });
      await refresh();
      await loadBlocks();
      setMsg("Block removed.");
    } catch (err) {
      setMsg(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div>
      <FadeIn>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 14 }}>
          <div>
            <div style={{ color: "#fff", fontSize: 20, fontWeight: 900, fontFamily: "'Orbitron', monospace", letterSpacing: "0.05em" }}>SCHEDULE</div>
            <div style={{ color: "#64748b", fontSize: 12, marginTop: 4 }}>Plan, organize and manage your focus sessions</div>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            {tabs.map((tab) => (
              <button key={tab} onClick={() => setActiveTab(tab)} style={{
                padding: "6px 16px", borderRadius: 8, fontSize: 12, fontWeight: 600, cursor: "pointer",
                fontFamily: "'Rajdhani', sans-serif",
                background: activeTab === tab ? "rgba(6,182,212,0.2)" : "rgba(255,255,255,0.04)",
                border: activeTab === tab ? "1px solid rgba(6,182,212,0.4)" : "1px solid rgba(255,255,255,0.08)",
                color: activeTab === tab ? "#06b6d4" : "#64748b",
              }}>{tab}</button>
            ))}
          </div>
        </div>
      </FadeIn>

      {msg && (
        <div style={{ marginBottom: 10, padding: "8px 12px", borderRadius: 8, background: "rgba(6,182,212,0.08)", color: "#94a3b8", fontSize: 11 }}>
          {msg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-3">
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <FadeIn delay={100}>
            <Glass className="p-4">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
                <span style={{ color: "#e2e8f0", fontSize: 13, fontWeight: 700, fontFamily: "'Orbitron', monospace" }}>{monthLabel}</span>
                <button onClick={() => void handleAddSession()} style={{
                  display: "flex", alignItems: "center", gap: 6, padding: "6px 14px", borderRadius: 8,
                  background: "rgba(6,182,212,0.15)", border: "1px solid rgba(6,182,212,0.3)",
                  color: "#06b6d4", fontSize: 12, fontWeight: 700, cursor: "pointer",
                }}>
                  <Plus size={14} /> Add Session
                </button>
              </div>
              <div style={{ color: "#475569", fontSize: 11 }}>{dayLabel}</div>
              {showAddForm && (
                <div style={{ marginTop: 14, display: "flex", flexDirection: "column", gap: 8 }}>
                  <input
                    value={addGoals}
                    onChange={(e) => setAddGoals(e.target.value)}
                    placeholder="Goals (comma-separated)"
                    style={fieldStyle}
                  />
                  <input
                    value={addSubjects}
                    onChange={(e) => setAddSubjects(e.target.value)}
                    placeholder="Subjects (optional)"
                    style={fieldStyle}
                  />
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                    <input type="number" min={1} max={16} value={addHours} onChange={(e) => setAddHours(Number(e.target.value))} style={fieldStyle} />
                    <input type="number" min={5} max={60} value={addBreakMins} onChange={(e) => setAddBreakMins(Number(e.target.value))} style={fieldStyle} placeholder="Break min" />
                  </div>
                  <button onClick={() => void handleAddSession()} style={{
                    padding: "8px 12px", borderRadius: 8, cursor: "pointer",
                    background: "rgba(6,182,212,0.2)", border: "1px solid rgba(6,182,212,0.35)",
                    color: "#06b6d4", fontSize: 11, fontWeight: 700,
                  }}>
                    Generate AI Schedule
                  </button>
                </div>
              )}
            </Glass>
          </FadeIn>

          <FadeIn delay={200}>
            <Glass className="p-4">
              <div style={{ color: "#94a3b8", fontSize: 11, fontWeight: 700, letterSpacing: "0.12em", marginBottom: 14 }}>TIMELINE</div>
              {blocks.length === 0 ? (
                <p style={{ color: "#475569", fontSize: 11, textAlign: "center", padding: 24 }}>
                  No schedule yet. Click &quot;Add Session&quot; to generate today&apos;s AI plan.
                </p>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  {blocks.map((block) => {
                    const { Icon, color, type } = slotIcon(block.task_name);
                    return (
                      <div key={block.id} style={{
                        display: "flex", alignItems: "center", gap: 12, padding: "10px 12px", borderRadius: 10,
                        background: type === "focus" ? "rgba(6,182,212,0.06)" : "rgba(255,255,255,0.02)",
                        border: `1px solid ${type === "focus" ? "rgba(6,182,212,0.15)" : "rgba(255,255,255,0.05)"}`,
                      }}>
                        <div style={{ color: "#475569", fontSize: 11, fontFamily: "'Share Tech Mono', monospace", width: 72 }}>
                          {format12h(block.start_time)}
                        </div>
                        <div style={{ width: 32, height: 32, borderRadius: 8, background: `${color}22`, display: "flex", alignItems: "center", justifyContent: "center" }}>
                          <Icon size={15} color={color} />
                        </div>
                        <div style={{ flex: 1, color: "#e2e8f0", fontSize: 12, fontWeight: 700 }}>{block.task_name}</div>
                        <button onClick={() => void handleEdit(block)} style={{ background: "none", border: "none", color: "#475569", cursor: "pointer" }}>
                          <Edit3 size={12} />
                        </button>
                        <button onClick={() => void handleDelete(block)} style={{ background: "none", border: "none", color: "#475569", cursor: "pointer" }}>
                          <Trash2 size={12} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </Glass>
          </FadeIn>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <FadeIn delay={150}>
            <Glass className="p-4" style={{ textAlign: "center" }}>
              <div style={{ color: "#94a3b8", fontSize: 11, fontWeight: 700, letterSpacing: "0.12em", marginBottom: 12 }}>ACTIVE SESSION</div>
              <Ring pct={timerPct} size={140} stroke={10} color="#06b6d4" glow="#06b6d4" bg="rgba(6,182,212,0.08)">
                <div style={{ textAlign: "center" }}>
                  <div className="timer-glow" style={{ color: "#fff", fontSize: 24, fontWeight: 900, fontFamily: "'Share Tech Mono', monospace" }}>
                    {current?.isActive ? timer : "00:00:00"}
                  </div>
                  <div style={{ color: "#06b6d4", fontSize: 10, marginTop: 4 }}>REMAINING</div>
                </div>
              </Ring>
              <div style={{ color: "#fff", fontSize: 14, fontWeight: 700, marginTop: 12 }}>{current?.title ?? "No Active Session"}</div>
              <div style={{ display: "flex", justifyContent: "center", gap: 10, marginTop: 14 }}>
                <button onClick={() => setPaused((p) => !p)} style={{
                  width: 44, height: 44, borderRadius: "50%", cursor: "pointer",
                  background: "rgba(245,158,11,0.2)", border: "1px solid rgba(245,158,11,0.4)", color: "#f59e0b",
                  display: "flex", alignItems: "center", justifyContent: "center",
                }}>
                  {paused ? <Play size={18} fill="currentColor" /> : <Pause size={18} />}
                </button>
                <button onClick={() => { setPaused(false); void refresh(); }} style={{
                  width: 44, height: 44, borderRadius: "50%", cursor: "pointer",
                  background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.3)", color: "#ef4444",
                  display: "flex", alignItems: "center", justifyContent: "center",
                }}>
                  <RotateCcw size={16} />
                </button>
              </div>
            </Glass>
          </FadeIn>

          <FadeIn delay={250}>
            <Glass className="p-4">
              <div style={{ color: "#94a3b8", fontSize: 11, fontWeight: 700, letterSpacing: "0.12em", marginBottom: 14 }}>UPCOMING SESSIONS</div>
              {upcoming.length === 0 ? (
                <p style={{ color: "#475569", fontSize: 11, textAlign: "center" }}>No upcoming blocks.</p>
              ) : (
                upcoming.map((s) => (
                  <div key={s.scheduleId} style={{ padding: "10px", borderRadius: 8, marginBottom: 6, background: "rgba(255,255,255,0.02)" }}>
                    <div style={{ color: "#e2e8f0", fontSize: 12, fontWeight: 700 }}>{s.task}</div>
                    <div style={{ color: "#475569", fontSize: 10 }}>{s.time}</div>
                    {s.status === "current" && <PulseDot color="#22c55e" />}
                  </div>
                ))
              )}
              <button onClick={() => onNavigate?.("Dashboard")} style={{
                width: "100%", marginTop: 8, padding: "8px 0", cursor: "pointer",
                background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)",
                borderRadius: 8, color: "#94a3b8", fontSize: 12,
              }}>
                Open Dashboard
              </button>
            </Glass>
          </FadeIn>

          <FadeIn delay={300}>
            <Glass className="p-4">
              <div style={{ color: "#94a3b8", fontSize: 11, fontWeight: 700, letterSpacing: "0.12em", marginBottom: 12 }}>TODAY&apos;S OVERVIEW</div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                {[
                  { label: "Focus Sessions", value: String(focusSessions), color: "#06b6d4" },
                  { label: "Total Focus Time", value: focusTime, color: "#a855f7" },
                  { label: "Breaks", value: String(breaks), color: "#f59e0b" },
                  { label: "Completion", value: `${completion}%`, color: "#22c55e" },
                ].map(({ label, value, color }) => (
                  <div key={label} style={{ padding: 10, borderRadius: 8, background: "rgba(255,255,255,0.03)", textAlign: "center" }}>
                    <div style={{ color, fontSize: 18, fontWeight: 900, fontFamily: "'Orbitron', monospace" }}>{value}</div>
                    <div style={{ color: "#475569", fontSize: 9, marginTop: 2 }}>{label}</div>
                  </div>
                ))}
              </div>
            </Glass>
          </FadeIn>
        </div>
      </div>
    </div>
  );
}

const fieldStyle: React.CSSProperties = {
  width: "100%",
  padding: "8px 10px",
  borderRadius: 8,
  background: "rgba(255,255,255,0.05)",
  border: "1px solid rgba(255,255,255,0.1)",
  color: "#e2e8f0",
  fontSize: 11,
};
