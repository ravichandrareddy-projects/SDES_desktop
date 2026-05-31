import { useEffect, useState } from "react";
import {
  Globe, Power, Minimize, RefreshCw, Volume2, Lightbulb, Database,
  Palette, Image, Sparkles, Monitor, Bell, Moon, Star,
  Lock, Key, Timer, ShieldCheck, Trash2, Download,
  CheckCircle, MessageCircle, Globe2,
  ChevronDown, ChevronRight, AlertTriangle, Info,
  Target, Clock,
} from "lucide-react";
import { Glass, FadeIn, ToggleSwitch } from "../components/shared";
import { useTelemetry } from "../context/TelemetryContext";
import { fetchAnalyticsSummary, getSystemSettings, updateSystemSetting } from "../lib/tauriApi";

const SETTING_KEY_MAP: Record<string, string> = {
  startup: "startup_enabled",
  tray: "tray_enabled",
  updates: "auto_updates",
  sound: "sound_enabled",
  tips: "notification_profile",
  data: "stealth_mode",
  reminder: "notification_profile",
  breakRem: "quiet_hours",
  distraction: "notification_profile",
  quiet: "quiet_hours",
  password: "enforcement_password",
  encryption: "encryption_enabled",
};

const tabs = ["General", "Focus Engine", "Schedule & Breaks", "Appearance", "Notifications", "Security", "Integrations", "Advanced"];
const accentColors = ["#06b6d4", "#a855f7", "#22c55e", "#f59e0b", "#ef4444", "#ec4899"];

