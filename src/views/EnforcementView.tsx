import { useState, useEffect, useMemo } from "react";
import {
  Shield, Skull, Activity, AlertTriangle, Terminal,
  CheckCircle, Ban, Loader2,
} from "lucide-react";
import { motion } from "framer-motion";
import { Glass } from "../components/shared";
import { useTelemetry } from "../context/TelemetryContext";
import { useDemoMode } from "../context/DemoModeContext";
import { useAnimations } from "../context/AnimationContext";
import {
  triggerEnforcementTest, getSystemScanStats,
  type EnforcementTestResult, type SystemScanStats,
} from "../lib/tauriApi";

interface EnforcementViewProps { onNavigate?: (view: string) => void; }

const glassCard: React.CSSProperties = {
  background: "rgba(255,255,255,0.05)",
  backdropFilter: "blur(0.5px)",
  WebkitBackdropFilter: "blur(0.5px)",
  borderRadius: 18,
  border: "1px solid rgba(6,182,212,0.18)",
  boxShadow: "inset 0 1px 0 rgba(255,255,255,0.04)",
};

// rowCls removed to resolve unused variable warning
const sectionHeader: React.CSSProperties = {
  color: "var(--text-secondary, #94a3b8)", fontSize: 11, fontWeight: 700,
  letterSpacing: "0.12em", textTransform: "uppercase", fontFamily: "var(--font-body)",
};

const containerVariants = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { staggerChildren: 0.07 } },
} as const;
const cardVariants = {
  hidden: { y: 20, opacity: 0 },
  show: { y: 0, opacity: 1, transition: { type: "spring", stiffness: 80, damping: 13 } },
} as const;

