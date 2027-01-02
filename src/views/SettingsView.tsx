import { Ego } from "../components/Ego";
import { useEffect, useState, useRef, useCallback } from "react";
import {
  Globe, Power, Minimize, RefreshCw, Volume2, Lightbulb, Database,
  Palette, Sparkles, Monitor, Bell, Moon, Star,
  Lock, Key, Timer, ShieldCheck, Trash2, Download,
  CheckCircle, MessageCircle, Globe2,
  ChevronDown, ChevronRight, AlertTriangle, Info,
  Target, Clock, Check, X, Type, User, Briefcase, Sliders, Smartphone, FolderOpen, FileText, ExternalLink, Eye
} from "lucide-react";
import { getVersion } from "@tauri-apps/api/app";
import { invoke } from "@tauri-apps/api/core";
import { openUrl, revealItemInDir } from "@tauri-apps/plugin-opener";
import { toast } from "sonner";
import { ToggleSwitch } from "../components/shared";
import UpdateModal from "../components/shared/UpdateModal";
import TimePickerInput from "../components/shared/TimePickerInput";
import EgoLocalSettingsCard from "../components/EgoLocalSettingsCard";
import {
  checkAppUpdate,
  clearAuthSession,
  getAuthSession,
  startBrowserLogin,
  type SdesAuthSession,
  type UpdateCheckResult,
} from "../lib/sdesClientServices";
import { useTelemetry } from "../context/TelemetryContext";
import { useAnimations } from "../context/AnimationContext";
import { useTutorial } from "../context/TutorialContext";
import { useAppearance, FONT_OPTIONS, BG_OPTIONS, THEME_OPTIONS } from "../context/AppearanceContext";
import {
  fetchAnalyticsSummary,
  getSystemSettings,
  updateSystemSetting,
  changePassword,
  factoryReset,
  checkInitStatus,
  exportProductivityReport,
  getExtensionStatus,
  openExtensionFolder,
  sendTestOsNotification,
  inTauriShell,
  errorCode,
  errorText,
  getHostOsLabel,
  getHostNotificationCenterName,
  getHostKeyringName,
  type ExtensionStatus,
} from "../lib/tauriApi";

const WEBSITE_URL = "https://sdoes.indevs.in/";
const SUPPORT_EMAIL = "sdoes141225@gmail.com";
const GROQ_KEYS_URL = "https://console.groq.com/keys";

function detectPlatform(): string {
  const label = getHostOsLabel();
  return label === "Desktop" ? "Unknown" : label;
}

async function openExternal(url: string) {
  try { await openUrl(url); } catch { window.open(url, "_blank"); }
}

/* ─── Constants ─── */
const TABS = ["General", "Focus Engine", "Schedule & Breaks", "Appearance", "Notifications", "Security", "Integrations", "Advanced"] as const;
type Tab = typeof TABS[number];

const ACCENT_COLORS = [
  { hex: "#06b6d4", label: "Cyan" },
  { hex: "#a855f7", label: "Purple" },
  { hex: "#22c55e", label: "Green" },
  { hex: "#f59e0b", label: "Amber" },
  { hex: "#ef4444", label: "Red" },
  { hex: "#ec4899", label: "Pink" },
];

const LANGUAGES = ["English", "Spanish", "French", "German", "Japanese"];
const FOCUS_MODES = ["Deep Focus", "Light Focus", "Learning", "Creative"];
const BLOCK_LEVELS = ["Strict", "Moderate", "Light", "Off"];
const GRACE_PERIODS = ["5 seconds", "10 seconds", "15 seconds", "30 seconds", "1 minute"];
const DAILY_GOALS = ["4 hours", "6 hours", "8 hours", "10 hours", "12 hours"];
const BREAK_INTERVALS = ["25 minutes", "45 minutes", "60 minutes", "90 minutes"];
const BREAK_DURATIONS = ["5 minutes", "10 minutes", "15 minutes", "20 minutes"];
const SESSION_DURATIONS = ["25 minutes", "45 minutes", "60 minutes", "90 minutes", "120 minutes"];
const LONG_BREAK_AFTER = ["2 sessions", "3 sessions", "4 sessions", "5 sessions"];
const AUTO_LOCK_TIMES = ["Never", "5 minutes", "10 minutes", "15 minutes", "30 minutes"];

/* ── Label ↔ numeric converters (backend stores plain numbers) ── */
const labelToMinutes = (label: string): string => {
  const n = parseInt(label, 10);
  return Number.isNaN(n) ? String(n) : String(n);
};
const graceLabelToSecs = (label: string): string =>
  label === "1 minute" ? "60" : label.replace(/\D/g, "") || "15";
const graceSecsToLabel = (v: string): string =>
  v === "60" ? "1 minute" : `${v} seconds`;
const goalLabelToMinutes = (label: string): string => {
  const h = parseInt(label, 10);
  return Number.isNaN(h) ? "480" : String(h * 60);
};
const goalMinutesToLabel = (v: string): string => `${Math.round(parseInt(v, 10) / 60) || 8} hours`;

/* ─── Glass Card shared styles matching Reports screen exactly ─── */
const GLASS_STYLE: React.CSSProperties = {
  background: "rgba(var(--glass-tint-rgb, 10, 30, 16), var(--glass-opacity, 0.30))",
  backdropFilter: "blur(var(--glass-blur, 16px))",
  WebkitBackdropFilter: "blur(var(--glass-blur, 16px))",
  borderRadius: "var(--card-radius, 18px)",
  border: "1px solid rgba(6,182,212,0.18)",
  boxShadow: "inset 0 1px 0 rgba(255,255,255,0.04)",
};

const SECTION_LABEL_STYLE: React.CSSProperties = {
  color: "var(--text-secondary, #94a3b8)",
  fontSize: 10,
  fontWeight: 700,
  letterSpacing: "0.12em",
  textTransform: "uppercase",
  fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
};