export default function SettingsView({ onRescan }: { onRescan?: () => void | Promise<void> }) {
  const { isTauri } = useTelemetry();
  const [activeTab, setActiveTab] = useState("General");
  const [toggles, setToggles] = useState<Record<string, boolean>>({
    startup: true, tray: true, updates: true, sound: true, tips: true, data: false,
    reminder: true, breakRem: true, distraction: true, quiet: false,
    password: true, encryption: true, animations: true, compact: false,
  });

  const [theme, setTheme] = useState("Aurora Dark");

  useEffect(() => {
    if (!isTauri) return;
    void getSystemSettings().then((settings) => {
      setToggles((prev) => ({
        ...prev,
        startup: settings.startup_enabled !== "0",
        tray: settings.tray_enabled !== "0",
        updates: settings.auto_updates !== "0",
        sound: settings.sound_enabled !== "0",
        quiet: settings.quiet_hours === "1",
        password: settings.enforcement_password === "1",
        encryption: settings.encryption_enabled !== "0",
        data: settings.stealth_mode === "1",
      }));
      if (settings.theme) setTheme(settings.theme);
    });
  }, [isTauri]);

  const handleExport = async () => {
    if (!isTauri) return;
    const data = await fetchAnalyticsSummary();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `sdes-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const setToggle = (key: string, enabled: boolean) => {
    setToggles((prev) => ({ ...prev, [key]: enabled }));
    if (!isTauri) return;
    const dbKey = SETTING_KEY_MAP[key];
    if (!dbKey) return;
    const value = enabled ? "1" : "0";
    void updateSystemSetting(dbKey, dbKey === "notification_profile" ? (enabled ? "default" : "off") : value);
  };

  const toggle = (key: string) => setToggle(key, !toggles[key]);

  return (
    <div>
      {/* Header */}
      <FadeIn>
        <div style={{ marginBottom: 10 }}>
          <div style={{ color: "#fff", fontSize: 20, fontWeight: 900, fontFamily: "'Orbitron', monospace", letterSpacing: "0.05em" }}>SETTINGS</div>
          <div style={{ color: "#64748b", fontSize: 12, marginTop: 4 }}>Customize your experience and system preferences</div>
        </div>
        {/* Tabs */}
        <div style={{ display: "flex", gap: 0, borderBottom: "1px solid rgba(255,255,255,0.08)", marginBottom: 14, overflowX: "auto" }}>
          {tabs.map(tab => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              style={{
                padding: "8px 14px", background: "none", border: "none", whiteSpace: "nowrap",
                color: activeTab === tab ? "#06b6d4" : "#64748b",
                fontSize: 11, fontWeight: 600, fontFamily: "'Rajdhani', sans-serif",
                letterSpacing: "0.04em", cursor: "pointer",
                borderBottom: activeTab === tab ? "2px solid #06b6d4" : "2px solid transparent",
                transition: "all 0.2s",
              }}
            >
              {tab}
            </button>
          ))}
        </div>
      </FadeIn>

      {/* Settings Grid - 4 columns */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
        {/* COLUMN 1 */}
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {/* General Preferences */}
          <FadeIn delay={100}>
            <Glass className="p-4">
              <div style={{ color: "#94a3b8", fontSize: 11, fontWeight: 700, letterSpacing: "0.12em", marginBottom: 14 }}>GENERAL PREFERENCES</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                {/* Language */}
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 2 }}>
                    <Globe size={14} color="#06b6d4" />
                    <span style={{ color: "#e2e8f0", fontSize: 11, fontWeight: 600 }}>Language</span>
                  </div>
                  <div style={{ color: "#475569", fontSize: 10, marginBottom: 6, marginLeft: 22 }}>Choose your preferred language</div>
                  <div style={{
                    marginLeft: 22, padding: "6px 10px", borderRadius: 6,
                    background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)",
                    color: "#e2e8f0", fontSize: 11, display: "flex", alignItems: "center", justifyContent: "space-between", cursor: "pointer",
                  }}>
                    English <ChevronDown size={10} color="#64748b" />
                  </div>
                </div>

                {[
                  { key: "startup", icon: Power, label: "Start on System Startup", desc: "Launch automatically when system starts" },
                  { key: "tray", icon: Minimize, label: "Minimize to System Tray", desc: "Keep running in the background" },
                  { key: "updates", icon: RefreshCw, label: "Auto Check for Updates", desc: "Keep up to date automatically" },
                  { key: "sound", icon: Volume2, label: "Sound Effects", desc: "Enable system sounds and notifications" },
                  { key: "tips", icon: Lightbulb, label: "Show Tips & Suggestions", desc: "Display helpful tips to improve your productivity" },
                  { key: "data", icon: Database, label: "Data Collection", desc: "Help improve by sharing anonymous usage data" },
                ].map(({ key, icon: Icon, label, desc }) => (
                  <div key={key} style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between" }}>
                    <div style={{ display: "flex", alignItems: "flex-start", gap: 8 }}>
                      <Icon size={14} color="#06b6d4" style={{ marginTop: 2 }} />
                      <div>
                        <div style={{ color: "#e2e8f0", fontSize: 11, fontWeight: 600 }}>{label}</div>
                        <div style={{ color: "#475569", fontSize: 9, marginTop: 1 }}>{desc}</div>
                      </div>
                    </div>
                    <ToggleSwitch enabled={toggles[key]} onChange={() => toggle(key)} />
                  </div>
                ))}
              </div>
            </Glass>
          </FadeIn>

          {/* Appearance */}
          <FadeIn delay={200}>
            <Glass className="p-4">
              <div style={{ color: "#94a3b8", fontSize: 11, fontWeight: 700, letterSpacing: "0.12em", marginBottom: 14 }}>APPEARANCE</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                {/* Theme */}
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 2 }}>
                    <Monitor size={14} color="#a855f7" />
                    <span style={{ color: "#e2e8f0", fontSize: 11, fontWeight: 600 }}>Theme</span>
                  </div>
                  <div style={{ color: "#475569", fontSize: 10, marginBottom: 6, marginLeft: 22 }}>Choose your preferred theme</div>
                  <div style={{
                    marginLeft: 22, padding: "6px 10px", borderRadius: 6,
                    background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)",
                    color: "#e2e8f0", fontSize: 11, display: "flex", alignItems: "center", justifyContent: "space-between", cursor: "pointer",
                  }}>
                    {theme} <ChevronDown size={10} color="#64748b" />
                  </div>
                </div>

                {/* Accent Color */}
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 2 }}>
                    <Palette size={14} color="#a855f7" />
                    <span style={{ color: "#e2e8f0", fontSize: 11, fontWeight: 600 }}>Accent Color</span>
                  </div>
                  <div style={{ color: "#475569", fontSize: 10, marginBottom: 6, marginLeft: 22 }}>Choose your accent color</div>
                  <div style={{ display: "flex", gap: 6, marginLeft: 22 }}>
                    {accentColors.map(c => (
                      <div key={c} style={{
                        width: 20, height: 20, borderRadius: "50%", background: c, cursor: "pointer",
                        border: c === "#06b6d4" ? "2px solid #fff" : "2px solid transparent",
                        boxShadow: c === "#06b6d4" ? `0 0 8px ${c}` : "none",
                      }} />
                    ))}
                  </div>
                </div>

                {/* Background */}
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 2 }}>
                    <Image size={14} color="#a855f7" />
                    <span style={{ color: "#e2e8f0", fontSize: 11, fontWeight: 600 }}>Background</span>
                  </div>
                  <div style={{ color: "#475569", fontSize: 10, marginBottom: 6, marginLeft: 22 }}>Choose your background style</div>
                  <div style={{
                    marginLeft: 22, padding: "6px 10px", borderRadius: 6,
                    background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)",
                    color: "#e2e8f0", fontSize: 11, display: "flex", alignItems: "center", justifyContent: "space-between", cursor: "pointer",
                  }}>
                    Aurora <ChevronDown size={10} color="#64748b" />
                  </div>
                </div>

                {/* Glass Effect */}
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 2 }}>
                    <Sparkles size={14} color="#a855f7" />
                    <span style={{ color: "#e2e8f0", fontSize: 11, fontWeight: 600 }}>Glass Effect</span>
                  </div>
                  <div style={{ color: "#475569", fontSize: 10, marginBottom: 6, marginLeft: 22 }}>Adjust transparency and blur</div>
                  <div style={{ marginLeft: 22, display: "flex", alignItems: "center", gap: 8 }}>
                    <div style={{ flex: 1, height: 4, borderRadius: 2, background: "rgba(255,255,255,0.1)" }}>
                      <div style={{ width: "80%", height: "100%", borderRadius: 2, background: "linear-gradient(90deg, #06b6d4, #a855f7)" }} />
                    </div>
                    <span style={{ color: "#06b6d4", fontSize: 10, fontWeight: 700 }}>80%</span>
                  </div>
                </div>

                {[
                  { key: "animations", icon: Sparkles, label: "Animations", desc: "Enable smooth animations" },
                  { key: "compact", icon: Monitor, label: "Compact Mode", desc: "Reduce spacing for more content" },
                ].map(({ key, icon: Icon, label, desc }) => (
                  <div key={key} style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between" }}>
                    <div style={{ display: "flex", alignItems: "flex-start", gap: 8 }}>
                      <Icon size={14} color="#a855f7" style={{ marginTop: 2 }} />
                      <div>
                        <div style={{ color: "#e2e8f0", fontSize: 11, fontWeight: 600 }}>{label}</div>
                        <div style={{ color: "#475569", fontSize: 9, marginTop: 1 }}>{desc}</div>
                      </div>
                    </div>
                    <ToggleSwitch enabled={toggles[key]} onChange={() => toggle(key)} />
                  </div>
                ))}
              </div>
            </Glass>
          </FadeIn>
        </div>

        {/* COLUMN 2 */}
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {/* Focus Engine Settings */}
          <FadeIn delay={150}>
            <Glass className="p-4">
              <div style={{ color: "#94a3b8", fontSize: 11, fontWeight: 700, letterSpacing: "0.12em", marginBottom: 14 }}>FOCUS ENGINE SETTINGS</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                {[
                  { icon: Target, label: "Default Focus Mode", desc: "Select your default focus mode", val: "Deep Focus", color: "#06b6d4" },
                  { icon: ShieldCheck, label: "Distraction Block Level", desc: "Choose how strictly distractions are blocked", val: "Strict", color: "#06b6d4" },
                  { icon: Timer, label: "Grace Period for New Websites", desc: "Time before blocking new distracting sites", val: "15 seconds", color: "#06b6d4" },
                  { icon: Star, label: "Maximum Daily Focus Goal", desc: "Set your daily focus time target", val: "8 hours", color: "#06b6d4" },
                  { icon: Bell, label: "Break Reminder", desc: "Remind me to take breaks", toggle: "reminder", color: "#06b6d4" },
                  { icon: Clock, label: "Break Interval", desc: "Time between breaks", val: "60 minutes", color: "#06b6d4" },
                  { icon: Timer, label: "Break Duration", desc: "Length of each break", val: "10 minutes", color: "#06b6d4" },
                ].map((item, i) => (
                  <div key={i}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 2 }}>
                      <item.icon size={14} color={item.color} />
                      <span style={{ color: "#e2e8f0", fontSize: 11, fontWeight: 600 }}>{item.label}</span>
                    </div>
                    <div style={{ color: "#475569", fontSize: 10, marginBottom: 6, marginLeft: 22 }}>{item.desc}</div>
                    {"val" in item ? (
                      <div style={{
                        marginLeft: 22, padding: "6px 10px", borderRadius: 6,
                        background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)",
                        color: "#e2e8f0", fontSize: 11, display: "flex", alignItems: "center", justifyContent: "space-between", cursor: "pointer",
                      }}>
                        {item.val} <ChevronDown size={10} color="#64748b" />
                      </div>
                    ) : "toggle" in item ? (
                      <div style={{ marginLeft: 22 }}>
                        <ToggleSwitch enabled={toggles[item.toggle!]} onChange={() => toggle(item.toggle!)} />
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            </Glass>
          </FadeIn>

          {/* Notifications */}
          <FadeIn delay={250}>
            <Glass className="p-4">
              <div style={{ color: "#94a3b8", fontSize: 11, fontWeight: 700, letterSpacing: "0.12em", marginBottom: 14 }}>NOTIFICATIONS</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                {[
                  { key: "breakRem", icon: Bell, label: "Break Reminders", desc: "Get reminded when it's break time", color: "#f59e0b" },
                  { key: "distraction", icon: AlertTriangle, label: "Distraction Alerts", desc: "Notify when distractions are blocked", color: "#f59e0b" },
                  { key: "quiet", icon: Moon, label: "Quiet Hours", desc: "Pause notifications during these hours", color: "#f59e0b", hasTime: true },
                ].map(({ key, icon: Icon, label, desc, color, hasTime }) => (
                  <div key={key}>
                    <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between" }}>
                      <div style={{ display: "flex", alignItems: "flex-start", gap: 8 }}>
                        <Icon size={14} color={color} style={{ marginTop: 2 }} />
                        <div>
                          <div style={{ color: "#e2e8f0", fontSize: 11, fontWeight: 600 }}>{label}</div>
                          <div style={{ color: "#475569", fontSize: 9, marginTop: 1 }}>{desc}</div>
                        </div>
                      </div>
                      <ToggleSwitch enabled={toggles[key]} onChange={() => toggle(key)} />
                    </div>
                    {hasTime && (
                      <div style={{ display: "flex", alignItems: "center", gap: 8, marginLeft: 22, marginTop: 8 }}>
                        <div style={{
                          padding: "4px 8px", borderRadius: 6,
                          background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)",
                          color: "#e2e8f0", fontSize: 10,
                        }}>10:00 PM</div>
                        <span style={{ color: "#475569", fontSize: 10 }}>to</span>
                        <div style={{
                          padding: "4px 8px", borderRadius: 6,
                          background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)",
                          color: "#e2e8f0", fontSize: 10,
                        }}>07:00 AM</div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </Glass>
          </FadeIn>
        </div>

        {/* COLUMN 3 */}
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {/* Schedule & Breaks */}
          <FadeIn delay={200}>
            <Glass className="p-4">
              <div style={{ color: "#94a3b8", fontSize: 11, fontWeight: 700, letterSpacing: "0.12em", marginBottom: 14 }}>SCHEDULE & BREAKS</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                {[
                  { icon: Clock, label: "Default Session Duration", desc: "Length of a standard focus session", val: "90 minutes", color: "#22c55e" },
                  { icon: Timer, label: "Short Break Duration", desc: "Duration of short breaks", val: "10 minutes", color: "#22c55e" },
                  { icon: Timer, label: "Long Break Duration", desc: "Duration of long breaks", val: "30 minutes", color: "#22c55e" },
                  { icon: Star, label: "Long Break After", desc: "Take long break after this many sessions", val: "4 sessions", color: "#22c55e" },
                  { icon: Moon, label: "Weekend Schedule", desc: "Use reduced schedule on weekends", toggle: "quiet", color: "#22c55e" },
                  { icon: Sparkles, label: "Smart Breaks", desc: "AI suggests breaks based on your focus", toggle: "startup", color: "#22c55e" },
                ].map((item, i) => (
                  <div key={i}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 2 }}>
                      <item.icon size={14} color={item.color} />
                      <span style={{ color: "#e2e8f0", fontSize: 11, fontWeight: 600 }}>{item.label}</span>
                    </div>
                    <div style={{ color: "#475569", fontSize: 10, marginBottom: 6, marginLeft: 22 }}>{item.desc}</div>
                    {"val" in item ? (
                      <div style={{
                        marginLeft: 22, padding: "6px 10px", borderRadius: 6,
                        background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)",
                        color: "#e2e8f0", fontSize: 11, display: "flex", alignItems: "center", justifyContent: "space-between", cursor: "pointer",
                      }}>
                        {item.val} <ChevronDown size={10} color="#64748b" />
                      </div>
                    ) : "toggle" in item ? (
                      <div style={{ marginLeft: 22 }}>
                        <ToggleSwitch enabled={toggles[item.toggle!]} onChange={() => toggle(item.toggle!)} />
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            </Glass>
          </FadeIn>

          {/* Security & Privacy */}
          <FadeIn delay={300}>
            <Glass className="p-4">
              <div style={{ color: "#94a3b8", fontSize: 11, fontWeight: 700, letterSpacing: "0.12em", marginBottom: 14 }}>SECURITY & PRIVACY</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between" }}>
                  <div style={{ display: "flex", alignItems: "flex-start", gap: 8 }}>
                    <Lock size={14} color="#ef4444" style={{ marginTop: 2 }} />
                    <div>
                      <div style={{ color: "#e2e8f0", fontSize: 11, fontWeight: 600 }}>Password Protection</div>
                      <div style={{ color: "#475569", fontSize: 9, marginTop: 1 }}>Protect with a password</div>
                    </div>
                  </div>
                  <ToggleSwitch enabled={toggles.password} onChange={() => toggle("password")} />
                </div>

                <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between" }}>
                  <div style={{ display: "flex", alignItems: "flex-start", gap: 8 }}>
                    <Key size={14} color="#ef4444" style={{ marginTop: 2 }} />
                    <div>
                      <div style={{ color: "#e2e8f0", fontSize: 11, fontWeight: 600 }}>Change Password</div>
                      <div style={{ color: "#475569", fontSize: 9, marginTop: 1 }}>Update your account password</div>
                    </div>
                  </div>
                  <button style={{
                    padding: "4px 10px", borderRadius: 6, background: "rgba(255,255,255,0.06)",
                    border: "1px solid rgba(255,255,255,0.1)", color: "#e2e8f0",
                    fontSize: 10, cursor: "pointer", fontFamily: "'Rajdhani', sans-serif",
                  }}>
                    Change
                  </button>
                </div>

                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 2 }}>
                    <Timer size={14} color="#ef4444" />
                    <span style={{ color: "#e2e8f0", fontSize: 11, fontWeight: 600 }}>Auto Lock</span>
                  </div>
                  <div style={{ color: "#475569", fontSize: 10, marginBottom: 6, marginLeft: 22 }}>Lock after inactivity</div>
                  <div style={{
                    marginLeft: 22, padding: "6px 10px", borderRadius: 6,
                    background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)",
                    color: "#e2e8f0", fontSize: 11, display: "flex", alignItems: "center", justifyContent: "space-between", cursor: "pointer",
                  }}>
                    10 minutes <ChevronDown size={10} color="#64748b" />
                  </div>
                </div>

                <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between" }}>
                  <div style={{ display: "flex", alignItems: "flex-start", gap: 8 }}>
                    <ShieldCheck size={14} color="#ef4444" style={{ marginTop: 2 }} />
                    <div>
                      <div style={{ color: "#e2e8f0", fontSize: 11, fontWeight: 600 }}>Data Encryption</div>
                      <div style={{ color: "#475569", fontSize: 9, marginTop: 1 }}>Encrypt all sensitive data</div>
                    </div>
                  </div>
                  <ToggleSwitch enabled={toggles.encryption} onChange={() => toggle("encryption")} />
                </div>

                <div style={{
                  display: "flex", alignItems: "center", gap: 8,
                  padding: "10px", borderRadius: 8,
                  background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.2)",
                }}>
                  <Trash2 size={14} color="#ef4444" />
                  <div style={{ flex: 1 }}>
                    <div style={{ color: "#fca5a5", fontSize: 11, fontWeight: 600 }}>Delete All Data</div>
                    <div style={{ color: "#475569", fontSize: 9 }}>Permanently delete all data</div>
                  </div>
                  <button style={{
                    padding: "4px 10px", borderRadius: 6, background: "rgba(239,68,68,0.2)",
                    border: "1px solid rgba(239,68,68,0.4)", color: "#ef4444",
                    fontSize: 10, fontWeight: 700, cursor: "pointer", fontFamily: "'Rajdhani', sans-serif",
                  }}>
                    Delete
                  </button>
                </div>

                <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between" }}>
                  <div style={{ display: "flex", alignItems: "flex-start", gap: 8 }}>
                    <Download size={14} color="#06b6d4" style={{ marginTop: 2 }} />
                    <div>
                      <div style={{ color: "#e2e8f0", fontSize: 11, fontWeight: 600 }}>Export Data</div>
                      <div style={{ color: "#475569", fontSize: 9, marginTop: 1 }}>Export your data and settings</div>
                    </div>
                  </div>
                  <button
                    onClick={() => void handleExport()}
                    style={{
                    padding: "4px 10px", borderRadius: 6, background: "rgba(6,182,212,0.15)",
                    border: "1px solid rgba(6,182,212,0.3)", color: "#06b6d4",
                    fontSize: 10, fontWeight: 700, cursor: "pointer", fontFamily: "'Rajdhani', sans-serif",
                  }}>
                    Export
                  </button>
                </div>
              </div>
            </Glass>
          </FadeIn>
        </div>

        {/* COLUMN 4 */}
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {/* Account */}
          <FadeIn delay={250}>
            <Glass className="p-4">
              <div style={{ color: "#94a3b8", fontSize: 11, fontWeight: 700, letterSpacing: "0.12em", marginBottom: 14 }}>ACCOUNT</div>
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center" }}>
                <div style={{
                  width: 64, height: 64, borderRadius: "50%",
                  background: "linear-gradient(135deg, #06b6d4, #a855f7)",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  fontSize: 28, fontWeight: 900, color: "#fff",
                  fontFamily: "'Orbitron', monospace", marginBottom: 12,
                }}>
                  V
                </div>
                <div style={{ color: "#fff", fontSize: 14, fontWeight: 700 }}>VALTOOY</div>
                <div style={{ color: "#64748b", fontSize: 11, marginBottom: 8 }}>valtooy@example.com</div>
                <div style={{
                  padding: "3px 12px", borderRadius: 10,
                  background: "rgba(168,85,247,0.15)", border: "1px solid rgba(168,85,247,0.3)",
                  color: "#a855f7", fontSize: 10, fontWeight: 700, letterSpacing: "0.08em",
                  marginBottom: 12,
                }}>
                  Premium User
                </div>
                <button style={{
                  width: "100%", padding: "8px 0",
                  background: "rgba(6,182,212,0.15)", border: "1px solid rgba(6,182,212,0.3)",
                  borderRadius: 8, color: "#06b6d4", fontSize: 12, fontWeight: 700,
                  cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 6,
                  fontFamily: "'Rajdhani', sans-serif", letterSpacing: "0.06em",
                }}>
                  Manage Account <ChevronRight size={14} />
                </button>
              </div>
            </Glass>
          </FadeIn>

          {/* System Information */}
          <FadeIn delay={350}>
            <Glass className="p-4">
              <div style={{ color: "#94a3b8", fontSize: 11, fontWeight: 700, letterSpacing: "0.12em", marginBottom: 14 }}>SYSTEM INFORMATION</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {[
                  { icon: Info, label: "Version", value: "3.0.0" },
                  { icon: CheckCircle, label: "Build", value: "2026.05.26.1" },
                  { icon: ShieldCheck, label: "License", value: "Premium" },
                  { icon: RefreshCw, label: "Last Updated", value: "26 May 2026" },
                ].map(({ icon: Icon, label, value }) => (
                  <div key={label} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <Icon size={13} color="#06b6d4" />
                    <span style={{ color: "#94a3b8", fontSize: 11, flex: 1 }}>{label}</span>
                    <span style={{ color: "#e2e8f0", fontSize: 11, fontWeight: 700, fontFamily: "'Orbitron', monospace" }}>{value}</span>
                  </div>
                ))}
              </div>
              <button
                onClick={() => void onRescan?.()}
                style={{
                width: "100%", marginTop: 12, padding: "8px 0",
                background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)",
                borderRadius: 8, color: "#94a3b8", fontSize: 11, fontWeight: 600,
                cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 6,
                fontFamily: "'Rajdhani', sans-serif",
              }}>
                <RefreshCw size={12} /> Rescan Applications
              </button>
            </Glass>
          </FadeIn>

          {/* About SDES */}
          <FadeIn delay={400}>
            <Glass className="p-4">
              <div style={{ color: "#94a3b8", fontSize: 11, fontWeight: 700, letterSpacing: "0.12em", marginBottom: 14 }}>ABOUT SDES</div>
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
                <div style={{
                  width: 36, height: 36, borderRadius: 10,
                  background: "linear-gradient(135deg, rgba(6,182,212,0.3), rgba(168,85,247,0.3))",
                  border: "1px solid rgba(6,182,212,0.4)",
                  display: "flex", alignItems: "center", justifyContent: "center",
                }}>
                  <ShieldCheck size={18} color="#06b6d4" />
                </div>
                <div>
                  <div style={{ color: "#fff", fontSize: 13, fontWeight: 700, fontFamily: "'Orbitron', monospace" }}>SDES V3</div>
                  <div style={{ color: "#06b6d4", fontSize: 9, letterSpacing: "0.1em" }}>Focus Engine</div>
                </div>
              </div>
              <p style={{ color: "#64748b", fontSize: 10, lineHeight: 1.6, marginBottom: 10 }}>
                Strict Discipline Enforcement System. Built to protect your focus, enforce discipline, and help you achieve extraordinary results.
              </p>
              <div style={{ color: "#475569", fontSize: 9, marginBottom: 10 }}>© 2026 SDES. All rights reserved.</div>
              <div style={{ display: "flex", gap: 8 }}>
                {[
                  { icon: Database, color: "#94a3b8" },
                  { icon: Globe2, color: "#94a3b8" },
                  { icon: MessageCircle, color: "#94a3b8" },
                  { icon: Globe2, color: "#94a3b8" },
                ].map(({ icon: Icon, color }, i) => (
                  <button key={i} style={{
                    width: 28, height: 28, borderRadius: 6,
                    background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.08)",
                    display: "flex", alignItems: "center", justifyContent: "center",
                    cursor: "pointer", color, transition: "all 0.2s",
                  }}
                    onMouseEnter={e => (e.currentTarget.style.color = "#06b6d4")}
                    onMouseLeave={e => (e.currentTarget.style.color = "#94a3b8")}
                  >
                    <Icon size={13} />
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
