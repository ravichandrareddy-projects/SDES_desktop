import { useEffect, useState } from "react";
import { Shield, Scan, Sparkles, ChevronRight, CheckCircle } from "lucide-react";
import { Glass, FadeIn, PulseDot } from "../components/shared";
import { generateSchedule, runSystemDiscovery } from "../lib/tauriApi";

type Step = "scan" | "form" | "generating" | "done";

interface OnboardingViewProps {
  onComplete: () => void;
}

export default function OnboardingView({ onComplete }: OnboardingViewProps) {
  const [step, setStep] = useState<Step>("scan");
  const [scanMsg, setScanMsg] = useState("Initializing system discovery…");
  const [goals, setGoals] = useState("Learn Python, Learn DSA, Prepare Placements");
  const [subjects, setSubjects] = useState("Python Programming, Data Structures, Machine Learning");
  const [studyHours, setStudyHours] = useState(8);
  const [breakMinutes, setBreakMinutes] = useState(15);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (step !== "scan") return;
    let cancelled = false;
    void (async () => {
      try {
        const result = await runSystemDiscovery();
        if (cancelled) return;
        setScanMsg(result.message);
        setStep("form");
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : String(err));
          setStep("form");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [step]);

  const handleGenerate = async () => {
    setError(null);
    setStep("generating");
    try {
      await generateSchedule(goals.trim(), studyHours, subjects.trim(), breakMinutes);
      setStep("done");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setStep("form");
    }
  };

  return (
    <div
      style={{
        width: "100vw",
        height: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#030712",
        fontFamily: "'Rajdhani', sans-serif",
        position: "relative",
        overflow: "hidden",
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: 0,
          backgroundImage: "url('/background.png')",
          backgroundSize: "cover",
          opacity: 0.45,
        }}
      />
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: "linear-gradient(135deg, rgba(3,7,18,0.9), rgba(5,10,25,0.75))",
        }}
      />

      <FadeIn>
        <Glass
          className="p-8"
          style={{
            position: "relative",
            zIndex: 2,
            width: "min(560px, 92vw)",
            background: "rgba(8,15,35,0.85)",
            border: "1px solid rgba(6,182,212,0.25)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 20 }}>
            <Shield size={28} color="#06b6d4" />
            <div>
              <div
                style={{
                  color: "#fff",
                  fontSize: 22,
                  fontWeight: 900,
                  fontFamily: "'Orbitron', monospace",
                  letterSpacing: "0.06em",
                }}
              >
                SDES V3 SETUP
              </div>
              <div style={{ color: "#64748b", fontSize: 12, marginTop: 4 }}>
                First-boot onboarding — scan, plan, enforce
              </div>
            </div>
          </div>

          {step === "scan" && (
            <div style={{ textAlign: "center", padding: "24px 0" }}>
              <Scan size={40} color="#06b6d4" style={{ margin: "0 auto 16px" }} />
              <PulseDot color="#06b6d4" />
              <p style={{ color: "#94a3b8", fontSize: 13, marginTop: 16 }}>{scanMsg}</p>
            </div>
          )}

          {step === "form" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <p style={{ color: "#64748b", fontSize: 12 }}>
                Tell SDES what you are working toward. We will build today&apos;s AI schedule and assign resources.
              </p>
              <label style={{ color: "#94a3b8", fontSize: 11, fontWeight: 700, letterSpacing: "0.08em" }}>
                GOALS
                <textarea
                  value={goals}
                  onChange={(e) => setGoals(e.target.value)}
                  rows={2}
                  style={inputStyle}
                />
              </label>
              <label style={{ color: "#94a3b8", fontSize: 11, fontWeight: 700, letterSpacing: "0.08em" }}>
                SUBJECTS
                <textarea
                  value={subjects}
                  onChange={(e) => setSubjects(e.target.value)}
                  rows={2}
                  style={inputStyle}
                />
              </label>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <label style={{ color: "#94a3b8", fontSize: 11, fontWeight: 700, letterSpacing: "0.08em" }}>
                  STUDY HOURS / DAY
                  <input
                    type="number"
                    min={1}
                    max={16}
                    value={studyHours}
                    onChange={(e) => setStudyHours(Number(e.target.value))}
                    style={inputStyle}
                  />
                </label>
                <label style={{ color: "#94a3b8", fontSize: 11, fontWeight: 700, letterSpacing: "0.08em" }}>
                  BREAK (MINUTES)
                  <input
                    type="number"
                    min={5}
                    max={60}
                    value={breakMinutes}
                    onChange={(e) => setBreakMinutes(Number(e.target.value))}
                    style={inputStyle}
                  />
                </label>
              </div>
              {error && (
                <p style={{ color: "#ef4444", fontSize: 11 }}>{error}</p>
              )}
              <button onClick={() => void handleGenerate()} style={primaryBtn}>
                <Sparkles size={14} />
                Generate AI Schedule
                <ChevronRight size={14} />
              </button>
            </div>
          )}

          {step === "generating" && (
            <div style={{ textAlign: "center", padding: 24 }}>
              <Sparkles size={36} color="#a855f7" style={{ margin: "0 auto 12px" }} />
              <p style={{ color: "#94a3b8", fontSize: 13 }}>Building timeline and assigning resources…</p>
            </div>
          )}

          {step === "done" && (
            <div style={{ textAlign: "center", padding: "16px 0" }}>
              <CheckCircle size={44} color="#22c55e" style={{ margin: "0 auto 12px" }} />
              <p style={{ color: "#e2e8f0", fontSize: 14, fontWeight: 600, marginBottom: 8 }}>
                Onboarding complete
              </p>
              <p style={{ color: "#64748b", fontSize: 12, marginBottom: 20 }}>
                Guardian will auto-start enforcement when your next focus block begins.
              </p>
              <button onClick={onComplete} style={primaryBtn}>
                Enter Dashboard
                <ChevronRight size={14} />
              </button>
            </div>
          )}
        </Glass>
      </FadeIn>
    </div>
  );
}

const inputStyle: React.CSSProperties = {
  display: "block",
  width: "100%",
  marginTop: 6,
  padding: "8px 10px",
  borderRadius: 8,
  background: "rgba(255,255,255,0.05)",
  border: "1px solid rgba(255,255,255,0.1)",
  color: "#e2e8f0",
  fontSize: 12,
  fontFamily: "'Rajdhani', sans-serif",
  resize: "vertical",
};

const primaryBtn: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  gap: 8,
  width: "100%",
  padding: "12px 16px",
  marginTop: 8,
  borderRadius: 10,
  border: "1px solid rgba(6,182,212,0.4)",
  background: "linear-gradient(135deg, rgba(6,182,212,0.25), rgba(168,85,247,0.2))",
  color: "#06b6d4",
  fontSize: 13,
  fontWeight: 700,
  cursor: "pointer",
  letterSpacing: "0.06em",
};
