import { useState, useMemo, useEffect } from "react";
import {
  X,
  Sparkles,
  ExternalLink,
  Copy,
  Check,
  ClipboardPaste,
  Shield,
  Laptop,
  Smartphone,
  Globe,
  FileText,
  AppWindow,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  AlertCircle,
  Loader2,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import { openUrl } from "@tauri-apps/plugin-opener";
import {
  EXTERNAL_LLM_PROVIDERS,
  QUICK_GOAL_TOPICS,
  buildSdesMasterPrompt,
  parseExternalAiSchedule,
  youtubeChannelToUrl,
  type LlmProviderOption,
} from "../lib/aiScheduleBridge";
import {
  importAiSchedulePlan,
  inTauriShell,
  fetchInstalledApps,
  getMobileConnectionStatus,
  type MobileConnectionStatus,
} from "../lib/tauriApi";
import { firebaseCloudSync, useFirebaseCloudSync } from "../lib/firebaseAuthSync";
import { useEcosystemMode } from "../lib/deviceMode";

interface AiBridgeModalProps {
  open: boolean;
  onClose: () => void;
  onImported: () => Promise<void> | void;
  initialGoal?: string;
  initialYoutubeChannels?: string[];
  initialBlockShorts?: boolean;
  existingScheduleSummary?: string;
  initialIsPermanent?: boolean;
  initialRepeatDays?: number;
  initialWeekdays?: string[];
  initialJumbleDays?: boolean;
}

const WEEKDAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

export default function AiBridgeModal({
  open,
  onClose,
  onImported,
  initialGoal = "",
  initialYoutubeChannels = [],
  initialBlockShorts = true,
  existingScheduleSummary = "",
  initialIsPermanent = false,
  initialRepeatDays = 7,
  initialWeekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
  initialJumbleDays = false,
}: AiBridgeModalProps) {
  const [selectedLlm, setSelectedLlm] = useState<LlmProviderOption>(EXTERNAL_LLM_PROVIDERS[0]);
  const [selectedTopics, setSelectedTopics] = useState<string[]>([]);
  const [hoursNote, setHoursNote] = useState("");
  const [customGoal, setCustomGoal] = useState(initialGoal);
  const [ytChannels, setYtChannels] = useState<string[]>(initialYoutubeChannels);
  const [ytInput, setYtInput] = useState("");
  const [blockShorts, setBlockShorts] = useState(initialBlockShorts);
  const [isPermanent, setIsPermanent] = useState(initialIsPermanent);
  const [repeatDays, setRepeatDays] = useState(initialRepeatDays);
  const [weekdays, setWeekdays] = useState<string[]>(initialWeekdays);
  const [jumbleDays, setJumbleDays] = useState(initialJumbleDays);
  const [showPromptPreview, setShowPromptPreview] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  const [pastedText, setPastedText] = useState("");
  const [selectedPlanIdx, setSelectedPlanIdx] = useState(0);
  const [replaceToday, setReplaceToday] = useState(true);
  const [applying, setApplying] = useState(false);

  const [desktopApps, setDesktopApps] = useState<string[]>([]);
  const cloud = useFirebaseCloudSync();
  const [mobileStatus, setMobileStatus] = useState<MobileConnectionStatus>({
    connected: false,
    deviceName: null,
    lastSyncAgoSecs: null,
    blockingActive: false,
    mobileApps: [],
    mobileAppCount: 0,
  });

  const isMobileLinked = mobileStatus.connected || Boolean(cloud.connectedMobilePeer);
  const [ecoMode, setEcoMode] = useEcosystemMode();
  const desktopOnly = ecoMode === "desktop_only";
  const canLaunch = desktopOnly || isMobileLinked;
  const linkedDeviceName =
    mobileStatus.connected
      ? mobileStatus.deviceName || "Android Phone"
      : cloud.connectedMobilePeer
        ? `${cloud.connectedMobilePeer.deviceName} (Verified Cloud)`
        : "Android Phone";

  useEffect(() => {
    if (!open) return;
    if (initialGoal) setCustomGoal(initialGoal);
    if (initialYoutubeChannels.length > 0) setYtChannels(initialYoutubeChannels);
    setBlockShorts(initialBlockShorts);
    setIsPermanent(initialIsPermanent);
    setRepeatDays(initialRepeatDays);
    if (initialWeekdays.length > 0) setWeekdays(initialWeekdays);
    setJumbleDays(initialJumbleDays);
    fetchInstalledApps()
      .then((rows) => {
        const list = rows
          .map((r) =>
            r.displayName && r.exeName
              ? `${r.displayName} (${r.exeName})`
              : r.exeName || r.displayName,
          )
          .filter(Boolean);
        setDesktopApps(list);
      })
      .catch(() => {});

    const pollMobile = () => {
      getMobileConnectionStatus()
        .then(setMobileStatus)
        .catch(() => {});
    };
    pollMobile();
    const t = setInterval(pollMobile, 2500);
    return () => clearInterval(t);
  }, [open]);

  const mobileAppStrings = useMemo(() => {
    const raw =
      mobileStatus.connected && (mobileStatus.mobileApps || []).length > 0
        ? mobileStatus.mobileApps || []
        : cloud.connectedMobilePeer?.mobileApps || mobileStatus.mobileApps || [];
    return raw.map((a) =>
      a.name && a.packageName ? `${a.name} (${a.packageName})` : a.packageName || a.name,
    );
  }, [mobileStatus.connected, mobileStatus.mobileApps, cloud.connectedMobilePeer]);

  const generatedPrompt = useMemo(
    () =>
      buildSdesMasterPrompt({
        llmName: selectedLlm.name,
        selectedTopics,
        dailyHoursNote: hoursNote,
        customGoal,
        desktopApps,
        mobileApps: mobileAppStrings,
        desktopOnly,
        youtubeChannels: ytChannels,
        blockShorts,
        existingScheduleSummary,
        isPermanent,
        repeatDays,
        selectedWeekdays: weekdays,
        jumbleDays,
      }),
    [selectedLlm.name, selectedTopics, hoursNote, customGoal, desktopApps, mobileAppStrings, desktopOnly, ytChannels, blockShorts, existingScheduleSummary, isPermanent, repeatDays, weekdays, jumbleDays],
  );

  const addYtChannel = () => {
    const val = ytInput.trim();
    if (!val) return;
    if (!ytChannels.includes(val)) setYtChannels((prev) => [...prev, val]);
    setYtInput("");
  };

  const toggleWeekday = (day: string) => {
    setWeekdays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day],
    );
  };

  const parsed = useMemo(() => {
    if (!pastedText.trim()) return { plans: [], error: undefined };
    return parseExternalAiSchedule(pastedText);
  }, [pastedText]);

  const activePlan = parsed.plans[selectedPlanIdx] ?? parsed.plans[0] ?? null;

  const toggleTopic = (topic: string) => {
    setSelectedTopics((prev) =>
      prev.includes(topic) ? prev.filter((t) => t !== topic) : [...prev, topic],
    );
  };

  const copyPromptToClipboard = async () => {
    try {
      await navigator.clipboard.writeText(generatedPrompt);
      setCopiedPrompt(true);
      setTimeout(() => setCopiedPrompt(false), 2200);
      return true;
    } catch {
      toast.error("Could not access clipboard. Copy manually from preview.");
      return false;
    }
  };

  const handleOpenLlm = async (provider: LlmProviderOption) => {
    setSelectedLlm(provider);
    const copied = await copyPromptToClipboard();
    try {
      if (inTauriShell()) {
        await openUrl(provider.url);
      } else {
        window.open(provider.url, "_blank", "noopener,noreferrer");
      }
      toast.success(
        copied
          ? `Prompt copied & opening ${provider.name}. Paste it in chat — it won't auto-send!`
          : `Opening ${provider.name} in your browser.`,
      );
    } catch {
      toast.error(`Failed to launch ${provider.name}. Open ${provider.url} in your browser.`);
    }
  };

  const handlePasteClipboard = async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (!clip.trim()) {
        toast.info("Clipboard is empty.");
        return;
      }
      setPastedText(clip);
      setSelectedPlanIdx(0);
      toast.success("Pasted from clipboard!");
    } catch {
      toast.info("Press Ctrl+V inside the box to paste your AI schedule.");
    }
  };

  const handleApplyPlan = async () => {
    if (!activePlan || activePlan.blocks.length === 0) return;
    setApplying(true);
    try {
      await importAiSchedulePlan(
        activePlan.blocks.map((b) => ({
          task_name: b.task_name,
          start_time: b.start_time,
          end_time: b.end_time,
          device_mode: b.device_mode,
          allowed_apps: b.allowed_apps,
          allowed_websites: b.allowed_websites,
          allowed_files: b.allowed_files,
          mobile_allowed_apps: b.mobile_allowed_apps,
        })),
        replaceToday,
      );
      void firebaseCloudSync.trackEvent("ai_schedule_import", {
        llm: selectedLlm.id,
        blocks: activePlan.blocks.length,
      });
      toast.success(
        `Applied "${activePlan.plan_name}" (${activePlan.blocks.length} blocks) with strict whitelist rules!`,
      );
      await onImported();
      onClose();
    } catch (e) {
      toast.error(`Failed to apply schedule: ${String(e)}`);
    } finally {
      setApplying(false);
    }
  };

  if (!open) return null;

  return (
    <AnimatePresence>
      <div
        onClick={onClose}
        style={{
          position: "fixed",
          inset: 0,
          zIndex: 100000,
          background: "rgba(3, 7, 18, 0.78)",
          backdropFilter: "blur(14px)",
          WebkitBackdropFilter: "blur(14px)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 20,
        }}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 14 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 14 }}
          transition={{ duration: 0.2 }}
          onClick={(e) => e.stopPropagation()}
          style={{
            width: "min(1040px, 95vw)",
            maxHeight: "90vh",
            display: "flex",
            flexDirection: "column",
            borderRadius: 24,
            background: "linear-gradient(155deg, rgba(14, 22, 42, 0.88), rgba(7, 11, 24, 0.94))",
            backdropFilter: "blur(28px) saturate(180%)",
            WebkitBackdropFilter: "blur(28px) saturate(180%)",
            border: "1px solid rgba(255, 255, 255, 0.14)",
            boxShadow:
              "0 30px 90px rgba(0, 0, 0, 0.65), 0 0 60px rgba(6, 182, 212, 0.10), inset 0 1px 0 rgba(255, 255, 255, 0.16)",
            overflow: "hidden",
          }}
        >
          {/* Header */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "18px 24px",
              borderBottom: "1px solid rgba(255,255,255,0.08)",
              background: "linear-gradient(90deg, rgba(6,182,212,0.10), rgba(139,92,246,0.08), transparent)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <div
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 14,
                  background: "linear-gradient(135deg, rgba(6,182,212,0.25), rgba(139,92,246,0.25))",
                  border: "1px solid rgba(6,182,212,0.4)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  boxShadow: "0 0 18px rgba(6,182,212,0.22)",
                }}
              >
                <Sparkles size={19} color="#22d3ee" />
              </div>
              <div>
                <div style={{ color: "#f8fafc", fontSize: 16, fontWeight: 800, letterSpacing: "0.02em" }}>
                  Generate Schedule with Your Favorite AI
                </div>
                <div style={{ color: "#94a3b8", fontSize: 12 }}>
                  Zero API key required — pick any LLM, chat your routine, and paste the chosen plan back into SDOES
                </div>
              </div>
            </div>
            <button
              onClick={onClose}
              style={{
                width: 34,
                height: 34,
                borderRadius: 12,
                background: "rgba(255,255,255,0.06)",
                border: "1px solid rgba(255,255,255,0.12)",
                color: "#94a3b8",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <X size={16} />
            </button>
          </div>

          {/* Connected Device Gate Banner */}
          <div
            style={{
              padding: "10px 24px",
              borderBottom: "1px solid rgba(255,255,255,0.06)",
              background: canLaunch
                ? "rgba(16,185,129,0.08)"
                : "rgba(245,158,11,0.10)",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
              flexWrap: "wrap",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12 }}>
              <Smartphone size={15} color={canLaunch ? "#34d399" : "#fbbf24"} />
              <span style={{ color: canLaunch ? "#a7f3d0" : "#fde68a", fontWeight: 700 }}>
                {desktopOnly
                  ? `Desktop-only mode — sending ${desktopApps.length} Laptop apps to ${selectedLlm.name} (no phone needed)`
                  : isMobileLinked
                  ? `Paired with ${linkedDeviceName} — sending ${desktopApps.length} Desktop apps + ${mobileAppStrings.length} Mobile apps to ${selectedLlm.name}`
                  : "Connect SDOES Mobile first (Wi-Fi LAN or Same-Gmail Cloud Login) so both Laptop & Phone installed apps are shared with the LLM"}
              </span>
            </div>
            <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
              <button
                onClick={() => setEcoMode(desktopOnly ? "desktop_and_mobile" : "desktop_only")}
                style={{
                  padding: "6px 12px",
                  borderRadius: 999,
                  background: "rgba(255,255,255,0.08)",
                  border: "1px solid rgba(255,255,255,0.22)",
                  color: "#e2e8f0",
                  fontSize: 11,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                {desktopOnly ? "Also use my phone" : "Switch to Desktop-only"}
              </button>
            {!desktopOnly && !isMobileLinked && (
              <button
                onClick={() => {
                  onClose();
                  window.dispatchEvent(new CustomEvent("sdes:open-mobile-pairing"));
                }}
                style={{
                  padding: "6px 12px",
                  borderRadius: 999,
                  background: "rgba(245,158,11,0.22)",
                  border: "1px solid rgba(245,158,11,0.55)",
                  color: "#fef08a",
                  fontSize: 11,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                Pair Phone Now
              </button>
            )}
            </div>
          </div>

          {/* 5-LLM Tabs Bar */}
          <div
            style={{
              padding: "14px 24px 12px",
              borderBottom: "1px solid rgba(255,255,255,0.06)",
              display: "flex",
              gap: 10,
              flexWrap: "wrap",
            }}
          >
            {EXTERNAL_LLM_PROVIDERS.map((llm) => {
              const active = selectedLlm.id === llm.id;
              return (
                <button
                  key={llm.id}
                  onClick={() => setSelectedLlm(llm)}
                  style={{
                    flex: "1 1 140px",
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    padding: "10px 14px",
                    borderRadius: 16,
                    cursor: "pointer",
                    background: active
                      ? `linear-gradient(135deg, ${llm.accent}28, rgba(15,23,42,0.72))`
                      : "rgba(255,255,255,0.04)",
                    border: `1px solid ${active ? llm.accent : "rgba(255,255,255,0.10)"}`,
                    boxShadow: active
                      ? `0 8px 24px rgba(0,0,0,0.35), 0 0 18px ${llm.accent}28, inset 0 1px 0 rgba(255,255,255,0.22)`
                      : "inset 0 1px 0 rgba(255,255,255,0.06)",
                    transition: "all 0.18s ease",
                  }}
                >
                  <span
                    style={{
                      width: 30,
                      height: 30,
                      borderRadius: 10,
                      background: `${llm.accent}22`,
                      border: `1px solid ${llm.accent}66`,
                      color: llm.accent,
                      fontSize: 10,
                      fontWeight: 800,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontFamily: "monospace",
                      flexShrink: 0,
                    }}
                  >
                    {llm.badge}
                  </span>
                  <div style={{ textAlign: "left", minWidth: 0 }}>
                    <div style={{ color: "#f8fafc", fontSize: 13, fontWeight: 700 }}>{llm.name}</div>
                    <div
                      style={{
                        color: "#94a3b8",
                        fontSize: 10,
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {llm.tagline}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* 2-Column Body */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1.15fr",
              gap: 18,
              padding: 22,
              overflowY: "auto",
            }}
          >
            {/* LEFT: Step 1 — Configure & Launch LLM */}
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: 8,
                    background: "rgba(6,182,212,0.18)",
                    border: "1px solid rgba(6,182,212,0.45)",
                    color: "#22d3ee",
                    fontSize: 11,
                    fontWeight: 800,
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  1
                </span>
                <span style={{ color: "#f8fafc", fontSize: 13, fontWeight: 700 }}>
                  Optional Goals & Launch {selectedLlm.name}
                </span>
              </div>

              <div
                style={{
                  padding: 14,
                  borderRadius: 18,
                  background: "rgba(255,255,255,0.035)",
                  border: "1px solid rgba(255,255,255,0.09)",
                  display: "flex",
                  flexDirection: "column",
                  gap: 12,
                }}
              >
                <div>
                  <div style={{ color: "#94a3b8", fontSize: 11, fontWeight: 600, marginBottom: 8 }}>
                    QUICK TOPICS (optional — or chat freely in {selectedLlm.name})
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                    {QUICK_GOAL_TOPICS.map((topic) => {
                      const on = selectedTopics.includes(topic);
                      return (
                        <button
                          key={topic}
                          onClick={() => toggleTopic(topic)}
                          style={{
                            padding: "5px 11px",
                            borderRadius: 999,
                            fontSize: 11,
                            fontWeight: 600,
                            cursor: "pointer",
                            background: on ? "rgba(6,182,212,0.22)" : "rgba(255,255,255,0.04)",
                            border: `1px solid ${on ? "rgba(6,182,212,0.65)" : "rgba(255,255,255,0.10)"}`,
                            color: on ? "#22d3ee" : "#cbd5e1",
                          }}
                        >
                          {topic}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div style={{ color: "#94a3b8", fontSize: 11, fontWeight: 600, marginBottom: 6 }}>
                    DAILY AVAILABLE HOURS (optional)
                  </div>
                  <input
                    value={hoursNote}
                    onChange={(e) => setHoursNote(e.target.value)}
                    placeholder="e.g., 4 hours/day: 2h morning, 2h evening"
                    style={{
                      width: "100%",
                      padding: "9px 12px",
                      borderRadius: 12,
                      background: "rgba(2,6,23,0.55)",
                      border: "1px solid rgba(255,255,255,0.10)",
                      color: "#f8fafc",
                      fontSize: 12,
                      outline: "none",
                    }}
                  />
                </div>

                <div>
                  <div style={{ color: "#94a3b8", fontSize: 11, fontWeight: 600, marginBottom: 6 }}>
                    EXTRA ROUTINE NOTE (optional)
                  </div>
                  <textarea
                    rows={2}
                    value={customGoal}
                    onChange={(e) => setCustomGoal(e.target.value)}
                    placeholder="e.g., Preparing Python + Core Java on laptop; lock phone during coding blocks"
                    style={{
                      width: "100%",
                      padding: "9px 12px",
                      borderRadius: 12,
                      background: "rgba(2,6,23,0.55)",
                      border: "1px solid rgba(255,255,255,0.10)",
                      color: "#f8fafc",
                      fontSize: 12,
                      resize: "vertical",
                      outline: "none",
                      boxSizing: "border-box",
                    }}
                  />
                </div>

                {/* Preferred YouTube Channel(s) + Block Shorts */}
                <div style={{
                  padding: "10px 12px", borderRadius: 12,
                  background: "rgba(239,68,68,0.06)", border: "1px solid rgba(239,68,68,0.22)",
                  display: "flex", flexDirection: "column", gap: 8,
                }}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                    <span style={{ color: "#fca5a5", fontSize: 10.5, fontWeight: 700, letterSpacing: "0.04em" }}>
                      PREFERRED YOUTUBE CHANNEL(S)
                    </span>
                    <label style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 10.5, color: "#e2e8f0", cursor: "pointer" }}>
                      <input type="checkbox" checked={blockShorts} onChange={(e) => setBlockShorts(e.target.checked)} style={{ accentColor: "#ef4444" }} />
                      Block Shorts
                    </label>
                  </div>
                  <div style={{ display: "flex", gap: 6 }}>
                    <input
                      value={ytInput}
                      onChange={(e) => setYtInput(e.target.value)}
                      onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addYtChannel(); } }}
                      placeholder="e.g., Bro Code or youtube.com/@BroCodez"
                      style={{
                        flex: 1, minWidth: 0, padding: "7px 10px", borderRadius: 9,
                        background: "rgba(2,6,23,0.55)", border: "1px solid rgba(255,255,255,0.12)",
                        color: "#f8fafc", fontSize: 11.5, outline: "none",
                      }}
                    />
                    <button
                      type="button"
                      onClick={addYtChannel}
                      style={{
                        padding: "7px 12px", borderRadius: 9, cursor: "pointer",
                        background: "rgba(239,68,68,0.2)", border: "1px solid rgba(239,68,68,0.45)",
                        color: "#fecaca", fontSize: 11, fontWeight: 700,
                      }}
                    >
                      Add
                    </button>
                  </div>
                  {ytChannels.length > 0 && (
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
                      {ytChannels.map((ch, idx) => (
                        <span key={`${ch}-${idx}`} style={{
                          display: "inline-flex", alignItems: "center", gap: 5,
                          padding: "3px 8px", borderRadius: 999, fontSize: 10.5,
                          background: "rgba(239,68,68,0.15)", border: "1px solid rgba(239,68,68,0.35)", color: "#fee2e2",
                        }}>
                          <button
                            type="button"
                            onClick={() => {
                              const link = youtubeChannelToUrl(ch);
                              if (inTauriShell()) void openUrl(link);
                              else window.open(link, "_blank", "noopener,noreferrer");
                            }}
                            style={{ background: "none", border: "none", color: "#fca5a5", cursor: "pointer", padding: 0, display: "inline-flex", alignItems: "center", gap: 4, fontSize: 10.5, fontWeight: 600 }}
                            title="Open YouTube channel link"
                          >
                            {ch} <ExternalLink size={10} />
                          </button>
                          <button type="button" onClick={() => setYtChannels((p) => p.filter((_, i) => i !== idx))} style={{ background: "none", border: "none", color: "#fca5a5", cursor: "pointer", padding: 0 }}>×</button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Permanent / Multi-Day / Weekdays / Jumble */}
                <div style={{
                  padding: "10px 12px", borderRadius: 12,
                  background: "rgba(139,92,246,0.06)", border: "1px solid rgba(139,92,246,0.22)",
                  display: "flex", flexDirection: "column", gap: 8,
                }}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                    <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 11, fontWeight: 700, color: "#ddd6fe", cursor: "pointer" }}>
                      <input type="checkbox" checked={isPermanent} onChange={(e) => setIsPermanent(e.target.checked)} style={{ accentColor: "#8b5cf6" }} />
                      Permanent / Multi-day Schedule
                    </label>
                    {isPermanent && (
                      <label style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 10.5, color: "#e2e8f0", cursor: "pointer" }}>
                        <input type="checkbox" checked={jumbleDays} onChange={(e) => setJumbleDays(e.target.checked)} style={{ accentColor: "#22d3ee" }} />
                        Jumble across days
                      </label>
                    )}
                  </div>
                  {isPermanent && (
                    <>
                      <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                        <span style={{ color: "#94a3b8", fontSize: 10.5 }}>Days:</span>
                        <input
                          type="number"
                          min={1}
                          max={365}
                          value={repeatDays}
                          onChange={(e) => setRepeatDays(Math.max(1, Math.min(365, Number(e.target.value) || 1)))}
                          style={{
                            width: 58, padding: "4px 6px", borderRadius: 7,
                            background: "rgba(2,6,23,0.6)", border: "1px solid rgba(255,255,255,0.14)",
                            color: "#fff", fontSize: 11, textAlign: "center",
                          }}
                        />
                        {[7, 14, 30, 90].map((d) => (
                          <button key={d} type="button" onClick={() => setRepeatDays(d)} style={{
                            padding: "3px 7px", borderRadius: 6, fontSize: 10, cursor: "pointer",
                            border: `1px solid ${repeatDays === d ? "#8b5cf6" : "rgba(255,255,255,0.12)"}`,
                            background: repeatDays === d ? "rgba(139,92,246,0.28)" : "rgba(255,255,255,0.04)",
                            color: repeatDays === d ? "#fff" : "#cbd5e1",
                          }}>{d}d</button>
                        ))}
                      </div>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                        {WEEKDAY_LABELS.map((day) => {
                          const on = weekdays.includes(day);
                          return (
                            <button key={day} type="button" onClick={() => toggleWeekday(day)} style={{
                              padding: "4px 8px", borderRadius: 7, fontSize: 10, fontWeight: 700, cursor: "pointer",
                              border: `1px solid ${on ? "rgba(6,182,212,0.65)" : "rgba(255,255,255,0.12)"}`,
                              background: on ? "rgba(6,182,212,0.22)" : "rgba(255,255,255,0.03)",
                              color: on ? "#22d3ee" : "#94a3b8",
                            }}>{day}</button>
                          );
                        })}
                        <button type="button" onClick={() => setWeekdays(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"])} style={{ padding: "4px 7px", borderRadius: 7, fontSize: 9.5, cursor: "pointer", background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.12)", color: "#cbd5e1" }}>Mon-Sat</button>
                        <button type="button" onClick={() => setWeekdays(["Mon", "Wed", "Fri", "Sat"])} style={{ padding: "4px 7px", borderRadius: 7, fontSize: 9.5, cursor: "pointer", background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.12)", color: "#cbd5e1" }}>M/W/F/S</button>
                      </div>
                    </>
                  )}
                </div>

                <div style={{ display: "flex", gap: 8 }}>
                  <button
                    disabled={!canLaunch}
                    onClick={() => void handleOpenLlm(selectedLlm)}
                    style={{
                      flex: 1,
                      padding: "11px 16px",
                      borderRadius: 14,
                      cursor: canLaunch ? "pointer" : "not-allowed",
                      opacity: canLaunch ? 1 : 0.45,
                      background: `linear-gradient(135deg, ${selectedLlm.accent}44, rgba(6,182,212,0.34))`,
                      border: `1px solid ${selectedLlm.accent}88`,
                      color: "#ffffff",
                      fontSize: 13,
                      fontWeight: 700,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 8,
                      boxShadow: `0 8px 24px rgba(0,0,0,0.35), inset 0 1px 0 rgba(255,255,255,0.22)`,
                    }}
                  >
                    <ExternalLink size={15} />
                    {canLaunch
                      ? `Copy Prompt & Open ${selectedLlm.name}`
                      : "Pair Phone First to Unlock AI"}
                  </button>
                  <button
                    onClick={() => void copyPromptToClipboard()}
                    title="Copy prompt only"
                    style={{
                      padding: "11px 14px",
                      borderRadius: 14,
                      cursor: "pointer",
                      background: "rgba(255,255,255,0.06)",
                      border: "1px solid rgba(255,255,255,0.12)",
                      color: copiedPrompt ? "#22c55e" : "#cbd5e1",
                      display: "flex",
                      alignItems: "center",
                      gap: 6,
                      fontSize: 12,
                      fontWeight: 600,
                    }}
                  >
                    {copiedPrompt ? <Check size={15} /> : <Copy size={15} />}
                    {copiedPrompt ? "Copied" : "Copy"}
                  </button>
                </div>

                <div
                  style={{
                    fontSize: 11,
                    color: "#94a3b8",
                    lineHeight: 1.5,
                    background: "rgba(6,182,212,0.07)",
                    border: "1px solid rgba(6,182,212,0.20)",
                    borderRadius: 12,
                    padding: "8px 11px",
                  }}
                >
                  The prompt is <strong style={{ color: "#e2e8f0" }}>not auto-sent</strong>. Paste it in{" "}
                  {selectedLlm.name}, tweak or send as-is, compare the 2–3 plans it proposes, then copy the final{" "}
                  <code style={{ color: "#22d3ee" }}>SDES_SCHEDULE_V1</code> JSON block into Step 2.
                </div>

                <button
                  onClick={() => setShowPromptPreview((v) => !v)}
                  style={{
                    background: "transparent",
                    border: "none",
                    color: "#94a3b8",
                    fontSize: 11,
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: 4,
                    padding: 0,
                    alignSelf: "flex-start",
                  }}
                >
                  {showPromptPreview ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                  {showPromptPreview ? "Hide SDOES Prompt Preview" : "Preview SDOES Master Prompt"}
                </button>
                {showPromptPreview && (
                  <pre
                    style={{
                      margin: 0,
                      maxHeight: 140,
                      overflowY: "auto",
                      padding: 10,
                      borderRadius: 12,
                      background: "rgba(2,6,23,0.7)",
                      border: "1px solid rgba(255,255,255,0.08)",
                      color: "#cbd5e1",
                      fontSize: 10,
                      whiteSpace: "pre-wrap",
                      fontFamily: "monospace",
                    }}
                  >
                    {generatedPrompt}
                  </pre>
                )}
              </div>
            </div>

            {/* RIGHT: Step 2 — Paste AI Schedule & Enforce */}
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span
                    style={{
                      width: 22,
                      height: 22,
                      borderRadius: 8,
                      background: "rgba(139,92,246,0.22)",
                      border: "1px solid rgba(139,92,246,0.5)",
                      color: "#c084fc",
                      fontSize: 11,
                      fontWeight: 800,
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    2
                  </span>
                  <span style={{ color: "#f8fafc", fontSize: 13, fontWeight: 700 }}>
                    Paste AI Schedule & Auto-Configure Whitelists
                  </span>
                </div>
                <button
                  onClick={() => void handlePasteClipboard()}
                  style={{
                    padding: "6px 11px",
                    borderRadius: 10,
                    cursor: "pointer",
                    background: "rgba(139,92,246,0.16)",
                    border: "1px solid rgba(139,92,246,0.4)",
                    color: "#d8b4fe",
                    fontSize: 11,
                    fontWeight: 700,
                    display: "flex",
                    alignItems: "center",
                    gap: 5,
                  }}
                >
                  <ClipboardPaste size={13} /> Paste Clipboard
                </button>
              </div>

              <textarea
                rows={6}
                value={pastedText}
                onChange={(e) => {
                  setPastedText(e.target.value);
                  setSelectedPlanIdx(0);
                }}
                placeholder='Paste the entire AI response or the SDES_SCHEDULE_V1 JSON block here...'
                style={{
                  width: "100%",
                  padding: 12,
                  borderRadius: 16,
                  background: "rgba(2,6,23,0.62)",
                  border: "1px solid rgba(255,255,255,0.12)",
                  color: "#e2e8f0",
                  fontSize: 11,
                  fontFamily: "monospace",
                  resize: "vertical",
                  outline: "none",
                }}
              />

              {/* Error or Parsed Preview */}
              {parsed.error && pastedText.trim().length > 0 && (
                <div
                  style={{
                    display: "flex",
                    alignItems: "flex-start",
                    gap: 8,
                    padding: "10px 12px",
                    borderRadius: 14,
                    background: "rgba(239,68,68,0.12)",
                    border: "1px solid rgba(239,68,68,0.35)",
                    color: "#fca5a5",
                    fontSize: 11,
                  }}
                >
                  <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
                  <span>{parsed.error}</span>
                </div>
              )}

              {parsed.plans.length > 1 && (
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {parsed.plans.map((pl, idx) => (
                    <button
                      key={idx}
                      onClick={() => setSelectedPlanIdx(idx)}
                      style={{
                        padding: "6px 12px",
                        borderRadius: 12,
                        cursor: "pointer",
                        fontSize: 11,
                        fontWeight: 700,
                        background:
                          selectedPlanIdx === idx ? "rgba(6,182,212,0.22)" : "rgba(255,255,255,0.05)",
                        border: `1px solid ${
                          selectedPlanIdx === idx ? "#22d3ee" : "rgba(255,255,255,0.12)"
                        }`,
                        color: selectedPlanIdx === idx ? "#22d3ee" : "#cbd5e1",
                      }}
                    >
                      {pl.plan_name} ({pl.blocks.length})
                    </button>
                  ))}
                </div>
              )}

              {activePlan && (
                <div
                  style={{
                    borderRadius: 18,
                    background: "rgba(255,255,255,0.035)",
                    border: "1px solid rgba(34,197,94,0.32)",
                    padding: 12,
                    display: "flex",
                    flexDirection: "column",
                    gap: 10,
                    maxHeight: 240,
                    overflowY: "auto",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, color: "#4ade80", fontSize: 12, fontWeight: 700 }}>
                      <CheckCircle2 size={14} />
                      {activePlan.plan_name} — {activePlan.blocks.length} blocks ready
                    </div>
                    <label style={{ display: "flex", alignItems: "center", gap: 6, color: "#94a3b8", fontSize: 11, cursor: "pointer" }}>
                      <input
                        type="checkbox"
                        checked={replaceToday}
                        onChange={(e) => setReplaceToday(e.target.checked)}
                      />
                      Replace today's blocks
                    </label>
                  </div>

                  {activePlan.blocks.map((b, i) => (
                    <div
                      key={i}
                      style={{
                        padding: "10px 12px",
                        borderRadius: 14,
                        background: "rgba(15,23,42,0.65)",
                        border: "1px solid rgba(255,255,255,0.08)",
                        display: "flex",
                        flexDirection: "column",
                        gap: 6,
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                        <span style={{ color: "#f8fafc", fontSize: 12, fontWeight: 700 }}>{b.task_name}</span>
                        <span style={{ color: "#22d3ee", fontSize: 11, fontFamily: "monospace", fontWeight: 700 }}>
                          {b.start_time} – {b.end_time}
                        </span>
                      </div>

                      <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
                        {b.device_mode === "laptop_strict" ? (
                          <span
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 4,
                              padding: "2px 8px",
                              borderRadius: 999,
                              fontSize: 10,
                              fontWeight: 700,
                              background: "rgba(239,68,68,0.16)",
                              border: "1px solid rgba(239,68,68,0.4)",
                              color: "#fca5a5",
                            }}
                          >
                            <Laptop size={10} /> Laptop Only • Phone Locked
                          </span>
                        ) : (
                          <span
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 4,
                              padding: "2px 8px",
                              borderRadius: 999,
                              fontSize: 10,
                              fontWeight: 700,
                              background: "rgba(16,185,129,0.14)",
                              border: "1px solid rgba(16,185,129,0.35)",
                              color: "#6ee7b7",
                            }}
                          >
                            <Smartphone size={10} /> {b.device_mode === "mobile_allowed" ? "Mobile Study OK" : "Desktop + Mobile"}
                          </span>
                        )}

                        {b.allowed_apps.map((app) => (
                          <span
                            key={`a-${app}`}
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 4,
                              padding: "2px 7px",
                              borderRadius: 8,
                              fontSize: 10,
                              background: "rgba(139,92,246,0.16)",
                              color: "#ddd6fe",
                            }}
                          >
                            <AppWindow size={10} /> {app}
                          </span>
                        ))}
                        {b.allowed_websites.map((site) => (
                          <span
                            key={`w-${site}`}
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 4,
                              padding: "2px 7px",
                              borderRadius: 8,
                              fontSize: 10,
                              background: "rgba(6,182,212,0.16)",
                              color: "#a5f3fc",
                            }}
                          >
                            <Globe size={10} /> {site}
                          </span>
                        ))}
                        {b.allowed_files.map((f) => (
                          <span
                            key={`f-${f}`}
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 4,
                              padding: "2px 7px",
                              borderRadius: 8,
                              fontSize: 10,
                              background: "rgba(245,158,11,0.16)",
                              color: "#fde68a",
                            }}
                          >
                            <FileText size={10} /> {f}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <button
                disabled={!activePlan || applying}
                onClick={() => void handleApplyPlan()}
                style={{
                  marginTop: "auto",
                  width: "100%",
                  padding: "12px 18px",
                  borderRadius: 16,
                  cursor: !activePlan || applying ? "not-allowed" : "pointer",
                  opacity: !activePlan || applying ? 0.45 : 1,
                  background: "linear-gradient(135deg, #06b6d4, #8b5cf6)",
                  border: "1px solid rgba(255,255,255,0.22)",
                  color: "#ffffff",
                  fontSize: 13,
                  fontWeight: 800,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 8,
                  boxShadow: "0 10px 28px rgba(6,182,212,0.25)",
                }}
              >
                {applying ? (
                  <>
                    <Loader2 size={15} style={{ animation: "spin 1s linear infinite" }} /> Applying Whitelist Plan…
                  </>
                ) : (
                  <>
                    <Shield size={15} /> Apply Schedule & Lock Distractions
                  </>
                )}
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
