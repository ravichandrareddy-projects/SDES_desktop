import { useState, useEffect } from "react";
import { Sparkles, Check, Monitor, Zap, Shield, ChevronRight, X } from "lucide-react";

interface WhatsNewModalProps {
  currentVersion?: string;
  onClose?: () => void;
  suppress?: boolean;
}

export default function WhatsNewModal({ currentVersion = "3.0.0", onClose, suppress = false }: WhatsNewModalProps) {
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    const lastSeen = localStorage.getItem("sdes_last_seen_version");
    if (lastSeen !== currentVersion) {
      setIsOpen(true);
    }
  }, [currentVersion]);

  const handleDismiss = () => {
    localStorage.setItem("sdes_last_seen_version", currentVersion);
    setIsOpen(false);
    onClose?.();
  };

  if (!isOpen || suppress) return null;

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 10005,
        background: "rgba(3, 7, 18, 0.78)",
        backdropFilter: "blur(14px)",
        WebkitBackdropFilter: "blur(14px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
      }}
    >
      <div
        style={{
          width: 420,
          background: "rgba(8, 13, 28, 0.95)",
          border: "1.5px solid rgba(6, 182, 212, 0.45)",
          borderRadius: 22,
          boxShadow: "0 20px 60px rgba(0,0,0,0.8), 0 0 36px rgba(6,182,212,0.18)",
          overflow: "hidden",
          position: "relative",
          animation: "sdes-slide-in-br 0.35s cubic-bezier(0.34, 1.56, 0.64, 1)",
        }}
      >
        {/* Subtle grid pattern background */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            pointerEvents: "none",
            backgroundImage: "linear-gradient(to bottom, rgba(6,182,212,0.03) 1px, transparent 1px), linear-gradient(to right, rgba(6,182,212,0.03) 1px, transparent 1px)",
            backgroundSize: "20px 20px",
          }}
        />

        {/* Top Gradient Banner */}
        <div
          style={{
            height: 4,
            width: "100%",
            background: "linear-gradient(90deg, #06b6d4, #8b5cf6, #22c55e)",
          }}
        />

        <div style={{ position: "relative", zIndex: 1, padding: "22px 24px" }}>
          {/* Header */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 18 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <div
                style={{
                  width: 42,
                  height: 42,
                  borderRadius: 14,
                  background: "linear-gradient(135deg, rgba(6,182,212,0.25), rgba(139,92,246,0.25))",
                  border: "1px solid rgba(6,182,212,0.4)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  boxShadow: "0 0 16px rgba(6,182,212,0.25)",
                }}
              >
                <Sparkles size={22} color="#06b6d4" />
              </div>
              <div>
                <div style={{ color: "#fff", fontSize: 17, fontWeight: 800, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.05em", lineHeight: 1.1 }}>
                  What's New in SDOES V3
                </div>
                <div style={{ color: "#06b6d4", fontSize: 11, fontWeight: 700, letterSpacing: "0.1em", marginTop: 2 }}>
                  RELEASE NOTES — V{currentVersion}
                </div>
              </div>
            </div>
            <button
              onClick={handleDismiss}
              style={{
                background: "rgba(255,255,255,0.06)",
                border: "1px solid rgba(255,255,255,0.1)",
                borderRadius: 8,
                width: 28,
                height: 28,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#64748b",
                cursor: "pointer",
                transition: "all 0.2s",
              }}
            >
              <X size={14} />
            </button>
          </div>

          {/* Highlights List */}
          <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 22 }}>
            {/* Item 1 */}
            <div
              style={{
                display: "flex",
                alignItems: "flex-start",
                gap: 12,
                padding: "10px 12px",
                background: "rgba(255,255,255,0.03)",
                border: "1px solid rgba(255,255,255,0.06)",
                borderRadius: 12,
              }}
            >
              <div style={{ width: 28, height: 28, borderRadius: 8, background: "rgba(6,182,212,0.12)", border: "1px solid rgba(6,182,212,0.25)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, marginTop: 2 }}>
                <Monitor size={15} color="#06b6d4" />
              </div>
              <div>
                <div style={{ color: "#e2e8f0", fontSize: 12, fontWeight: 700, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>
                  Responsive Laptop Scaling
                </div>
                <div style={{ color: "#94a3b8", fontSize: 11, marginTop: 2, lineHeight: 1.4, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>
                  Window dimensions auto-fit 14"/15" laptops and scaled displays perfectly without cutoff.
                </div>
              </div>
            </div>

            {/* Item 2 */}
            <div
              style={{
                display: "flex",
                alignItems: "flex-start",
                gap: 12,
                padding: "10px 12px",
                background: "rgba(255,255,255,0.03)",
                border: "1px solid rgba(255,255,255,0.06)",
                borderRadius: 12,
              }}
            >
              <div style={{ width: 28, height: 28, borderRadius: 8, background: "rgba(139,92,246,0.12)", border: "1px solid rgba(139,92,246,0.25)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, marginTop: 2 }}>
                <Zap size={15} color="#a855f7" />
              </div>
              <div>
                <div style={{ color: "#e2e8f0", fontSize: 12, fontWeight: 700, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>
                  In-App Seamless Auto Updates
                </div>
                <div style={{ color: "#94a3b8", fontSize: 11, marginTop: 2, lineHeight: 1.4, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>
                  Updates install directly inside the desktop app with automatic single-click relaunch.
                </div>
              </div>
            </div>

            {/* Item 3 */}
            <div
              style={{
                display: "flex",
                alignItems: "flex-start",
                gap: 12,
                padding: "10px 12px",
                background: "rgba(255,255,255,0.03)",
                border: "1px solid rgba(255,255,255,0.06)",
                borderRadius: 12,
              }}
            >
              <div style={{ width: 28, height: 28, borderRadius: 8, background: "rgba(34,197,94,0.12)", border: "1px solid rgba(34,197,94,0.25)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, marginTop: 2 }}>
                <Shield size={15} color="#22c55e" />
              </div>
              <div>
                <div style={{ color: "#e2e8f0", fontSize: 12, fontWeight: 700, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>
                  Guardian Engine & Security
                </div>
                <div style={{ color: "#94a3b8", fontSize: 11, marginTop: 2, lineHeight: 1.4, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>
                  Improved background enforcement stability and process discovery responsiveness.
                </div>
              </div>
            </div>
          </div>

          {/* Action Button */}
          <button
            onClick={handleDismiss}
            style={{
              width: "100%",
              padding: "11px 0",
              borderRadius: 12,
              background: "linear-gradient(135deg, rgba(6,182,212,0.3), rgba(139,92,246,0.3))",
              border: "1px solid rgba(6,182,212,0.5)",
              color: "#fff",
              fontSize: 13,
              fontWeight: 800,
              fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
              letterSpacing: "0.08em",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              boxShadow: "0 0 20px rgba(6,182,212,0.25)",
              transition: "all 0.2s ease",
            }}
          >
            <Check size={16} color="#06b6d4" /> Got It, Let's Focus!
          </button>
        </div>
      </div>
    </div>
  );
}