export default function EnforcementView({ onNavigate: _onNavigate }: EnforcementViewProps) {
  const { isTauri } = useTelemetry();
  const { isDemoMode } = useDemoMode();
  const { prefs } = useAnimations();
  const rAnim = prefs.globalMotion && prefs.dashboardMotion ? "show" : "static";

  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<EnforcementTestResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [stats, setStats] = useState<SystemScanStats | null>(null);
  const [log, setLog] = useState<string[]>([]);

  const addLog = (msg: string) => setLog((p) => [...p.slice(-49), `[${new Date().toLocaleTimeString()}] ${msg}`]);

  useEffect(() => {
    if (!isTauri) return;
    getSystemScanStats().then(setStats).catch(() => {});
  }, [isTauri]);

  const handleTest = async () => {
    if (!isTauri || isDemoMode) return;
    setRunning(true);
    setError(null);
    setResult(null);
    addLog("Triggering enforcement test...");
    try {
      const res = await triggerEnforcementTest();
      setResult(res);
      addLog(`SUCCESS: ${res.message}`);
      // Refresh stats after a few seconds
      setTimeout(() => {
        getSystemScanStats().then(setStats).catch(() => {});
      }, 8000);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setError(msg);
      addLog(`FAILED: ${msg}`);
    } finally {
      setRunning(false);
    }
  };

  const testPhases = useMemo(() => [
    { step: "1", label: "Spawn Notepad", detail: "Backend launches notepad.exe via std::process::Command", done: result?.success, running: running },
    { step: "2", label: "Create Schedule Block", detail: "5-minute 'Enforcement Test' block inserted into schedules table for NOW", done: result?.success, running: running },
    { step: "3", label: "Start Focus Session", detail: "Focus session activated for test schedule, no resources assigned", done: result?.success, running: running },
    { step: "4", label: "Guardian Detection (~5s)", detail: "Guardian loop ticks every 5s, finds notepad.exe as unpermitted", done: false, running: running },
    { step: "5", label: "15s Warning Overlay", detail: "warning-animation event fires → red pulsing overlay on frontend", done: false, running: running },
    { step: "6", label: "Process Termination (T=15s)", detail: "process.kill() called on notepad.exe PID after grace period expires", done: false, running: running },
    { step: "7", label: "Violation Logging", detail: "-5 focus score, VIOLATION entry in focus_logs, enforcement-violation event", done: false, running: running },
  ], [result, running]);

  return (
    <motion.div
      variants={containerVariants}
      initial={rAnim === "show" ? "hidden" : "show"}
      animate="show"
      style={{
        flex: 1, padding: 24, display: "flex", gap: 20,
        overflow: "auto", flexDirection: "column", height: "100%",
      }}
    >
      {/* Title */}
      <motion.div variants={cardVariants} initial="hidden" animate="show">
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4 }}>
          <Shield size={18} color="#ef4444" />
          <span style={{ ...sectionHeader, fontSize: 13 }}>ENFORCEMENT ENGINE — LIVE TEST</span>
        </div>
        <p style={{ color: "var(--text-muted, #64748b)", fontSize: 12, margin: 0 }}>
          Verify the guardian process-killing engine end-to-end without risking real workflow.
        </p>
      </motion.div>

      {/* Stats Row */}
      {stats && (
        <motion.div variants={cardVariants} initial="hidden" animate="show" style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
          <Glass style={{ padding: "10px 16px", borderRadius: 10, display: "flex", alignItems: "center", gap: 8 }}>
            <Shield size={13} color="#22c55e" />
            <span style={{ color: "var(--text-secondary, #94a3b8)", fontSize: 11 }}>Protected Apps:</span>
            <span style={{ color: "var(--text-primary, #e2e8f0)", fontSize: 13, fontWeight: 700 }}>{stats.systemAppsProtected}</span>
          </Glass>
          <Glass style={{ padding: "10px 16px", borderRadius: 10, display: "flex", alignItems: "center", gap: 8 }}>
            <Terminal size={13} color="#06b6d4" />
            <span style={{ color: "var(--text-secondary, #94a3b8)", fontSize: 11 }}>Scanned Apps:</span>
            <span style={{ color: "var(--text-primary, #e2e8f0)", fontSize: 13, fontWeight: 700 }}>{stats.userAppsScanned}</span>
          </Glass>
          <Glass style={{ padding: "10px 16px", borderRadius: 10, display: "flex", alignItems: "center", gap: 8 }}>
            <AlertTriangle size={13} color="#f59e0b" />
            <span style={{ color: "var(--text-secondary, #94a3b8)", fontSize: 11 }}>Violations Logged:</span>
            <span style={{ color: "var(--text-primary, #e2e8f0)", fontSize: 13, fontWeight: 700 }}>{stats.websitesDetected}</span>
          </Glass>
        </motion.div>
      )}

      {/* Main test card */}
      <motion.div variants={cardVariants} initial="hidden" animate="show" className="dashboard-card" style={glassCard}>
        <div style={{ padding: 20 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16 }}>
            <Skull size={16} color="#ef4444" />
            <span style={sectionHeader}>LIVE ENFORCEMENT TEST SUITE</span>
          </div>

          <p style={{ color: "var(--text-secondary, #94a3b8)", fontSize: 12, lineHeight: "1.6", marginBottom: 20 }}>
            This test spawns <strong style={{ color: "#ef4444" }}>notepad.exe</strong>, creates an active focus session 
            that <strong style={{ color: "#fbbf24" }}>does not permit</strong> it, then lets the guardian loop detect, 
            issue a <strong>15-second warning overlay</strong>, and terminate the process. 
            The full enforcement pipeline (detection → warning → kill → score deduction → logging) is verified 
            in real time.
          </p>

          {/* Phase steps */}
          <div style={{ marginBottom: 20 }}>
            {testPhases.map((phase) => (
              <div key={phase.step} style={{
                display: "flex", alignItems: "center", gap: 12,
                padding: "6px 0", opacity: phase.done ? 1 : phase.running ? 0.8 : 0.5,
              }}>
                <div style={{
                  width: 22, height: 22, borderRadius: "50%",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  fontSize: 10, fontWeight: 700,
                  background: phase.done ? "rgba(34,197,94,0.2)" : "rgba(255,255,255,0.06)",
                  color: phase.done ? "#22c55e" : "#64748b",
                  border: `1px solid ${phase.done ? "rgba(34,197,94,0.4)" : "rgba(255,255,255,0.1)"}`,
                }}>
                  {phase.done ? <CheckCircle size={12} /> : phase.step}
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ color: "var(--text-primary, #e2e8f0)", fontSize: 12, fontWeight: 600 }}>{phase.label}</div>
                  <div style={{ color: "var(--text-muted, #64748b)", fontSize: 10 }}>{phase.detail}</div>
                </div>
                {phase.running && !phase.done && (
                  <Loader2 size={12} color="#06b6d4" style={{ animation: "spin 1s linear infinite" }} />
                )}
              </div>
            ))}
          </div>

          {/* Result / Error */}
          {error && (
            <div style={{
              padding: "10px 14px", borderRadius: 8, marginBottom: 16,
              background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.3)",
            }}>
              <div style={{ color: "#ef4444", fontSize: 12, fontWeight: 600 }}>Test Failed</div>
              <div style={{ color: "#fca5a5", fontSize: 11, marginTop: 2 }}>{error}</div>
            </div>
          )}

          {result && (
            <div style={{
              padding: "10px 14px", borderRadius: 8, marginBottom: 16,
              background: "rgba(34,197,94,0.1)", border: "1px solid rgba(34,197,94,0.3)",
            }}>
              <div style={{ color: "#22c55e", fontSize: 12, fontWeight: 600 }}>
                Test Launched Successfully (PID: {result.testPid})
              </div>
              <div style={{ color: "#86efac", fontSize: 11, marginTop: 2 }}>{result.message}</div>
            </div>
          )}

          {/* Live Test Button */}
          <button
            onClick={handleTest}
            disabled={running || !isTauri || isDemoMode}
            style={{
              width: "100%", padding: "14px 20px", borderRadius: 12,
              background: running
                ? "linear-gradient(135deg, rgba(239,68,68,0.2), rgba(185,28,28,0.15))"
                : "linear-gradient(135deg, rgba(239,68,68,0.3), rgba(185,28,28,0.2))",
              border: "1px solid rgba(239,68,68,0.5)",
              color: "#ef4444", fontSize: 14, fontWeight: 700,
              fontFamily: "var(--font-body)", letterSpacing: "0.08em",
              cursor: running || !isTauri || isDemoMode ? "not-allowed" : "pointer",
              display: "flex", alignItems: "center", justifyContent: "center", gap: 10,
              transition: "all 0.2s ease",
              opacity: running || !isTauri || isDemoMode ? 0.6 : 1,
            }}
            onMouseEnter={(e) => {
              if (!running && isTauri && !isDemoMode) {
                e.currentTarget.style.background = "linear-gradient(135deg, rgba(239,68,68,0.4), rgba(185,28,28,0.3))";
                e.currentTarget.style.boxShadow = "0 0 24px rgba(239,68,68,0.25)";
              }
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = "";
              e.currentTarget.style.boxShadow = "";
            }}
          >
            {running ? (
              <><Loader2 size={16} style={{ animation: "spin 1s linear infinite" }} /> LAUNCHING TEST...</>
            ) : (
              <><Skull size={16} /> LIVE TEST: EXECUTE PROCESS KILLER</>
            )}
          </button>

          {!isTauri && (
            <p style={{ color: "#f59e0b", fontSize: 11, textAlign: "center", marginTop: 10 }}>
              This test is only available in the native Tauri desktop app.
            </p>
          )}
          {isDemoMode && (
            <p style={{ color: "#f59e0b", fontSize: 11, textAlign: "center", marginTop: 10 }}>
              Disable Demo Mode to run the live enforcement test.
            </p>
          )}
        </div>
      </motion.div>

      {/* Event Log */}
      <motion.div variants={cardVariants} initial="hidden" animate="show" className="dashboard-card" style={glassCard}>
        <div style={{ padding: 16 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
            <Activity size={13} color="#06b6d4" />
            <span style={sectionHeader}>ENFORCEMENT TEST LOG</span>
          </div>
          <div style={{
            maxHeight: 160, overflow: "auto", fontFamily: "var(--font-mono)",
            fontSize: 10, lineHeight: "1.8",
          }}>
            {log.length === 0 ? (
              <span style={{ color: "var(--text-muted, #475569)" }}>No test activity yet. Click the button above.</span>
            ) : (
              log.map((line, i) => (
                <div key={i} style={{
                  color: line.includes("FAILED") ? "#ef4444" : line.includes("SUCCESS") ? "#22c55e" : "#94a3b8",
                }}>
                  {line}
                </div>
              ))
            )}
          </div>
        </div>
      </motion.div>

      {/* Safety Info Card */}
      <motion.div variants={cardVariants} initial="hidden" animate="show" className="dashboard-card" style={{
        ...glassCard, borderColor: "rgba(239,68,68,0.15)",
      }}>
        <div style={{ padding: 16, display: "flex", gap: 12, alignItems: "flex-start" }}>
          <Ban size={16} color="#ef4444" style={{ marginTop: 1, flexShrink: 0 }} />
          <div>
            <div style={{ color: "#ef4444", fontSize: 11, fontWeight: 700, marginBottom: 4, letterSpacing: "0.06em" }}>
              SAFETY RAILS — UNKILLABLE PROCESSES
            </div>
            <p style={{ color: "var(--text-secondary, #94a3b8)", fontSize: 10, lineHeight: "1.6", margin: 0 }}>
              The following can <strong style={{ color: "#fca5a5" }}>NEVER</strong> be killed by the guardian, even if the 
              database whitelist is accidentally corrupted or cleared: explorer.exe, taskmgr.exe, 
              lsass.exe, winlogon.exe, csrss.exe, smss.exe, services.exe, svchost.exe, dwm.exe, 
              msmpeng.exe, runtimebroker.exe, conhost.exe, systemsettings.exe, sdes.exe, 
              sdes_v3.exe, tauri-app.exe, and all other Windows system-critical processes.
            </p>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
