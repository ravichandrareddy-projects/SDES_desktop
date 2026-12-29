import { useState, useEffect, useMemo } from "react";
import {
  X, Plus, Trash2, Edit2, Check, Laptop, Globe, Sparkles, Search,
  RefreshCw, ExternalLink, Repeat, ArrowRight, ArrowLeft, CheckCircle2,
  ClipboardPaste, Copy, Shield, AlertCircle, Loader2,
} from "lucide-react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { toast } from "sonner";
import {
  fetchDaySchedule,
  saveScheduleBlock,
  fetchInstalledApps,
  loadManualAssessment,
  setBlockAllowlist,
  runSystemDiscovery,
  importAiSchedulePlan,
  inTauriShell,
  getHostOsLabel,
  toAppIconSrc,
  type InstalledAppRow,
} from "../lib/tauriApi";
import { suggestResourcesForTask } from "../lib/appSuggestions";
import {
  EXTERNAL_LLM_PROVIDERS,
  buildSdesMasterPrompt,
  parseExternalAiSchedule,
  youtubeChannelToUrl,
  youtubeChannelToAllowPattern,
  type LlmProviderOption,
} from "../lib/aiScheduleBridge";
import TimePickerInput from "./shared/TimePickerInput";

interface ManualScheduleModalProps {
  onClose: () => void;
  onSaved: () => void;
  initialEditBlockId?: number | null;
}

type WizardStep = "create" | "preview" | "ai_select" | "ai_paste" | "ai_preview" | "done";

interface DraftSession {
  localId: string;
  dbId: number | null;
  taskName: string;
  startTime: string;
  endTime: string;
  dayChoice: "today" | "tomorrow";
  apps: string[];
  urls: string[];
  ytChannels: string[];
  blockShorts: boolean;
}

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
const JS_DAY_TO_LABEL = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

const STEP_META: Array<{ id: WizardStep; label: string }> = [
  { id: "create", label: "1. Sessions" },
  { id: "preview", label: "2. Preview" },
  { id: "ai_select", label: "3. Pick AI" },
  { id: "ai_paste", label: "4. Paste" },
  { id: "ai_preview", label: "5. Review AI" },
  { id: "done", label: "6. Done" },
];

const format12h = (hhmm: string) => {
  if (!hhmm) return "";
  const [h, m] = hhmm.split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  const ampm = h >= 12 ? "PM" : "AM";
  return `${((h % 12) || 12).toString().padStart(2, "0")}:${m.toString().padStart(2, "0")} ${ampm}`;
};

