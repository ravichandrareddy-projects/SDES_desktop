import { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Wrench,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  egoCancelRequest,
  egoGenerateScheduleDraft,
  type FixedCommitmentInput,
  type ValidatedScheduleResult,
} from "../lib/egoLocal";
import { saveScheduleBulk, type ScheduleBlockPayload } from "../lib/tauriApi";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onSaved: () => void;
  onOpenManual?: () => void;
}

export default function EgoScheduleModal({ isOpen, onClose, onSaved, onOpenManual }: Props) {
  const [tasks, setTasks] = useState("");
  const [availableMinutes, setAvailableMinutes] = useState(120);
  const [startTime, setStartTime] = useState("09:00");
  const [deadline, setDeadline] = useState("");
  const [breakMinutes, setBreakMinutes] = useState(10);
  const [breakEveryMinutes, setBreakEveryMinutes] = useState(50);
  const [fixed, setFixed] = useState<FixedCommitmentInput[]>([]);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<ValidatedScheduleResult | null>(null);
  const [editableBlocks, setEditableBlocks] = useState<ScheduleBlockPayload[]>([]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleGenerate = async () => {
    if (!tasks.trim()) {
      setError("List at least one subject or task.");
      return;
    }
    setError(null);
    setGenerating(true);
    setDraft(null);
    try {
      const res = await egoGenerateScheduleDraft({
        tasks: tasks.trim(),
        availableMinutes: Math.max(15, Math.min(1440, Number(availableMinutes) || 120)),
        startTime,
        deadline: deadline.trim(),
        fixedCommitments: fixed.filter((f) => f.title.trim() && f.startTime && f.endTime),
        breakMinutes: Math.max(0, Number(breakMinutes) || 0),
        breakEveryMinutes: Math.max(0, Number(breakEveryMinutes) || 0),
        dateStamp: "",
      });
      setDraft(res);
      setEditableBlocks(res.blocks);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (!msg.includes("CANCELLED")) setError(msg);
    } finally {
      setGenerating(false);
    }
  };

  const handleApproveAndSave = async () => {
    if (editableBlocks.length === 0) return;
    setSaving(true);
    setError(null);
    try {
      await saveScheduleBulk(editableBlocks);
      toast.success(`Saved ${editableBlocks.length} validated focus blocks!`);
      onSaved();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  const updateBlock = (idx: number, patch: Partial<ScheduleBlockPayload>) => {
    setEditableBlocks((prev) => prev.map((b, i) => (i === idx ? { ...b, ...patch } : b)));
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="EGO AI Schedule Questionnaire"
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9600,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
        background: "rgba(2, 6, 14, 0.78)",
        backdropFilter: "blur(12px)",
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "min(620px, 96vw)",
          maxHeight: "90vh",
          overflowY: "auto",
          borderRadius: 20,
          border: "1px solid rgba(52, 211, 153, 0.35)",
          background: "rgba(7, 13, 20, 0.96)",
          boxShadow: "0 28px 80px rgba(0,0,0,0.68), 0 0 38px rgba(16,185,129,0.14)",
          padding: 22,
          color: "#f1f5f9",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span style={{ width: 34, height: 34, borderRadius: 10, background: "rgba(16,185,129,0.2)", border: "1px solid rgba(52,211,153,0.4)", display: "inline-flex", alignItems: "center", justifyContent: "center", color: "#6ee7b7" }}>
              <Sparkles size={17} />
            </span>
            <div>
              <div style={{ fontSize: 16, fontWeight: 800 }}>EGO AI Schedule Builder</div>
              <div style={{ fontSize: 11.5, color: "#94a3b8" }}>
                Runs locally on CPU · Rust validates every time slot · Saves only after you approve
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.12)", color: "#94a3b8", borderRadius: 8, padding: 6, cursor: "pointer", display: "flex" }}
          >
            <X size={16} />
          </button>
        </div>

        {/* Questionnaire */}
        <div style={{ display: "grid", gap: 12 }}>
          <label style={{ display: "grid", gap: 5, fontSize: 12, fontWeight: 600 }}>
            Subjects or Tasks *
            <textarea
              rows={2}
              value={tasks}
              onChange={(e) => setTasks(e.target.value)}
              placeholder="e.g., Python DSA practice, Operating Systems notes, Linear Algebra problems"
              style={{ padding: "9px 11px", borderRadius: 10, background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.14)", color: "#f8fafc", fontSize: 13, resize: "vertical" }}
            />
          </label>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 10 }}>
            <label style={{ display: "grid", gap: 4, fontSize: 11.5, fontWeight: 600 }}>
              Total Time (min)
              <input
                type="number"
                min={15}
                max={1440}
                value={availableMinutes}
                onChange={(e) => setAvailableMinutes(Number(e.target.value))}
                style={{ padding: "8px 10px", borderRadius: 9, background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.14)", color: "#f8fafc", fontSize: 13 }}
              />
            </label>
            <label style={{ display: "grid", gap: 4, fontSize: 11.5, fontWeight: 600 }}>
              Start Time
              <input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                style={{ padding: "8px 10px", borderRadius: 9, background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.14)", color: "#f8fafc", fontSize: 13 }}
              />
            </label>
            <label style={{ display: "grid", gap: 4, fontSize: 11.5, fontWeight: 600 }}>
              Break (min)
              <input
                type="number"
                min={0}
                max={60}
                value={breakMinutes}
                onChange={(e) => setBreakMinutes(Number(e.target.value))}
                style={{ padding: "8px 10px", borderRadius: 9, background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.14)", color: "#f8fafc", fontSize: 13 }}
              />
            </label>
            <label style={{ display: "grid", gap: 4, fontSize: 11.5, fontWeight: 600 }}>
              Break Every (min)
              <input
                type="number"
                min={0}
                max={240}
                value={breakEveryMinutes}
                onChange={(e) => setBreakEveryMinutes(Number(e.target.value))}
                style={{ padding: "8px 10px", borderRadius: 9, background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.14)", color: "#f8fafc", fontSize: 13 }}
              />
            </label>
          </div>

          <label style={{ display: "grid", gap: 4, fontSize: 11.5, fontWeight: 600 }}>
            Deadline (optional)
            <input
              type="text"
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              placeholder="e.g., Tomorrow 9 AM exam"
              style={{ padding: "8px 10px", borderRadius: 9, background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.14)", color: "#f8fafc", fontSize: 13 }}
            />
          </label>

          {/* Fixed commitments */}
          <div>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
              <span style={{ fontSize: 11.5, fontWeight: 600, color: "#cbd5e1" }}>Fixed Commitments (optional)</span>
              <button
                type="button"
                onClick={() => setFixed((prev) => [...prev, { title: "", startTime: "12:00", endTime: "12:30" }])}
                style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 11, color: "#6ee7b7", background: "rgba(16,185,129,0.1)", border: "1px solid rgba(52,211,153,0.3)", borderRadius: 7, padding: "4px 8px", cursor: "pointer" }}
              >
                <Plus size={12} /> Add Fixed Block
              </button>
            </div>
            {fixed.map((fc, idx) => (
              <div key={idx} style={{ display: "flex", gap: 6, marginBottom: 6, alignItems: "center" }}>
                <input
                  type="text"
                  value={fc.title}
                  placeholder="Lunch / Class / Call"
                  onChange={(e) => setFixed((p) => p.map((x, i) => (i === idx ? { ...x, title: e.target.value } : x)))}
                  style={{ flex: 1, padding: "6px 9px", borderRadius: 8, background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.12)", color: "#fff", fontSize: 12 }}
                />
                <input type="time" value={fc.startTime} onChange={(e) => setFixed((p) => p.map((x, i) => (i === idx ? { ...x, startTime: e.target.value } : x)))} style={{ padding: "6px 8px", borderRadius: 8, background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.12)", color: "#fff", fontSize: 12 }} />
                <input type="time" value={fc.endTime} onChange={(e) => setFixed((p) => p.map((x, i) => (i === idx ? { ...x, endTime: e.target.value } : x)))} style={{ padding: "6px 8px", borderRadius: 8, background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.12)", color: "#fff", fontSize: 12 }} />
                <button type="button" onClick={() => setFixed((p) => p.filter((_, i) => i !== idx))} aria-label="Remove" style={{ background: "none", border: "none", color: "#f87171", cursor: "pointer", padding: 4 }}>
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              disabled={generating}
              onClick={() => void handleGenerate()}
              style={{
                flex: 1,
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
                padding: "10px 14px",
                borderRadius: 11,
                border: "none",
                background: "#10b981",
                color: "#022c22",
                fontWeight: 800,
                fontSize: 13,
                cursor: generating ? "wait" : "pointer",
              }}
            >
              {generating ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}
              {generating ? "Generating Draft Locally…" : "Generate Schedule Draft"}
            </button>
            {generating && (
              <button
                type="button"
                onClick={() => void egoCancelRequest()}
                style={{ padding: "10px 14px", borderRadius: 11, border: "1px solid rgba(239,68,68,0.45)", background: "rgba(239,68,68,0.15)", color: "#fca5a5", fontWeight: 700, fontSize: 12.5, cursor: "pointer" }}
              >
                Cancel
              </button>
            )}
            {onOpenManual && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenManual();
                }}
                style={{ padding: "10px 14px", borderRadius: 11, border: "1px solid rgba(255,255,255,0.15)", background: "rgba(255,255,255,0.05)", color: "#cbd5e1", fontWeight: 600, fontSize: 12.5, cursor: "pointer" }}
              >
                Use Manual Builder
              </button>
            )}
          </div>
        </div>

        {/* Error state */}
        {error && (
          <div style={{ marginTop: 14, display: "flex", gap: 8, padding: 11, borderRadius: 11, background: "rgba(239,68,68,0.12)", border: "1px solid rgba(239,68,68,0.38)", fontSize: 12.5, color: "#fca5a5" }}>
            <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
            <div>{error}</div>
          </div>
        )}

        {/* Clarification prompt */}
        {draft?.needsClarification && (
          <div style={{ marginTop: 16, padding: 14, borderRadius: 12, background: "rgba(245,158,11,0.12)", border: "1px solid rgba(245,158,11,0.38)", color: "#fde68a", fontSize: 13 }}>
            <strong>EGO needs one quick detail:</strong> {draft.clarificationQuestion}
          </div>
        )}

        {/* Editable Draft Preview */}
        {draft && !draft.needsClarification && (
          <div style={{ marginTop: 18, paddingTop: 16, borderTop: "1px solid rgba(255,255,255,0.1)" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8, marginBottom: 10 }}>
              <div style={{ fontSize: 14, fontWeight: 800, color: "#a7f3d0", display: "flex", alignItems: "center", gap: 6 }}>
                <CheckCircle2 size={16} /> Draft Ready — Review &amp; Edit Before Saving
              </div>
              <span style={{ fontSize: 11, color: "#94a3b8" }}>
                {(draft.elapsedMs / 1000).toFixed(1)}s · {draft.totalMinutes} min · {draft.modelFile}
              </span>
            </div>

            {draft.repairs.length > 0 && (
              <div style={{ marginBottom: 10, padding: 10, borderRadius: 10, background: "rgba(6,182,212,0.1)", border: "1px solid rgba(6,182,212,0.3)", fontSize: 11.5, color: "#a5f3fc" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 700, marginBottom: 4 }}>
                  <Wrench size={12} /> Rust automatically repaired:
                </div>
                <ul style={{ margin: 0, paddingLeft: 18 }}>
                  {draft.repairs.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </div>
            )}

            {draft.warnings.length > 0 && (
              <div style={{ marginBottom: 10, padding: 10, borderRadius: 10, background: "rgba(245,158,11,0.1)", border: "1px solid rgba(245,158,11,0.3)", fontSize: 11.5, color: "#fde68a" }}>
                {draft.warnings.join(" • ")}
              </div>
            )}

            <div style={{ display: "grid", gap: 7, marginBottom: 14 }}>
              {editableBlocks.map((b, i) => (
                <div
                  key={i}
                  style={{
                    display: "flex",
                    gap: 8,
                    alignItems: "center",
                    padding: "8px 10px",
                    borderRadius: 10,
                    background: "rgba(255,255,255,0.04)",
                    border: "1px solid rgba(255,255,255,0.09)",
                  }}
                >
                  <input
                    type="text"
                    value={b.task_name}
                    onChange={(e) => updateBlock(i, { task_name: e.target.value })}
                    style={{ flex: 1, background: "transparent", border: "none", color: "#fff", fontSize: 13, fontWeight: 600, outline: "none" }}
                  />
                  <input
                    type="time"
                    value={b.start_time}
                    onChange={(e) => updateBlock(i, { start_time: e.target.value })}
                    style={{ padding: "4px 6px", borderRadius: 7, background: "rgba(0,0,0,0.35)", border: "1px solid rgba(255,255,255,0.14)", color: "#e2e8f0", fontSize: 12 }}
                  />
                  <span style={{ color: "#64748b", fontSize: 12 }}>–</span>
                  <input
                    type="time"
                    value={b.end_time}
                    onChange={(e) => updateBlock(i, { end_time: e.target.value })}
                    style={{ padding: "4px 6px", borderRadius: 7, background: "rgba(0,0,0,0.35)", border: "1px solid rgba(255,255,255,0.14)", color: "#e2e8f0", fontSize: 12 }}
                  />
                  <button
                    type="button"
                    aria-label="Remove block"
                    onClick={() => setEditableBlocks((prev) => prev.filter((_, idx) => idx !== i))}
                    style={{ background: "none", border: "none", color: "#f87171", cursor: "pointer", padding: 3 }}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>

            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
              <button
                type="button"
                onClick={() => setDraft(null)}
                style={{ padding: "9px 14px", borderRadius: 10, border: "1px solid rgba(255,255,255,0.15)", background: "rgba(255,255,255,0.05)", color: "#cbd5e1", fontSize: 12.5, fontWeight: 600, cursor: "pointer" }}
              >
                Discard Draft
              </button>
              <button
                type="button"
                disabled={saving || editableBlocks.length === 0}
                onClick={() => void handleApproveAndSave()}
                style={{
                  padding: "9px 18px",
                  borderRadius: 10,
                  border: "none",
                  background: "linear-gradient(135deg, #10b981, #06b6d4)",
                  color: "#022c22",
                  fontSize: 13,
                  fontWeight: 800,
                  cursor: saving ? "wait" : "pointer",
                }}
              >
                {saving ? "Saving…" : "Approve & Save Schedule"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
