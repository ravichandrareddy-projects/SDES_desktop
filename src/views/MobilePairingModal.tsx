import { useState, useEffect } from "react";
import { X, Smartphone, Shield, Check, Copy, Wifi, RefreshCw, KeyRound } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { QRCodeSVG } from "qrcode.react";
import {
  getMobilePairingInfo,
  getMobileConnectionStatus,
  type MobileConnectionStatus,
} from "../lib/tauriApi";

interface MobilePairingModalProps {
  onClose: () => void;
}

export default function MobilePairingModal({ onClose }: MobilePairingModalProps) {
  const [localIp, setLocalIp] = useState<string>("");
  const [candidateIps, setCandidateIps] = useState<string[]>([]);
  const [token, setToken] = useState<string>("");
  const [port, setPort] = useState<number>(4721);
  const [desktopName, setDesktopName] = useState<string>("SDES Desktop");
  const [copiedKey, setCopiedKey] = useState<"ip" | "token" | "uri" | null>(null);
  const [status, setStatus] = useState<MobileConnectionStatus>({
    connected: false,
    deviceName: null,
    lastSyncAgoSecs: null,
    blockingActive: false,
  });

  const loadInfo = async () => {
    try {
      const info = await getMobilePairingInfo();
      const ip = info.localIp || "127.0.0.1";
      setLocalIp(ip);
      setCandidateIps(info.candidateIps && info.candidateIps.length > 0 ? info.candidateIps : [ip]);
      setPort(info.port || 4721);
      setToken(info.token || "");
      if (info.desktopName) setDesktopName(info.desktopName);
    } catch (err) {
      console.error("Failed to get pairing info:", err);
      setLocalIp("127.0.0.1");
    }
  };

  useEffect(() => {
    void loadInfo();
    const poll = () => {
      getMobileConnectionStatus()
        .then(setStatus)
        .catch(() => {});
    };
    poll();
    const timer = setInterval(poll, 2000);
    return () => clearInterval(timer);
  }, []);

  const ipAddress = localIp ? `${localIp}:${port}` : `...:${port}`;
  // Canonical pairing URI supported by Android QR scanner (carries host, port, token, desktop name)
  const pairingUri =
    localIp && token
      ? `sdes://pair?host=${encodeURIComponent(localIp)}&port=${port}&token=${encodeURIComponent(token)}&name=${encodeURIComponent(desktopName)}`
      : "";

  const copyValue = (key: "ip" | "token" | "uri", value: string) => {
    if (!value) return;
    navigator.clipboard.writeText(value);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  return (
    <AnimatePresence>
      <div
        style={{
          position: "fixed",
          inset: 0,
          background: "rgba(3,7,18,0.82)",
          backdropFilter: "blur(12px)",
          WebkitBackdropFilter: "blur(12px)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          zIndex: 100000,
          padding: 16,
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
            width: 460,
            maxWidth: "94vw",
            background: "linear-gradient(155deg, rgba(15,23,42,0.92), rgba(7,11,24,0.96))",
            backdropFilter: "blur(24px)",
            border: `1px solid ${status.connected ? "rgba(34,197,94,0.45)" : "rgba(6,182,212,0.32)"}`,
            borderRadius: 24,
            overflow: "hidden",
            boxShadow:
              "0 28px 70px rgba(0,0,0,0.6), inset 0 1px 0 rgba(255,255,255,0.14)",
          }}
        >
          {/* Header */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "16px 20px",
              borderBottom: "1px solid rgba(255,255,255,0.08)",
              background: status.connected
                ? "linear-gradient(90deg, rgba(34,197,94,0.14), transparent)"
                : "linear-gradient(90deg, rgba(6,182,212,0.10), transparent)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <div
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 12,
                  background: status.connected ? "rgba(34,197,94,0.16)" : "rgba(6,182,212,0.14)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  border: `1px solid ${status.connected ? "rgba(34,197,94,0.4)" : "rgba(6,182,212,0.35)"}`,
                }}
              >
                <Smartphone size={19} color={status.connected ? "#22c55e" : "#22d3ee"} />
              </div>
              <div>
                <h3 style={{ margin: 0, color: "#fff", fontSize: 15, fontWeight: 800 }}>
                  SDES Mobile Companion
                </h3>
                <div
                  style={{
                    color: status.connected ? "#4ade80" : "#94a3b8",
                    fontSize: 11,
                    fontWeight: 600,
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  <span
                    style={{
                      width: 7,
                      height: 7,
                      borderRadius: "50%",
                      background: status.connected ? "#22c55e" : "#f59e0b",
                      display: "inline-block",
                    }}
                  />
                  {status.connected
                    ? `Connected: ${status.deviceName || "Android Phone"}${
                        status.lastSyncAgoSecs != null ? ` (${status.lastSyncAgoSecs}s ago)` : ""
                      }`
                    : "Waiting for Android companion on LAN…"}
                </div>
              </div>
            </div>
            <div style={{ display: "flex", gap: 6 }}>
              <button
                onClick={() => void loadInfo()}
                title="Refresh local network IP"
                style={{
                  background: "rgba(255,255,255,0.06)",
                  border: "1px solid rgba(255,255,255,0.10)",
                  borderRadius: 10,
                  width: 32,
                  height: 32,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "#94a3b8",
                  cursor: "pointer",
                }}
              >
                <RefreshCw size={14} />
              </button>
              <button
                onClick={onClose}
                style={{
                  background: "rgba(255,255,255,0.06)",
                  border: "1px solid rgba(255,255,255,0.10)",
                  borderRadius: 10,
                  width: 32,
                  height: 32,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "#94a3b8",
                  cursor: "pointer",
                }}
              >
                <X size={15} />
              </button>
            </div>
          </div>

          {/* Body */}
          <div style={{ padding: 22, display: "flex", flexDirection: "column", alignItems: "center", gap: 16 }}>
            <div style={{ textAlign: "center" }}>
              <h4 style={{ color: "#e2e8f0", margin: "0 0 6px 0", fontSize: 14 }}>
                Scan with SDES Android → Desktop Sync
              </h4>
              <p style={{ color: "#94a3b8", margin: 0, fontSize: 12, lineHeight: 1.5 }}>
                Connect both PC and phone to the same Wi-Fi. Scanning pairs instantly with your secure LAN token.
              </p>
            </div>

            {/* Candidate IP switcher if multiple adapters exist */}
            {candidateIps.length > 1 && (
              <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", justifyContent: "center" }}>
                <span style={{ color: "#94a3b8", fontSize: 10, fontWeight: 700 }}>LAN IP:</span>
                {candidateIps.map((ip) => (
                  <button
                    key={ip}
                    onClick={() => setLocalIp(ip)}
                    style={{
                      padding: "4px 10px",
                      borderRadius: 999,
                      fontSize: 11,
                      fontFamily: "monospace",
                      cursor: "pointer",
                      background: ip === localIp ? "rgba(6,182,212,0.22)" : "rgba(255,255,255,0.05)",
                      border: `1px solid ${ip === localIp ? "#22d3ee" : "rgba(255,255,255,0.12)"}`,
                      color: ip === localIp ? "#22d3ee" : "#cbd5e1",
                    }}
                  >
                    {ip}
                  </button>
                ))}
              </div>
            )}

            {/* Local QR Code */}
            <div
              style={{
                background: "#fff",
                padding: 14,
                borderRadius: 18,
                boxShadow: "0 0 28px rgba(6,182,212,0.22)",
                border: "4px solid rgba(6,182,212,0.25)",
              }}
            >
              {pairingUri ? (
                <QRCodeSVG value={pairingUri} size={172} bgColor="#ffffff" fgColor="#0f172a" level="M" />
              ) : (
                <div style={{ width: 172, height: 172, display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <div
                    style={{
                      width: 28,
                      height: 28,
                      border: "3px solid rgba(6,182,212,0.3)",
                      borderTopColor: "#22d3ee",
                      borderRadius: "50%",
                      animation: "spin 1s linear infinite",
                    }}
                  />
                </div>
              )}
            </div>

            {/* Manual Entry: IP + Token */}
            <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: 8 }}>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  background: "rgba(0,0,0,0.32)",
                  border: "1px solid rgba(255,255,255,0.10)",
                  borderRadius: 12,
                  padding: "8px 12px",
                }}
              >
                <Wifi size={14} color="#22d3ee" />
                <span style={{ color: "#94a3b8", fontSize: 10, fontWeight: 700, width: 54 }}>ADDRESS</span>
                <code style={{ flex: 1, color: "#22d3ee", fontSize: 13, fontWeight: 700, fontFamily: "monospace" }}>
                  {ipAddress}
                </code>
                <button
                  onClick={() => copyValue("ip", ipAddress)}
                  style={{
                    background: "rgba(6,182,212,0.14)",
                    border: "1px solid rgba(6,182,212,0.3)",
                    borderRadius: 8,
                    width: 28,
                    height: 28,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    color: copiedKey === "ip" ? "#22c55e" : "#22d3ee",
                    cursor: "pointer",
                  }}
                >
                  {copiedKey === "ip" ? <Check size={13} /> : <Copy size={13} />}
                </button>
              </div>

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  background: "rgba(0,0,0,0.32)",
                  border: "1px solid rgba(255,255,255,0.10)",
                  borderRadius: 12,
                  padding: "8px 12px",
                }}
              >
                <KeyRound size={14} color="#a78bfa" />
                <span style={{ color: "#94a3b8", fontSize: 10, fontWeight: 700, width: 54 }}>TOKEN</span>
                <code
                  style={{
                    flex: 1,
                    color: "#c4b5fd",
                    fontSize: 12,
                    fontWeight: 700,
                    fontFamily: "monospace",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {token || "Loading…"}
                </code>
                <button
                  onClick={() => copyValue("token", token)}
                  style={{
                    background: "rgba(139,92,246,0.14)",
                    border: "1px solid rgba(139,92,246,0.3)",
                    borderRadius: 8,
                    width: 28,
                    height: 28,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    color: copiedKey === "token" ? "#22c55e" : "#c4b5fd",
                    cursor: "pointer",
                  }}
                >
                  {copiedKey === "token" ? <Check size={13} /> : <Copy size={13} />}
                </button>
              </div>
            </div>

            {/* Firewall / LAN Tip */}
            <div
              style={{
                display: "flex",
                alignItems: "flex-start",
                gap: 8,
                background: "rgba(234,179,8,0.07)",
                border: "1px solid rgba(234,179,8,0.22)",
                borderRadius: 12,
                padding: "9px 12px",
                width: "100%",
              }}
            >
              <Shield size={15} color="#eab308" style={{ flexShrink: 0, marginTop: 1 }} />
              <div style={{ color: "#fef08a", fontSize: 11, lineHeight: 1.45 }}>
                Local Wi-Fi sync on TCP port <strong>{port}</strong>. If your phone can't reach this PC, allow{" "}
                <strong>SDES (port {port})</strong> on your Private network in Windows Defender / Linux UFW firewall.
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