function dateStampOffset(offsetDays: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default function ManualScheduleModal({ onClose, onSaved, initialEditBlockId }: ManualScheduleModalProps) {
  const [step, setStep] = useState<WizardStep>("create");
  const [sessions, setSessions] = useState<DraftSession[]>([]);
  const [editingLocalId, setEditingLocalId] = useState<string | null>(null);

  // Current session form state
  const [taskName, setTaskName] = useState("");
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("10:00");
  const [dayChoice, setDayChoice] = useState<"today" | "tomorrow">("today");
  const [selectedApps, setSelectedApps] = useState<Set<string>>(new Set());
  const [userEditedApps, setUserEditedApps] = useState(false);
  const [urls, setUrls] = useState<string[]>([]);
  const [urlInput, setUrlInput] = useState("");
  const [ytChannels, setYtChannels] = useState<string[]>([]);
  const [ytInput, setYtInput] = useState("");
  const [blockShorts, setBlockShorts] = useState(true);

  // Multi-day / Permanent / Jumble state (applies to the whole schedule)
  const [isPermanent, setIsPermanent] = useState(false);
  const [repeatDays, setRepeatDays] = useState(7);
  const [weekdays, setWeekdays] = useState<string[]>(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]);
  const [jumbleDays, setJumbleDays] = useState(false);

  // App catalog
  const [installedApps, setInstalledApps] = useState<InstalledAppRow[]>([]);
  const [appSearch, setAppSearch] = useState("");
  const [scanningApps, setScanningApps] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // AI step state
  const [selectedLlm, setSelectedLlm] = useState<LlmProviderOption>(EXTERNAL_LLM_PROVIDERS[0]);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [pastedText, setPastedText] = useState("");
  const [selectedPlanIdx, setSelectedPlanIdx] = useState(0);
  const [applyingAi, setApplyingAi] = useState(false);
  const [savedSummaryBlocks, setSavedSummaryBlocks] = useState<Array<{
    task_name: string;
    start_time: string;
    end_time: string;
    allowed_apps: string[];
    allowed_websites: string[];
  }>>([]);
  const [savedMetaLabel, setSavedMetaLabel] = useState<string>("");

  const flash = (m: string) => {
    setNotice(m);
    window.setTimeout(() => setNotice(null), 2800);
  };

  useEffect(() => {
    if (inTauriShell()) {
      fetchInstalledApps().then(rows => setInstalledApps(rows || [])).catch(() => {});
    }
    if (initialEditBlockId) {
      const todayStamp = dateStampOffset(0);
      fetchDaySchedule(todayStamp).then(async dayBlocks => {
        const found = dayBlocks.find(b => b.id === initialEditBlockId);
        if (!found) return;
        let apps: string[] = [];
        let blockUrls: string[] = [];
        try {
          const existing = await loadManualAssessment(found.id);
          apps = existing.apps || [];
          blockUrls = existing.urls || [];
        } catch {}
        const norm = (t: string) => (t ? t.substring(0, 5) : "09:00");
        const localId = `db-${found.id}`;
        setEditingLocalId(localId);
        setTaskName(found.task_name);
        setStartTime(norm(found.start_time));
        setEndTime(norm(found.end_time));
        setSelectedApps(new Set(apps));
        setUrls(blockUrls);
        setUserEditedApps(true);
        setSessions([{
          localId,
          dbId: found.id,
          taskName: found.task_name,
          startTime: norm(found.start_time),
          endTime: norm(found.end_time),
          dayChoice: "today",
          apps,
          urls: blockUrls,
          ytChannels: [],
          blockShorts: true,
        }]);
      }).catch(() => {});
    }
  }, [initialEditBlockId]);

  const suggestions = useMemo(
    () => suggestResourcesForTask(taskName, installedApps),
    [taskName, installedApps],
  );

  useEffect(() => {
    if (editingLocalId || userEditedApps || !taskName.trim()) return;
    if (suggestions.suggestedApps.length > 0) {
      setSelectedApps(new Set(suggestions.suggestedApps.slice(0, 4).map(a => a.exeName)));
    }
    if (suggestions.suggestedUrls.length > 0 && urls.length === 0) {
      setUrls(suggestions.suggestedUrls.slice(0, 3));
    }
  }, [taskName, editingLocalId, userEditedApps, suggestions, urls.length]);

  const clearDraft = (nextStart?: string) => {
    setEditingLocalId(null);
    setTaskName("");
    if (nextStart) {
      setStartTime(nextStart);
      const [h, m] = nextStart.split(":").map(Number);
      const nextEndH = Math.min(23, (h || 9) + 1);
      setEndTime(`${String(nextEndH).padStart(2, "0")}:${String(m || 0).padStart(2, "0")}`);
    } else {
      setStartTime("09:00");
      setEndTime("10:00");
    }
    setSelectedApps(new Set());
    setUrls([]);
    setUrlInput("");
    setYtChannels([]);
    setYtInput("");
    setUserEditedApps(false);
    setAppSearch("");
  };

  const buildCurrentDraft = (): DraftSession | null => {
    if (!taskName.trim()) {
      flash("Enter a task / subject name first");
      return null;
    }
    if (!startTime || !endTime) {
      flash("Choose both start and end times");
      return null;
    }
    const existingDbId = editingLocalId
      ? sessions.find(s => s.localId === editingLocalId)?.dbId ?? null
      : null;
    return {
      localId: editingLocalId ?? `s-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      dbId: existingDbId,
      taskName: taskName.trim(),
      startTime,
      endTime,
      dayChoice,
      apps: Array.from(selectedApps),
      urls: [...urls],
      ytChannels: [...ytChannels],
      blockShorts,
    };
  };

  const handleAddNextSession = () => {
    const draft = buildCurrentDraft();
    if (!draft) return;
    setSessions(prev => {
      if (editingLocalId) {
        return prev.map(s => (s.localId === editingLocalId ? draft : s));
      }
      return [...prev, draft];
    });
    const wasEdit = !!editingLocalId;
    clearDraft(draft.endTime);
    flash(wasEdit ? `Updated "${draft.taskName}"` : `Added "${draft.taskName}" — add your next session!`);
  };

  const handleGoToPreview = () => {
    let nextList = [...sessions];
    if (taskName.trim()) {
      const draft = buildCurrentDraft();
      if (!draft) return;
      if (editingLocalId) {
        nextList = nextList.map(s => (s.localId === editingLocalId ? draft : s));
      } else {
        nextList.push(draft);
      }
      setSessions(nextList);
      clearDraft(draft.endTime);
    }
    if (nextList.length === 0) {
      flash("Add at least one session before previewing");
      return;
    }
    setStep("preview");
  };

  const handleEditSession = (s: DraftSession) => {
    setEditingLocalId(s.localId);
    setTaskName(s.taskName);
    setStartTime(s.startTime);
    setEndTime(s.endTime);
    setDayChoice(s.dayChoice);
    setSelectedApps(new Set(s.apps));
    setUrls([...s.urls]);
    setYtChannels([...s.ytChannels]);
    setBlockShorts(s.blockShorts);
    setUserEditedApps(true);
    setStep("create");
  };

  const handleRemoveSession = (localId: string) => {
    setSessions(prev => prev.filter(s => s.localId !== localId));
    if (editingLocalId === localId) clearDraft();
  };

  const handleConfirmSchedule = async () => {
    if (sessions.length === 0) {
      flash("No sessions to save");
      return;
    }
    setSaving(true);
    try {
      const summaryOut: typeof savedSummaryBlocks = [];
      let totalCreated = 0;
      const activeWeekdays = weekdays.length > 0 ? weekdays : [...WEEKDAYS];

      for (const s of sessions) {
        const combinedUrls = Array.from(new Set([
          ...s.urls,
          ...s.ytChannels.map(youtubeChannelToAllowPattern),
        ]));
        if (!s.dbId && isPermanent && repeatDays > 1) {
          const baseOffset = s.dayChoice === "tomorrow" ? 1 : 0;
          for (let i = 0; i < repeatDays; i++) {
            const d = new Date();
            d.setDate(d.getDate() + baseOffset + i);
            const dayLabel = JS_DAY_TO_LABEL[d.getDay()];
            if (!activeWeekdays.includes(dayLabel)) continue;
            const dateStamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
            const id = await saveScheduleBlock({
              id: null,
              task_name: s.taskName,
              start_time: s.startTime,
              end_time: s.endTime,
              date_stamp: dateStamp,
              status: "scheduled",
            });
            if (id && (s.apps.length > 0 || combinedUrls.length > 0)) {
              await setBlockAllowlist(id, s.apps, combinedUrls);
            }
            totalCreated++;
          }
        } else {
          const dateStamp = dateStampOffset(s.dayChoice === "tomorrow" ? 1 : 0);
          const id = await saveScheduleBlock({
            id: s.dbId,
            task_name: s.taskName,
            start_time: s.startTime,
            end_time: s.endTime,
            date_stamp: dateStamp,
            status: "scheduled",
          });
          if (id && (s.apps.length > 0 || combinedUrls.length > 0)) {
            await setBlockAllowlist(id, s.apps, combinedUrls);
          }
          totalCreated++;
        }
        summaryOut.push({
          task_name: s.taskName,
          start_time: s.startTime,
          end_time: s.endTime,
          allowed_apps: s.apps,
          allowed_websites: combinedUrls,
        });
      }

      setSavedSummaryBlocks(summaryOut);
      setSavedMetaLabel(
        isPermanent
          ? `${totalCreated} block(s) created · Permanent (${repeatDays} days: ${activeWeekdays.join(", ")})${jumbleDays ? " · Jumble ON" : ""}`
          : `${totalCreated} block(s) created`,
      );
      onSaved();
      toast.success("Schedule saved! Now pick an AI to optimize allowed/blocked apps & websites.");
      setStep("ai_select");
    } catch (err) {
      flash(`Failed to save: ${String(err)}`);
    } finally {
      setSaving(false);
    }
  };

  const toggleApp = (exeName: string) => {
    setUserEditedApps(true);
    setSelectedApps(prev => {
      const next = new Set(prev);
      if (next.has(exeName)) next.delete(exeName);
      else next.add(exeName);
      return next;
    });
  };

  const addUrl = () => {
    const src = urlInput.trim().toLowerCase();
    if (!src) return;
    const domain = src.replace(/^https?:\/\//, "").split("/")[0].split("?")[0];
    if (domain && !urls.includes(domain)) setUrls(prev => [...prev, domain]);
    setUrlInput("");
  };

  const addYtChannel = () => {
    const raw = ytInput.trim();
    if (!raw) return;
    if (!ytChannels.includes(raw)) setYtChannels(prev => [...prev, raw]);
    setYtInput("");
  };

  const toggleWeekday = (day: string) => {
    setWeekdays(prev => (prev.includes(day) ? prev.filter(d => d !== day) : [...prev, day]));
  };

  const handleScanAppsNow = async () => {
    if (!inTauriShell()) return;
    setScanningApps(true);
    try {
      await runSystemDiscovery();
      const refreshed = await fetchInstalledApps();
      setInstalledApps(refreshed || []);
      flash(`Scanned ${refreshed?.length ?? 0} ${getHostOsLabel()} apps`);
    } catch (e) {
      flash(`Scan failed: ${String(e)}`);
    } finally {
      setScanningApps(false);
    }
  };

  const allYtChannels = useMemo(
    () => Array.from(new Set(sessions.flatMap(s => s.ytChannels))),
    [sessions],
  );
  const anyBlockShorts = useMemo(
    () => sessions.some(s => s.blockShorts) || blockShorts,
    [sessions, blockShorts],
  );
  const desktopAppStrings = useMemo(
    () => installedApps.map(r => (r.displayName && r.exeName ? `${r.displayName} (${r.exeName})` : r.exeName || r.displayName)).filter(Boolean),
    [installedApps],
  );
  const scheduleSummaryText = useMemo(
    () => sessions.map((s, i) => `${i + 1}. ${s.taskName} (${s.startTime}–${s.endTime})${s.ytChannels.length ? ` [YouTube: ${s.ytChannels.join(", ")}]` : ""}`).join("\n"),
    [sessions],
  );

  const generatedPrompt = useMemo(
    () =>
      buildSdesMasterPrompt({
        llmName: selectedLlm.name,
        selectedTopics: sessions.map(s => s.taskName),
        customGoal: "Use the exact schedule sessions I created below and return ONE copyable SDES_SCHEDULE_V1 JSON block with required allowed_apps, blocked_apps, allowed_websites, youtube_channels, and block_shorts.",
        desktopApps: desktopAppStrings,
        desktopOnly: true,
        youtubeChannels: allYtChannels,
        blockShorts: anyBlockShorts,
        existingScheduleSummary: scheduleSummaryText,
        isPermanent,
        repeatDays,
        selectedWeekdays: weekdays,
        jumbleDays,
      }),
    [selectedLlm.name, sessions, desktopAppStrings, allYtChannels, anyBlockShorts, scheduleSummaryText, isPermanent, repeatDays, weekdays, jumbleDays],
  );

  const parsed = useMemo(() => {
    if (!pastedText.trim()) return { plans: [], error: undefined };
    return parseExternalAiSchedule(pastedText);
  }, [pastedText]);
  const activePlan = parsed.plans[selectedPlanIdx] ?? parsed.plans[0] ?? null;

  const handleChooseLlm = async (provider: LlmProviderOption) => {
    setSelectedLlm(provider);
    try {
      await navigator.clipboard.writeText(generatedPrompt);
      setCopiedPrompt(true);
      setTimeout(() => setCopiedPrompt(false), 2200);
    } catch {}
    try {
      if (inTauriShell()) await openUrl(provider.url);
      else window.open(provider.url, "_blank", "noopener,noreferrer");
      toast.success(`Prompt copied! Opening ${provider.name} — paste the response in Step 4.`);
    } catch {
      toast.info(`Prompt copied — open ${provider.url} in your browser.`);
    }
    setStep("ai_paste");
  };

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(generatedPrompt);
      setCopiedPrompt(true);
      toast.success("Prompt copied!");
      setTimeout(() => setCopiedPrompt(false), 2200);
    } catch {
      toast.error("Could not copy prompt");
    }
  };

  const handlePasteFromClipboard = async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (!clip.trim()) {
        toast.info("Clipboard is empty");
        return;
      }
      setPastedText(clip);
      setSelectedPlanIdx(0);
      toast.success("Pasted AI response!");
    } catch {
      toast.info("Press Ctrl+V inside the box to paste.");
    }
  };

  const handleApplyAiPlan = async () => {
    if (!activePlan || activePlan.blocks.length === 0) return;
    setApplyingAi(true);
    try {
      await importAiSchedulePlan(
        activePlan.blocks.map(b => ({
          task_name: b.task_name,
          start_time: b.start_time,
          end_time: b.end_time,
          device_mode: b.device_mode,
          allowed_apps: b.allowed_apps,
          allowed_websites: b.allowed_websites,
          allowed_files: b.allowed_files,
          mobile_allowed_apps: b.mobile_allowed_apps,
        })),
        true,
      );
      setSavedSummaryBlocks(activePlan.blocks.map(b => ({
        task_name: b.task_name,
        start_time: b.start_time,
        end_time: b.end_time,
        allowed_apps: b.allowed_apps,
        allowed_websites: b.allowed_websites,
      })));
      setSavedMetaLabel(`${activePlan.blocks.length} AI-optimized block(s) applied from ${selectedLlm.name}`);
      onSaved();
      toast.success(`Schedule "${activePlan.plan_name}" created & active!`);
      setStep("done");
    } catch (err) {
      flash(`Failed to apply AI plan: ${String(err)}`);
    } finally {
      setApplyingAi(false);
    }
  };

  const stepIndex = STEP_META.findIndex(m => m.id === step);

  return (
    <div style={{
      position: "fixed", inset: 0, zIndex: 9999,
      display: "flex", alignItems: "center", justifyContent: "center",
      background: "rgba(0,0,0,0.74)", backdropFilter: "blur(10px)",
      padding: 16,
    }}>
      <div style={{
        width: "min(760px, 96vw)", maxHeight: "92vh", display: "flex", flexDirection: "column",
        background: "rgba(var(--glass-tint-rgb, 9, 14, 30), 0.96)", backdropFilter: "blur(32px)",
        border: "1px solid rgba(var(--tab-active-color-rgb, 255, 255, 255), 0.24)", borderRadius: 22,
        boxShadow: "0 28px 90px rgba(0,0,0,0.7), inset 0 1px 0 rgba(255,255,255,0.08)",
        overflow: "hidden",
      }}>
        {/* Header + Stepper */}
        <div style={{ padding: "16px 22px 12px", borderBottom: "1px solid rgba(255,255,255,0.08)", background: "rgba(255,255,255,0.02)" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
            <div>
              <div style={{ color: "#e2e8f0", fontSize: 16, fontWeight: 800, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.04em" }}>
                Schedule Builder Wizard
              </div>
              <div style={{ color: "#94a3b8", fontSize: 11.5, marginTop: 1 }}>
                Add sessions → Preview &amp; Edit → AI App/Site Rules → Paste → Done
              </div>
            </div>
            <button onClick={onClose} aria-label="Close" style={{
              width: 32, height: 32, borderRadius: 9, background: "rgba(255,255,255,0.06)",
              border: "1px solid rgba(255,255,255,0.1)", color: "#94a3b8", cursor: "pointer",
              display: "flex", alignItems: "center", justifyContent: "center",
            }}><X size={16} /></button>
          </div>
          <div style={{ display: "flex", gap: 6, marginTop: 12, overflowX: "auto" }}>
            {STEP_META.map((m, idx) => {
              const active = idx === stepIndex;
              const done = idx < stepIndex;
              return (
                <div key={m.id} style={{
                  flex: "1 0 auto", padding: "5px 10px", borderRadius: 999,
                  fontSize: 10.5, fontWeight: 700, letterSpacing: "0.03em", textAlign: "center",
                  background: active ? "rgba(var(--tab-active-color-rgb, 6, 182, 212), 0.22)" : done ? "rgba(34,197,94,0.16)" : "rgba(255,255,255,0.04)",
                  border: `1px solid ${active ? "rgba(var(--tab-active-color-rgb, 34, 211, 238), 0.65)" : done ? "rgba(34,197,94,0.4)" : "rgba(255,255,255,0.08)"}`,
                  color: active ? "var(--tab-active-color, #22d3ee)" : done ? "#4ade80" : "#64748b",
                  whiteSpace: "nowrap",
                }}>{done ? "✓ " : ""}{m.label}</div>
              );
            })}
          </div>
        </div>

        {notice && (
          <div style={{
            margin: "10px 22px 0", padding: "8px 14px", borderRadius: 9,
            background: "rgba(var(--tab-active-color-rgb, 6, 182, 212), 0.14)", border: "1px solid rgba(var(--tab-active-color-rgb, 34, 211, 238), 0.4)",
            color: "var(--tab-active-color, #67e8f9)", fontSize: 12, fontWeight: 600, textAlign: "center",
          }}>{notice}</div>
        )}

        {/* Step Body */}
        <div style={{ flex: 1, overflowY: "auto", padding: "18px 22px", display: "flex", flexDirection: "column", gap: 14 }} className="scrollbar-thin">

          {/* ── STEP 1: CREATE SESSIONS (no closing between sessions!) ── */}
          {step === "create" && (
            <>
              {sessions.length > 0 && (
                <div style={{
                  padding: "10px 12px", borderRadius: 12,
                  background: "rgba(34,197,94,0.06)", border: "1px solid rgba(34,197,94,0.22)",
                  display: "flex", flexDirection: "column", gap: 6,
                }}>
                  <div style={{ color: "#4ade80", fontSize: 10.5, fontWeight: 700, letterSpacing: "0.06em" }}>
                    ADDED SESSIONS ({sessions.length})
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                    {sessions.map((s, i) => (
                      <div key={s.localId} style={{
                        display: "inline-flex", alignItems: "center", gap: 6,
                        padding: "4px 9px", borderRadius: 8,
                        background: editingLocalId === s.localId ? "rgba(var(--tab-active-color-rgb, 6, 182, 212), 0.24)" : "rgba(255,255,255,0.06)",
                        border: `1px solid ${editingLocalId === s.localId ? "var(--tab-active-color, #22d3ee)" : "rgba(255,255,255,0.12)"}`,
                        color: "#e2e8f0", fontSize: 11,
                      }}>
                        <b>{i + 1}.</b> {s.taskName} <span style={{ color: "#94a3b8" }}>{format12h(s.startTime)}–{format12h(s.endTime)}</span>
                        <button type="button" onClick={() => handleEditSession(s)} title="Edit" style={{ background: "none", border: "none", color: "var(--tab-active-color, #22d3ee)", cursor: "pointer", padding: 0 }}><Edit2 size={11} /></button>
                        <button type="button" onClick={() => handleRemoveSession(s.localId)} title="Remove" style={{ background: "none", border: "none", color: "#f87171", cursor: "pointer", padding: 0 }}><Trash2 size={11} /></button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                <span style={{ color: "#fff", fontSize: 12.5, fontWeight: 700 }}>
                  {editingLocalId ? "Edit Session" : `Session ${sessions.length + 1}`}
                </span>
                <div style={{ display: "inline-flex", borderRadius: 8, background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)", padding: 2, gap: 2 }}>
                  {(["today", "tomorrow"] as const).map(opt => (
                    <button key={opt} type="button" onClick={() => setDayChoice(opt)} style={{
                      padding: "3px 10px", borderRadius: 6, border: "none", cursor: "pointer",
                      fontSize: 10, fontWeight: 700, textTransform: "uppercase",
                      background: dayChoice === opt ? "rgba(var(--tab-active-color-rgb, 6, 182, 212), 0.22)" : "transparent",
                      color: dayChoice === opt ? "var(--tab-active-color, #22d3ee)" : "#94a3b8",
                    }}>{opt}</button>
                  ))}
                </div>
              </div>

              <div>
                <label style={{ color: "#94a3b8", fontSize: 10, fontWeight: 700, letterSpacing: "0.06em", display: "block", marginBottom: 4 }}>
                  TASK / SUBJECT NAME
                </label>
                <input
                  className="sdes-input"
                  placeholder="e.g. Python & DSA, Core Java, Exam Prep"
                  value={taskName}
                  onChange={e => setTaskName(e.target.value)}
                  style={{ width: "100%", padding: "10px 12px", boxSizing: "border-box" }}
                />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10 }}>
                <div style={{ minWidth: 0 }}>
                  <label style={{ color: "#94a3b8", fontSize: 10, fontWeight: 700, letterSpacing: "0.06em", display: "block", marginBottom: 4 }}>START TIME</label>
                  <TimePickerInput ariaLabel="Start time" value={startTime} onChange={setStartTime} placeholder="09:00 AM" />
                </div>
                <div style={{ minWidth: 0 }}>
                  <label style={{ color: "#94a3b8", fontSize: 10, fontWeight: 700, letterSpacing: "0.06em", display: "block", marginBottom: 4 }}>END TIME</label>
                  <TimePickerInput ariaLabel="End time" value={endTime} onChange={setEndTime} relativeTo={startTime} placeholder="10:00 AM" />
                </div>
              </div>

              {/* Permanent / Multi-day / Weekdays / Jumble */}
              <div style={{
                padding: "10px 12px", borderRadius: 11,
                background: "rgba(139,92,246,0.06)", border: "1px solid rgba(139,92,246,0.22)",
                display: "flex", flexDirection: "column", gap: 8,
              }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
                  <label style={{ display: "inline-flex", alignItems: "center", gap: 7, cursor: "pointer", color: "#ddd6fe", fontSize: 11.5, fontWeight: 700 }}>
                    <input type="checkbox" checked={isPermanent} onChange={e => setIsPermanent(e.target.checked)} style={{ accentColor: "#8b5cf6" }} />
                    <Repeat size={12} color="#a78bfa" /> Permanent Schedule (Daily)
                  </label>
                  {isPermanent && (
                    <label style={{ display: "inline-flex", alignItems: "center", gap: 6, cursor: "pointer", color: "#e2e8f0", fontSize: 11, fontWeight: 600 }}>
                      <input type="checkbox" checked={jumbleDays} onChange={e => setJumbleDays(e.target.checked)} style={{ accentColor: "var(--tab-active-color, #22d3ee)" }} />
                      Jumble across days (for AI)
                    </label>
                  )}
                </div>
                {isPermanent && (
                  <>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                      <span style={{ color: "#94a3b8", fontSize: 10.5 }}>For how many days:</span>
                      <input
                        type="number" min={1} max={365} value={repeatDays}
                        onChange={e => setRepeatDays(Math.max(1, Math.min(365, Number(e.target.value) || 1)))}
                        className="sdes-input" style={{ width: 60, padding: "4px 6px", fontSize: 11, textAlign: "center" }}
                      />
                      {[7, 14, 30, 90].map(d => (
                        <button key={d} type="button" onClick={() => setRepeatDays(d)} style={{
                          padding: "3px 8px", borderRadius: 6, fontSize: 10, fontWeight: 700, cursor: "pointer",
                          border: `1px solid ${repeatDays === d ? "#8b5cf6" : "rgba(255,255,255,0.12)"}`,
                          background: repeatDays === d ? "rgba(139,92,246,0.28)" : "rgba(255,255,255,0.04)",
                          color: repeatDays === d ? "#fff" : "#cbd5e1",
                        }}>{d}d</button>
                      ))}
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 4, flexWrap: "wrap" }}>
                      {WEEKDAYS.map(day => {
                        const on = weekdays.includes(day);
                        return (
                          <button key={day} type="button" onClick={() => toggleWeekday(day)} style={{
                            padding: "4px 8px", borderRadius: 6, fontSize: 10, fontWeight: 700, cursor: "pointer",
                            border: `1px solid ${on ? "rgba(var(--tab-active-color-rgb, 6, 182, 212), 0.65)" : "rgba(255,255,255,0.12)"}`,
                            background: on ? "rgba(var(--tab-active-color-rgb, 6, 182, 212), 0.22)" : "rgba(255,255,255,0.03)",
                            color: on ? "var(--tab-active-color, #22d3ee)" : "#94a3b8",
                          }}>{day}</button>
                        );
                      })}
                      <button type="button" onClick={() => setWeekdays(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"])} style={{ padding: "4px 7px", borderRadius: 6, fontSize: 9.5, cursor: "pointer", background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.12)", color: "#cbd5e1" }}>Mon–Sat</button>
                      <button type="button" onClick={() => setWeekdays(["Mon", "Wed", "Fri", "Sat"])} style={{ padding: "4px 7px", borderRadius: 6, fontSize: 9.5, cursor: "pointer", background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.12)", color: "#cbd5e1" }}>M/W/F/S</button>
                      <button type="button" onClick={() => setWeekdays([...WEEKDAYS])} style={{ padding: "4px 7px", borderRadius: 6, fontSize: 9.5, cursor: "pointer", background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.12)", color: "#cbd5e1" }}>All</button>
                    </div>
                  </>
                )}
              </div>

              {/* YouTube Channel(s) + Block Shorts */}
              <div style={{
                padding: "10px 12px", borderRadius: 11,
                background: "rgba(239,68,68,0.06)", border: "1px solid rgba(239,68,68,0.22)",
                display: "flex", flexDirection: "column", gap: 6,
              }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 6 }}>
                  <span style={{ color: "#fca5a5", fontSize: 10.5, fontWeight: 700, letterSpacing: "0.04em" }}>
                    PREFERRED YOUTUBE CHANNEL (e.g. Bro Code for Python)
                  </span>
                  <label style={{ display: "inline-flex", alignItems: "center", gap: 5, color: "#f8fafc", fontSize: 10.5, fontWeight: 600, cursor: "pointer" }}>
                    <input type="checkbox" checked={blockShorts} onChange={e => setBlockShorts(e.target.checked)} style={{ accentColor: "#ef4444" }} />
                    Block YouTube Shorts
                  </label>
                </div>
                <div style={{ display: "flex", gap: 6 }}>
                  <input
                    value={ytInput} onChange={e => setYtInput(e.target.value)}
                    onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); addYtChannel(); } }}
                    placeholder="Channel name or link (e.g. Bro Code or @BroCodez)"
                    className="sdes-input" style={{ flex: 1, minWidth: 0, padding: "6px 9px", fontSize: 11 }}
                  />
                  <button type="button" onClick={addYtChannel} style={{
                    background: "rgba(239,68,68,0.2)", border: "1px solid rgba(239,68,68,0.45)",
                    borderRadius: 7, padding: "5px 12px", color: "#fecaca", fontSize: 11, fontWeight: 700, cursor: "pointer",
                  }}>Add</button>
                </div>
                {ytChannels.length > 0 && (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
                    {ytChannels.map((ch, idx) => (
                      <span key={`${ch}-${idx}`} style={{
                        display: "inline-flex", alignItems: "center", gap: 5,
                        padding: "3px 8px", borderRadius: 999, fontSize: 10.5,
                        background: "rgba(239,68,68,0.16)", border: "1px solid rgba(239,68,68,0.35)", color: "#fee2e2",
                      }}>
                        <button type="button" onClick={() => {
                          const link = youtubeChannelToUrl(ch);
                          if (inTauriShell()) void openUrl(link);
                          else window.open(link, "_blank", "noopener,noreferrer");
                        }} style={{ background: "none", border: "none", color: "#fca5a5", cursor: "pointer", padding: 0, display: "inline-flex", alignItems: "center", gap: 3, fontSize: 10.5, fontWeight: 600 }}>
                          {ch} <ExternalLink size={10} />
                        </button>
                        <button type="button" onClick={() => setYtChannels(p => p.filter((_, i) => i !== idx))} style={{ background: "none", border: "none", color: "#fca5a5", cursor: "pointer", padding: 0 }}>×</button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Quick Optional Apps & Domains */}
              <div style={{
                padding: "10px 12px", borderRadius: 11,
                background: "rgba(var(--tab-active-color-rgb, 6, 182, 212), 0.05)", border: "1px solid rgba(var(--tab-active-color-rgb, 6, 182, 212), 0.18)",
                display: "flex", flexDirection: "column", gap: 8,
              }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                  <span style={{ color: "var(--tab-active-color, #22d3ee)", fontSize: 10.5, fontWeight: 700, letterSpacing: "0.05em" }}>
                    APPS &amp; WEBSITES (optional — AI can pick these in Step 3)
                  </span>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <span style={{ color: "#94a3b8", fontSize: 10 }}>{selectedApps.size} app(s) · {urls.length} URL(s)</span>
                    {installedApps.length === 0 && inTauriShell() && (
                      <button type="button" onClick={() => void handleScanAppsNow()} disabled={scanningApps} style={{
                        background: "rgba(var(--tab-active-color-rgb, 6, 182, 212), 0.16)", border: "1px solid rgba(var(--tab-active-color-rgb, 6, 182, 212), 0.35)", borderRadius: 6,
                        padding: "2px 8px", color: "var(--tab-active-color, #22d3ee)", fontSize: 10, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 4,
                      }}><RefreshCw size={10} className={scanningApps ? "animate-spin" : ""} /> Scan</button>
                    )}
                  </div>
                </div>
                {suggestions.suggestedApps.length > 0 && (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
                    {suggestions.suggestedApps.map(app => {
                      const checked = selectedApps.has(app.exeName);
                      return (
                        <button key={app.exeName} type="button" onClick={() => toggleApp(app.exeName)} style={{
                          display: "inline-flex", alignItems: "center", gap: 5, padding: "4px 8px", borderRadius: 7, cursor: "pointer",
                          background: checked ? "rgba(var(--tab-active-color-rgb, 6, 182, 212), 0.22)" : "rgba(255,255,255,0.04)",
                          border: checked ? "1px solid rgba(var(--tab-active-color-rgb, 6, 182, 212), 0.55)" : "1px solid rgba(255,255,255,0.08)",
                          color: checked ? "#fff" : "#94a3b8", fontSize: 10.5, fontWeight: 600,
                        }}>
                          {toAppIconSrc(app.iconBase64) ? <img src={toAppIconSrc(app.iconBase64)} alt="" style={{ width: 13, height: 13, objectFit: "contain" }} /> : <Laptop size={11} />}
                          {app.displayName || app.exeName}
                        </button>
                      );
                    })}
                  </div>
                )}
                {installedApps.length > 0 && (
                  <div>
                    <div style={{ position: "relative" }}>
                      <Search size={11} color="#64748b" style={{ position: "absolute", left: 8, top: 8 }} />
                      <input value={appSearch} onChange={e => setAppSearch(e.target.value)} placeholder="Search installed apps…" className="sdes-input" style={{ width: "100%", padding: "5px 8px 5px 25px", fontSize: 11, boxSizing: "border-box" }} />
                    </div>
                    {appSearch.trim() && (
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginTop: 6, maxHeight: 74, overflowY: "auto" }}>
                        {installedApps.filter(a => `${a.displayName} ${a.exeName}`.toLowerCase().includes(appSearch.toLowerCase())).slice(0, 12).map(app => {
                          const checked = selectedApps.has(app.exeName);
                          return (
                            <button key={app.exeName} type="button" onClick={() => toggleApp(app.exeName)} style={{
                              padding: "3px 7px", borderRadius: 6, fontSize: 10, cursor: "pointer",
                              background: checked ? "rgba(139,92,246,0.25)" : "rgba(255,255,255,0.04)",
                              border: `1px solid ${checked ? "rgba(139,92,246,0.55)" : "rgba(255,255,255,0.08)"}`,
                              color: checked ? "#fff" : "#cbd5e1",
                            }}>{app.displayName || app.exeName}</button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
                <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 5 }}>
                  <Globe size={11} color="#8b5cf6" />
                  {urls.map((u, idx) => (
                    <span key={`${u}-${idx}`} style={{
                      display: "inline-flex", alignItems: "center", gap: 4, padding: "2px 7px", borderRadius: 6, fontSize: 10,
                      background: "rgba(139,92,246,0.16)", border: "1px solid rgba(139,92,246,0.35)", color: "#ddd6fe",
                    }}>{u}<button type="button" onClick={() => setUrls(p => p.filter((_, i) => i !== idx))} style={{ background: "none", border: "none", color: "#a78bfa", cursor: "pointer", padding: 0 }}>×</button></span>
                  ))}
                  <input value={urlInput} onChange={e => setUrlInput(e.target.value)} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); addUrl(); } }} placeholder="+ domain (docs.python.org)" className="sdes-input" style={{ width: 170, padding: "4px 8px", fontSize: 10.5 }} />
                  {urlInput.trim() && <button type="button" onClick={addUrl} style={{ background: "rgba(139,92,246,0.22)", border: "1px solid rgba(139,92,246,0.4)", borderRadius: 6, padding: "4px 8px", color: "#e9d5ff", fontSize: 10, cursor: "pointer" }}>Add</button>}
                </div>
              </div>
            </>
          )}

          {/* ── STEP 2: PREVIEW & EDIT SCHEDULE ── */}
          {step === "preview" && (
            <>
              <div style={{ color: "#e2e8f0", fontSize: 14, fontWeight: 700 }}>
                Review Your Schedule ({sessions.length} session{sessions.length === 1 ? "" : "s"})
              </div>
              <div style={{ color: "#94a3b8", fontSize: 12 }}>
                {isPermanent
                  ? `Repeats daily for ${repeatDays} days on: ${weekdays.join(", ")}${jumbleDays ? " (Jumble enabled for AI)" : ""}.`
                  : "One-time schedule for the selected day(s)."}
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {sessions.map((s, idx) => (
                  <div key={s.localId} style={{
                    display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12,
                    padding: "12px 14px", borderRadius: 12,
                    background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.1)",
                  }}>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                        <span style={{ color: "var(--tab-active-color, #22d3ee)", fontSize: 11, fontWeight: 800 }}>#{idx + 1}</span>
                        <span style={{ color: "#fff", fontSize: 13.5, fontWeight: 700 }}>{s.taskName}</span>
                        <span style={{ color: "#a78bfa", fontSize: 11, fontWeight: 600 }}>
                          {format12h(s.startTime)} – {format12h(s.endTime)} ({s.dayChoice})
                        </span>
                      </div>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 6, fontSize: 10.5, color: "#cbd5e1" }}>
                        {s.apps.length > 0 && <span>Apps: {s.apps.join(", ")}</span>}
                        {s.urls.length > 0 && <span>Sites: {s.urls.join(", ")}</span>}
                        {s.ytChannels.length > 0 && <span style={{ color: "#fca5a5" }}>YouTube: {s.ytChannels.join(", ")}{s.blockShorts ? " (Shorts blocked)" : ""}</span>}
                      </div>
                    </div>
                    <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
                      <button type="button" onClick={() => handleEditSession(s)} style={{
                        padding: "5px 10px", borderRadius: 7, background: "rgba(var(--tab-active-color-rgb, 6, 182, 212), 0.16)",
                        border: "1px solid rgba(var(--tab-active-color-rgb, 6, 182, 212), 0.4)", color: "var(--tab-active-color, #22d3ee)", fontSize: 11, fontWeight: 700, cursor: "pointer",
                        display: "inline-flex", alignItems: "center", gap: 4,
                      }}><Edit2 size={11} /> Edit</button>
                      <button type="button" onClick={() => handleRemoveSession(s.localId)} style={{
                        padding: "5px 8px", borderRadius: 7, background: "rgba(239,68,68,0.12)",
                        border: "1px solid rgba(239,68,68,0.35)", color: "#fca5a5", fontSize: 11, cursor: "pointer",
                      }}><Trash2 size={12} /></button>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          {/* ── STEP 3: SELECT AI (5 LLMs) FOR APPS, BLOCKING & WEBSITES ── */}
          {step === "ai_select" && (
            <>
              <div style={{ display: "flex", alignItems: "center", gap: 8, color: "#4ade80", fontSize: 13, fontWeight: 700 }}>
                <CheckCircle2 size={16} /> Schedule saved! ({savedMetaLabel})
              </div>
              {savedSummaryBlocks.length > 0 && (
                <div style={{
                  display: "flex", flexWrap: "wrap", gap: 6,
                  padding: "9px 12px", borderRadius: 11,
                  background: "rgba(var(--tab-active-color-rgb, 74, 222, 128), 0.08)",
                  border: "1px solid rgba(var(--tab-active-color-rgb, 74, 222, 128), 0.25)",
                }}>
                  {savedSummaryBlocks.map((b, idx) => (
                    <div key={`${b.task_name}-${idx}`} style={{
                      display: "inline-flex", alignItems: "center", gap: 6,
                      padding: "4px 9px", borderRadius: 8,
                      background: "rgba(255,255,255,0.05)",
                      border: "1px solid rgba(255,255,255,0.1)",
                      color: "var(--custom-text-primary, #f1f5f9)", fontSize: 11.5,
                    }}>
                      <b>{idx + 1}.</b> {b.task_name}
                      <span style={{ color: "var(--tab-active-color, #4ade80)", fontWeight: 700 }}>
                        {format12h(b.start_time)}–{format12h(b.end_time)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
              <div style={{ color: "#e2e8f0", fontSize: 13, fontWeight: 700 }}>
                Pick an AI to recommend allowed/blocked apps, websites &amp; YouTube resources:
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(190px, 1fr))", gap: 10 }}>
                {EXTERNAL_LLM_PROVIDERS.map(llm => (
                  <button key={llm.id} type="button" onClick={() => void handleChooseLlm(llm)} style={{
                    display: "flex", alignItems: "center", gap: 10, padding: "12px 14px", borderRadius: 14,
                    cursor: "pointer", textAlign: "left",
                    background: `linear-gradient(135deg, ${llm.accent}22, rgba(15,23,42,0.85))`,
                    border: `1.5px solid ${llm.accent}80`,
                    color: "#fff", transition: "all 0.16s ease",
                  }}>
                    <span style={{
                      width: 32, height: 32, borderRadius: 9, background: `${llm.accent}28`, border: `1px solid ${llm.accent}`,
                      color: llm.accent, fontSize: 10.5, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center",
                      fontFamily: "monospace", flexShrink: 0,
                    }}>{llm.badge}</span>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 800 }}>{llm.name}</div>
                      <div style={{ fontSize: 10, color: "#94a3b8", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{llm.tagline}</div>
                    </div>
                    <ExternalLink size={12} color={llm.accent} style={{ marginLeft: "auto", flexShrink: 0 }} />
                  </button>
                ))}
              </div>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, padding: "10px 12px", borderRadius: 10, background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)" }}>
                <span style={{ color: "#94a3b8", fontSize: 11.5 }}>
                  Clicking any LLM copies your full prompt (sessions, apps, YouTube channels, Shorts blocking &amp; repeat rules) and opens it.
                </span>
                <button type="button" onClick={() => void handleCopyPrompt()} style={{
                  padding: "6px 10px", borderRadius: 8, cursor: "pointer", whiteSpace: "nowrap",
                  background: "rgba(var(--tab-active-color-rgb, 6, 182, 212), 0.16)", border: "1px solid rgba(var(--tab-active-color-rgb, 6, 182, 212), 0.4)", color: "var(--tab-active-color, #22d3ee)", fontSize: 11, fontWeight: 700,
                  display: "inline-flex", alignItems: "center", gap: 5,
                }}>{copiedPrompt ? <Check size={12} /> : <Copy size={12} />} {copiedPrompt ? "Copied" : "Copy Prompt"}</button>
              </div>
            </>
          )}

          {/* ── STEP 4: PASTE LLM RESPONSE ── */}
          {step === "ai_paste" && (
            <>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                <div style={{ color: "#e2e8f0", fontSize: 14, fontWeight: 700 }}>
                  Paste {selectedLlm.name}&apos;s JSON Response
                </div>
                <button type="button" onClick={() => void handlePasteFromClipboard()} style={{
                  padding: "6px 12px", borderRadius: 8, cursor: "pointer",
                  background: "rgba(var(--tab-active-color-rgb, 6, 182, 212), 0.18)", border: "1px solid rgba(var(--tab-active-color-rgb, 6, 182, 212), 0.45)", color: "var(--tab-active-color, #22d3ee)",
                  fontSize: 11.5, fontWeight: 700, display: "inline-flex", alignItems: "center", gap: 5,
                }}><ClipboardPaste size={13} /> Paste from Clipboard</button>
              </div>
              <textarea
                rows={10}
                value={pastedText}
                onChange={e => { setPastedText(e.target.value); setSelectedPlanIdx(0); }}
                placeholder='Paste the SDES_SCHEDULE_V1 JSON block returned by your AI here…'
                style={{
                  width: "100%", padding: 12, borderRadius: 12, boxSizing: "border-box",
                  background: "rgba(2,6,23,0.7)", border: "1px solid rgba(255,255,255,0.14)",
                  color: "#e2e8f0", fontSize: 12, fontFamily: "var(--app-mono, 'JetBrains Mono', monospace)",
                  outline: "none", resize: "vertical",
                }}
              />
              {pastedText.trim() && parsed.error && (
                <div style={{ display: "flex", alignItems: "center", gap: 8, color: "#fca5a5", fontSize: 12 }}>
                  <AlertCircle size={14} /> {parsed.error}
                </div>
              )}
              {activePlan && (
                <div style={{ display: "flex", alignItems: "center", gap: 8, color: "#4ade80", fontSize: 12, fontWeight: 700 }}>
                  <CheckCircle2 size={15} /> Parsed &ldquo;{activePlan.plan_name}&rdquo; — {activePlan.blocks.length} block(s) ready to preview!
                </div>
              )}
            </>
          )}

          {/* ── STEP 5: PREVIEW AI PLAN ── */}
          {step === "ai_preview" && activePlan && (
            <>
              <div style={{ color: "#e2e8f0", fontSize: 14, fontWeight: 700 }}>
                Final Preview — {activePlan.plan_name} ({activePlan.blocks.length} blocks)
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {activePlan.blocks.map((b, i) => (
                  <div key={`${b.task_name}-${i}`} style={{
                    padding: "12px 14px", borderRadius: 12,
                    background: "rgba(255,255,255,0.04)", border: "1px solid rgba(var(--tab-active-color-rgb, 34, 211, 238), 0.22)",
                  }}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                      <span style={{ color: "#fff", fontSize: 13.5, fontWeight: 700 }}>{b.task_name}</span>
                      <span style={{ color: "var(--tab-active-color, #22d3ee)", fontSize: 11.5, fontWeight: 700 }}>{format12h(b.start_time)} – {format12h(b.end_time)}</span>
                    </div>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 6, fontSize: 11, color: "#cbd5e1" }}>
                      {b.allowed_apps.length > 0 && <span style={{ color: "#4ade80" }}><Shield size={11} style={{ display: "inline", marginRight: 3 }} />Allow: {b.allowed_apps.join(", ")}</span>}
                      {b.allowed_websites.length > 0 && <span style={{ color: "#a78bfa" }}><Globe size={11} style={{ display: "inline", marginRight: 3 }} />Sites: {b.allowed_websites.join(", ")}</span>}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          {/* ── STEP 6: DONE — SCHEDULE CREATED ── */}
          {step === "done" && (
            <>
              <div style={{
                padding: "18px 20px", borderRadius: 16, textAlign: "center",
                background: "linear-gradient(135deg, rgba(34,197,94,0.16), rgba(var(--tab-active-color-rgb, 6, 182, 212), 0.12))",
                border: "1px solid rgba(34,197,94,0.45)",
              }}>
                <CheckCircle2 size={34} color="#4ade80" style={{ margin: "0 auto 8px" }} />
                <div style={{ color: "#fff", fontSize: 18, fontWeight: 800 }}>Schedule Created &amp; Active!</div>
                <div style={{ color: "#a7f3d0", fontSize: 12, marginTop: 4 }}>{savedMetaLabel}</div>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {savedSummaryBlocks.map((b, i) => (
                  <div key={`${b.task_name}-${i}`} style={{
                    padding: "11px 14px", borderRadius: 11,
                    background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.09)",
                  }}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                      <span style={{ color: "#fff", fontSize: 13, fontWeight: 700 }}>{b.task_name}</span>
                      <span style={{ color: "var(--tab-active-color, #22d3ee)", fontSize: 11.5, fontWeight: 700 }}>{format12h(b.start_time)} – {format12h(b.end_time)}</span>
                    </div>
                    {(b.allowed_apps.length > 0 || b.allowed_websites.length > 0) && (
                      <div style={{ color: "#94a3b8", fontSize: 10.5, marginTop: 4 }}>
                        {b.allowed_apps.length > 0 ? `Apps: ${b.allowed_apps.join(", ")}` : ""}
                        {b.allowed_apps.length > 0 && b.allowed_websites.length > 0 ? "  ·  " : ""}
                        {b.allowed_websites.length > 0 ? `Sites: ${b.allowed_websites.join(", ")}` : ""}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Footer Action Bar */}
        <div style={{
          display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap",
          padding: "14px 22px", borderTop: "1px solid rgba(255,255,255,0.08)", background: "rgba(255,255,255,0.02)",
        }}>
          {step === "create" && (
            <>
              <button type="button" onClick={handleAddNextSession} style={{
                padding: "9px 16px", borderRadius: 10, cursor: "pointer",
                background: "rgba(139,92,246,0.22)", border: "1px solid rgba(139,92,246,0.5)",
                color: "#ddd6fe", fontSize: 12.5, fontWeight: 700, display: "inline-flex", alignItems: "center", gap: 6,
              }}>
                <Plus size={14} /> {editingLocalId ? "Save Session Edit" : "Add Next Session"}
              </button>
              <button type="button" onClick={handleGoToPreview} style={{
                padding: "9px 20px", borderRadius: 10, cursor: "pointer",
                background: "rgba(var(--tab-active-color-rgb, 6, 182, 212), 0.28)",
                border: "1px solid rgba(var(--tab-active-color-rgb, 34, 211, 238), 0.65)", color: "#fff",
                fontSize: 12.5, fontWeight: 800, display: "inline-flex", alignItems: "center", gap: 6,
              }}>
                Confirm &amp; Preview <ArrowRight size={14} />
              </button>
            </>
          )}
          {step === "preview" && (
            <>
              <button type="button" onClick={() => setStep("create")} className="sdes-btn-ghost" style={{ padding: "9px 16px", fontSize: 12 }}>
                <ArrowLeft size={13} /> Back to Sessions
              </button>
              <button type="button" disabled={saving} onClick={() => void handleConfirmSchedule()} style={{
                padding: "9px 22px", borderRadius: 10, cursor: saving ? "wait" : "pointer",
                background: "rgba(var(--tab-active-color-rgb, 34, 197, 94), 0.30)",
                border: "1px solid rgba(var(--tab-active-color-rgb, 74, 222, 128), 0.65)", color: "#fff",
                fontSize: 12.5, fontWeight: 800, display: "inline-flex", alignItems: "center", gap: 6,
              }}>
                {saving ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                {saving ? "Saving…" : "Confirm Schedule"}
              </button>
            </>
          )}
          {step === "ai_select" && (
            <>
              <button type="button" onClick={() => setStep("done")} className="sdes-btn-ghost" style={{ padding: "9px 16px", fontSize: 12 }}>
                Skip AI &amp; Finish
              </button>
              <button type="button" onClick={() => setStep("ai_paste")} style={{
                padding: "9px 20px", borderRadius: 10, cursor: "pointer",
                background: "rgba(var(--tab-active-color-rgb, 6, 182, 212), 0.24)", border: "1px solid rgba(var(--tab-active-color-rgb, 34, 211, 238), 0.55)", color: "var(--custom-text-primary, #f8fafc)",
                fontSize: 12.5, fontWeight: 700, display: "inline-flex", alignItems: "center", gap: 6,
              }}>
                I Already Have AI JSON <ArrowRight size={14} />
              </button>
            </>
          )}
          {step === "ai_paste" && (
            <>
              <button type="button" onClick={() => setStep("ai_select")} className="sdes-btn-ghost" style={{ padding: "9px 16px", fontSize: 12 }}>
                <ArrowLeft size={13} /> Change AI
              </button>
              <button type="button" disabled={!activePlan} onClick={() => setStep("ai_preview")} style={{
                padding: "9px 20px", borderRadius: 10, cursor: activePlan ? "pointer" : "not-allowed",
                opacity: activePlan ? 1 : 0.45,
                background: "rgba(var(--tab-active-color-rgb, 6, 182, 212), 0.28)",
                border: "1px solid rgba(var(--tab-active-color-rgb, 34, 211, 238), 0.65)", color: "#fff",
                fontSize: 12.5, fontWeight: 800, display: "inline-flex", alignItems: "center", gap: 6,
              }}>
                Preview AI Schedule <ArrowRight size={14} />
              </button>
            </>
          )}
          {step === "ai_preview" && (
            <>
              <button type="button" onClick={() => setStep("ai_paste")} className="sdes-btn-ghost" style={{ padding: "9px 16px", fontSize: 12 }}>
                <ArrowLeft size={13} /> Back to Paste
              </button>
              <button type="button" disabled={applyingAi} onClick={() => void handleApplyAiPlan()} style={{
                padding: "9px 22px", borderRadius: 10, cursor: applyingAi ? "wait" : "pointer",
                background: "rgba(var(--tab-active-color-rgb, 34, 197, 94), 0.30)",
                border: "1px solid rgba(var(--tab-active-color-rgb, 74, 222, 128), 0.65)", color: "#fff",
                fontSize: 12.5, fontWeight: 800, display: "inline-flex", alignItems: "center", gap: 6,
              }}>
                {applyingAi ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
                {applyingAi ? "Applying…" : "Confirm & Apply Rules"}
              </button>
            </>
          )}
          {step === "done" && (
            <button type="button" onClick={onClose} style={{
              marginLeft: "auto", padding: "9px 26px", borderRadius: 10, cursor: "pointer",
              background: "var(--tab-active-color, #22c55e)", border: "none",
              color: "#03150e", fontSize: 13, fontWeight: 800, display: "inline-flex", alignItems: "center", gap: 6,
            }}>
              <Check size={15} /> Done
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
