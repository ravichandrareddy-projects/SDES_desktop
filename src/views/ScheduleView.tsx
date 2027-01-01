import { useState, useEffect, useCallback, useMemo } from "react";
import {
  Calendar, Code2, BookOpen, Coffee, Target, Clock,
  Sparkles, ArrowRight, Loader2,
  Shield, Zap, Brain,
  Circle, CircleCheck,
  Cpu, Globe, Laptop, CheckSquare,
  MoreVertical, Edit2, Trash2, GripVertical, Info,
} from "lucide-react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { FadeIn, PulseDot, ToggleSwitch } from "../components/shared";
import GlassSelect from "../components/shared/GlassSelect";
import AssessmentModal from "../components/AssessmentModal";
import ManualScheduleModal from "../components/ManualScheduleModal";
import AiBridgeModal from "../components/AiBridgeModal";
import EgoScheduleModal from "../components/EgoScheduleModal";
import { listen } from "@tauri-apps/api/event";
import { useTelemetry } from "../context/TelemetryContext";
import { useAnimations } from "../context/AnimationContext";
import { useTutorial } from "../context/TutorialContext";
import {
  fetchDaySchedule, generateSchedule, saveScheduleBulk, getSystemScanStats,
  saveScheduleBlock, launchResourcesBatch, inTauriShell, errorText,
  type DayScheduleBlock, type SystemScanStats,
} from "../lib/tauriApi";

interface ScheduleViewProps { onNavigate?: (view: string) => void; }

const slotIcon = (task: string) => {
  const t = task.toLowerCase();
  if (t.includes("break") || t.includes("lunch") || t.includes("rest")) return { Icon: Coffee, color: "#f59e0b" };
  if (t.includes("code") || t.includes("program") || t.includes("python") || t.includes("web") || t.includes("dev")) return { Icon: Code2, color: "#06b6d4" };
  if (t.includes("study") || t.includes("dsa") || t.includes("read") || t.includes("learn") || t.includes("math")) return { Icon: BookOpen, color: "#8b5cf6" };
  if (t.includes("review") || t.includes("improve") || t.includes("polish")) return { Icon: Target, color: "#22c55e" };
  return { Icon: Target, color: "var(--text-secondary, #94a3b8)" };
};

const blockColor = (task: string): string => {
  const t = task.toLowerCase();
  if (t.includes("lunch") || t.includes("eat") || t.includes("meal")) return "#f59e0b";
  if (t.includes("break") || t.includes("rest") || t.includes("relax")) return "#8b5cf6";
  if (t.includes("code") || t.includes("program") || t.includes("python") || t.includes("web") || t.includes("dev") || t.includes("deep") || t.includes("focus") || t.includes("machine") || t.includes("ai ") || t.includes("dsa") || t.includes("concept") || t.includes("practice")) return "#06b6d4";
  if (t.includes("review") || t.includes("improve") || t.includes("polish") || t.includes("free time")) return "#22c55e";
  return "#64748b";
};

const blockSubtitle = (task: string): string => {
  const t = task.toLowerCase();
  if (t.includes("lunch") || t.includes("eat") || t.includes("meal")) return "Eat & Relax";
  if (t.includes("break") || t.includes("rest") || t.includes("relax")) return "Rest & Refresh";
  if (t.includes("review") || t.includes("improve") || t.includes("free time") || t.includes("revision")) return "Review & Improve";
  return "Deep Work";
};

const format12h = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  const ampm = h >= 12 ? "PM" : "AM";
  return `${((h % 12) || 12).toString().padStart(2, "0")}:${m.toString().padStart(2, "0")} ${ampm}`;
};

const calcDuration = (start: string, end: string): string => {
  const [sh, sm] = start.split(":").map(Number);
  const [eh, em] = end.split(":").map(Number);
  const mins = (eh * 60 + em) - (sh * 60 + sm);
  if (mins >= 60) return `${Math.floor(mins / 60)}h ${mins % 60}m`;
  return `${mins}m`;
};

const schedContainer = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { staggerChildren: 0.08, delayChildren: 0.04 } },
  static: { opacity: 1 },
} as const;
const dropDownCard = {
  hidden: { y: -30, opacity: 0 },
  show: { y: 0, opacity: 1, transition: { type: "spring", stiffness: 100, damping: 15 } },
  static: { y: 0, opacity: 1 },
} as const;
const slideLeftBlock = {
  hidden: { x: -40, opacity: 0 },
  show: { x: 0, opacity: 1, transition: { type: "spring", stiffness: 100, damping: 15 } },
  static: { x: 0, opacity: 1 },
} as const;
const slideUpBlock = {
  hidden: { y: 40, opacity: 0 },
  show: { y: 0, opacity: 1, transition: { type: "spring", stiffness: 100, damping: 15 } },
  static: { y: 0, opacity: 1 },
} as const;
const slideRightBlock = {
  hidden: { x: 40, opacity: 0 },
  show: { x: 0, opacity: 1, transition: { type: "spring", stiffness: 100, damping: 15 } },
  static: { x: 0, opacity: 1 },
} as const;

