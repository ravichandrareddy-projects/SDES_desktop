import { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { XIcon, Smartphone, Shield, Check, Copy } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

interface MobilePairingModalProps {
  onClose: () => void;
}

export default function MobilePairingModal({ onClose }: MobilePairingModalProps) {
  const [localIp, setLocalIp] = useState<string>("");
  const [copied, setCopied] = useState(false);
  const port = 4721;

  useEffect(() => {
    invoke<string>("get_local_ip")
      .then(setLocalIp)
      .catch((err) => {
        console.error("Failed to get local IP:", err);
        setLocalIp("127.0.0.1"); // fallback
      });
  }, []);

  const ipAddress = localIp ? `${localIp}:${port}` : `...:${port}`;

  const handleCopy = () => {
    navigator.clipboard.writeText(ipAddress);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <AnimatePresence>
      <div
        style={{
          position: "fixed", inset: 0,
          background: "rgba(3,7,18,0.85)", backdropFilter: "blur(8px)",
          display: "flex", alignItems: "center", justifyContent: "center",
          zIndex: 100000,
        }}
        onClick={onClose}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 10 }}
          transition={{ duration: 0.2 }}
          onClick={(e) => e.stopPropagation()}
          style={{
            width: 440,
            background: "rgba(15,23,42,0.95)",
            border: "1px solid rgba(34,197,94,0.3)",
            borderRadius: 20,
            overflow: "hidden",
            boxShadow: "0 25px 50px -12px rgba(0,0,0,0.5), 0 0 0 1px rgba(255,255,255,0.05)",
          }}
        >
          {/* Header */}
          <div style={{
            display: "flex", alignItems: "center", justifyContent: "space-between",
            padding: "16px 20px", borderBottom: "1px solid rgba(255,255,255,0.05)",
            background: "rgba(34,197,94,0.05)"
          }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <div style={{
                width: 36, height: 36, borderRadius: 10,
                background: "rgba(34,197,94,0.1)",
                display: "flex", alignItems: "center", justifyContent: "center",
                border: "1px solid rgba(34,197,94,0.2)"
              }}>
                <Smartphone size={20} color="#22c55e" />
              </div>
              <div>
                <h3 style={{ margin: 0, color: "#fff", fontSize: 15, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", fontWeight: 800 }}>SDES Mobile Companion</h3>
                <div style={{ color: "#94a3b8", fontSize: 11, fontWeight: 600 }}>Pair your Android device</div>
              </div>
            </div>
            <button
              onClick={onClose}
              style={{
                background: "rgba(255,255,255,0.05)", border: "none", borderRadius: 8,
                width: 32, height: 32, display: "flex", alignItems: "center", justifyContent: "center",
                color: "#94a3b8", cursor: "pointer", transition: "all 0.2s"
              }}
              onMouseEnter={e => { e.currentTarget.style.background = "rgba(239,68,68,0.1)"; e.currentTarget.style.color = "#ef4444"; }}
              onMouseLeave={e => { e.currentTarget.style.background = "rgba(255,255,255,0.05)"; e.currentTarget.style.color = "#94a3b8"; }}
            >
              <XIcon size={16} />
            </button>
          </div>

          {/* Body */}
          <div style={{ padding: 24, display: "flex", flexDirection: "column", alignItems: "center", gap: 24 }}>
            
            <div style={{ textAlign: "center" }}>
              <h4 style={{ color: "#e2e8f0", margin: "0 0 8px 0", fontSize: 14 }}>Scan with the SDES Android App</h4>
              <p style={{ color: "#94a3b8", margin: 0, fontSize: 12, lineHeight: 1.5 }}>
                Ensure both your PC and your phone are connected to the same Wi-Fi network. Scanning this QR code will sync your strict focus sessions.
              </p>
            </div>

            {/* QR Code Container */}
            <div style={{
              background: "#fff", padding: 16, borderRadius: 16,
              boxShadow: "0 0 20px rgba(34,197,94,0.2)",
              border: "4px solid rgba(34,197,94,0.2)",
            }}>
              {localIp ? (
                <img
                  src={`https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(ipAddress)}&color=0f172a`}
                  alt="Pairing QR Code"
                  width={180} height={180}
                  style={{ display: "block" }}
                />
              ) : (
                <div style={{ width: 180, height: 180, display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <div className="spinner" style={{ width: 30, height: 30, border: "3px solid rgba(34,197,94,0.3)", borderTopColor: "#22c55e", borderRadius: "50%", animation: "spin 1s linear infinite" }} />
                </div>
              )}
            </div>

            {/* Manual Entry */}
            <div style={{ width: "100%" }}>
              <div style={{ color: "#94a3b8", fontSize: 11, marginBottom: 6, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em" }}>Manual Entry Address</div>
              <div style={{
                display: "flex", alignItems: "center", gap: 8,
                background: "rgba(0,0,0,0.3)", border: "1px solid rgba(255,255,255,0.08)",
                borderRadius: 10, padding: "8px 12px"
              }}>
                <code style={{ flex: 1, color: "#22c55e", fontSize: 15, fontWeight: 700, fontFamily: "monospace" }}>
                  {ipAddress}
                </code>
                <button
                  onClick={handleCopy}
                  style={{
                    background: "rgba(34,197,94,0.1)", border: "1px solid rgba(34,197,94,0.2)", borderRadius: 6,
                    width: 28, height: 28, display: "flex", alignItems: "center", justifyContent: "center",
                    color: "#22c55e", cursor: "pointer", transition: "all 0.2s"
                  }}
                  title="Copy to clipboard"
                >
                  {copied ? <Check size={14} /> : <Copy size={14} />}
                </button>
              </div>
            </div>

            {/* Security Notice */}
            <div style={{ display: "flex", alignItems: "center", gap: 8, background: "rgba(234,179,8,0.05)", border: "1px solid rgba(234,179,8,0.2)", borderRadius: 8, padding: "10px 14px", width: "100%" }}>
              <Shield size={16} color="#eab308" style={{ flexShrink: 0 }} />
              <div style={{ color: "#fef08a", fontSize: 11, lineHeight: 1.4 }}>
                This is a local connection. Your phone must remain on this network to enforce blocking correctly. If it disconnects during a session, a 5-minute grace period begins before total lockdown.
              </div>
            </div>

          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