/* ─── Inline Dropdown Component ─── */
function SelectDropdown({
  value, options, onChange, label: _label,
}: {
  value: string; options: string[]; onChange: (v: string) => void; label: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  return (
    <div ref={ref} style={{ position: "relative", minWidth: 120, zIndex: open ? 50 : 1 }}>
      <button
        onClick={() => setOpen(o => !o)}
        style={{
          display: "flex", alignItems: "center", gap: 8,
          padding: "7px 12px", borderRadius: 8,
          background: "rgba(255,255,255,0.05)",
          border: open ? "1px solid rgba(6,182,212,0.4)" : "1px solid rgba(255,255,255,0.1)",
          color: "var(--text-primary, #e2e8f0)", fontSize: 12, fontWeight: 600,
          fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.04em",
          cursor: "pointer", transition: "all 0.2s ease",
          whiteSpace: "nowrap",
          boxShadow: open ? "0 0 12px rgba(6,182,212,0.15)" : "none",
        }}
      >
        {value}
        <ChevronDown size={12} style={{ color: "var(--text-muted, #64748b)", transform: open ? "rotate(180deg)" : "rotate(0)", transition: "transform 0.2s" }} />
      </button>
      {open && (
        <div style={{
          position: "absolute", right: 0, top: "calc(100% + 6px)", zIndex: 200,
          background: "rgba(8,13,28,0.97)", backdropFilter: "blur(24px)",
          border: "1px solid rgba(6,182,212,0.2)", borderRadius: 10,
          padding: "4px", minWidth: "100%",
          maxHeight: "300px", overflowY: "auto",
          boxShadow: "0 16px 48px rgba(0,0,0,0.6), 0 0 20px rgba(6,182,212,0.08)",
        }}>
          {options.map(opt => (
              <div
                key={opt}
                onClick={() => { onChange(opt); setOpen(false); }}
                style={{
                  display: "flex", alignItems: "center", justifyContent: "space-between",
                  padding: "8px 12px", borderRadius: 7, cursor: "pointer",
                  color: opt === value ? "var(--tab-active-color, #22d3ee)" : "#94a3b8",
                  fontSize: 12, fontWeight: 600, letterSpacing: "0.04em",
                  background: opt === value ? "rgba(var(--tab-active-color-rgb, 34, 211, 238), 0.12)" : "transparent",
                  transition: "all 0.15s ease",
                }}
                onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = "rgba(var(--tab-active-color-rgb, 34, 211, 238), 0.14)"; (e.currentTarget as HTMLElement).style.color = "#f1f5f9"; }}
                onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = opt === value ? "rgba(var(--tab-active-color-rgb, 34, 211, 238), 0.12)" : "transparent"; (e.currentTarget as HTMLElement).style.color = opt === value ? "var(--tab-active-color, #22d3ee)" : "#94a3b8"; }}
              >
                {opt}
                {opt === value && <Check size={12} style={{ color: "var(--tab-active-color, #22d3ee)" }} />}
              </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ─── Inline Input Component ─── */
function SettingInput({ value, placeholder, onChange, onBlur }: { value: string, placeholder?: string, onChange: (v: string) => void, onBlur?: () => void }) {
  return (
    <input 
      value={value}
      placeholder={placeholder}
      onChange={e => onChange(e.target.value)}
      onBlur={e => {
        e.currentTarget.style.borderColor = "rgba(255,255,255,0.1)";
        onBlur?.();
      }}
      style={{
        background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)",
        borderRadius: 8, padding: "7px 12px", color: "var(--text-primary, #e2e8f0)", fontSize: 12,
        fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", width: 130,
        outline: "none", transition: "all 0.2s"
      }}
      onFocus={e => e.currentTarget.style.borderColor = "rgba(6,182,212,0.4)"}
    />
  );
}

/* ─── Setting Row ─── */
function SettingRow({
  icon: Icon, label, sub, right, accent = "#06b6d4",
}: {
  icon: React.ComponentType<{ size?: number; style?: React.CSSProperties }>;
  label: string; sub: string; right: React.ReactNode; accent?: string;
}) {
  return (
    <div style={{
      display: "flex", alignItems: "center", justifyContent: "space-between",
      gap: 16, padding: "var(--settings-row-space, 10px) 0",
      borderBottom: "1px solid rgba(255,255,255,0.04)",
    }}>
      {/* Left: icon + text */}
      <div style={{ display: "flex", alignItems: "center", gap: 14, flex: 1, minWidth: 0 }}>
        <div style={{
          width: 30, height: 30, borderRadius: 8, flexShrink: 0,
          background: `${accent}14`,
          border: `1px solid ${accent}25`,
          display: "flex", alignItems: "center", justifyContent: "center",
        }}>
          <Icon size={15} style={{ color: accent }} />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ color: "var(--text-primary, #e2e8f0)", fontSize: 12, fontWeight: 600, letterSpacing: "0.03em", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>
            {label}
          </div>
          <div style={{ color: "var(--custom-text-muted, var(--text-muted, #cbd5e1))", fontSize: 11, marginTop: 2, letterSpacing: "0.02em", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>
            {sub}
          </div>
        </div>
      </div>
      {/* Right: control */}
      <div style={{ flexShrink: 0, display: "flex", alignItems: "center" }}>
        {right}
      </div>
    </div>
  );
}

/* ─── Section Card ─── */
function SectionCard({ title, children, accentColor = "#06b6d4", style }: {
  title: string; children: React.ReactNode; accentColor?: string; style?: React.CSSProperties;
}) {
  return (
    <div className="dashboard-card" style={{ ...GLASS_STYLE, padding: "14px 18px 4px 18px", ...style }}>
      {/* Card header */}
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4 }}>
        <div style={{ width: 10, height: 10, borderRadius: 3, background: `linear-gradient(135deg, ${accentColor}, #a855f7)` }} />
        <span style={SECTION_LABEL_STYLE}>{title}</span>
      </div>
      {children}
    </div>
  );
}

/* ─── Text & Interface Colors Component ─── */
function TextAndInterfaceColorsCard() {
  const appearance = useAppearance();
  return (
    <SectionCard title="Text & Interface Colours" accentColor="#8b5cf6" style={{ marginTop: 16 }}>
      {/* Main Text Color */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 0', borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{ width: 34, height: 34, borderRadius: 9, flexShrink: 0, background: 'rgba(59,130,246,0.12)', border: '1px solid rgba(59,130,246,0.25)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Type size={15} style={{ color: '#3b82f6' }} />
          </div>
          <div>
            <div style={{ color: "var(--text-primary, #e2e8f0)", fontSize: 13, fontWeight: 600, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>Main Text Colour</div>
            <div style={{ color: "var(--custom-text-muted, var(--text-muted, #cbd5e1))", fontSize: 11, marginTop: 2, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>Drag the colour swatch to change the primary text colour</div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{
            width: 32, height: 32, borderRadius: "50%",
            background: appearance.titleColor,
            border: '2px solid rgba(255,255,255,0.2)',
            boxShadow: '0 0 10px rgba(0,0,0,0.3)',
            position: 'relative', overflow: 'hidden'
          }}>
            <input
              type="color"
              value={appearance.titleColor}
              onChange={(e) => appearance.setTitleColor(e.target.value)}
              style={{
                position: 'absolute', top: -10, left: -10, width: 60, height: 60,
                opacity: 0, cursor: 'pointer'
              }}
            />
          </div>
          <span style={{ color: "#94a3b8", fontSize: 12, fontWeight: 700, fontFamily: "monospace", minWidth: 60, textTransform: "uppercase" }}>{appearance.titleColor}</span>
        </div>
      </div>

      {/* Heading Color */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 0', borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{ width: 34, height: 34, borderRadius: 9, flexShrink: 0, background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.25)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Type size={15} style={{ color: '#ef4444' }} />
          </div>
          <div>
            <div style={{ color: "var(--text-primary, #e2e8f0)", fontSize: 13, fontWeight: 600, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>Heading Colour</div>
            <div style={{ color: "var(--custom-text-muted, var(--text-muted, #cbd5e1))", fontSize: 11, marginTop: 2, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>Drag the colour swatch to change the colour of large page headings</div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{
            width: 32, height: 32, borderRadius: "50%",
            background: appearance.headingColor,
            border: '2px solid rgba(255,255,255,0.2)',
            boxShadow: '0 0 10px rgba(0,0,0,0.3)',
            position: 'relative', overflow: 'hidden'
          }}>
            <input
              type="color"
              value={appearance.headingColor}
              onChange={(e) => appearance.setHeadingColor(e.target.value)}
              style={{
                position: 'absolute', top: -10, left: -10, width: 60, height: 60,
                opacity: 0, cursor: 'pointer'
              }}
            />
          </div>
          <span style={{ color: "#94a3b8", fontSize: 12, fontWeight: 700, fontFamily: "monospace", minWidth: 60, textTransform: "uppercase" }}>{appearance.headingColor}</span>
        </div>
      </div>

      {/* Subtext Color */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 0', borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{ width: 34, height: 34, borderRadius: 9, flexShrink: 0, background: 'rgba(139,92,246,0.12)', border: '1px solid rgba(139,92,246,0.25)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Type size={15} style={{ color: '#8b5cf6' }} />
          </div>
          <div>
            <div style={{ color: "var(--text-primary, #e2e8f0)", fontSize: 13, fontWeight: 600, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>Subtext Color</div>
            <div style={{ color: "var(--custom-text-muted, var(--text-muted, #cbd5e1))", fontSize: 11, marginTop: 2, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>Colour for secondary descriptions and minor text globally</div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{
            width: 32, height: 32, borderRadius: "50%",
            background: appearance.subtextColor,
            border: '2px solid rgba(255,255,255,0.2)',
            boxShadow: '0 0 10px rgba(0,0,0,0.3)',
            position: 'relative', overflow: 'hidden'
          }}>
            <input
              type="color"
              value={appearance.subtextColor}
              onChange={(e) => appearance.setSubtextColor(e.target.value)}
              onBlur={() => appearance.saveSubtextColor()}
              style={{
                position: 'absolute', top: -10, left: -10, width: 60, height: 60,
                opacity: 0, cursor: 'pointer'
              }}
            />
          </div>
          <span style={{ color: "#94a3b8", fontSize: 12, fontWeight: 700, fontFamily: "monospace", minWidth: 60, textTransform: "uppercase" }}>{appearance.subtextColor}</span>
        </div>
      </div>

      {/* Sidebar Text Color */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 0', borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{ width: 34, height: 34, borderRadius: 9, flexShrink: 0, background: 'rgba(139,92,246,0.12)', border: '1px solid rgba(139,92,246,0.25)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Type size={15} style={{ color: '#8b5cf6' }} />
          </div>
          <div>
            <div style={{ color: "var(--text-primary, #e2e8f0)", fontSize: 13, fontWeight: 600, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>Sidebar Text Colour</div>
            <div style={{ color: "var(--custom-text-muted, var(--text-muted, #cbd5e1))", fontSize: 11, marginTop: 2, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>Change the text and label color inside the left sidebar</div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{
            width: 32, height: 32, borderRadius: "50%",
            background: appearance.sidebarTextColor,
            border: '2px solid rgba(255,255,255,0.2)',
            boxShadow: '0 0 10px rgba(0,0,0,0.3)',
            position: 'relative', overflow: 'hidden'
          }}>
            <input
              type="color"
              value={appearance.sidebarTextColor}
              onChange={(e) => appearance.setSidebarTextColor(e.target.value)}
              style={{
                position: 'absolute', top: -10, left: -10, width: 60, height: 60,
                opacity: 0, cursor: 'pointer'
              }}
            />
          </div>
          <span style={{ color: "#94a3b8", fontSize: 12, fontWeight: 700, fontFamily: "monospace", minWidth: 60, textTransform: "uppercase" }}>{appearance.sidebarTextColor}</span>
        </div>
      </div>

      {/* Top Slide Pages Color */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 0', borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{ width: 34, height: 34, borderRadius: 9, flexShrink: 0, background: 'rgba(6,182,212,0.12)', border: '1px solid rgba(6,182,212,0.25)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Sliders size={15} style={{ color: '#06b6d4' }} />
          </div>
          <div>
            <div style={{ color: "var(--text-primary, #e2e8f0)", fontSize: 13, fontWeight: 600, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>Top Slide Pages Colour</div>
            <div style={{ color: "var(--custom-text-muted, var(--text-muted, #cbd5e1))", fontSize: 11, marginTop: 2, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>Change the active text and accent color of the top tabs</div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{
            width: 32, height: 32, borderRadius: "50%",
            background: appearance.tabActiveColor,
            border: '2px solid rgba(255,255,255,0.2)',
            boxShadow: '0 0 10px rgba(0,0,0,0.3)',
            position: 'relative', overflow: 'hidden'
          }}>
            <input
              type="color"
              value={appearance.tabActiveColor}
              onChange={(e) => appearance.setTabActiveColor(e.target.value)}
              style={{
                position: 'absolute', top: -10, left: -10, width: 60, height: 60,
                opacity: 0, cursor: 'pointer'
              }}
            />
          </div>
          <span style={{ color: "#94a3b8", fontSize: 12, fontWeight: 700, fontFamily: "monospace", minWidth: 60, textTransform: "uppercase" }}>{appearance.tabActiveColor}</span>
        </div>
      </div>

      {/* Top Slide Pages Text Color */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 0', borderBottom: 'none' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{ width: 34, height: 34, borderRadius: 9, flexShrink: 0, background: 'rgba(6,182,212,0.12)', border: '1px solid rgba(6,182,212,0.25)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Sliders size={15} style={{ color: '#06b6d4' }} />
          </div>
          <div>
            <div style={{ color: "var(--text-primary, #e2e8f0)", fontSize: 13, fontWeight: 600, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>Top Slide Pages Text Colour</div>
            <div style={{ color: "var(--custom-text-muted, var(--text-muted, #cbd5e1))", fontSize: 11, marginTop: 2, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>Change the inactive text color of the top tabs</div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{
            width: 32, height: 32, borderRadius: "50%",
            background: appearance.tabTextColor,
            border: '2px solid rgba(255,255,255,0.2)',
            boxShadow: '0 0 10px rgba(0,0,0,0.3)',
            position: 'relative', overflow: 'hidden'
          }}>
            <input
              type="color"
              value={appearance.tabTextColor}
              onChange={(e) => appearance.setTabTextColor(e.target.value)}
              style={{
                position: 'absolute', top: -10, left: -10, width: 60, height: 60,
                opacity: 0, cursor: 'pointer'
              }}
            />
          </div>
          <span style={{ color: "#94a3b8", fontSize: 12, fontWeight: 700, fontFamily: "monospace", minWidth: 60, textTransform: "uppercase" }}>{appearance.tabTextColor}</span>
        </div>
      </div>
    </SectionCard>
  );
}

/* ─── Password Modal ─── */
function PasswordModal({ onClose }: { onClose: () => void }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (!next || next !== confirm) { toast.error("Passwords do not match"); return; }
    setSaving(true);
    try {
      await changePassword(next, current);
      toast.success("Emergency password saved");
      onClose();
    } catch (e) {
      toast.error(errorText(e) || "Failed to change password");
    } finally { setSaving(false); }
  };

  const inputStyle: React.CSSProperties = {
    width: "100%", padding: "10px 14px", borderRadius: 9,
    background: "rgba(8,12,24,0.15)", border: "1px solid rgba(255,255,255,0.1)",
    color: "var(--text-primary, #e2e8f0)", fontSize: 13, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
    outline: "none", letterSpacing: "0.04em",
  };

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 500, background: "rgba(0,0,0,0.7)", backdropFilter: "blur(8px)", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div className="dashboard-card" style={{ ...GLASS_STYLE, padding: 22, width: 360 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
          <span style={{ color: "var(--text-white, #fff)", fontSize: 15, fontWeight: 700, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.06em" }}>Change Password</span>
          <button onClick={onClose} style={{ background: "none", border: "none", color: "var(--text-muted, #64748b)", cursor: "pointer" }}><X size={18} /></button>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <input style={inputStyle} type="password" placeholder="Current Password (leave empty if none set yet)" value={current} onChange={e => setCurrent(e.target.value)} />
          <input style={inputStyle} type="password" placeholder="New Password" value={next} onChange={e => setNext(e.target.value)} />
          <input style={inputStyle} type="password" placeholder="Confirm New Password" value={confirm} onChange={e => setConfirm(e.target.value)} />
          <button
            onClick={() => void handleSave()}
            disabled={saving}
            style={{
              marginTop: 4, padding: "11px 0", borderRadius: 9, cursor: "pointer",
              background: "linear-gradient(135deg, rgba(6,182,212,0.25), rgba(139,92,246,0.2))",
              border: "1px solid rgba(6,182,212,0.4)", color: "#06b6d4",
              fontSize: 13, fontWeight: 700, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.08em",
            }}
          >
            {saving ? "Saving…" : "Update Password"}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ─── Delete All Data Modal ─── */
function DeleteModal({ onClose }: { onClose: () => void }) {
  const [confirm, setConfirm] = useState("");
  const [deleting, setDeleting] = useState(false);

  const handleDelete = async () => {
    if (confirm !== "DELETE") { toast.error('Type "DELETE" to confirm'); return; }
    setDeleting(true);
    try {
      if (!inTauriShell()) {
        localStorage.removeItem("sdes_onboarding_done");
        toast.success("Browser preview preferences cleared. Reopening Onboarding…");
        onClose();
        window.dispatchEvent(new CustomEvent("open_onboarding"));
        return;
      }
      await factoryReset();
      toast.success("All data deleted. SDOES will restart.");
      onClose();
    } catch (e) {
      toast.error(errorText(e) || "Failed to delete data");
    } finally { setDeleting(false); }
  };

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 500, background: "rgba(0,0,0,0.8)", backdropFilter: "blur(8px)", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div className="dashboard-card" style={{ ...GLASS_STYLE, padding: 22, width: 380, border: "1px solid rgba(239,68,68,0.3)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
          <span style={{ color: "#ef4444", fontSize: 15, fontWeight: 700, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.06em" }}>Delete All Data</span>
          <button onClick={onClose} style={{ background: "none", border: "none", color: "var(--text-muted, #64748b)", cursor: "pointer" }}><X size={18} /></button>
        </div>
        <p style={{ color: "var(--text-secondary, #94a3b8)", fontSize: 12, lineHeight: 1.6, marginBottom: 16, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>
          This will permanently erase all your focus sessions, settings, schedule, and enforcement data. Type <strong style={{ color: "#ef4444" }}>DELETE</strong> to confirm.
        </p>
        <input
          style={{ width: "100%", padding: "10px 14px", borderRadius: 9, background: "rgba(239,68,68,0.05)", border: "1px solid rgba(239,68,68,0.3)", color: "var(--text-primary, #e2e8f0)", fontSize: 13, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", outline: "none", marginBottom: 12 }}
          placeholder="Type DELETE"
          value={confirm}
          onChange={e => setConfirm(e.target.value)}
        />
        <button
          onClick={() => void handleDelete()}
          disabled={deleting}
          style={{
            width: "100%", padding: "11px 0", borderRadius: 9, cursor: "pointer",
            background: "rgba(239,68,68,0.15)", border: "1px solid rgba(239,68,68,0.5)",
            color: "#ef4444", fontSize: 13, fontWeight: 700, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.08em",
          }}
        >
          {deleting ? "Deleting…" : "Delete All Data"}
        </button>
      </div>
    </div>
  );
}

/* ─── Slider ─── */
function GlassSlider({ value, min = 0, max = 100, unit = "%", onChange }: { value: number; min?: number; max?: number; unit?: string; onChange: (v: number) => void }) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, width: 140 }}>
      <div style={{ flex: 1, position: "relative", height: 6, borderRadius: 3, background: "rgba(255,255,255,0.08)" }}>
        <div style={{ position: "absolute", left: 0, top: 0, height: "100%", width: `${pct}%`, borderRadius: 3, background: "linear-gradient(90deg, #06b6d4, #a855f7)" }} />
        <input
          type="range" min={min} max={max} value={value}
          onChange={e => onChange(Number(e.target.value))}
          style={{ position: "absolute", inset: 0, width: "100%", opacity: 0, cursor: "pointer", height: "100%" }}
        />
      </div>
      <span style={{ color: "#06b6d4", fontSize: 12, fontWeight: 700, fontFamily: "monospace", minWidth: 42, textAlign: "right" }}>{value}{unit}</span>
    </div>
  );
}

/* ══════════════════════════════════════════════════
   MAIN COMPONENT
══════════════════════════════════════════════════ */
const IS_TESTING_BUILD = import.meta.env.VITE_APP_CHANNEL === "testing";

export default function SettingsView({ onRescan }: { onRescan?: () => void | Promise<void> }) {
  const { isTauri } = useTelemetry();
  const { prefs: animPrefs, updatePref: updateAnimPref } = useAnimations();
  const appearance = useAppearance();
  const tutorial = useTutorial();

  const [activeTab, setActiveTab] = useState<Tab>("General");

  useEffect(() => {
    const onSelectTab = (e: Event) => {
      const detail = (e as CustomEvent<string>).detail as Tab | undefined;
      if (detail && TABS.includes(detail)) {
        setActiveTab(detail);
      }
    };
    window.addEventListener("sdes:settings-select-tab", onSelectTab);
    return () => window.removeEventListener("sdes:settings-select-tab", onSelectTab);
  }, []);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);

  const [showUpdateModal, setShowUpdateModal] = useState(false);
  const [updateObj, setUpdateObj] = useState<UpdateCheckResult | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [authSession, setAuthSession] = useState<SdesAuthSession | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [appVersion, setAppVersion] = useState("0.2.0");
  const [aiKeyInput, setAiKeyInput] = useState("");
  const [aiKeyConfigured, setAiKeyConfigured] = useState(false);
  const [aiKeyHint, setAiKeyHint] = useState("");
  const [aiProvider, setAiProvider] = useState("auto");
  const [aiModel, setAiModel] = useState("");
  const [aiBaseUrl, setAiBaseUrl] = useState("");
  const [egoVoiceEnabled, setEgoVoiceEnabled] = useState(false);
  const [egoVoiceName, setEgoVoiceName] = useState("");
  const [extStatus, setExtStatus] = useState<ExtensionStatus | null>(null);
  const [dbPath, setDbPath] = useState("");
  const [mobileRequired, setMobileRequired] = useState(false);
  const nameInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isTauri) return;
    getVersion().then(v => { if (v) setAppVersion(v); }).catch(() => {});
    checkInitStatus().then(st => setDbPath(st.databasePath)).catch(() => {});
    getSystemSettings().then(st => {
      setAiKeyConfigured(st.ai_key_configured === "1");
      setAiKeyHint(st.ai_key_hint || "");
      if (st.ai_provider) setAiProvider(st.ai_provider);
      if (st.ai_model) setAiModel(st.ai_model);
      if (st.ai_base_url) setAiBaseUrl(st.ai_base_url);
      setEgoVoiceEnabled(["1", "true", "on", "yes"].includes((st.ego_voice_enabled ?? "").toLowerCase()));
      if (st.ego_voice_name) setEgoVoiceName(st.ego_voice_name);
      setMobileRequired(["1", "true", "on", "yes"].includes((st.strict_mobile_required ?? "").toLowerCase()));
    }).catch(() => {});
    const poll = () => getExtensionStatus().then(setExtStatus).catch(() => {});
    poll();
    void getAuthSession().then(setAuthSession).catch(() => {});
    const iv = setInterval(poll, 5000);
    return () => clearInterval(iv);
  }, [isTauri]);

  const handleBrowserSignIn = async () => {
    setAuthLoading(true);
    try {
      toast.info("Opening browser to sign in with Google or Email…");
      const session = await startBrowserLogin();
      setAuthSession(session);
      toast.success(`Signed in as ${session.email}`);
    } catch (err: unknown) {
      toast.error("Browser sign-in failed", { description: err instanceof Error ? err.message : String(err) });
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    await clearAuthSession();
    setAuthSession(null);
    toast.success("Signed out");
  };

  const handleCheckUpdate = async () => {
    setCheckingUpdate(true);
    try {
      if (!isTauri) {
        toast.info(`Update check: you're on v${appVersion}`);
        setCheckingUpdate(false);
        return;
      }
      const update = await checkAppUpdate();
      setUpdateObj(update);
      if (update.update_available) {
        setShowUpdateModal(true);
        toast.success(`Update available: v${update.latest_version}`);
      } else {
        toast.success(`SDOES is up to date (v${update.current_version}).`);
      }
    } catch (err: unknown) {
      toast.error("Could not reach update server", {
        description: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setCheckingUpdate(false);
    }
  };

  /* ── All Settings State ── */
  const [language, setLanguage] = useState("English");
  const [accentColor, setAccentColor] = useState("#22c55e");

  const [focusMode, setFocusMode] = useState("Deep Focus");
  const [blockLevel, setBlockLevel] = useState("Strict");
  const [blockAction, setBlockAction] = useState("close");
  const [savingAction, setSavingAction] = useState(false);
  const [gracePeriod, setGracePeriod] = useState("15 seconds");
  const [dailyGoal, setDailyGoal] = useState("8 hours");
  const [breakInterval, setBreakInterval] = useState("60 minutes");
  const [breakDuration, setBreakDuration] = useState("10 minutes");
  const [sessionDuration, setSessionDuration] = useState("90 minutes");
  const [longBreakAfter, setLongBreakAfter] = useState("4 sessions");
  const [autoLock, setAutoLock] = useState("10 minutes");
  const [quietStart, setQuietStart] = useState("10:00 PM");
  const [quietEnd, setQuietEnd] = useState("07:00 AM");
  const [healthRestartLimit, setHealthRestartLimit] = useState("4");

  /* ── Profile State ── */
  const [username, setUsername] = useState("");
  const [profilePic, setProfilePic] = useState<string | null>(null);
  const [role, setRole] = useState("");
  const [focusTarget, setFocusTarget] = useState("");

  const [toggles, setToggles] = useState({
    startup: true, tray: true, updates: true, sound: true, tips: true, data: false,
    reminder: true, breakRem: true, distraction: true, quiet: false,
    osNotifications: true, autoLaunchResources: true,
    password: true, encryption: true, weekendSchedule: false, smartBreaks: true,
    animations: true, compactMode: false,
  });

  /* ── Load settings from backend on mount ── */
  useEffect(() => {
    if (!isTauri) {
      if (localStorage.getItem("profile_username")) setUsername(localStorage.getItem("profile_username")!);
      if (localStorage.getItem("profile_pic")) setProfilePic(localStorage.getItem("profile_pic")!);
      if (localStorage.getItem("profile_role")) setRole(localStorage.getItem("profile_role")!);
      if (localStorage.getItem("profile_focus_target")) setFocusTarget(localStorage.getItem("profile_focus_target")!);
      return;
    }
    void getSystemSettings().then((s) => {
      const flag = (v: string | undefined, dflt: boolean) =>
        v === undefined ? dflt : ["1", "true", "yes", "on"].includes(v.trim().toLowerCase());
      if (s.startup_enabled !== undefined) setToggles(p => ({ ...p, startup: flag(s.startup_enabled, true) }));
      if (s.tray_enabled !== undefined) setToggles(p => ({ ...p, tray: flag(s.tray_enabled, true) }));
      if (s.auto_updates !== undefined) setToggles(p => ({ ...p, updates: flag(s.auto_updates, true) }));
      if (s.sound_enabled !== undefined) setToggles(p => ({ ...p, sound: flag(s.sound_enabled, true) }));
      if (s.quiet_hours !== undefined) setToggles(p => ({ ...p, quiet: flag(s.quiet_hours, false) }));
      if (s.enforcement_password !== undefined) setToggles(p => ({ ...p, password: s.enforcement_password !== "" && s.enforcement_password !== "0" }));
      if (s.stealth_mode !== undefined) setToggles(p => ({ ...p, data: flag(s.stealth_mode, false) }));
      if (s.language) setLanguage(s.language);
      if (s.encryption_enabled !== undefined) setToggles(p => ({ ...p, encryption: flag(s.encryption_enabled, true) }));
      if (s.weekend_schedule !== undefined) setToggles(p => ({ ...p, weekendSchedule: flag(s.weekend_schedule, false) }));
      if (s.break_reminders !== undefined) setToggles(p => ({ ...p, reminder: flag(s.break_reminders, true), breakRem: flag(s.break_reminders, true) }));
      if (s.distraction_alerts !== undefined) setToggles(p => ({ ...p, distraction: flag(s.distraction_alerts, true) }));
      if (s.os_notifications_enabled !== undefined) setToggles(p => ({ ...p, osNotifications: flag(s.os_notifications_enabled, true) }));
      if (s.auto_launch_resources !== undefined) setToggles(p => ({ ...p, autoLaunchResources: flag(s.auto_launch_resources, true) }));
      if (s.accent_color) setAccentColor(s.accent_color);
      if (s.default_focus_mode) setFocusMode(s.default_focus_mode);
      if (s.distraction_block_level) setBlockLevel(s.distraction_block_level.charAt(0).toUpperCase() + s.distraction_block_level.slice(1).toLowerCase());
      setBlockAction(s.desktop_block_action === "overlay" ? "overlay" : "close");
      if (s.grace_period) setGracePeriod(graceSecsToLabel(s.grace_period));
      if (s.daily_focus_goal) setDailyGoal(goalMinutesToLabel(s.daily_focus_goal));
      if (s.break_interval) setBreakInterval(`${s.break_interval} minutes`);
      if (s.break_duration) setBreakDuration(`${s.break_duration} minutes`);
      if (s.session_duration) setSessionDuration(`${s.session_duration} minutes`);
      if (s.auto_lock_time) setAutoLock(s.auto_lock_time);
      if (s.health_restart_limit_hours !== undefined) setHealthRestartLimit(s.health_restart_limit_hours);
      
      if (s.profile_username !== undefined) setUsername(s.profile_username);
      if (s.profile_pic !== undefined) setProfilePic(s.profile_pic);
      if (s.profile_role !== undefined) setRole(s.profile_role);
      if (s.profile_focus_target !== undefined) setFocusTarget(s.profile_focus_target);
    });
  }, [isTauri]);

  /* ── Persist to backend + toast ── */
  const saveSetting = useCallback(async (key: string, value: string, label?: string): Promise<boolean> => {
    if (isTauri) {
      try {
        await updateSystemSetting(key, value);
        if (label) toast.success(label, { duration: 5000 });
      } catch (e) {
        // e.g. LOCKED_DURING_FOCUS — tell the user instead of silently ignoring it
        toast.error(errorText(e) || "Could not save this setting", { duration: 6000 });
        return false;
      }
    } else {
      localStorage.setItem(key, value);
      if (label) toast.success(label, { duration: 5000 });
    }
    if (key.startsWith("profile_")) {
      window.dispatchEvent(new CustomEvent("profile_updated"));
    }
    return true;
  }, [isTauri]);

  const setToggle = useCallback((key: keyof typeof toggles, enabled: boolean, dbKey?: string, successMsg?: string) => {
    setToggles(p => ({ ...p, [key]: enabled }));
    const val = enabled ? "1" : "0";
    if (dbKey) {
      void saveSetting(dbKey, val, successMsg).then(ok => {
        if (!ok) setToggles(p => ({ ...p, [key]: !enabled })); // revert if refused
      });
    } else if (successMsg) toast.success(successMsg, { duration: 5000 });
  }, [saveSetting]);

  const handleSelectChange = useCallback(<T extends string>(
    setter: React.Dispatch<React.SetStateAction<T>>,
    dbKey: string,
    value: T,
    label: string,
  ) => {
    let previous: T | undefined;
    setter(p => { previous = p; return value; });
    void saveSetting(dbKey, value, `${label}: ${value}`).then(ok => {
      if (!ok && previous !== undefined) setter(previous as T); // revert if refused
    });
  }, [saveSetting]);

  /* ─── Export ─── */
  const handleExport = async () => {
    if (!isTauri) { toast.info("Export not available in browser mode"); return; }
    try {
      const data = await fetchAnalyticsSummary();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `sdes-export-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success("Data exported successfully");
    } catch { toast.error("Export failed"); }
  };

  const handleRestoreDefault = useCallback(() => {
    appearance.resetToDefault();
    setAccentColor("#22c55e");
    toast.success("Default Green Forest UI & glass restored!", { duration: 5000 });
  }, [appearance]);

  /* ─── Tab Content Renderer ─── */
  const renderContent = () => {
    switch (activeTab) {

      /* ══ GENERAL ══ */
      case "General":
        return (
          <>
            <div id="sdes-account-auth" />
            <SectionCard title="SDOES Account (Supabase Browser Login)" accentColor="#22c55e" style={{ marginBottom: 16 }}>
              <SettingRow
                icon={ShieldCheck}
                label={authSession ? authSession.display_name || authSession.email : "Not signed in"}
                sub={
                  authSession
                    ? `${authSession.email} · via ${authSession.provider} · Free Early Access (v1)`
                    : "Sign in via browser with Google or Email (Free Early Access — v1)"
                }
                accent="#22c55e"
                right={
                  authSession ? (
                    <button
                      type="button"
                      onClick={() => void handleSignOut()}
                      style={{
                        padding: "7px 14px", borderRadius: 8, cursor: "pointer",
                        background: "rgba(239,68,68,0.14)", border: "1px solid rgba(239,68,68,0.4)",
                        color: "#fca5a5", fontSize: 12, fontWeight: 700, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                      }}
                    >
                      Sign Out
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={authLoading}
                      onClick={() => void handleBrowserSignIn()}
                      style={{
                        padding: "7px 16px", borderRadius: 8, cursor: authLoading ? "wait" : "pointer",
                        background: "rgba(var(--tab-active-color-rgb, 74, 222, 128), 0.22)",
                        border: "1px solid rgba(var(--tab-active-color-rgb, 74, 222, 128), 0.55)",
                        color: "#fff", fontSize: 12, fontWeight: 800, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                      }}
                    >
                      {authLoading ? "Waiting for Browser…" : "Continue with Browser →"}
                    </button>
                  )
                }
              />
            </SectionCard>
            <div id="sdes-user-profile" />
            <SectionCard title="User Profile" accentColor="#a855f7" style={{ marginBottom: 16 }}>
              <SettingRow icon={User} label="Name / Username" sub="How SDOES should address you" accent="#06b6d4"
                right={
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <SettingInput value={username} placeholder="No name set" onChange={setUsername} />
                    <button 
                      onClick={() => void saveSetting("profile_username", username, "Username updated")}
                      className="glass-btn"
                      style={{ padding: "6px 12px", borderRadius: 8, background: "rgba(6,182,212,0.15)", border: "1px solid rgba(6,182,212,0.4)", color: "#06b6d4", fontSize: 11, fontWeight: 700, cursor: "pointer", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}
                    >
                      Save
                    </button>
                  </div>
                }
              />
              <SettingRow icon={User} label="Profile Picture" sub="Upload a custom avatar (max 1MB recommended)" accent="#8b5cf6"
                right={
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    {profilePic && (
                      <div style={{ width: 28, height: 28, borderRadius: "50%", overflow: "hidden", border: "1px solid rgba(139,92,246,0.4)" }}>
                        <img src={profilePic} alt="Profile" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                      </div>
                    )}
                    <label
                      className="glass-btn"
                      style={{ padding: "6px 12px", borderRadius: 8, background: "rgba(139,92,246,0.15)", border: "1px solid rgba(139,92,246,0.4)", color: "#a855f7", fontSize: 11, fontWeight: 700, cursor: "pointer", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}
                    >
                      Upload
                      <input 
                        type="file" accept="image/*" style={{ display: "none" }}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            const reader = new FileReader();
                            reader.onloadend = () => {
                              const base64String = reader.result as string;
                              setProfilePic(base64String);
                              void saveSetting("profile_pic", base64String, "Profile picture updated");
                            };
                            reader.readAsDataURL(file);
                          }
                        }}
                      />
                    </label>
                  </div>
                }
              />
              <SettingRow icon={Briefcase} label="Your Role" sub="What you do (e.g., Developer, Student)" accent="#a855f7"
                right={
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <SettingInput value={role} placeholder="e.g., Developer" onChange={setRole} />
                    <button 
                      onClick={() => void saveSetting("profile_role", role, "Role updated")}
                      className="glass-btn"
                      style={{ padding: "6px 12px", borderRadius: 8, background: "rgba(168,85,247,0.15)", border: "1px solid rgba(168,85,247,0.4)", color: "#a855f7", fontSize: 11, fontWeight: 700, cursor: "pointer", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}
                    >
                      Save
                    </button>
                  </div>
                }
              />
              <SettingRow icon={Target} label="Focus Target" sub="How much time you want to focus daily" accent="#22c55e"
                right={
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <SettingInput value={focusTarget} placeholder="e.g., 6 hours" onChange={setFocusTarget} />
                    <button 
                      onClick={() => void saveSetting("profile_focus_target", focusTarget, "Focus target updated")}
                      className="glass-btn"
                      style={{ padding: "6px 12px", borderRadius: 8, background: "rgba(34,197,94,0.15)", border: "1px solid rgba(34,197,94,0.4)", color: "#22c55e", fontSize: 11, fontWeight: 700, cursor: "pointer", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}
                    >
                      Save
                    </button>
                  </div>
                }
              />
              <div style={{ height: 6 }} />
            </SectionCard>

            <SectionCard title="General Preferences">
              <SettingRow icon={Globe} label="Language" sub="App display language" accent="#06b6d4"
                right={<SelectDropdown value={language} options={LANGUAGES} label="Language"
                  onChange={v => {
                    if (v !== "English") {
                      toast.info(`${v} translation isn't available yet — SDOES stays in English for now.`, { duration: 5000 });
                      return;
                    }
                    handleSelectChange<string>(setLanguage, "language", v as string, "Language");
                  }} />}
              />
              <SettingRow icon={Power} label="Health Restart Limit (Hours)" sub="Notify for a restart after uptime exceeds this limit" accent="#ef4444"
                right={<SettingInput value={healthRestartLimit} onChange={setHealthRestartLimit} onBlur={() => saveSetting("health_restart_limit_hours", healthRestartLimit, "Health restart limit saved")} />}
              />
            <SettingRow icon={Power} label="Start on System Startup" sub="Launch SDOES automatically when your computer starts" accent="#22c55e"
              right={<ToggleSwitch enabled={toggles.startup} onChange={v => setToggle("startup", v, "startup_enabled", v ? "SDOES will start on boot ✓" : "Startup disabled")} />}
            />
            <SettingRow icon={Minimize} label="Minimize to System Tray" sub="Keep SDOES running in the background" accent="#06b6d4"
              right={<ToggleSwitch enabled={toggles.tray} onChange={v => setToggle("tray", v, "tray_enabled", v ? "Tray icon enabled" : "Tray icon disabled")} />}
            />
            <SettingRow icon={RefreshCw} label="Auto Check for Updates" sub="Keep SDOES up to date automatically" accent="#a855f7"
              right={
                <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                  <button
                    onClick={() => void handleCheckUpdate()}
                    disabled={checkingUpdate}
                    className="glass-btn"
                    style={{
                      padding: "5px 12px", borderRadius: 8,
                      background: "rgba(168,85,247,0.15)", border: "1px solid rgba(168,85,247,0.35)",
                      color: "#a855f7", fontSize: 11, fontWeight: 700,
                      cursor: checkingUpdate ? "not-allowed" : "pointer",
                      fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                      display: "flex", alignItems: "center", gap: 6,
                    }}
                  >
                    <RefreshCw size={12} className={checkingUpdate ? "animate-spin" : ""} />
                    {checkingUpdate ? "Checking..." : "Check Now"}
                  </button>
                  <ToggleSwitch enabled={toggles.updates} onChange={v => setToggle("updates", v, "auto_updates", v ? "Auto-updates enabled" : "Auto-updates disabled")} />
                </div>
              }
            />
            <SettingRow icon={Volume2} label="Sound Effects" sub="Enable system sounds and notification audio" accent="#f59e0b"
              right={<ToggleSwitch enabled={toggles.sound} onChange={v => setToggle("sound", v, "sound_enabled", v ? "Sound effects enabled" : "Sound effects disabled")} />}
            />
            <SettingRow icon={Lightbulb} label="Show Tips & Suggestions" sub="Display helpful productivity tips" accent="#06b6d4"
              right={<ToggleSwitch enabled={toggles.tips} onChange={v => setToggle("tips", v, "notification_profile", v ? "Tips enabled" : "Tips disabled")} />}
            />
            {IS_TESTING_BUILD && (
              <>
            <SettingRow icon={Sparkles} label="Guided Product Tours" sub="Interactive spotlight walkthroughs for Dashboard, Schedule AI, App Shield & Sync" accent="#8b5cf6"
              right={
                <div style={{ display: "flex", gap: 8 }}>
                  <button
                    onClick={() => window.dispatchEvent(new CustomEvent("open_splash_preview"))}
                    style={{
                      padding: "7px 12px", borderRadius: 8, cursor: "pointer",
                      background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.16)",
                      color: "#cbd5e1", fontSize: 12, fontWeight: 700,
                      fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                    }}
                  >
                    Intro Anim
                  </button>
                  <button
                    onClick={() => tutorial.openHub()}
                    style={{
                      padding: "7px 14px", borderRadius: 8, cursor: "pointer",
                      background: "rgba(139,92,246,0.16)", border: "1px solid rgba(139,92,246,0.45)",
                      color: "#c4b5fd", fontSize: 12, fontWeight: 700,
                      fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                    }}
                  >
                    Open Tutorials
                  </button>
                </div>
              }
            />
            <SettingRow icon={Sparkles} label="Guided Setup & Onboarding" sub="Replay the 4-step laptop scan, rules, alerts, and browser extension wizard" accent="#22d3ee"
              right={
                <button
                  onClick={() => window.dispatchEvent(new CustomEvent("open_onboarding"))}
                  style={{
                    padding: "7px 14px", borderRadius: 8, cursor: "pointer",
                    background: "rgba(6,182,212,0.12)", border: "1px solid rgba(6,182,212,0.35)",
                    color: "#22d3ee", fontSize: 12, fontWeight: 700,
                    fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                  }}
                >
                  Open Onboarding
                </button>
              }
            />
              </>
            )}
            <SettingRow icon={Database} label="Anonymous Data Collection" sub="Help improve SDOES by sharing usage data" accent="#ef4444"
              right={<ToggleSwitch enabled={toggles.data} onChange={v => setToggle("data", v, "stealth_mode", v ? "Data collection enabled" : "Data collection disabled")} />}
            />
              <div style={{ height: 6 }} />
            </SectionCard>
            {IS_TESTING_BUILD && <TextAndInterfaceColorsCard />}
          </>
        );

      /* ══ FOCUS ENGINE ══ */
      case "Focus Engine":
        return (
          <>
            <SectionCard title="Focus Engine Settings" accentColor="#a855f7">
              <SettingRow icon={Target} label="Default Focus Mode" sub="What mode activates when you start a session" accent="#06b6d4"
                right={<SelectDropdown value={focusMode} options={FOCUS_MODES} label="Focus Mode"
                  onChange={v => handleSelectChange(setFocusMode, "default_focus_mode", v, "Focus Mode")} />}
              />
              {detectPlatform() === "Windows" && <SettingRow icon={ShieldCheck} label="When a restricted app opens"
                sub={blockAction === "overlay" ? "EGO covers the active app. Your work stays open." : "EGO warns you, then SDOES closes the app. Save your work first."}
                accent="#34d399" right={<div role="group" aria-label="Desktop app action" className="ego-action">
                  {(["close", "overlay"] as const).map(action => {
                    const title = action === "close" ? "Close app" : "Block app";
                    return <button type="button" key={action} aria-pressed={blockAction === action}
                      disabled={savingAction} onClick={async () => {
                        if (blockAction === action) return;
                        setSavingAction(true);
                        if (await saveSetting("desktop_block_action", action, title + " selected")) setBlockAction(action);
                        setSavingAction(false);
                      }}>{title}</button>;
                  })}
                </div>} />}
              {IS_TESTING_BUILD && detectPlatform() === "Windows" && <SettingRow icon={Eye} label="Preview Block Overlay (Demo)"
                sub="Opens Notepad and covers it with EGO so you can test Full, Large, Med, Small, Short & Tiny sizes. Never closes apps."
                accent="#22d3ee" right={<button type="button" onClick={async () => {
                  try {
                    await invoke("demo_block_notepad");
                    toast.success("Notepad block demo opened — try the size buttons or resize Notepad!");
                  } catch (err) {
                    toast.error("Could not start demo: " + String(err));
                  }
                }} style={{
                  padding: "7px 14px",
                  borderRadius: 9,
                  border: "1px solid rgba(52, 211, 153, 0.5)",
                  background: "rgba(52, 211, 153, 0.16)",
                  color: "#80edbb",
                  fontSize: 12.5,
                  fontWeight: 700,
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                  fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                  letterSpacing: "0.04em",
                }}>Open Notepad Demo</button>} />}
              <SettingRow icon={ShieldCheck} label="Distraction Block Level" sub="Off pauses protection. Light only warns. Moderate and Strict use your selected action." accent="#ef4444"
                right={<SelectDropdown value={blockLevel} options={BLOCK_LEVELS} label="Block Level"
                  onChange={v => handleSelectChange(setBlockLevel, "distraction_block_level", v.toLowerCase(), "Block Level")} />}
              />
              <SettingRow icon={Timer} label="Grace Period" sub="Time to save work in Moderate mode with Close app selected" accent="#f59e0b"
                right={<SelectDropdown value={gracePeriod} options={GRACE_PERIODS} label="Grace Period"
                  onChange={v => handleSelectChange(setGracePeriod, "grace_period", graceLabelToSecs(v), "Grace Period")} />}
              />
              <SettingRow icon={Star} label="Daily Focus Goal" sub="Target focus time per day (drives your dashboard ring)" accent="#22c55e"
                right={<SelectDropdown value={dailyGoal} options={DAILY_GOALS} label="Daily Goal"
                  onChange={v => handleSelectChange(setDailyGoal, "daily_focus_goal", goalLabelToMinutes(v), "Daily Goal")} />}
              />
              <SettingRow icon={Bell} label="Break Reminders" sub="Get notified when it's time to take a break" accent="#a855f7"
                right={<ToggleSwitch enabled={toggles.reminder} onChange={v => setToggle("reminder", v, "break_reminders", v ? "Break reminders on" : "Break reminders off")} />}
              />
              <SettingRow icon={Clock} label="Break Interval" sub="Time between breaks during a session" accent="#06b6d4"
                right={<SelectDropdown value={breakInterval} options={BREAK_INTERVALS} label="Break Interval"
                  onChange={v => handleSelectChange(setBreakInterval, "break_interval", labelToMinutes(v), "Break Interval")} />}
              />
              <SettingRow icon={Timer} label="Break Duration" sub="How long each break should last" accent="#06b6d4"
                right={<SelectDropdown value={breakDuration} options={BREAK_DURATIONS} label="Break Duration"
                  onChange={v => handleSelectChange(setBreakDuration, "break_duration", labelToMinutes(v), "Break Duration")} />}
              />
              <div style={{ height: 6 }} />
            </SectionCard>
            <TextAndInterfaceColorsCard />
          </>
        );

      /* ══ SCHEDULE & BREAKS ══ */
      case "Schedule & Breaks":
        return (
          <SectionCard title="Schedule & Breaks" accentColor="#22c55e">
            <SettingRow icon={Clock} label="Default Session Duration" sub="Length of a standard focus session" accent="#06b6d4"
              right={<SelectDropdown value={sessionDuration} options={SESSION_DURATIONS} label="Session Duration"
                onChange={v => handleSelectChange(setSessionDuration, "session_duration", v, "Session Duration")} />}
            />
            <SettingRow icon={Timer} label="Short Break Duration" sub="Duration of short breaks between sessions" accent="#22c55e"
              right={<SelectDropdown value={breakDuration} options={BREAK_DURATIONS} label="Short Break"
                onChange={v => handleSelectChange(setBreakDuration, "break_duration", v, "Short Break Duration")} />}
            />
            <SettingRow icon={Star} label="Long Break After" sub="Take a long break after this many sessions" accent="#f59e0b"
              right={<SelectDropdown value={longBreakAfter} options={LONG_BREAK_AFTER} label="Long Break After"
                onChange={v => handleSelectChange(setLongBreakAfter, "long_break_after", v, "Long Break Trigger")} />}
            />
            <SettingRow icon={Moon} label="Weekend Schedule" sub="Use a reduced schedule on weekends" accent="#a855f7"
              right={<ToggleSwitch enabled={toggles.weekendSchedule} onChange={v => setToggle("weekendSchedule", v, "weekend_schedule", v ? "Weekend schedule enabled" : "Weekend schedule disabled")} />}
            />
            <SettingRow icon={Sparkles} label="Smart Breaks" sub="Suggest breaks based on your focus patterns" accent="#06b6d4"
              right={<ToggleSwitch enabled={toggles.smartBreaks} onChange={v => setToggle("smartBreaks", v, "smart_breaks", v ? "Smart Breaks enabled" : "Smart Breaks disabled")} />}
            />
            <SettingRow icon={Monitor} label="Auto-Launch Block Resources" sub="Automatically open scheduled apps and study URLs when a focus block begins" accent="#06b6d4"
              right={<ToggleSwitch enabled={toggles.autoLaunchResources} onChange={v => setToggle("autoLaunchResources", v, "auto_launch_resources", v ? "Auto-launch enabled" : "Auto-launch disabled")} />}
            />
            <div style={{ height: 6 }} />
          </SectionCard>
        );

      /* ══ APPEARANCE ══ */
      case "Appearance":
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* ── Tester Change Recorder (Testing build ONLY) ── */}
            {IS_TESTING_BUILD && (
              <SectionCard title="Tester Change Recorder (Auto-Saves to Downloads)" accentColor="#eab308">
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                  <div>
                    <div style={{ color: "#fde68a", fontSize: 13, fontWeight: 800, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>
                      {appearance.testerChangesCount} setting change{appearance.testerChangesCount === 1 ? "" : "s"} recorded
                    </div>
                    <div style={{ color: "#94a3b8", fontSize: 11.5, marginTop: 2 }}>
                      Auto-writes <code>{appearance.testerChangesPath || "Downloads\\SDOES_tester_changes.json"}</code> whenever you tweak colors, opacity, blur, fonts, or themes.
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(appearance.getTesterChangesJson())
                          .then(() => toast.success("Copied tester changes JSON!"))
                          .catch(() => toast.error("Could not copy JSON"));
                      }}
                      style={{
                        padding: "7px 12px", borderRadius: 8, cursor: "pointer",
                        background: "rgba(234,179,8,0.16)", border: "1px solid rgba(234,179,8,0.45)",
                        color: "#fef08a", fontSize: 11.5, fontWeight: 700,
                      }}
                    >
                      Copy JSON
                    </button>
                    {appearance.testerChangesPath && (
                      <button
                        type="button"
                        onClick={() => void revealItemInDir(appearance.testerChangesPath).catch(() => toast.error("Could not open file"))}
                        style={{
                          padding: "7px 12px", borderRadius: 8, cursor: "pointer",
                          background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.16)",
                          color: "#e2e8f0", fontSize: 11.5, fontWeight: 700,
                        }}
                      >
                        Show File
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        appearance.clearTesterChanges();
                        toast.info("Tester change log cleared");
                      }}
                      style={{
                        padding: "7px 12px", borderRadius: 8, cursor: "pointer",
                        background: "rgba(239,68,68,0.12)", border: "1px solid rgba(239,68,68,0.35)",
                        color: "#fca5a5", fontSize: 11.5, fontWeight: 700,
                      }}
                    >
                      Clear Log
                    </button>
                  </div>
                </div>
              </SectionCard>
            )}

            {/* ── Theme Settings ── */}
            <SectionCard title="App Theme (12 Presets)" accentColor="#3b82f6" style={{ zIndex: 11, position: 'relative' }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12, flexWrap: "wrap", gap: 8 }}>
                <div style={{ color: "var(--text-muted, #94a3b8)", fontSize: 12 }}>
                  Click any theme card to switch wallpaper, glass tint, borders, and accents instantly.
                </div>
                <button
                  type="button"
                  className="glass-btn"
                  title="Restore Default Green Forest UI, glass & tint"
                  onClick={handleRestoreDefault}
                  style={{
                    display: "inline-flex", alignItems: "center", gap: 6,
                    padding: "6px 12px", borderRadius: 8, cursor: "pointer",
                    background: appearance.themeId === "greenForest" ? "rgba(34,197,94,0.16)" : "rgba(255,255,255,0.06)",
                    border: appearance.themeId === "greenForest" ? "1px solid rgba(34,197,94,0.42)" : "1px solid rgba(255,255,255,0.14)",
                    color: appearance.themeId === "greenForest" ? "#4ade80" : "var(--text-primary, #e2e8f0)",
                    fontSize: 12, fontWeight: 700, letterSpacing: "0.04em",
                    fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                    transition: "all 0.2s ease", whiteSpace: "nowrap",
                  }}
                >
                  <RefreshCw size={12} /> Restore Default
                </button>
              </div>
              <div style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))",
                gap: 10,
                marginBottom: 14,
              }}>
                {THEME_OPTIONS.map(t => {
                  const active = appearance.themeId === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        appearance.setTheme(t.id);
                        toast.success(`Theme set to: ${t.label}`, { duration: 3000 });
                      }}
                      style={{
                        position: "relative",
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "stretch",
                        gap: 8,
                        padding: 8,
                        borderRadius: 12,
                        cursor: "pointer",
                        background: active ? `${t.accent}1f` : "rgba(255,255,255,0.04)",
                        border: `1.5px solid ${active ? t.accent : "rgba(255,255,255,0.12)"}`,
                        boxShadow: active ? `0 0 18px ${t.accent}35` : "none",
                        transition: "all 0.16s ease",
                        textAlign: "left",
                      }}
                    >
                      <div style={{
                        height: 44,
                        borderRadius: 8,
                        background: t.preview,
                        border: "1px solid rgba(255,255,255,0.12)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "flex-end",
                        padding: 6,
                      }}>
                        <span style={{
                          width: 10, height: 10, borderRadius: "50%",
                          background: t.accent,
                          boxShadow: `0 0 10px ${t.accent}`,
                        }} />
                      </div>
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 4 }}>
                        <span style={{
                          fontSize: 12, fontWeight: 700,
                          color: active ? "#ffffff" : "var(--text-primary, #e2e8f0)",
                          fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                          letterSpacing: "0.03em",
                        }}>{t.label}</span>
                        {active && <Check size={13} color={t.accent} />}
                      </div>
                    </button>
                  );
                })}
              </div>
              <SettingRow icon={Monitor} label="Background Image" sub={appearance.customBgUrl ? "Custom uploaded wallpaper active across all themes" : appearance.themeId === "aurora_night" ? "Choose wallpaper for Aurora Night or upload your own" : "Theme uses its built-in wallpaper — or upload any custom image"} accent="#06b6d4"
                right={
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <SelectDropdown
                      value={appearance.customBgUrl ? "Custom Upload" : appearance.themeId === "aurora_night" ? (BG_OPTIONS.find(b => b.id === appearance.bgId)?.label || "Aurora") : "Theme Built-in"}
                      options={BG_OPTIONS.map(b => b.label)}
                      label="Background Image"
                      onChange={v => {
                        const bg = BG_OPTIONS.find(b => b.label === v);
                        if (bg) {
                          appearance.setCustomBg(null);
                          if (appearance.themeId !== "aurora_night") {
                            appearance.setTheme("aurora_night");
                          }
                          appearance.setBg(bg.id);
                          toast.success(`Background set to: ${bg.label}`, { duration: 4000 });
                        }
                      }}
                    />
                    <label
                      className="glass-btn"
                      style={{
                        padding: "6px 12px", borderRadius: 8, cursor: "pointer",
                        background: "rgba(var(--tab-active-color-rgb, 74, 222, 128), 0.16)",
                        border: "1px solid rgba(var(--tab-active-color-rgb, 74, 222, 128), 0.45)",
                        color: "var(--tab-active-color, #4ade80)",
                        fontSize: 11.5, fontWeight: 700, whiteSpace: "nowrap",
                        fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                      }}
                    >
                      Upload Image
                      <input
                        type="file"
                        accept="image/*"
                        style={{ display: "none" }}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          if (file.size > 6 * 1024 * 1024) {
                            toast.error("Image too large — please pick a file under 6 MB.");
                            return;
                          }
                          const reader = new FileReader();
                          reader.onload = () => {
                            if (typeof reader.result === "string") {
                              appearance.setCustomBg(reader.result);
                              toast.success("Custom background applied!");
                            }
                          };
                          reader.readAsDataURL(file);
                          e.target.value = "";
                        }}
                      />
                    </label>
                    {appearance.customBgUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          appearance.setCustomBg(null);
                          toast.info("Custom background removed");
                        }}
                        style={{
                          padding: "6px 10px", borderRadius: 8, cursor: "pointer",
                          background: "rgba(239,68,68,0.14)", border: "1px solid rgba(239,68,68,0.38)",
                          color: "#fca5a5", fontSize: 11.5, fontWeight: 700,
                        }}
                      >
                        Reset
                      </button>
                    )}
                  </div>
                }
              />
              <div style={{ height: 6 }} />
            </SectionCard>

            {/* ── Typography Settings ── */}
            <SectionCard title="Typography" accentColor="#06b6d4" style={{ zIndex: 10, position: 'relative' }}>
              <SettingRow icon={Type} label="Font Family" sub="Changes font across all screens" accent="#06b6d4"
                right={<SelectDropdown
                  value={FONT_OPTIONS.find(f => f.id === appearance.fontId)?.label || "Rajdhani"}
                  options={FONT_OPTIONS.map(f => f.label)}
                  label="Font Family"
                  onChange={v => {
                    const font = FONT_OPTIONS.find(f => f.label === v);
                    if (font) {
                      appearance.setFont(font.id);
                      toast.success(`Font: ${font.label}`, { duration: 5000 });
                    }
                  }}
                />}
              />
              {IS_TESTING_BUILD && (
              <SettingRow icon={Type} label="Subtext Color" sub="Colour for secondary descriptions and minor text globally" accent="#8b5cf6"
                right={
                  <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    <input 
                      type="color" 
                      value={appearance.subtextColor}
                      onChange={(e) => appearance.setSubtextColor(e.target.value)}
                      style={{
                        width: 32, height: 32, padding: 0, border: "none",
                        borderRadius: "50%", cursor: "pointer", outline: "none",
                        background: "transparent",
                      }}
                      title="Choose custom subtext color"
                    />
                    <button
                      onClick={() => {
                        appearance.saveSubtextColor();
                        toast.success("Subtext color saved permanently!", { duration: 5000 });
                      }}
                      style={{
                        background: "rgba(139, 92, 246, 0.15)",
                        color: "#c4b5fd",
                        border: "1px solid rgba(139, 92, 246, 0.3)",
                        borderRadius: 6,
                        padding: "6px 10px",
                        fontSize: 12,
                        fontWeight: 600,
                        cursor: "pointer",
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                        fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                        transition: "all 0.2s ease"
                      }}
                      onMouseOver={(e) => {
                        e.currentTarget.style.background = "rgba(139, 92, 246, 0.25)";
                      }}
                      onMouseOut={(e) => {
                        e.currentTarget.style.background = "rgba(139, 92, 246, 0.15)";
                      }}
                    >
                      <Check size={14} /> Save
                    </button>
                  </div>
                }
              />
              )}
              <div style={{ height: 6 }} />
            </SectionCard>

            {/* ── Glass & Interface Card ── */}
            <SectionCard title="Glass & Interface" accentColor="#a855f7">

              {/* Design System Style Selector (Liquid Glass vs Plain Translucent) */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 0', borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  <div style={{ width: 34, height: 34, borderRadius: 9, flexShrink: 0, background: 'rgba(6,182,212,0.12)', border: '1px solid rgba(6,182,212,0.25)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Sparkles size={15} style={{ color: '#06b6d4' }} />
                  </div>
                  <div>
                    <div style={{ color: "var(--text-primary, #e2e8f0)", fontSize: 13, fontWeight: 600, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>Glass Design System</div>
                    <div style={{ color: "var(--custom-text-muted, var(--text-muted, #cbd5e1))", fontSize: 11, marginTop: 2, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>Switch between liquid glass reflections and clean plain translucent backdrops</div>
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'rgba(0,0,0,0.3)', padding: 4, borderRadius: 10, border: '1px solid rgba(255,255,255,0.08)' }}>
                  <button
                    onClick={() => appearance.setGlassStyle("liquid")}
                    style={{
                      padding: "6px 12px", borderRadius: 8, fontSize: 12, fontWeight: 700,
                      fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", cursor: "pointer",
                      border: appearance.glassStyle === "liquid" ? "1px solid rgba(6,182,212,0.4)" : "1px solid transparent",
                      background: appearance.glassStyle === "liquid" ? "rgba(6,182,212,0.2)" : "transparent",
                      color: appearance.glassStyle === "liquid" ? "#06b6d4" : "#94a3b8",
                      transition: "all 0.2s ease"
                    }}
                  >
                    ✨ Liquid Glass
                  </button>
                  <button
                    onClick={() => appearance.setGlassStyle("plain")}
                    style={{
                      padding: "6px 12px", borderRadius: 8, fontSize: 12, fontWeight: 700,
                      fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", cursor: "pointer",
                      border: appearance.glassStyle === "plain" ? "1px solid rgba(255,255,255,0.3)" : "1px solid transparent",
                      background: appearance.glassStyle === "plain" ? "rgba(255,255,255,0.12)" : "transparent",
                      color: appearance.glassStyle === "plain" ? "#ffffff" : "#94a3b8",
                      transition: "all 0.2s ease"
                    }}
                  >
                    🧊 Plain Translucent
                  </button>
                </div>
              </div>

              {/* Border Radius (Testing only) */}
              {IS_TESTING_BUILD && (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 0', borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  <div style={{ width: 34, height: 34, borderRadius: 9, flexShrink: 0, background: 'rgba(6,182,212,0.12)', border: '1px solid rgba(6,182,212,0.25)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Monitor size={15} style={{ color: '#06b6d4' }} />
                  </div>
                  <div>
                    <div style={{ color: "var(--text-primary, #e2e8f0)", fontSize: 13, fontWeight: 600, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>Card Corner Radius</div>
                    <div style={{ color: "var(--custom-text-muted, var(--text-muted, #cbd5e1))", fontSize: 11, marginTop: 2, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>Sharpness of card corners — 0 = square, 28 = very rounded</div>
                  </div>
                </div>
                <GlassSlider value={appearance.borderRadius} min={0} max={28} unit="px"
                  onChange={v => { appearance.setBorderRadius(v); }}
                />
              </div>
              )}

              {/* Glass Blur */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 0', borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  <div style={{ width: 34, height: 34, borderRadius: 9, flexShrink: 0, background: 'rgba(168,85,247,0.12)', border: '1px solid rgba(168,85,247,0.25)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Monitor size={15} style={{ color: '#a855f7' }} />
                  </div>
                  <div>
                    <div style={{ color: "var(--text-primary, #e2e8f0)", fontSize: 13, fontWeight: 600, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>Background Blur</div>
                    <div style={{ color: "var(--custom-text-muted, var(--text-muted, #cbd5e1))", fontSize: 11, marginTop: 2, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>Intensity of the frosted glass effect — 0 = clear, 50 = max blur</div>
                  </div>
                </div>
                <GlassSlider value={appearance.glassBlur} min={0} max={50} unit="px"
                  onChange={v => { appearance.setGlassBlur(v); }}
                />
              </div>

              {/* Glass Opacity */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 0', borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  <div style={{ width: 34, height: 34, borderRadius: 9, flexShrink: 0, background: 'rgba(236,72,153,0.12)', border: '1px solid rgba(236,72,153,0.25)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Target size={15} style={{ color: '#ec4899' }} />
                  </div>
                  <div>
                    <div style={{ color: "var(--text-primary, #e2e8f0)", fontSize: 13, fontWeight: 600, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>Card Opacity</div>
                    <div style={{ color: "var(--custom-text-muted, var(--text-muted, #cbd5e1))", fontSize: 11, marginTop: 2, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>Transparency of cards — 0 = invisible, 100 = solid</div>
                  </div>
                </div>
                <GlassSlider value={appearance.glassOpacity} min={0} max={100}
                  onChange={v => { appearance.setGlassOpacity(v); }}
                />
              </div>

              {/* Developer Color Palettes (Testing build ONLY — removed from clean Production app) */}
              {IS_TESTING_BUILD && (
              <>
              {/* Glass Tint Color */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 0', borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  <div style={{ width: 34, height: 34, borderRadius: 9, flexShrink: 0, background: 'rgba(16,185,129,0.12)', border: '1px solid rgba(16,185,129,0.25)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Palette size={15} style={{ color: '#10b981' }} />
                  </div>
                  <div>
                    <div style={{ color: "var(--text-primary, #e2e8f0)", fontSize: 13, fontWeight: 600, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>Glass Tint Colour</div>
                    <div style={{ color: "var(--custom-text-muted, var(--text-muted, #cbd5e1))", fontSize: 11, marginTop: 2, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>Drag the colour swatch to tint the card background</div>
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div style={{
                    width: 32, height: 32, borderRadius: "50%",
                    background: appearance.glassTint,
                    border: '2px solid rgba(255,255,255,0.2)',
                    boxShadow: '0 0 10px rgba(0,0,0,0.3)',
                    position: 'relative', overflow: 'hidden'
                  }}>
                    <input
                      type="color"
                      value={appearance.glassTint}
                      onChange={(e) => appearance.setGlassTint(e.target.value)}
                      style={{
                        position: 'absolute', top: -10, left: -10, width: 60, height: 60,
                        opacity: 0, cursor: 'pointer'
                      }}
                    />
                  </div>
                  <span style={{ color: "#94a3b8", fontSize: 12, fontWeight: 700, fontFamily: "monospace", minWidth: 60, textTransform: "uppercase" }}>{appearance.glassTint}</span>
                </div>
              </div>

              {/* Main Text Color */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 0', borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  <div style={{ width: 34, height: 34, borderRadius: 9, flexShrink: 0, background: 'rgba(59,130,246,0.12)', border: '1px solid rgba(59,130,246,0.25)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Type size={15} style={{ color: '#3b82f6' }} />
                  </div>
                  <div>
                    <div style={{ color: "var(--text-primary, #e2e8f0)", fontSize: 13, fontWeight: 600, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>Main Text Colour</div>
                    <div style={{ color: "var(--custom-text-muted, var(--text-muted, #cbd5e1))", fontSize: 11, marginTop: 2, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>Drag the colour swatch to change the primary text colour</div>
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div style={{
                    width: 32, height: 32, borderRadius: "50%",
                    background: appearance.titleColor,
                    border: '2px solid rgba(255,255,255,0.2)',
                    boxShadow: '0 0 10px rgba(0,0,0,0.3)',
                    position: 'relative', overflow: 'hidden'
                  }}>
                    <input
                      type="color"
                      value={appearance.titleColor}
                      onChange={(e) => appearance.setTitleColor(e.target.value)}
                      style={{
                        position: 'absolute', top: -10, left: -10, width: 60, height: 60,
                        opacity: 0, cursor: 'pointer'
                      }}
                    />
                  </div>
                  <span style={{ color: "#94a3b8", fontSize: 12, fontWeight: 700, fontFamily: "monospace", minWidth: 60, textTransform: "uppercase" }}>{appearance.titleColor}</span>
                </div>
              </div>

              {/* Heading Color */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 0', borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  <div style={{ width: 34, height: 34, borderRadius: 9, flexShrink: 0, background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.25)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Type size={15} style={{ color: '#ef4444' }} />
                  </div>
                  <div>
                    <div style={{ color: "var(--text-primary, #e2e8f0)", fontSize: 13, fontWeight: 600, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>Heading Colour</div>
                    <div style={{ color: "var(--custom-text-muted, var(--text-muted, #cbd5e1))", fontSize: 11, marginTop: 2, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>Drag the colour swatch to change the colour of large page headings</div>
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div style={{
                    width: 32, height: 32, borderRadius: "50%",
                    background: appearance.headingColor,
                    border: '2px solid rgba(255,255,255,0.2)',
                    boxShadow: '0 0 10px rgba(0,0,0,0.3)',
                    position: 'relative', overflow: 'hidden'
                  }}>
                    <input
                      type="color"
                      value={appearance.headingColor}
                      onChange={(e) => appearance.setHeadingColor(e.target.value)}
                      style={{
                        position: 'absolute', top: -10, left: -10, width: 60, height: 60,
                        opacity: 0, cursor: 'pointer'
                      }}
                    />
                  </div>
                  <span style={{ color: "#94a3b8", fontSize: 12, fontWeight: 700, fontFamily: "monospace", minWidth: 60, textTransform: "uppercase" }}>{appearance.headingColor}</span>
                </div>
              </div>



              {/* Sidebar Text Color */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 0', borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  <div style={{ width: 34, height: 34, borderRadius: 9, flexShrink: 0, background: 'rgba(139,92,246,0.12)', border: '1px solid rgba(139,92,246,0.25)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Type size={15} style={{ color: '#8b5cf6' }} />
                  </div>
                  <div>
                    <div style={{ color: "var(--text-primary, #e2e8f0)", fontSize: 13, fontWeight: 600, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>Sidebar Text Colour</div>
                    <div style={{ color: "var(--custom-text-muted, var(--text-muted, #cbd5e1))", fontSize: 11, marginTop: 2, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>Change the text and label color inside the left sidebar</div>
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div style={{
                    width: 32, height: 32, borderRadius: "50%",
                    background: appearance.sidebarTextColor,
                    border: '2px solid rgba(255,255,255,0.2)',
                    boxShadow: '0 0 10px rgba(0,0,0,0.3)',
                    position: 'relative', overflow: 'hidden'
                  }}>
                    <input
                      type="color"
                      value={appearance.sidebarTextColor}
                      onChange={(e) => appearance.setSidebarTextColor(e.target.value)}
                      style={{
                        position: 'absolute', top: -10, left: -10, width: 60, height: 60,
                        opacity: 0, cursor: 'pointer'
                      }}
                    />
                  </div>
                  <span style={{ color: "#94a3b8", fontSize: 12, fontWeight: 700, fontFamily: "monospace", minWidth: 60, textTransform: "uppercase" }}>{appearance.sidebarTextColor}</span>
                </div>
              </div>

              {/* Top Slide Pages Color */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 0', borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  <div style={{ width: 34, height: 34, borderRadius: 9, flexShrink: 0, background: 'rgba(6,182,212,0.12)', border: '1px solid rgba(6,182,212,0.25)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Sliders size={15} style={{ color: '#06b6d4' }} />
                  </div>
                  <div>
                    <div style={{ color: "var(--text-primary, #e2e8f0)", fontSize: 13, fontWeight: 600, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>Top Slide Pages Colour</div>
                    <div style={{ color: "var(--custom-text-muted, var(--text-muted, #cbd5e1))", fontSize: 11, marginTop: 2, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>Change the active text and accent color of the top tabs</div>
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div style={{
                    width: 32, height: 32, borderRadius: "50%",
                    background: appearance.tabActiveColor,
                    border: '2px solid rgba(255,255,255,0.2)',
                    boxShadow: '0 0 10px rgba(0,0,0,0.3)',
                    position: 'relative', overflow: 'hidden'
                  }}>
                    <input
                      type="color"
                      value={appearance.tabActiveColor}
                      onChange={(e) => appearance.setTabActiveColor(e.target.value)}
                      style={{
                        position: 'absolute', top: -10, left: -10, width: 60, height: 60,
                        opacity: 0, cursor: 'pointer'
                      }}
                    />
                  </div>
                  <span style={{ color: "#94a3b8", fontSize: 12, fontWeight: 700, fontFamily: "monospace", minWidth: 60, textTransform: "uppercase" }}>{appearance.tabActiveColor}</span>
                </div>
              </div>

              {/* Top Slide Pages Text Color */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 0', borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  <div style={{ width: 34, height: 34, borderRadius: 9, flexShrink: 0, background: 'rgba(6,182,212,0.12)', border: '1px solid rgba(6,182,212,0.25)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Sliders size={15} style={{ color: '#06b6d4' }} />
                  </div>
                  <div>
                    <div style={{ color: "var(--text-primary, #e2e8f0)", fontSize: 13, fontWeight: 600, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>Top Slide Pages Text Colour</div>
                    <div style={{ color: "var(--custom-text-muted, var(--text-muted, #cbd5e1))", fontSize: 11, marginTop: 2, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>Change the inactive text color of the top tabs</div>
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div style={{
                    width: 32, height: 32, borderRadius: "50%",
                    background: appearance.tabTextColor,
                    border: '2px solid rgba(255,255,255,0.2)',
                    boxShadow: '0 0 10px rgba(0,0,0,0.3)',
                    position: 'relative', overflow: 'hidden'
                  }}>
                    <input
                      type="color"
                      value={appearance.tabTextColor}
                      onChange={(e) => appearance.setTabTextColor(e.target.value)}
                      style={{
                        position: 'absolute', top: -10, left: -10, width: 60, height: 60,
                        opacity: 0, cursor: 'pointer'
                      }}
                    />
                  </div>
                  <span style={{ color: "#94a3b8", fontSize: 12, fontWeight: 700, fontFamily: "monospace", minWidth: 60, textTransform: "uppercase" }}>{appearance.tabTextColor}</span>
                </div>
              </div>
              {/* Existing rows */}
              <SettingRow icon={Palette} label="Accent Colour" sub="Primary highlight colour used across the app" accent="#06b6d4"
                right={
                  <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                    {ACCENT_COLORS.map(c => (
                      <button key={c.hex} title={c.label}
                        onClick={() => { setAccentColor(c.hex); document.documentElement.style.setProperty("--accent-color", c.hex); void saveSetting("accent_color", c.hex, `Accent: ${c.label}`); }}
                        style={{ width: 22, height: 22, borderRadius: '50%', background: c.hex, border: accentColor === c.hex ? '2px solid #fff' : '2px solid transparent', boxShadow: accentColor === c.hex ? `0 0 10px ${c.hex}` : 'none', cursor: 'pointer', transition: 'all 0.2s ease', outline: 'none' }}
                      />
                    ))}
                  </div>
                }
              />
              </>
              )}
              <SettingRow icon={Sparkles} label="Animations" sub="Enable smooth page and component transitions" accent="#06b6d4"
                right={<ToggleSwitch enabled={animPrefs.globalMotion}
                  onChange={v => { updateAnimPref("globalMotion", v); toast.success(v ? "Animations enabled" : "Animations disabled", { duration: 5000 }); }} />}
              />
              <SettingRow icon={Monitor} label="Compact Mode" sub="Tighter spacing to show more content" accent="#64748b"
                right={<ToggleSwitch enabled={toggles.compactMode} onChange={v => setToggle("compactMode", v, "compact_mode", v ? "Compact mode on" : "Compact mode off")} />}
              />
              <div style={{ height: 6 }} />

              <div style={{ display: "flex", gap: 12, marginTop: "10px" }}>
                <button
                  type="button"
                  className="glass-btn"
                  title="Restore previous Default UI, glass & tint"
                  onClick={handleRestoreDefault}
                  style={{
                    flex: "0 0 auto", padding: "14px 20px",
                    background: "rgba(255,255,255,0.05)",
                    border: "1px solid rgba(255,255,255,0.16)", borderRadius: 12,
                    color: "var(--text-primary, #f1f5f9)", fontSize: 13, fontWeight: 800, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                    letterSpacing: "0.06em", cursor: "pointer", transition: "all 0.2s ease",
                    display: "inline-flex", alignItems: "center", gap: 8,
                  }}
                >
                  <RefreshCw size={14} /> Default
                </button>
                <button
                  type="button"
                  className="glass-btn"
                  onClick={() => {
                    appearance.saveAppearanceSettings();
                    toast.success("Appearance settings saved successfully!", { duration: 5000 });
                  }}
                  style={{
                    flex: 1, padding: "14px",
                    background: "linear-gradient(135deg, rgba(6,182,212,0.15), rgba(139,92,246,0.15))",
                    border: "1px solid rgba(6,182,212,0.3)", borderRadius: 12,
                    color: "#06b6d4", fontSize: 14, fontWeight: 800, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                    letterSpacing: "0.08em", cursor: "pointer", transition: "all 0.2s ease"
                  }}
                >
                  SAVE APPEARANCE SETTINGS
                </button>
              </div>
            </SectionCard>
          </div>
        );

      /* ══ NOTIFICATIONS ══ */
      case "Notifications":
        return (
          <SectionCard title="Notification Settings" accentColor="#f59e0b">
            <SettingRow icon={Bell} label={getHostNotificationCenterName()} sub="Pop up native laptop notifications outside SDOES when tasks start, finish, or block" accent="#06b6d4"
              right={<ToggleSwitch enabled={toggles.osNotifications} onChange={v => setToggle("osNotifications", v, "os_notifications_enabled", v ? "External OS notifications on" : "External OS notifications off")} />}
            />
            <SettingRow icon={ExternalLink} label="Test OS Notification" sub="Send a sample alert to your laptop Notification Panel right now" accent="#22c55e"
              right={
                <button
                  onClick={() => {
                    if (!inTauriShell()) {
                      toast.info("External OS notifications require running inside the desktop app.");
                      return;
                    }
                    void sendTestOsNotification().then(
                      () => toast.success(`Sent test alert to ${getHostNotificationCenterName()}`),
                      (e) => toast.error(errorText(e) || "Failed to send OS notification"),
                    );
                  }}
                  style={{
                    padding: "7px 14px", borderRadius: 8, cursor: "pointer",
                    background: "rgba(34,197,94,0.12)", border: "1px solid rgba(34,197,94,0.35)",
                    color: "#22c55e", fontSize: 12, fontWeight: 700,
                    fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.04em",
                  }}
                >
                  Send Test Alert
                </button>
              }
            />
            <SettingRow icon={Bell} label="Break Reminders" sub="Notify you when it's time for a break" accent="#f59e0b"
              right={<ToggleSwitch enabled={toggles.breakRem} onChange={v => setToggle("breakRem", v, "break_reminders", v ? "Break reminders on" : "Break reminders off")} />}
            />
            <div className="ego-settings">
              <h3 style={{ color: "white", textAlign: "center", margin: 0 }}>Ego</h3>
              <Ego />
            </div>
            <SettingRow icon={AlertTriangle} label="Distraction Alerts" sub="Alert when a distraction is blocked" accent="#ef4444"
              right={<ToggleSwitch enabled={toggles.distraction} onChange={v => setToggle("distraction", v, "distraction_alerts", v ? "Distraction alerts on" : "Distraction alerts off")} />}
            />
            <SettingRow icon={Moon} label="Quiet Hours" sub="Silence all notifications during these hours" accent="#a855f7"
              right={
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <TimePickerInput
                      compact
                      ariaLabel="Quiet hours start"
                      value={quietStart === "10:00 PM" ? "22:00" : quietStart}
                      onChange={v => { setQuietStart(v); void saveSetting("quiet_start", v); }}
                    />
                    <span style={{ color: "var(--custom-text-muted, var(--text-muted, #cbd5e1))", fontSize: 11 }}>to</span>
                    <TimePickerInput
                      compact
                      ariaLabel="Quiet hours end"
                      value={quietEnd === "07:00 AM" ? "07:00" : quietEnd}
                      relativeTo={quietStart === "10:00 PM" ? "22:00" : quietStart}
                      onChange={v => { setQuietEnd(v); void saveSetting("quiet_end", v); }}
                    />
                  </div>
                  <ToggleSwitch enabled={toggles.quiet} onChange={v => setToggle("quiet", v, "quiet_hours", v ? "Quiet hours enabled" : "Quiet hours disabled")} />
                </div>
              }
            />
            <div style={{ height: 6 }} />
          </SectionCard>
        );

      /* ══ SECURITY ══ */
      case "Security":
        return (
          <SectionCard title="Security & Privacy" accentColor="#ef4444">
            <SettingRow icon={Lock} label="Password Protection" sub="Require a password to change SDOES settings" accent="#ef4444"
              right={<ToggleSwitch enabled={toggles.password} onChange={v => setToggle("password", v, "enforcement_password", v ? "Password protection enabled" : "Password protection disabled")} />}
            />
            <SettingRow icon={Key} label="Emergency Password" sub="Needed to pause a scheduled focus block or unlock SDOES. Let a parent or friend set it." accent="#f59e0b"
              right={
                <button
                  onClick={() => setShowPasswordModal(true)}
                  style={{ padding: "7px 14px", borderRadius: 8, cursor: "pointer", background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", color: "var(--text-primary, #e2e8f0)", fontSize: 12, fontWeight: 600, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.04em", transition: "all 0.2s ease" }}
                  onMouseEnter={e => (e.currentTarget.style.background = "rgba(255,255,255,0.1)")}
                  onMouseLeave={e => (e.currentTarget.style.background = "rgba(255,255,255,0.05)")}
                >
                  Change
                </button>
              }
            />
            <SettingRow icon={Timer} label="Auto Lock" sub="Lock SDOES after a period of inactivity (requires a password)" accent="#a855f7"
              right={<SelectDropdown value={autoLock} options={AUTO_LOCK_TIMES} label="Auto Lock"
                onChange={v => handleSelectChange(setAutoLock, "auto_lock_time", v, "Auto Lock")} />}
            />
            <SettingRow icon={ShieldCheck} label="Data Encryption (preview)" sub="Saves your preference. At-rest encryption arrives in a later update; data never leaves this device." accent="#22c55e"
              right={<ToggleSwitch enabled={toggles.encryption} onChange={v => setToggle("encryption", v, "encryption_enabled", v ? "Encryption enabled" : "Encryption disabled")} />}
            />
            <SettingRow icon={Download} label="Export Data" sub="Download all your data as a JSON file" accent="#06b6d4"
              right={
                <button
                  onClick={() => void handleExport()}
                  style={{ padding: "7px 14px", borderRadius: 8, cursor: "pointer", background: "rgba(6,182,212,0.08)", border: "1px solid rgba(6,182,212,0.3)", color: "#06b6d4", fontSize: 12, fontWeight: 600, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.04em", transition: "all 0.2s ease" }}
                  onMouseEnter={e => (e.currentTarget.style.background = "rgba(6,182,212,0.15)")}
                  onMouseLeave={e => (e.currentTarget.style.background = "rgba(6,182,212,0.08)")}
                >
                  Export
                </button>
              }
            />
            <SettingRow icon={Trash2} label="Delete All Data" sub="Permanently erase all SDOES data and reset to factory" accent="#ef4444"
              right={
                <button
                  onClick={() => setShowDeleteModal(true)}
                  style={{ padding: "7px 14px", borderRadius: 8, cursor: "pointer", background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.3)", color: "#ef4444", fontSize: 12, fontWeight: 600, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.04em", transition: "all 0.2s ease" }}
                  onMouseEnter={e => (e.currentTarget.style.background = "rgba(239,68,68,0.15)")}
                  onMouseLeave={e => (e.currentTarget.style.background = "rgba(239,68,68,0.08)")}
                >
                  Delete
                </button>
              }
            />
            <div style={{ height: 6 }} />
          </SectionCard>
        );

      /* ══ INTEGRATIONS ══ */
      case "Integrations":
        return (
          <>
            <div style={{ marginBottom: 16 }}>
              <EgoLocalSettingsCard
                voiceEnabled={egoVoiceEnabled}
                onVoiceEnabledChange={setEgoVoiceEnabled}
                voiceName={egoVoiceName}
                onVoiceNameChange={setEgoVoiceName}
              />
            </div>

            <SectionCard title="AI Assistant (Any LLM Provider)" accentColor="#06b6d4" style={{ marginBottom: 16 }}>
              <SettingRow icon={Sparkles} label="AI Provider" sub="Auto-detects Groq (gsk_), OpenAI (sk-), Gemini (AIza), Claude (sk-ant-), OpenRouter, or custom OpenAI-compatible endpoints." accent="#06b6d4"
                right={
                  <select
                    value={aiProvider}
                    onChange={e => {
                      const v = e.target.value;
                      setAiProvider(v);
                      void saveSetting("ai_provider", v, `AI provider set to ${v}`);
                    }}
                    style={{ width: 200, padding: "7px 10px", borderRadius: 8, background: "rgba(8,12,24,0.85)", border: "1px solid rgba(255,255,255,0.12)", color: "var(--text-primary, #e2e8f0)", fontSize: 12, outline: "none" }}
                  >
                    <option value="auto">Auto-detect from Key</option>
                    <option value="groq">Groq</option>
                    <option value="openai">OpenAI</option>
                    <option value="gemini">Google Gemini</option>
                    <option value="anthropic">Anthropic Claude</option>
                    <option value="openrouter">OpenRouter</option>
                    <option value="local_device">Run on this device (EGO Local)</option>
                    <option value="custom">Custom / Local Ollama</option>
                  </select>
                }
              />
              <SettingRow icon={Lock} label="AI API Key"
                sub={aiKeyConfigured
                  ? `Stored securely in ${getHostKeyringName()} (${aiKeyHint || "configured"}). Paste a new key to replace it.`
                  : `Accepts any LLM API key (Groq, OpenAI, Gemini, Claude, OpenRouter, etc.). Stored in ${getHostKeyringName()}.`}
                accent="#06b6d4"
                right={
                  <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                    <input type="password" value={aiKeyInput} placeholder={aiKeyConfigured ? aiKeyHint || "••••••••" : "Paste any LLM API key…"}
                      onChange={e => setAiKeyInput(e.target.value)}
                      style={{ width: 190, padding: "7px 10px", borderRadius: 8, background: "rgba(8,12,24,0.25)", border: "1px solid rgba(255,255,255,0.1)", color: "var(--text-primary, #e2e8f0)", fontSize: 12, outline: "none" }} />
                    <button style={{ padding: "7px 14px", borderRadius: 8, cursor: "pointer", background: "rgba(6,182,212,0.08)", border: "1px solid rgba(6,182,212,0.3)", color: "#06b6d4", fontSize: 12, fontWeight: 600, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.04em", display: "inline-flex", alignItems: "center", gap: 6 }} onClick={() => {
                      const k = aiKeyInput.trim();
                      if (!k && aiKeyConfigured) { toast.info("Enter a new key or click Clear to remove the saved key"); return; }
                      void saveSetting("ai_api_key", k, k ? "AI API key saved to OS Credential Manager" : "AI API key removed").then(ok => {
                        if (ok) {
                          setAiKeyConfigured(!!k);
                          setAiKeyHint(k ? `${k.slice(0, 4)}••••${k.slice(-4)}` : "");
                          setAiKeyInput("");
                        }
                      });
                    }}>{aiKeyConfigured && !aiKeyInput.trim() ? <><Check size={12} /> Saved</> : "Save"}</button>
                    {aiKeyConfigured && (
                      <button style={{ padding: "7px 10px", borderRadius: 8, cursor: "pointer", background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.28)", color: "#f87171", fontSize: 12, fontWeight: 600 }}
                        onClick={() => {
                          void saveSetting("ai_api_key", "", "AI API key removed").then(ok => {
                            if (ok) { setAiKeyConfigured(false); setAiKeyHint(""); setAiKeyInput(""); }
                          });
                        }}>Clear</button>
                    )}
                  </div>
                }
              />
              <SettingRow icon={Sliders} label="Model ID (Optional)" sub="Leave blank to use your provider's fast default model (e.g. gpt-4o-mini, gemini-2.5-flash, claude-3-5-haiku-latest, llama-3.1-8b-instant)." accent="#a855f7"
                right={
                  <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                    <input type="text" value={aiModel} placeholder="Auto default"
                      onChange={e => setAiModel(e.target.value)}
                      style={{ width: 190, padding: "7px 10px", borderRadius: 8, background: "rgba(8,12,24,0.25)", border: "1px solid rgba(255,255,255,0.1)", color: "var(--text-primary, #e2e8f0)", fontSize: 12, outline: "none" }} />
                    <button style={{ padding: "7px 14px", borderRadius: 8, cursor: "pointer", background: "rgba(168,85,247,0.08)", border: "1px solid rgba(168,85,247,0.3)", color: "#c084fc", fontSize: 12, fontWeight: 600 }}
                      onClick={() => void saveSetting("ai_model", aiModel.trim(), aiModel.trim() ? "AI model updated" : "Reset to provider default model")}>Apply</button>
                  </div>
                }
              />
              <SettingRow icon={Globe2} label="Custom Base URL (Optional)" sub="For OpenAI-compatible APIs or local LLMs (e.g. http://127.0.0.1:11434/v1 for Ollama). Remote URLs require https://." accent="#22c55e"
                right={
                  <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                    <input type="text" value={aiBaseUrl} placeholder="https://api.openai.com/v1"
                      onChange={e => setAiBaseUrl(e.target.value)}
                      style={{ width: 190, padding: "7px 10px", borderRadius: 8, background: "rgba(8,12,24,0.25)", border: "1px solid rgba(255,255,255,0.1)", color: "var(--text-primary, #e2e8f0)", fontSize: 12, outline: "none" }} />
                    <button style={{ padding: "7px 14px", borderRadius: 8, cursor: "pointer", background: "rgba(34,197,94,0.08)", border: "1px solid rgba(34,197,94,0.3)", color: "#4ade80", fontSize: 12, fontWeight: 600 }}
                      onClick={() => void saveSetting("ai_base_url", aiBaseUrl.trim(), aiBaseUrl.trim() ? "Custom AI endpoint saved" : "Custom endpoint cleared")}>Save</button>
                  </div>
                }
              />
              <SettingRow icon={ExternalLink} label="Get a free API key" sub="Get a Groq, Google AI Studio, OpenAI, or OpenRouter key and paste it above." accent="#a855f7"
                right={<button style={{ padding: "7px 14px", borderRadius: 8, cursor: "pointer", background: "rgba(6,182,212,0.08)", border: "1px solid rgba(6,182,212,0.3)", color: "#06b6d4", fontSize: 12, fontWeight: 600, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.04em", display: "inline-flex", alignItems: "center", gap: 6 }} onClick={() => void openExternal(GROQ_KEYS_URL)}>Get Free Key <ExternalLink size={12} /></button>}
              />
              <div style={{ height: 6 }} />
            </SectionCard>

            <SectionCard title="Browser Extension" accentColor="#22c55e" style={{ marginBottom: 16 }}>
              <SettingRow icon={Globe2} label="Status"
                sub={!extStatus?.connected ? "Not connected. Install the SDOES extension and keep this app open."
                  : !extStatus.incognitoAllowed ? "Connected, but 'Allow in Incognito' is OFF. Browsers are closed during focus blocks until you turn it on."
                  : "Connected and protecting incognito windows."}
                accent={!extStatus?.connected ? "#ef4444" : !extStatus.incognitoAllowed ? "#f59e0b" : "#22c55e"}
                right={<span style={{ fontSize: 11, fontWeight: 800, letterSpacing: "0.06em", color: !extStatus?.connected ? "#ef4444" : !extStatus.incognitoAllowed ? "#f59e0b" : "#22c55e" }}>
                  {!extStatus?.connected ? "OFFLINE" : !extStatus.incognitoAllowed ? "NEEDS INCOGNITO" : "PROTECTED"}</span>}
              />
              <SettingRow icon={Download} label="Get the extension" sub="Open the bundled extension folder or download from the SDOES website, then enable Allow in Incognito." accent="#06b6d4"
                right={
                  <div style={{ display: "flex", gap: 8 }}>
                    {inTauriShell() && (
                      <button
                        style={{ padding: "7px 12px", borderRadius: 8, cursor: "pointer", background: "rgba(168,85,247,0.12)", border: "1px solid rgba(168,85,247,0.35)", color: "#c084fc", fontSize: 12, fontWeight: 600, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.04em", display: "inline-flex", alignItems: "center", gap: 6 }}
                        onClick={() => void openExtensionFolder().then((p) => toast.success(`Opened ${p}`)).catch((e) => toast.error(errorText(e)))}
                      >
                        <FolderOpen size={12} /> Open Folder
                      </button>
                    )}
                    <button style={{ padding: "7px 14px", borderRadius: 8, cursor: "pointer", background: "rgba(6,182,212,0.08)", border: "1px solid rgba(6,182,212,0.3)", color: "#06b6d4", fontSize: 12, fontWeight: 600, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.04em", display: "inline-flex", alignItems: "center", gap: 6 }} onClick={() => void openExternal(WEBSITE_URL)}>Download <ExternalLink size={12} /></button>
                  </div>
                }
              />
              <div style={{ height: 6 }} />
            </SectionCard>

            <SectionCard title="Phone Companion" accentColor="#a855f7">
              <SettingRow icon={Smartphone} label="Pair your phone" sub="Scan a QR code with the SDOES mobile app (same Wi-Fi)." accent="#a855f7"
                right={<button style={{ padding: "7px 14px", borderRadius: 8, cursor: "pointer", background: "rgba(6,182,212,0.08)", border: "1px solid rgba(6,182,212,0.3)", color: "#06b6d4", fontSize: 12, fontWeight: 600, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.04em", display: "inline-flex", alignItems: "center", gap: 6 }} onClick={() => window.dispatchEvent(new CustomEvent("open_mobile_pairing"))}>Pair phone</button>}
              />
              <SettingRow icon={Lock} label="Require phone to start" sub="Only allow manually starting a focus session while the phone app is connected." accent="#f59e0b"
                right={<ToggleSwitch enabled={mobileRequired} onChange={v => {
                  setMobileRequired(v);
                  void saveSetting("strict_mobile_required", v ? "1" : "0", v ? "Phone now required to start" : "Phone no longer required").then(ok => { if (!ok) setMobileRequired(!v); });
                }} />}
              />
              <div style={{ height: 6 }} />
            </SectionCard>
          </>
        );

      /* ══ ADVANCED ══ */
      case "Advanced":
        return (
          <SectionCard title="Advanced" accentColor="#a855f7">
            <SettingRow icon={Database} label="Data folder" sub={dbPath || "Where SDOES keeps its local database"} accent="#06b6d4"
              right={<button style={{ padding: "7px 14px", borderRadius: 8, cursor: "pointer", background: "rgba(6,182,212,0.08)", border: "1px solid rgba(6,182,212,0.3)", color: "#06b6d4", fontSize: 12, fontWeight: 600, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.04em", display: "inline-flex", alignItems: "center", gap: 6 }} disabled={!dbPath} onClick={() => { void revealItemInDir(dbPath).catch(() => toast.error("Could not open the folder")); }}>
                <FolderOpen size={12} /> Show</button>}
            />
            <SettingRow icon={FileText} label="Export focus report (CSV)" sub="Sessions, focus time and blocked items as a spreadsheet file." accent="#22c55e"
              right={<button style={{ padding: "7px 14px", borderRadius: 8, cursor: "pointer", background: "rgba(6,182,212,0.08)", border: "1px solid rgba(6,182,212,0.3)", color: "#06b6d4", fontSize: 12, fontWeight: 600, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.04em", display: "inline-flex", alignItems: "center", gap: 6 }} onClick={async () => {
                try { const path = await exportProductivityReport("csv"); toast.success("Report saved", { description: path, duration: 8000 }); }
                catch (e) { toast.error(errorText(e) || "Export failed"); }
              }}><Download size={12} /> Export</button>}
            />
            <SettingRow icon={RefreshCw} label="Rescan installed apps" sub="Find newly installed apps so they can be allowed or blocked." accent="#a855f7"
              right={<button style={{ padding: "7px 14px", borderRadius: 8, cursor: "pointer", background: "rgba(6,182,212,0.08)", border: "1px solid rgba(6,182,212,0.3)", color: "#06b6d4", fontSize: 12, fontWeight: 600, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.04em", display: "inline-flex", alignItems: "center", gap: 6 }} onClick={() => { void onRescan?.(); toast.info("Rescanning applications…"); }}><RefreshCw size={12} /> Rescan</button>}
            />
            <SettingRow icon={Info} label="App version" sub={`SDOES v${appVersion} · ${detectPlatform()}`} accent="#f59e0b"
              right={<button style={{ padding: "7px 14px", borderRadius: 8, cursor: "pointer", background: "rgba(6,182,212,0.08)", border: "1px solid rgba(6,182,212,0.3)", color: "#06b6d4", fontSize: 12, fontWeight: 600, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.04em", display: "inline-flex", alignItems: "center", gap: 6 }} disabled={checkingUpdate} onClick={() => void handleCheckUpdate()}>{checkingUpdate ? "Checking…" : "Check for updates"}</button>}
            />
            <div style={{ height: 6 }} />
          </SectionCard>
        );

      default: return null;
    }
  };

  /* ═══════ RENDER ═══════ */
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 0 }}>

      {/* Modals */}
      {showPasswordModal && <PasswordModal onClose={() => setShowPasswordModal(false)} />}
      {showDeleteModal && <DeleteModal onClose={() => setShowDeleteModal(false)} />}

      {/* ── Header ── */}
      <div style={{ marginBottom: 14 }}>
        <h1 style={{ color: "var(--custom-heading-color, var(--text-white, #fff))", fontSize: 18, fontWeight: 900, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.08em", lineHeight: 1 }}>SETTINGS</h1>
        <p style={{ color: "var(--custom-text-muted, var(--text-muted, #cbd5e1))", fontSize: 11, marginTop: 4, letterSpacing: "0.04em", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>Customise your experience and system preferences</p>
      </div>

      {/* ── Sub-nav Tabs — wrapped in a single horizontal glass card ── */}
      <div 
        data-tour="settings-tabs"
        className="sdes-glass" 
        style={{ 
          display: "flex", 
          alignItems: "center", 
          gap: 4, 
          padding: "6px 12px", 
          marginBottom: 14, 
          overflowX: "auto",
          width: "100%",
          boxSizing: "border-box",
        }}
      >
        {TABS.map(tab => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`sdes-tab ${activeTab === tab ? "active" : ""}`}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* ── Main 2-column grid ── */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 280px", gap: 14, alignItems: "start" }}>

        {/* Left: Active tab content */}
        <div>
          {renderContent()}
        </div>

        {/* Right: Sidebar panels */}
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>

          {/* Account Card */}
          <div className="dashboard-card" style={{ ...GLASS_STYLE, padding: "14px 16px 12px 16px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16 }}>
              <div style={{ width: 10, height: 10, borderRadius: 3, background: "linear-gradient(135deg, #06b6d4, #a855f7)" }} />
              <span style={SECTION_LABEL_STYLE}>Account</span>
            </div>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center" }}>
              <div style={{
                width: 48, height: 48, borderRadius: "50%",
                background: profilePic ? "transparent" : "linear-gradient(135deg, #06b6d4, #8b5cf6)",
                display: "flex", alignItems: "center", justifyContent: "center",
                fontSize: 22, fontWeight: 900, color: "var(--text-white, #fff)", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                marginBottom: 10,
                boxShadow: "0 0 20px rgba(6,182,212,0.3)",
                overflow: "hidden",
              }}>
                {profilePic ? (
                  <img src={profilePic} alt="Profile" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                ) : (
                  username ? username.charAt(0).toUpperCase() : "?"
                )}
              </div>
              <div style={{ color: "var(--text-white, #fff)", fontSize: 14, fontWeight: 700, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.06em" }}>{username ? username.toUpperCase() : "NO NAME"}</div>
              <div style={{ color: "var(--custom-text-muted, var(--text-muted, #cbd5e1))", fontSize: 11, marginTop: 2, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>{role || "Add your role in General"}{focusTarget ? ` · ${focusTarget}/day` : ""}</div>
              <div style={{ margin: "10px 0", padding: "3px 12px", borderRadius: 20, background: "rgba(168,85,247,0.1)", border: "1px solid rgba(168,85,247,0.3)", color: "#a855f7", fontSize: 10, fontWeight: 700, letterSpacing: "0.1em", textTransform: "uppercase" }}>
                Local Profile
              </div>
              <button onClick={() => { setActiveTab("General"); setTimeout(() => document.getElementById("sdes-user-profile")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50); }} style={{
                width: "100%", padding: "9px 0", borderRadius: 9, cursor: "pointer",
                background: "rgba(6,182,212,0.08)", border: "1px solid rgba(6,182,212,0.25)",
                color: "#06b6d4", fontSize: 12, fontWeight: 700, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                display: "flex", alignItems: "center", justifyContent: "center", gap: 6, letterSpacing: "0.06em",
                transition: "all 0.2s ease",
              }}
                onMouseEnter={e => (e.currentTarget.style.background = "rgba(6,182,212,0.15)")}
                onMouseLeave={e => (e.currentTarget.style.background = "rgba(6,182,212,0.08)")}
              >
                Edit Profile <ChevronRight size={13} />
              </button>
            </div>
          </div>

          {/* System Info Card */}
          <div className="dashboard-card" style={{ ...GLASS_STYLE, padding: "14px 16px 12px 16px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16 }}>
              <div style={{ width: 10, height: 10, borderRadius: 3, background: "linear-gradient(135deg, #22c55e, #06b6d4)" }} />
              <span style={SECTION_LABEL_STYLE}>System Information</span>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {[
                { icon: Info, label: "Version", value: `v${appVersion}`, color: "#06b6d4" },
                { icon: CheckCircle, label: "Platform", value: detectPlatform(), color: "#22c55e" },
                { icon: ShieldCheck, label: "License", value: "Personal", color: "#a855f7" },
                { icon: RefreshCw, label: "Data", value: "Stored on this device", color: "#f59e0b" },
              ].map(({ icon: Icon, label, value, color }) => (
                <div key={label} style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, color: "var(--text-muted, #64748b)", fontSize: 12, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>
                    <Icon size={13} style={{ color }} />
                    {label}
                  </div>
                  <span style={{ color: "var(--text-primary, #e2e8f0)", fontSize: 12, fontWeight: 700, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>{value}</span>
                </div>
              ))}
            </div>
            <button
              onClick={() => void onRescan?.()}
              style={{
                width: "100%", marginTop: 14, padding: "9px 0", borderRadius: 9, cursor: "pointer",
                background: "rgba(8,12,24,0.15)", border: "1px solid rgba(6,182,212,0.18)",
                color: "var(--text-secondary, #94a3b8)", fontSize: 12, fontWeight: 600, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                display: "flex", alignItems: "center", justifyContent: "center", gap: 6, letterSpacing: "0.04em",
                transition: "all 0.2s ease",
              }}
              onMouseEnter={e => (e.currentTarget.style.background = "rgba(255,255,255,0.08)")}
              onMouseLeave={e => (e.currentTarget.style.background = "rgba(255,255,255,0.04)")}
            >
              <RefreshCw size={12} /> Rescan Applications
            </button>
          </div>

          {/* About SDOES Card */}
          <div className="dashboard-card" style={{ ...GLASS_STYLE, padding: "14px 16px 12px 16px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16 }}>
              <div style={{ width: 10, height: 10, borderRadius: 3, background: "linear-gradient(135deg, #06b6d4, #a855f7)" }} />
              <span style={SECTION_LABEL_STYLE}>About SDOES</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 12 }}>
              <div style={{
                width: 40, height: 40, borderRadius: 10,
                overflow: "hidden",
                border: "1px solid rgba(6,182,212,0.35)",
                background: "#03050c",
              }}>
                <img src="/sdes-logo.png" alt="SDOES" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
              </div>
              <div>
                <div style={{ color: "var(--text-white, #fff)", fontSize: 13, fontWeight: 700, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.05em" }}>SDOES</div>
                <div style={{ color: "#06b6d4", fontSize: 10, fontWeight: 600, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.1em", textTransform: "uppercase" }}>Focus Engine</div>
              </div>
            </div>
            <p style={{ color: "var(--custom-text-muted, var(--text-muted, #cbd5e1))", fontSize: 11, lineHeight: 1.7, marginBottom: 10, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>
              Strict Discipline Obsessed EGO System. Built to protect your focus, enforce discipline, and help you achieve extraordinary results.
            </p>
            <div style={{ color: "var(--custom-text-muted, var(--text-muted, #94a3b8))", fontSize: 10, marginBottom: 12, opacity: 0.85, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>© 2027 SDOES. All rights reserved.</div>
            <div style={{ display: "flex", gap: 8 }}>
              {([
                { Icon: Database, title: "Show data folder", run: () => dbPath ? void revealItemInDir(dbPath).catch(() => toast.error("Could not open the folder")) : toast.info("Data folder not available yet") },
                ...(IS_TESTING_BUILD ? [{ Icon: Sparkles, title: "Open Guided Tutorials", run: () => tutorial.openHub() }] : []),
                { Icon: Globe2, title: "SDOES website", run: () => void openExternal(WEBSITE_URL) },
                { Icon: MessageCircle, title: "Report a bug / send feedback", run: () => void openExternal(`mailto:${SUPPORT_EMAIL}?subject=SDOES%20Feedback`) },
              ]).map(({ Icon, title, run }, i) => (
                <button key={i} title={title} aria-label={title} onClick={run} style={{
                  width: 26, height: 26, borderRadius: 8,
                  background: "rgba(8,12,24,0.15)", border: "1px solid rgba(6,182,212,0.18)",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  color: "var(--text-muted, #64748b)", cursor: "pointer", transition: "all 0.2s ease",
                }}
                  onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = "rgba(6,182,212,0.1)"; (e.currentTarget as HTMLElement).style.color = "#06b6d4"; }}
                  onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = "rgba(255,255,255,0.04)"; (e.currentTarget as HTMLElement).style.color = "#64748b"; }}
                >
                  <Icon size={13} />
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <UpdateModal
        isOpen={showUpdateModal}
        onClose={() => setShowUpdateModal(false)}
        updateInfo={updateObj}
      />
    </div>
  );
}