export default function ScheduleView({ onNavigate }: ScheduleViewProps) {
  const { refresh } = useTelemetry();
  const { prefs } = useAnimations();
  const { notifyAction } = useTutorial();
  const sAnim = prefs.globalMotion && prefs.scheduleMotion ? "show" : "static";
  const [blocks, setBlocks] = useState<DayScheduleBlock[]>([]);
  const [creationMode, setCreationMode] = useState<"manual" | "ai">("ai");
  const [prompt, setPrompt] = useState("");
  const [generating, setGenerating] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [lastSaved, setLastSaved] = useState<string | null>(null);
  const [autoArrange, setAutoArrange] = useState(true);

  // Auto Arrange: keep blocks in time order; switching it on also removes overlaps
  // by moving later blocks to start after the previous one ends (same length).
  const toMin = (t: string) => { const [h, m] = (t || "0:0").split(":").map(Number); return (h || 0) * 60 + (m || 0); };
  const toHHMM = (n: number) => `${String(Math.floor(n / 60) % 24).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;
  useEffect(() => {
    if (!autoArrange || blocks.length < 2) return;
    const sorted = [...blocks].sort((a, b) => toMin(a.start_time) - toMin(b.start_time));
    if (sorted.some((b, i) => b !== blocks[i])) setBlocks(sorted);
  }, [autoArrange, blocks]);
  const toggleAutoArrange = (on: boolean) => {
    setAutoArrange(on);
    if (!on) return;
    let moved = 0;
    const sorted = [...blocks].sort((a, b) => toMin(a.start_time) - toMin(b.start_time));
    for (let i = 1; i < sorted.length; i++) {
      const prevEnd = toMin(sorted[i - 1].end_time);
      const start = toMin(sorted[i].start_time);
      if (start < prevEnd) {
        const len = Math.max(5, toMin(sorted[i].end_time) - start);
        sorted[i] = { ...sorted[i], start_time: toHHMM(prevEnd), end_time: toHHMM(prevEnd + len) };
        moved++;
      }
    }
    setBlocks(sorted);
    toast.success(moved ? `Arranged — moved ${moved} overlapping block${moved === 1 ? "" : "s"}. Save to keep it.` : "Blocks are in order — no overlaps.");
  };
  const [dayView, setDayView] = useState("Today");
  const [tomorrowCount, setTomorrowCount] = useState(0);
  const [scanStats, setScanStats] = useState<SystemScanStats | null>(null);
  const [assessmentOpen, setAssessmentOpen] = useState(false);
  const [assessmentScheduleId, setAssessmentScheduleId] = useState<number | null>(null);
  const [assessmentTaskName, setAssessmentTaskName] = useState("");

  // Modal & Menu states for Manual Schedule CRUD
  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [aiBridgeOpen, setAiBridgeOpen] = useState(false);
  const [egoScheduleOpen, setEgoScheduleOpen] = useState(false);
  const [editBlockId, setEditBlockId] = useState<number | null>(null);
  const [activeMenuBlockId, setActiveMenuBlockId] = useState<number | null>(null);
  const [deletingBlock, setDeletingBlock] = useState<DayScheduleBlock | null>(null);

  // Multi-delete states
  const [selectedBlockIds, setSelectedBlockIds] = useState<number[]>([]);
  const [deletingMultiple, setDeletingMultiple] = useState(false);

  // Global listener to close context menus when clicking away
  useEffect(() => {
    const handleGlobalClick = () => {
      setActiveMenuBlockId(null);
    };
    window.addEventListener("click", handleGlobalClick);
    return () => window.removeEventListener("click", handleGlobalClick);
  }, []);

  const localDateStamp = (offsetDays: number) => {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };

  const formatShortDate = (stamp: string) => {
    const [y, m, day] = stamp.split("-").map(Number);
    if (!y || !m || !day) return stamp;
    return new Date(y, m - 1, day).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  };

  const loadBlocks = useCallback(async () => {
    try {
      const todayStr = localDateStamp(0);
      const tmrwStr = localDateStamp(1);
      if (dayView === "Tomorrow") {
        const list = await fetchDaySchedule(tmrwStr);
        setBlocks(list);
        setTomorrowCount(list.length);
      } else if (dayView === "Next 7 Days") {
        const results = await Promise.all(
          Array.from({ length: 7 }, (_, i) => fetchDaySchedule(localDateStamp(i))),
        );
        const merged = results
          .flat()
          .sort((a, b) => (a.date_stamp || todayStr).localeCompare(b.date_stamp || todayStr) || a.start_time.localeCompare(b.start_time));
        setBlocks(merged);
        setTomorrowCount(results[1]?.length ?? 0);
      } else {
        const [todayList, tmrwList] = await Promise.all([
          fetchDaySchedule(todayStr),
          fetchDaySchedule(tmrwStr),
        ]);
        setBlocks(todayList);
        setTomorrowCount(tmrwList.length);
      }
    } catch { /* empty */ }
  }, [dayView]);

  const handleDeleteBlock = (block: DayScheduleBlock) => {
    setDeletingBlock(block);
  };

  useEffect(() => { void loadBlocks(); }, [loadBlocks]);

  useEffect(() => {
    if (!inTauriShell()) return;
    let unlisten: (() => void) | null = null;
    void listen("schedule-updated", () => {
      void loadBlocks();
      void refresh();
    }).then((fn) => {
      unlisten = fn;
    });
    return () => {
      if (unlisten) unlisten();
    };
  }, [loadBlocks, refresh]);

  useEffect(() => {
    const onOpenEgo = () => setEgoScheduleOpen(true);
    window.addEventListener("sdes:open-ego-schedule", onOpenEgo);
    return () => window.removeEventListener("sdes:open-ego-schedule", onOpenEgo);
  }, []);

  useEffect(() => {
    void getSystemScanStats()
      .then(setScanStats)
      .catch(() => {});
  }, []);

  const flash = (m: string) => { setMsg(m); setTimeout(() => setMsg(null), 3000); };

  const handleGenerate = async () => {
    if (!prompt.trim()) { flash("Please enter your goals"); return; }
    setGenerating(true);
    try {
      await generateSchedule(prompt, 8, undefined, 15);
      await loadBlocks();
      await refresh();
      flash("AI schedule generated successfully!");
    } catch (e) { flash(`Generation failed: ${e}`); }
    setGenerating(false);
  };

  const handleSave = async () => {
    try {
      const payload = blocks.map(b => ({
        id: b.id,
        task_name: b.task_name,
        start_time: b.start_time,
        end_time: b.end_time,
        date_stamp: b.date_stamp,
        status: b.status,
      }));
      await saveScheduleBulk(payload);
      setLastSaved(new Date().toLocaleString("en-GB", {
        day: "numeric", month: "short", year: "numeric",
        hour: "2-digit", minute: "2-digit",
      }));
      flash("Schedule saved successfully!");
    } catch (e) { flash(`Save failed: ${e}`); }
  };

  const handleReset = async () => {
    try {
      const blocksToDelete = blocks.filter(b => b.id);
      for (const block of blocksToDelete) {
        await saveScheduleBlock({
          id: block.id,
          task_name: block.task_name,
          start_time: block.start_time,
          end_time: block.end_time,
          date_stamp: block.date_stamp,
          status: "deleted",
        });
      }
      setBlocks([]);
      flash("Schedule timeline cleared");
      await loadBlocks();
      await refresh();
    } catch (err) {
      flash(`Failed to clear: ${err}`);
    }
  };

  const openAssessment = (blockId?: number, task?: string) => {
    const firstFocus = blocks.find(b => !b.task_name.toLowerCase().includes("break"));
    setAssessmentScheduleId(blockId ?? firstFocus?.id ?? null);
    setAssessmentTaskName(task ?? firstFocus?.task_name ?? "Focus Block");
    setAssessmentOpen(true);
  };

  const focusBlocks = blocks.filter(b => !b.task_name.toLowerCase().includes("break"));
  const breakBlocks = blocks.filter(b => b.task_name.toLowerCase().includes("break"));

  const totalFocusMins = focusBlocks.reduce((sum, b) => {
    const [sh, sm] = b.start_time.split(":").map(Number);
    const [eh, em] = b.end_time.split(":").map(Number);
    return sum + (eh * 60 + em) - (sh * 60 + sm);
  }, 0);

  const focusHours = `${Math.floor(totalFocusMins / 60)}h ${totalFocusMins % 60}m`;
  const lastBlock = blocks[blocks.length - 1];
  const estCompletion = lastBlock ? format12h(lastBlock.end_time) : "—";
  const statsRows = useMemo(() => [
    { icon: Clock, label: "Focus Duration", value: focusHours, color: "#06b6d4" },
    { icon: Brain, label: "Priority", value: "High", color: "#8b5cf6" },
    { icon: Target, label: "Tasks Planned", value: focusBlocks.length, color: "#22c55e" },
    { icon: Coffee, label: "Breaks Scheduled", value: breakBlocks.length, color: "#f59e0b" },
    { icon: Calendar, label: "Est. Completion", value: estCompletion, color: "#8b5cf6" },
    { icon: Zap, label: "Difficulty Level", value: "Intermediate", color: "#06b6d4" },
  ], [focusHours, focusBlocks.length, breakBlocks.length, estCompletion]);

  const now = new Date();
  const nowMins = now.getHours() * 60 + now.getMinutes();

  return (
    <motion.div variants={schedContainer} initial={sAnim === "show" ? "hidden" : false} animate={sAnim} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {msg && (
        <div style={{
          padding: "8px 16px", borderRadius: 10,
          background: "rgba(6,182,212,0.1)", border: "1px solid rgba(6,182,212,0.3)",
          color: "#06b6d4", fontSize: 12, fontWeight: 600,
          animation: "fade-in-up 0.3s ease",
        }}>
          {msg}
        </div>
      )}

      {/* ═══ MAIN 12-COL GRID ═══ */}
      <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 12 }}>

        {/* ═══ LEFT COLUMN — col-span-8 equivalent ═══ */}
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>

          {/* SECTION 1: CHOOSE CREATION MODE */}
          <motion.div variants={dropDownCard} initial="hidden" animate="show">
          <FadeIn delay={0}>
            <div style={{ marginBottom: 4 }}>
              <span style={{ color: "#06b6d4", fontSize: 12, fontWeight: 700, letterSpacing: "0.12em", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>
                1. Choose How You Want to Create Your Schedule
              </span>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              {/* Card A: Manual Mode */}
              <div
                data-tour="schedule-manual-card"
                onClick={() => setCreationMode("manual")}
                className="dashboard-card"
                style={{
                  padding: 16, cursor: "pointer",
                  background: "rgba(255,255,255,0.05)",
                  border: `1px solid ${creationMode === "manual" ? "rgba(139,92,246,0.6)" : "rgba(6,182,212,0.18)"}`,
                  boxShadow: creationMode === "manual" ? "0 0 20px rgba(139,92,246,0.2)" : "0 8px 32px rgba(0,0,0,0.3)",
                }}
                onMouseEnter={e => { if (creationMode !== "manual") e.currentTarget.style.borderColor = "rgba(139,92,246,0.3)"; }}
                onMouseLeave={e => { if (creationMode !== "manual") e.currentTarget.style.borderColor = "rgba(6,182,212,0.18)"; }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 12 }}>
                  <div style={{
                    width: 40, height: 40, borderRadius: 10,
                    background: "rgba(139,92,246,0.12)",
                    border: "1px solid rgba(139,92,246,0.25)",
                    display: "flex", alignItems: "center", justifyContent: "center",
                  }}>
                    <Calendar size={18} color="#8b5cf6" />
                  </div>
                  {creationMode === "manual"
                    ? <CircleCheck size={20} color="#8b5cf6" fill="#8b5cf6" />
                    : <Circle size={20} color="#334155" />}
                </div>
                <div style={{ color: "var(--text-white, #fff)", fontSize: 14, fontWeight: 700, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.04em", marginBottom: 6 }}>Manual Mode</div>
                <div style={{ color: "var(--text-muted, #64748b)", fontSize: 12, lineHeight: 1.5, marginBottom: 14 }}>
                  Create and customize your schedule block by block. Full control over timing, tasks, and priorities.
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setCreationMode("manual");
                    setManualModalOpen(true);
                    notifyAction("schedule-manual-opened");
                  }}
                  className="sdes-btn-ghost"
                  style={{
                    width: "100%", border: "1px solid rgba(139,92,246,0.4)", color: "#8b5cf6",
                    }}
                >
                  Create Manually <ArrowRight size={12} />
                </button>
              </div>

              {/* Card B: AI Schedule Generator */}
              <div
                data-tour="schedule-ai-card"
                onClick={() => setCreationMode("ai")}
                className="dashboard-card"
                style={{
                  padding: 16, cursor: "pointer",
                  background: "rgba(255,255,255,0.05)",
                  border: `1px solid ${creationMode === "ai" ? "rgba(6,182,212,0.6)" : "rgba(6,182,212,0.18)"}`,
                  boxShadow: creationMode === "ai" ? "0 0 20px rgba(6,182,212,0.2)" : "0 8px 32px rgba(0,0,0,0.3)",
                }}
                onMouseEnter={e => { if (creationMode !== "ai") e.currentTarget.style.borderColor = "rgba(6,182,212,0.3)"; }}
                onMouseLeave={e => { if (creationMode !== "ai") e.currentTarget.style.borderColor = "rgba(6,182,212,0.18)"; }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 12 }}>
                  <div style={{
                    width: 40, height: 40, borderRadius: 10,
                    background: "rgba(6,182,212,0.15)",
                    border: "1px solid rgba(6,182,212,0.35)",
                    display: "flex", alignItems: "center", justifyContent: "center",
                    boxShadow: creationMode === "ai" ? "0 0 16px rgba(6,182,212,0.25)" : "none",
                  }}>
                    <Zap size={18} color="#06b6d4" />
                  </div>
                  {creationMode === "ai"
                    ? <CircleCheck size={20} color="#06b6d4" fill="#06b6d4" style={{ filter: "drop-shadow(0 0 6px rgba(6,182,212,0.5))" }} />
                    : <Circle size={20} color="#334155" />}
                </div>
                <div style={{ color: "var(--text-white, #fff)", fontSize: 14, fontWeight: 700, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.04em", marginBottom: 6 }}>AI Schedule Generator</div>
                <div style={{ color: "var(--text-muted, #64748b)", fontSize: 12, lineHeight: 1.5, marginBottom: 14 }}>
                  Describe your goals and let AI create an optimized daily schedule with resource assignments.
                </div>
                {creationMode === "ai" && (
                  <div style={{ marginTop: 4 }}>
                    <textarea
                      value={prompt}
                      onChange={e => setPrompt(e.target.value)}
                      rows={3}
                      style={{
                        width: "100%", padding: "10px 12px", borderRadius: 8,
                        background: "#0B101E", border: "1px solid rgba(255,255,255,0.1)",
                        color: "#cbd5e1", fontSize: 12, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                        resize: "vertical", outline: "none",
                      }}
                      placeholder="Describe your learning goals and focus areas..."
                    />
                    <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
                      <button
                        data-tour="schedule-ego-local-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEgoScheduleOpen(true);
                          notifyAction("schedule-ai-opened");
                        }}
                        className="sdes-btn-primary"
                        style={{
                          flex: 1,
                          minWidth: 140,
                          background: "linear-gradient(135deg, rgba(16,185,129,0.34), rgba(6,182,212,0.28))",
                          border: "1px solid rgba(52,211,153,0.55)",
                          boxShadow: "0 0 20px rgba(16,185,129,0.18)",
                          borderRadius: 12,
                        }}
                      >
                        <Sparkles size={14} /> EGO AI (Local)
                      </button>
                      <button
                        data-tour="schedule-ai-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          setAiBridgeOpen(true);
                          notifyAction("schedule-ai-opened");
                        }}
                        className="sdes-btn-ghost"
                        style={{
                          padding: "0 12px",
                          border: "1px solid rgba(6,182,212,0.4)",
                          borderRadius: 12,
                          fontSize: 11.5,
                          color: "#67e8f9",
                        }}
                      >
                        External AI
                      </button>
                      <button
                        onClick={(e) => { e.stopPropagation(); void handleGenerate(); }}
                        disabled={generating}
                        title="Use built-in / API key generator directly"
                        className="sdes-btn-ghost"
                        style={{
                          padding: "0 12px",
                          border: "1px solid rgba(255,255,255,0.14)",
                          borderRadius: 12,
                          fontSize: 11,
                        }}
                      >
                        {generating
                          ? <Loader2 size={13} style={{ animation: "rotate-ring 1s linear infinite" }} />
                          : "API"}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </FadeIn>

          </motion.div>

          {/* SECTION 2: GENERATED SCHEDULE TIMELINE */}
          <motion.div data-tour="schedule-timeline" variants={slideLeftBlock} initial="hidden" animate="show">
          <FadeIn delay={100}>
            <div className="dashboard-card" style={{
              padding: "20px 24px",
            }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 24 }}>
                <span style={{ color: "#06b6d4", fontSize: 13, fontWeight: 700, letterSpacing: "0.08em", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>
                  2. Generated Schedule <span style={{ color: "var(--text-muted, #64748b)", fontSize: 11, fontWeight: 400, letterSpacing: "normal", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>(You can edit anytime)</span>
                </span>
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <span style={{ color: "var(--text-muted, #64748b)", fontSize: 10, letterSpacing: "0.06em" }}>Auto Arrange</span>
                  <ToggleSwitch enabled={autoArrange} onChange={toggleAutoArrange} />
                </div>
                <GlassSelect
                  value={dayView}
                  options={["Today", "Tomorrow", "Next 7 Days"]}
                  onChange={setDayView}
                  ariaLabel="Schedule view granularity"
                  minWidth={118}
                />
              </div>
            </div>

            <div style={{ maxWidth: 800, margin: "0 auto" }}>
              {blocks.length === 0 ? (
                <div style={{ textAlign: "center", padding: "var(--schedule-empty-space, 40px) 0", color: "var(--text-muted, #475569)" }}>
                  <Calendar size={32} style={{ marginBottom: 12, opacity: 0.5 }} />
                  <div style={{ fontSize: 14, fontWeight: 600 }}>
                    {dayView === "Tomorrow"
                      ? "No schedule for tomorrow yet"
                      : dayView === "Next 7 Days"
                        ? "No schedule for the next 7 days yet"
                        : "No schedule generated yet"}
                  </div>
                  <div style={{ fontSize: 12, marginTop: 4 }}>
                    {dayView === "Today" && tomorrowCount > 0
                      ? `${tomorrowCount} session${tomorrowCount === 1 ? "" : "s"} scheduled for Tomorrow.`
                      : 'Enter your goals in the AI generator and click "Generate Schedule"'}
                  </div>
                  {dayView === "Today" && tomorrowCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setDayView("Tomorrow")}
                      style={{
                        marginTop: 12,
                        padding: "7px 14px",
                        borderRadius: 9,
                        background: "rgba(var(--tab-active-color-rgb, 74, 222, 128), 0.16)",
                        border: "1px solid rgba(var(--tab-active-color-rgb, 74, 222, 128), 0.45)",
                        color: "var(--tab-active-color, #4ade80)",
                        fontSize: 12,
                        fontWeight: 700,
                        cursor: "pointer",
                      }}
                    >
                      View Tomorrow ({tomorrowCount}) →
                    </button>
                  )}
                </div>
              ) : (
                <div style={{ position: "relative", paddingLeft: 106 }}>
                  {/* Vertical connecting line */}
                  <div style={{
                    position: "absolute", left: 76, top: 24, bottom: 24,
                    width: 0, borderLeft: "1px dashed rgba(255,255,255,0.2)",
                  }} />

                  {blocks.map((block, idx) => {
                    const color = blockColor(block.task_name);
                    const subtitle = blockSubtitle(block.task_name);
                    const [sh, sm] = block.start_time.split(":").map(Number);
                    const [eh, em] = block.end_time.split(":").map(Number);
                    const startMins = sh * 60 + sm;
                    const endMins = eh * 60 + em;
                    const isBlockToday = !block.date_stamp || block.date_stamp === localDateStamp(0);
                    const isPast = isBlockToday && nowMins >= endMins;
                    const durationMins = endMins - startMins;

                    return (
                      <div key={block.id ?? idx} style={{
                        position: "relative",
                        marginBottom: idx < blocks.length - 1 ? 8 : 0,
                      }}>
                        {/* Timeline dot */}
                        <div style={{
                          position: "absolute", left: -34, top: 16,
                          width: 9, height: 9, borderRadius: "50%",
                          background: color,
                          boxShadow: `0 0 12px ${color}`,
                          zIndex: 2,
                        }} />

                        {/* Timestamp label */}
                        <div style={{
                          position: "absolute", left: -106, top: dayView !== "Today" ? 6 : 11,
                          width: 60, textAlign: "right",
                          color: "var(--text-primary, #e2e8f0)",
                          fontSize: 11, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                          fontWeight: 600,
                          lineHeight: 1.15,
                        }}>
                          {dayView !== "Today" && block.date_stamp && (
                            <div style={{ fontSize: 9, color: "var(--tab-active-color, #4ade80)", fontWeight: 700, opacity: 0.9 }}>
                              {formatShortDate(block.date_stamp)}
                            </div>
                          )}
                          {format12h(block.start_time)}
                        </div>

                        {/* Task block */}
                        <div style={{
                          display: "flex", alignItems: "center", gap: 14,
                          padding: "10px 16px", borderRadius: 8,
                          background: `${color}1A`,
                          border: `1px solid ${color}33`,

                          backdropFilter: "blur(16px)",
                          WebkitBackdropFilter: "blur(16px)",
                          opacity: isPast ? 0.4 : 1,
                          transition: "all 0.3s cubic-bezier(0.4, 0, 0.2, 1)",
                          cursor: "pointer",
                        }}
                          onMouseEnter={e => {
                            e.currentTarget.style.background = `${color}26`;
                          }}
                          onMouseLeave={e => {
                            e.currentTarget.style.background = `${color}1A`;
                          }}
                        >
                          {block.id !== undefined && (
                            <div
                              onClick={(e) => {
                                e.stopPropagation();
                                if (block.id !== undefined) {
                                  setSelectedBlockIds(prev => 
                                    prev.includes(block.id!) ? prev.filter(id => id !== block.id) : [...prev, block.id!]
                                  );
                                }
                              }}
                              style={{
                                width: 18, height: 18, borderRadius: 4,
                                border: `1px solid ${selectedBlockIds.includes(block.id) ? "#ef4444" : "rgba(255,255,255,0.2)"}`,
                                background: selectedBlockIds.includes(block.id) ? "rgba(239,68,68,0.2)" : "transparent",
                                display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer",
                                transition: "all 0.2s ease", flexShrink: 0,
                              }}
                            >
                              {selectedBlockIds.includes(block.id) && <CheckSquare size={12} color="#ef4444" />}
                            </div>
                          )}
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ color: "var(--text-primary, #e2e8f0)", fontSize: 13, fontWeight: 600, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.02em" }}>
                              {block.task_name}
                            </div>
                            <div style={{ color: `${color}b3`, fontSize: 10, marginTop: 2, fontWeight: 500 }}>
                              {subtitle}
                            </div>
                          </div>
                          
                          <div style={{
                            color: "var(--text-secondary, #94a3b8)", fontSize: 11, fontWeight: 600,
                            fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                            letterSpacing: "0.04em", marginRight: 16
                          }}>
                            {durationMins} min
                          </div>
                            {/* Drag handle & 3-dots */}
                            <div style={{ display: "flex", alignItems: "center", gap: 8, position: "relative" }}>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setActiveMenuBlockId(prev => prev === block.id ? null : block.id);
                                }}
                                style={{
                                  width: 24, height: 24, borderRadius: 6,
                                  background: "transparent", border: "none",
                                  cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center",
                                  color: "var(--text-muted, #64748b)", transition: "all 0.2s",
                                }}
                                onMouseEnter={e => { e.currentTarget.style.background = "rgba(255,255,255,0.06)"; e.currentTarget.style.color = "#fff"; }}
                                onMouseLeave={e => { e.currentTarget.style.background = "transparent"; e.currentTarget.style.color = "#64748b"; }}
                              >
                                <MoreVertical size={14} />
                              </button>

                              {activeMenuBlockId === block.id && (
                                <div style={{
                                  position: "absolute", right: 28, top: 0, zIndex: 1000,
                                  background: "rgba(15,23,42,0.85)", backdropFilter: "blur(24px)",
                                  WebkitBackdropFilter: "blur(24px)",
                                  border: "1px solid rgba(255,255,255,0.1)", borderRadius: 8,
                                  boxShadow: "0 10px 30px rgba(0,0,0,0.5)", padding: 4,
                                  display: "flex", flexDirection: "column", minWidth: 110,
                                }}>
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setEditBlockId(block.id);
                                      setManualModalOpen(true);
                                      setActiveMenuBlockId(null);
                                    }}
                                    style={{
                                      display: "flex", alignItems: "center", gap: 8,
                                      padding: "8px 10px", border: "none", background: "transparent",
                                      color: "#cbd5e1", fontSize: 11, fontWeight: 600, cursor: "pointer", borderRadius: 4,
                                      textAlign: "left", transition: "background 0.2s", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)"
                                    }}
                                    onMouseEnter={e => e.currentTarget.style.background = "rgba(255,255,255,0.06)"}
                                    onMouseLeave={e => e.currentTarget.style.background = "transparent"}
                                  >
                                    <Edit2 size={12} color="#06b6d4" />
                                    Edit Block
                                  </button>
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleDeleteBlock(block);
                                      setActiveMenuBlockId(null);
                                    }}
                                    style={{
                                      display: "flex", alignItems: "center", gap: 8,
                                      padding: "8px 10px", border: "none", background: "transparent",
                                      color: "#ef4444", fontSize: 11, fontWeight: 600, cursor: "pointer", borderRadius: 4,
                                      textAlign: "left", transition: "background 0.2s", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)"
                                    }}
                                    onMouseEnter={e => e.currentTarget.style.background = "rgba(239,68,68,0.1)"}
                                    onMouseLeave={e => e.currentTarget.style.background = "transparent"}
                                  >
                                    <Trash2 size={12} color="#ef4444" />
                                    Delete Block
                                  </button>
                                </div>
                              )}

                              <div style={{ color: "rgba(255,255,255,0.15)", display: "flex", cursor: "grab", padding: "0 4px" }}>
                                <GripVertical size={14} />
                              </div>
                            </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
              </div>
              <div style={{ marginTop: 20, display: "flex", alignItems: "center", gap: 6, color: "var(--text-muted, #475569)", fontSize: 11, letterSpacing: "0.02em", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>
                <Info size={14} style={{ color: "#06b6d4" }} />
                Drag & drop to reorder • Drag edges to resize • Click on any block to edit
              </div>
            </div>
          </FadeIn>

          </motion.div>

          {/* BOTTOM ACTION BAR */}
          <motion.div data-tour="schedule-bottom-actions" variants={slideUpBlock} initial="hidden" animate="show">
          <FadeIn delay={150}>
          <div className="dashboard-card" style={{
            padding: "10px 16px",
            display: "flex", alignItems: "center", justifyContent: "space-between",
          }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <Clock size={12} color="#475569" />
              <span style={{ color: "var(--text-muted, #475569)", fontSize: 11, letterSpacing: "0.04em" }}>
                {lastSaved
                  ? `Last Saved: ${lastSaved}`
                  : "No saves yet"}
              </span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <button
                onClick={() => {
                  if (!inTauriShell()) {
                    toast.info("Launching block resources requires the desktop app.");
                    return;
                  }
                  const targetId = selectedBlockIds[0] ?? blocks[0]?.id ?? null;
                  void launchResourcesBatch(undefined, targetId).then(
                    (rep) => toast.success(`Launched ${rep.launched} scheduled resource(s)${rep.skippedRunning > 0 ? ` (${rep.skippedRunning} already open)` : ""}`),
                    (e) => toast.warning(errorText(e) || "No resources configured for this block"),
                  );
                }}
                className="sdes-btn-ghost"
                style={{ padding: "8px 16px", fontSize: 11, border: "1px solid rgba(6,182,212,0.3)", color: "#06b6d4" }}
                title="Launch apps & websites for the selected (or active) focus block"
              >
                Launch Resources
              </button>
              <button
                onClick={() => openAssessment()}
                className="sdes-btn-ghost"
                style={{ padding: "8px 16px", fontSize: 11, border: "1px solid rgba(139,92,246,0.3)", color: "#8b5cf6" }}
              >
                Assessment
              </button>
              {selectedBlockIds.length > 0 && (
                <button
                  onClick={() => setDeletingMultiple(true)}
                  className="sdes-btn-ghost"
                  style={{ padding: "8px 16px", fontSize: 11, color: "#ef4444", border: "1px solid rgba(239,68,68,0.3)" }}
                >
                  Delete Selected ({selectedBlockIds.length})
                </button>
              )}
              <button
                onClick={() => void handleReset()}
                className="sdes-btn-ghost"
                style={{ padding: "8px 16px", fontSize: 11 }}
              >
                Reset Schedule
              </button>
              <button
                onClick={() => void handleSave()}
                style={{
                  padding: "8px 20px", borderRadius: 10,
                  background: "linear-gradient(135deg, rgba(139,92,246,0.3), rgba(6,182,212,0.2))",
                  border: "1px solid rgba(139,92,246,0.5)",
                  color: "#c4b5fd", fontSize: 12, fontWeight: 700,
                  fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.06em",
                  cursor: "pointer", display: "flex", alignItems: "center", gap: 6,
                  transition: "all 0.2s ease",
                  boxShadow: "0 0 16px rgba(139,92,246,0.15)",
                }}
                onMouseEnter={e => {
                  e.currentTarget.style.boxShadow = "0 0 24px rgba(139,92,246,0.3)";
                  e.currentTarget.style.transform = "translateY(-1px)";
                }}
                onMouseLeave={e => {
                  e.currentTarget.style.boxShadow = "0 0 16px rgba(139,92,246,0.15)";
                  e.currentTarget.style.transform = "translateY(0)";
                }}
              >
                Save Schedule
              </button>
            </div>
          </div>
          </FadeIn>
          </motion.div>
        </div>

        {/* ═══ RIGHT COLUMN — col-span-4 equivalent ═══ */}
        <div className="sdes-schedule-details" style={{ display: "flex", flexDirection: "column", gap: 12 }}>

          {/* CARD 1: AI SUMMARY */}
          <motion.div variants={slideRightBlock} initial="hidden" animate="show">
          <FadeIn delay={100}>
          <div className="dashboard-card" style={{
            padding: 16,
            background: "rgba(255,255,255,0.05)",
          }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16 }}>
              <Brain size={14} color="#8b5cf6" />
              <span className="section-header">AI SUMMARY</span>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 0 }}>
              {statsRows.map((row, i) => (
                <div key={i} style={{
                  display: "flex", alignItems: "center", justifyContent: "space-between",
                  padding: "var(--schedule-row-space, 10px) 0", borderBottom: i < statsRows.length - 1 ? "1px solid rgba(255,255,255,0.04)" : "none",
                }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <row.icon size={13} color={row.color} />
                    <span style={{ color: "var(--text-secondary, #94a3b8)", fontSize: 12, letterSpacing: "0.04em" }}>{row.label}</span>
                  </div>
                  <span style={{ color: row.color, fontSize: 13, fontWeight: 700, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>
                    {row.value}
                  </span>
                </div>
              ))}
            </div>
          </div>
          </FadeIn>
          </motion.div>

          {/* CARD 2: SYSTEM & APPLICATION SAFETY */}
          <motion.div variants={slideRightBlock} initial="hidden" animate="show">
          <FadeIn delay={150}>
          <div className="dashboard-card" style={{
            padding: 16,
            background: "rgba(255,255,255,0.05)",
          }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
              <Shield size={14} color="#06b6d4" />
              <span className="section-header">SYSTEM & APPLICATION SAFETY</span>
            </div>
            <div style={{ color: "var(--text-muted, #64748b)", fontSize: 11, lineHeight: 1.5, marginBottom: 16 }}>
              Your system is actively monitored. SDOES Guardian secures your focus environment.
            </div>
            <div style={{ display: "flex", flexDirection: "column", borderRadius: 8, overflow: "hidden", border: "1px solid rgba(255,255,255,0.05)" }}>
              {[
                { icon: Shield, label: "System Apps Protected", value: scanStats?.systemAppsProtected ?? 56, color: "#06b6d4", bg: "rgba(6,182,212,0.06)" },
                { icon: Cpu, label: "User Apps Scanned", value: scanStats?.userAppsScanned ?? 128, color: "#8b5cf6", bg: "rgba(139,92,246,0.06)" },
                { icon: Globe, label: "Websites Detected", value: scanStats?.websitesDetected ?? 42, color: "#22c55e", bg: "rgba(34,197,94,0.06)" },
              ].map((row, i) => (
                <div key={i} style={{
                  display: "flex", alignItems: "center", gap: 10,
                  padding: "var(--schedule-row-space, 12px) 14px",
                  borderBottom: i < 2 ? "1px solid rgba(255,255,255,0.05)" : "none",
                  background: row.bg,
                }}>
                  <div style={{
                    width: 32, height: 32, borderRadius: 8,
                    background: `${row.color}15`, border: `1px solid ${row.color}25`,
                    display: "flex", alignItems: "center", justifyContent: "center",
                  }}>
                    <row.icon size={14} color={row.color} />
                  </div>
                  <span style={{ flex: 1, color: "#cbd5e1", fontSize: 12, fontWeight: 600 }}>{row.label}</span>
                  <span style={{ color: row.color, fontSize: 14, fontWeight: 900, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>
                    {row.value}
                  </span>
                </div>
              ))}
            </div>
          </div>
          </FadeIn>
          </motion.div>

          {/* CARD 3: MANUAL FOCUS CUSTOMIZATION */}
          <motion.div variants={slideRightBlock} initial="hidden" animate="show">
          <FadeIn delay={175}>
          <div className="dashboard-card" style={{
            padding: 16,
            background: "rgba(255,255,255,0.05)",
          }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
              <Laptop size={14} color="#8b5cf6" />
              <span className="section-header">MANUAL FOCUS CUSTOMIZATION</span>
            </div>
            <div style={{ color: "var(--text-muted, #64748b)", fontSize: 11, lineHeight: 1.5, marginBottom: 16 }}>
              Manually whitelist desktop apps and browser URLs for your schedule blocks. Take control before the session starts.
            </div>
            <button
              onClick={() => openAssessment()}
              style={{
                width: "100%", padding: "10px 16px", borderRadius: 8,
                background: "rgba(139,92,246,0.12)", border: "1px solid rgba(139,92,246,0.3)",
                color: "#c4b5fd", fontSize: 12, fontWeight: 700,
                fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.06em",
                cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 6,
                transition: "all 0.2s ease",
              }}
              onMouseEnter={e => { e.currentTarget.style.background = "rgba(139,92,246,0.2)"; e.currentTarget.style.boxShadow = "0 0 16px rgba(139,92,246,0.15)"; }}
              onMouseLeave={e => { e.currentTarget.style.background = "rgba(139,92,246,0.12)"; e.currentTarget.style.boxShadow = "none"; }}
            >
              <CheckSquare size={13} /> Open Assessment Panel <ArrowRight size={12} />
            </button>
          </div>
          </FadeIn>
          </motion.div>

          {/* CARD 4: NEXT STEP */}
          <motion.div variants={slideRightBlock} initial="hidden" animate="show">
          <FadeIn delay={200}>
          <div className="dashboard-card" style={{
            padding: 16,
            background: "transparent",
            border: "1px solid rgba(139,92,246,0.2)",
            textAlign: "center",
          }}>
            <div style={{
              width: "var(--schedule-icon, 48px)", height: "var(--schedule-icon, 48px)", borderRadius: 14,
              border: "1px solid rgba(6,182,212,0.25)",
              display: "flex", alignItems: "center", justifyContent: "center",
              margin: "0 auto 14px",
            }}>
              <Sparkles size={22} color="#8b5cf6" />
            </div>
            <div style={{ color: "var(--text-white, #fff)", fontSize: 14, fontWeight: 700, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.04em", marginBottom: 8 }}>
              Ready for the Next Step?
            </div>
            <div style={{ color: "var(--text-secondary, #94a3b8)", fontSize: 12, lineHeight: 1.5, marginBottom: 18 }}>
              Let AI assign the best learning resources,<br />
              documentation, and tools for your schedule.
              </div>
              <button
                onClick={() => onNavigate?.("AI Assignment")}
                style={{
                  width: "100%", padding: "10px 16px", borderRadius: 10,
                  background: "linear-gradient(135deg, rgba(30,64,175,0.8), rgba(139,92,246,0.3))",
                  border: "1px solid rgba(6,182,212,0.4)",
                  color: "#93c5fd", fontSize: 13, fontWeight: 700,
                  fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.08em",
                  cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
                  transition: "all 0.3s ease",
                  boxShadow: "0 0 20px rgba(6,182,212,0.1)",
                }}
                onMouseEnter={e => {
                  e.currentTarget.style.boxShadow = "0 0 30px rgba(6,182,212,0.25)";
                  e.currentTarget.style.transform = "translateY(-1px)";
                }}
                onMouseLeave={e => {
                  e.currentTarget.style.boxShadow = "0 0 20px rgba(6,182,212,0.1)";
                  e.currentTarget.style.transform = "translateY(0)";
                }}
              >
                Continue to AI Assignment <ArrowRight size={13} />
              </button>
          </div>
          </FadeIn>
          </motion.div>
        </div>
      </div>

      {assessmentOpen && (
        <AssessmentModal
          scheduleId={assessmentScheduleId}
          taskName={assessmentTaskName}
          onClose={() => setAssessmentOpen(false)}
          onSaved={() => { setAssessmentOpen(false); void loadBlocks(); void refresh(); }}
        />
      )}

      {manualModalOpen && (
        <ManualScheduleModal
          initialEditBlockId={editBlockId}
          onClose={() => {
            setManualModalOpen(false);
            setEditBlockId(null);
          }}
          onSaved={() => {
            void loadBlocks();
            void refresh();
          }}
        />
      )}

      {deletingBlock && (
        <div style={{
          position: "fixed", inset: 0, zIndex: 10000,
          display: "flex", alignItems: "center", justifyContent: "center",
          background: "rgba(0,0,0,0.7)", backdropFilter: "blur(12px)",
          WebkitBackdropFilter: "blur(12px)"
        }}>
          <div style={{
            width: 400, padding: 16, borderRadius: 16,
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
              color: "var(--text-white, #fff)", fontSize: 16, fontWeight: 700,
              fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.05em",
              marginBottom: 8
            }}>
              Delete Schedule Block?
            </h3>
            <p style={{
              color: "var(--text-secondary, #94a3b8)", fontSize: 12, lineHeight: 1.6,
              marginBottom: 24, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)"
            }}>
              Are you sure you want to delete <strong style={{ color: "var(--text-white, #fff)" }}>"{deletingBlock.task_name}"</strong>?<br />
              This will remove the block from today's focus timeline.
            </p>
            <div style={{ display: "flex", gap: 12, justifyContent: "center" }}>
              <button
                onClick={() => setDeletingBlock(null)}
                style={{
                  padding: "8px 20px", borderRadius: 8,
                  background: "rgba(8,12,24,0.15)", border: "1px solid rgba(6,182,212,0.18)",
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
                    await refresh();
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

      {deletingMultiple && (
        <div style={{
          position: "fixed", inset: 0, zIndex: 10000,
          display: "flex", alignItems: "center", justifyContent: "center",
          background: "rgba(0,0,0,0.7)", backdropFilter: "blur(12px)",
          WebkitBackdropFilter: "blur(12px)"
        }}>
          <div style={{
            width: 400, padding: 16, borderRadius: 16,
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
              color: "var(--text-white, #fff)", fontSize: 16, fontWeight: 700,
              fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.05em",
              marginBottom: 8
            }}>
              Delete Multiple Blocks?
            </h3>
            <p style={{
              color: "var(--text-secondary, #94a3b8)", fontSize: 12, lineHeight: 1.6,
              marginBottom: 24, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)"
            }}>
              Are you sure you want to delete <strong style={{ color: "var(--text-white, #fff)" }}>{selectedBlockIds.length}</strong> selected blocks?<br />
              This will remove them from today's focus timeline.
            </p>
            <div style={{ display: "flex", gap: 12, justifyContent: "center" }}>
              <button
                onClick={() => setDeletingMultiple(false)}
                style={{
                  padding: "8px 20px", borderRadius: 8,
                  background: "rgba(8,12,24,0.15)", border: "1px solid rgba(6,182,212,0.18)",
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
                  setDeletingMultiple(false);
                  try {
                    const blocksToDelete = blocks.filter(b => b.id && selectedBlockIds.includes(b.id));
                    for (const block of blocksToDelete) {
                      await saveScheduleBlock({
                        id: block.id,
                        task_name: block.task_name,
                        start_time: block.start_time,
                        end_time: block.end_time,
                        date_stamp: block.date_stamp,
                        status: "deleted",
                      });
                    }
                    setSelectedBlockIds([]);
                    flash(`Deleted ${blocksToDelete.length} blocks`);
                    await loadBlocks();
                    await refresh();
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
                onMouseEnter={e => { e.currentTarget.style.boxShadow = "0 0 24px rgba(239,68,68,0.3)"; }}
                onMouseLeave={e => { e.currentTarget.style.boxShadow = "0 0 16px rgba(239,68,68,0.15)"; }}
              >
                Delete Selected
              </button>
            </div>
          </div>
        </div>
      )}
      <AiBridgeModal
        open={aiBridgeOpen}
        onClose={() => setAiBridgeOpen(false)}
        initialGoal=""
        onImported={async () => {
          await loadBlocks();
          await refresh();
        }}
      />
      <EgoScheduleModal
        isOpen={egoScheduleOpen}
        onClose={() => setEgoScheduleOpen(false)}
        onOpenManual={() => {
          setEgoScheduleOpen(false);
          setCreationMode("manual");
          setManualModalOpen(true);
        }}
        onSaved={async () => {
          await loadBlocks();
          await refresh();
        }}
      />
    </motion.div>
  );
}
