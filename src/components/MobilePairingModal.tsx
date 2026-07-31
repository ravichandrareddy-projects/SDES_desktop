import { useState, useEffect, useRef } from "react";
import { X, Smartphone, Wifi, WifiOff, Copy, Check } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { getLocalIp } from "../lib/tauriApi";

interface MobilePairingModalProps {
  onClose: () => void;
}

const WEB_ENFORCER_PORT = 4721;

export default function MobilePairingModal({ onClose }: MobilePairingModalProps) {
  const [localIp, setLocalIp] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const loadIp = async () => {
    try {
      const ip = await getLocalIp();
      setLocalIp(ip);
      setError(null);
    } catch (e) {
      setError("Could not detect local IP. Make sure you are connected to a network.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadIp();
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, []);

  const pairingAddress = localIp ? `${localIp}:${WEB_ENFORCER_PORT}` : null;

  const handleCopy = () => {
    if (!pairingAddress) return;
    navigator.clipboard.writeText(pairingAddress).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  const handleBackdrop = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.target === e.currentTarget) onClose();
  };

  return (
    <div
      onClick={handleBackdrop}
      style={{
        position: "fixed", inset: 0, zIndex: 99999,
        display: "flex", alignItems: "center", justifyContent: "center",
        background: "rgba(0,0,0,0.75)", backdropFilter: "blur(10px)",
        WebkitBackdropFilter: "blur(10px)",
      }}
    >
      <div style={{
        width: 420, borderRadius: 20,
        background: "linear-gradient(145deg, rgba(8,15,35,0.95), rgba(3,7,18,0.98))",
        backdropFilter: "blur(40px)",
        border: "1px solid rgba(255,255,255,0.1)",
        boxShadow: "0 32px 100px rgba(0,0,0,0.7), 0 0 60px rgba(6,182,212,0.08), inset 0 1px 0 rgba(255,255,255,0.08)",
        overflow: "hidden",
      }}>
        {/* Header */}
        <div style={{
          display: "flex", alignItems: "center", justifyContent: "space-between",
          padding: "18px 20px",
          borderBottom: "1px solid rgba(255,255,255,0.06)",
          background: "linear-gradient(90deg, rgba(6,182,212,0.06), transparent)",
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{
              width: 32, height: 32, borderRadius: 8,
              background: "linear-gradient(135deg, rgba(6,182,212,0.2), rgba(139,92,246,0.15))",
              border: "1px solid rgba(6,182,212,0.4)",
              display: "flex", alignItems: "center", justifyContent: "center",
              boxShadow: "0 0 12px rgba(6,182,212,0.2)",
            }}>
              <Smartphone size={16} color="#06b6d4" />
            </div>
            <div>
              <div style={{
                color: "#06b6d4", fontSize: 12, fontWeight: 800,
                letterSpacing: "0.1em", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
              }}>
                MOBILE COMPANION PAIRING
              </div>
              <div style={{ color: "#64748b", fontSize: 10, marginTop: 1 }}>
                Scan to connect your Android phone
              </div>
            </div>
          </div>
          <button
            onClick={onClose}
            style={{
              width: 28, height: 28, borderRadius: 6,
              background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)",
              cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center",
              color: "#64748b", transition: "all 0.15s",
            }}
            onMouseEnter={e => { e.currentTarget.style.background = "rgba(239,68,68,0.1)"; e.currentTarget.style.color = "#ef4444"; }}
            onMouseLeave={e => { e.currentTarget.style.background = "rgba(255,255,255,0.04)"; e.currentTarget.style.color = "#64748b"; }}
          >
            <X size={14} />
          </button>
        </div>

        {/* Body */}
        <div style={{ padding: "24px 24px 20px" }}>
          {loading ? (
            <div style={{ textAlign: "center", padding: "40px 0" }}>
              <div style={{
                width: 40, height: 40, borderRadius: "50%",
                border: "2px solid rgba(6,182,212,0.2)",
                borderTopColor: "#06b6d4",
                animation: "spin 1s linear infinite",
                margin: "0 auto 12px",
              }} />
              <p style={{ color: "#64748b", fontSize: 12 }}>Detecting local IP address…</p>
              <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
            </div>
          ) : error ? (
            <div style={{
              textAlign: "center", padding: "32px 0",
              color: "#f87171", fontSize: 12,
            }}>
              <WifiOff size={32} color="#ef4444" style={{ margin: "0 auto 12px", display: "block" }} />
              <p style={{ lineHeight: 1.7 }}>{error}</p>
              <button
                onClick={loadIp}
                style={{
                  marginTop: 16, padding: "6px 16px", borderRadius: 8,
                  background: "rgba(6,182,212,0.1)", border: "1px solid rgba(6,182,212,0.3)",
                  color: "#06b6d4", fontSize: 11, fontWeight: 700, cursor: "pointer",
                  letterSpacing: "0.06em",
                }}
              >
                Retry
              </button>
            </div>
          ) : (
            <>
              {/* Steps */}
              <div style={{ marginBottom: 20 }}>
                {[
                  "Open the SDES Mobile app on your phone",
                  'Tap "Enter IP Manually" or scan this QR code',
                  "The app will connect automatically",
                ].map((step, i) => (
                  <div key={i} style={{
                    display: "flex", alignItems: "flex-start", gap: 10, marginBottom: 8,
                  }}>
                    <div style={{
                      width: 20, height: 20, borderRadius: "50%", flexShrink: 0,
                      background: "rgba(6,182,212,0.12)", border: "1px solid rgba(6,182,212,0.3)",
                      display: "flex", alignItems: "center", justifyContent: "center",
                      color: "#06b6d4", fontSize: 10, fontWeight: 800,
                    }}>{i + 1}</div>
                    <span style={{ color: "#94a3b8", fontSize: 11, lineHeight: 1.6, paddingTop: 2 }}>{step}</span>
                  </div>
                ))}
              </div>

              {/* QR Code */}
              <div style={{
                display: "flex", flexDirection: "column", alignItems: "center",
                padding: "20px",
                background: "rgba(255,255,255,0.02)",
                borderRadius: 16,
                border: "1px solid rgba(255,255,255,0.06)",
              }}>
                <div style={{
                  padding: 16, borderRadius: 12,
                  background: "#fff",
                  boxShadow: "0 0 40px rgba(6,182,212,0.2)",
                }}>
                  <QRCodeSVG
                    value={pairingAddress!}
                    size={160}
                    bgColor="#ffffff"
                    fgColor="#030712"
                    level="M"
                  />
                </div>

                <div style={{
                  display: "flex", alignItems: "center", gap: 8, marginTop: 16,
                  padding: "8px 14px", borderRadius: 8,
                  background: "rgba(6,182,212,0.06)", border: "1px solid rgba(6,182,212,0.2)",
                }}>
                  <Wifi size={13} color="#06b6d4" />
                  <span style={{
                    color: "#06b6d4", fontSize: 13, fontWeight: 700,
                    fontFamily: "var(--app-font, 'Share Tech Mono', monospace)",
                    letterSpacing: "0.08em",
                  }}>
                    {pairingAddress}
                  </span>
                  <button
                    onClick={handleCopy}
                    title="Copy to clipboard"
                    style={{
                      width: 22, height: 22, borderRadius: 5,
                      background: "rgba(6,182,212,0.1)", border: "none",
                      cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center",
                      color: copied ? "#22c55e" : "#06b6d4", transition: "all 0.2s",
                    }}
                  >
                    {copied ? <Check size={12} /> : <Copy size={11} />}
                  </button>
                </div>
              </div>

              {/* Warning */}
              <div style={{
                marginTop: 16, padding: "10px 14px", borderRadius: 10,
                background: "rgba(234,179,8,0.06)", border: "1px solid rgba(234,179,8,0.2)",
                display: "flex", alignItems: "flex-start", gap: 10,
              }}>
                <span style={{ fontSize: 14, marginTop: 1 }}>⚠️</span>
                <p style={{ color: "#fbbf24", fontSize: 10, lineHeight: 1.7, fontWeight: 600 }}>
                  The PC and phone must be on the same Wi-Fi network.
                  You cannot start a Focus Session unless the mobile app is actively connected.
                </p>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
