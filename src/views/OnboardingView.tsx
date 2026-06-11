import { useEffect, useState } from "react";
import { Shield, Scan, Chrome, CheckCircle, AlertTriangle, ArrowRight, RefreshCw } from "lucide-react";
import { Glass, FadeIn, PulseDot } from "../components/shared";
import { runSystemDiscovery, checkBrowserExtensionConnection } from "../lib/tauriApi";

interface OnboardingViewProps {
  onComplete: () => void;
}

type OnboardingStep = "discovery" | "extension";

export default function OnboardingView({ onComplete }: OnboardingViewProps) {
  const [step, setStep] = useState<OnboardingStep>("discovery");
  
  // Discovery State
  const [scanMsg, setScanMsg] = useState("Initializing Strict Discipline Focus Engine…");
  const [discoveryError, setDiscoveryError] = useState<string | null>(null);

  // Extension State
  const [extStatus, setExtStatus] = useState<"idle" | "checking" | "success" | "error">("idle");

  // Run Discovery on Mount
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        setScanMsg("Optimizing SDES V3 for your workspace… Scanning apps");
        const result = await runSystemDiscovery();
        if (cancelled) return;
        setScanMsg(result.message);
        
        // Transition to next step
        setTimeout(() => {
          if (!cancelled) setStep("extension");
        }, 1500);
      } catch (err) {
        if (!cancelled) {
          setDiscoveryError(err instanceof Error ? err.message : String(err));
          setScanMsg("System initialized with minor errors.");
          setTimeout(() => {
            if (!cancelled) setStep("extension");
          }, 1500);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleVerifyExtension = async () => {
    setExtStatus("checking");
    // Mock the backend check
    const isConnected = await checkBrowserExtensionConnection();
    if (isConnected) {
      setExtStatus("success");
      setTimeout(() => {
        onComplete();
      }, 1500);
    } else {
      setExtStatus("error");
    }
  };

  // Hidden Dev Bypass
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.altKey && e.key === "b") {
        localStorage.setItem("MOCK_EXT_CONNECTED", "true");
        alert("Dev Mode: Extension mock set to TRUE. Click verify again.");
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, []);

  return (
    <div
      style={{
        width: "100vw",
        height: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#030712",
        fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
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
            overflow: "hidden",
          }}
        >
          {step === "discovery" && (
            <FadeIn>
              <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 20 }}>
                <Shield size={28} color="#06b6d4" />
                <div>
                  <div style={{ color: "#fff", fontSize: 22, fontWeight: 900, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.06em" }}>
                    SDES V3 SETUP
                  </div>
                  <div style={{ color: "var(--text-muted, #64748b)", fontSize: 12, marginTop: 4 }}>
                    First-boot onboarding — scan, plan, enforce
                  </div>
                </div>
              </div>

              <div style={{ textAlign: "center", padding: "24px 0" }}>
                <Scan size={40} color="#06b6d4" style={{ margin: "0 auto 16px" }} className="animate-pulse" />
                <PulseDot color="#06b6d4" />
                <p style={{ color: "#94a3b8", fontSize: 13, marginTop: 16 }}>{scanMsg}</p>
              </div>
              {discoveryError && (
                <p style={{ color: "#ef4444", fontSize: 11, textAlign: "center", marginTop: 12 }}>{discoveryError}</p>
              )}
            </FadeIn>
          )}

          {step === "extension" && (
            <FadeIn>
              <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 20 }}>
                <Chrome size={28} color="#a855f7" />
                <div>
                  <div style={{ color: "#fff", fontSize: 22, fontWeight: 900, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.06em" }}>
                    CONNECT BROWSER
                  </div>
                  <div style={{ color: "var(--text-muted, #64748b)", fontSize: 12, marginTop: 4 }}>
                    Strict Discipline Engine requires the browser extension
                  </div>
                </div>
              </div>

              <div style={{ padding: "16px 0", display: "flex", flexDirection: "column", gap: 16 }}>
                <div style={{
                  background: "rgba(168,85,247,0.08)",
                  border: "1px solid rgba(168,85,247,0.2)",
                  padding: "16px",
                  borderRadius: 12,
                  display: "flex",
                  gap: 16,
                  alignItems: "flex-start"
                }}>
                  <div style={{ width: 32, height: 32, borderRadius: "50%", background: "rgba(168,85,247,0.15)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, marginTop: 4 }}>
                    <span style={{ color: "#a855f7", fontWeight: 800, fontSize: 14 }}>1</span>
                  </div>
                  <div>
                    <h4 style={{ color: "#fff", fontSize: 14, fontWeight: 700, marginBottom: 4 }}>Install the Extension</h4>
                    <p style={{ color: "#94a3b8", fontSize: 12, lineHeight: 1.5 }}>
                      Get the official SDES V3 extension from the Chrome Web Store to monitor and block distracting sites.
                    </p>
                    <button style={{
                      marginTop: 10, padding: "6px 12px", borderRadius: 6, background: "rgba(255,255,255,0.08)",
                      border: "1px solid rgba(255,255,255,0.15)", color: "#e2e8f0", fontSize: 11, fontWeight: 700, cursor: "pointer"
                    }} onClick={() => window.open("https://chrome.google.com", "_blank")}>
                      Open Web Store
                    </button>
                  </div>
                </div>

                <div style={{
                  background: "rgba(6,182,212,0.08)",
                  border: "1px solid rgba(6,182,212,0.2)",
                  padding: "16px",
                  borderRadius: 12,
                  display: "flex",
                  gap: 16,
                  alignItems: "flex-start"
                }}>
                  <div style={{ width: 32, height: 32, borderRadius: "50%", background: "rgba(6,182,212,0.15)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, marginTop: 4 }}>
                    <span style={{ color: "#06b6d4", fontWeight: 800, fontSize: 14 }}>2</span>
                  </div>
                  <div style={{ flex: 1 }}>
                    <h4 style={{ color: "#fff", fontSize: 14, fontWeight: 700, marginBottom: 4 }}>Verify Connection</h4>
                    <p style={{ color: "#94a3b8", fontSize: 12, lineHeight: 1.5, marginBottom: 12 }}>
                      Once installed and enabled, verify the connection to proceed to your dashboard.
                    </p>
                    
                    {extStatus === "idle" || extStatus === "error" ? (
                      <button 
                        onClick={handleVerifyExtension}
                        className="glass-btn"
                        style={{
                          width: "100%", padding: "10px", borderRadius: 8, background: "linear-gradient(135deg, rgba(6,182,212,0.2), rgba(168,85,247,0.2))",
                          border: "1px solid rgba(6,182,212,0.4)", color: "#fff", fontSize: 13, fontWeight: 700, cursor: "pointer",
                          display: "flex", alignItems: "center", justifyContent: "center", gap: 8
                        }}
                      >
                        Verify Extension <ArrowRight size={14} />
                      </button>
                    ) : extStatus === "checking" ? (
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, padding: "10px", background: "rgba(255,255,255,0.04)", borderRadius: 8, color: "#06b6d4", fontSize: 12, fontWeight: 700 }}>
                        <RefreshCw size={14} className="animate-spin" /> Checking connection...
                      </div>
                    ) : (
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, padding: "10px", background: "rgba(34,197,94,0.15)", border: "1px solid rgba(34,197,94,0.3)", borderRadius: 8, color: "#22c55e", fontSize: 13, fontWeight: 700 }}>
                        <CheckCircle size={16} /> OK Works!
                      </div>
                    )}

                    {extStatus === "error" && (
                      <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 10, color: "#ef4444", fontSize: 11, fontWeight: 600 }}>
                        <AlertTriangle size={12} /> Connection failed. Please enable the extension.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </FadeIn>
          )}

        </Glass>
      </FadeIn>
    </div>
  );
}
