import { useState, useEffect } from "react";
import {
  X,
  Smartphone,
  Shield,
  ShieldCheck,
  ShieldAlert,
  Check,
  Copy,
  Wifi,
  Cloud,
  RefreshCw,
  KeyRound,
  Mail,
  Lock,
  LogOut,
  FileCode2,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { QRCodeSVG } from "qrcode.react";
import { toast } from "sonner";
import {
  getMobilePairingInfo,
  getMobileConnectionStatus,
  type MobileConnectionStatus,
} from "../lib/tauriApi";
import {
  MASTER_CONFIG_HINT_PATH,
  parseFirebaseConfigSnippet,
  saveRuntimeFirebaseConfig,
} from "../lib/firebaseConfig";
import { firebaseCloudSync, useFirebaseCloudSync } from "../lib/firebaseAuthSync";
import { setEcosystemMode } from "../lib/deviceMode";

interface MobilePairingModalProps {
  onClose: () => void;
}

export default function MobilePairingModal({ onClose }: MobilePairingModalProps) {
  const [mode, setMode] = useState<"lan" | "cloud">("lan");
  const [localIp, setLocalIp] = useState<string>("");
  const [candidateIps, setCandidateIps] = useState<string[]>([]);
  const [token, setToken] = useState<string>("");
  const [port, setPort] = useState<number>(4721);
  const [desktopName, setDesktopName] = useState<string>("SDOES Desktop");
  const [copiedKey, setCopiedKey] = useState<"ip" | "token" | "uri" | "cfgpath" | null>(null);
  const [status, setStatus] = useState<MobileConnectionStatus>({
    connected: false,
    deviceName: null,
    lastSyncAgoSecs: null,
    blockingActive: false,
  });

  // Cloud Auth state
  const cloud = useFirebaseCloudSync();
  const [authTab, setAuthTab] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [configSnippet, setConfigSnippet] = useState("");
  const [showConfigPaste, setShowConfigPaste] = useState(false);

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
    // Opening the pairing dialog means the user wants the Desktop + Mobile workflow.
    setEcosystemMode("desktop_and_mobile");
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

  const isEitherConnected = status.connected || Boolean(cloud.connectedMobilePeer);
  const ipAddress = localIp ? `${localIp}:${port}` : `...:${port}`;
  const pairingUri =
    localIp && token
      ? `sdes://pair?host=${encodeURIComponent(localIp)}&port=${port}&token=${encodeURIComponent(token)}&name=${encodeURIComponent(desktopName)}`
      : "";

  const copyValue = (key: "ip" | "token" | "uri" | "cfgpath", value: string) => {
    if (!value) return;
    navigator.clipboard.writeText(value);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleSaveSnippet = () => {
    const parsed = parseFirebaseConfigSnippet(configSnippet);
    if (!parsed) {
      toast.error("Could not find apiKey and projectId. Paste your Firebase Web App config JSON or JS snippet.");
      return;
    }
    saveRuntimeFirebaseConfig(parsed);
    firebaseCloudSync.reloadConfig();
    setShowConfigPaste(false);
    setConfigSnippet("");
    toast.success(`Firebase connected (${parsed.projectId})!`);
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || password.length < 6) {
      toast.error("Enter a valid email (e.g. your Gmail) and a password of at least 6 characters.");
      return;
    }
    try {
      if (authTab === "signup") {
        await firebaseCloudSync.signUpWithEmail(email, password, displayName);
        toast.success("Account created & cloud sync activated!");
      } else {
        await firebaseCloudSync.signInWithEmail(email, password);
        toast.success("Signed in! Listening for your verified Android companion…");
      }
      setPassword("");
    } catch (err: any) {
      toast.error(err?.message || "Authentication failed.");
    }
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
            width: 500,
            maxWidth: "95vw",
            maxHeight: "90vh",
            overflowY: "auto",
            background: "linear-gradient(155deg, rgba(15,23,42,0.94), rgba(7,11,24,0.97))",
            backdropFilter: "blur(24px)",
            border: `1px solid ${isEitherConnected ? "rgba(34,197,94,0.45)" : "rgba(6,182,212,0.32)"}`,
            borderRadius: 24,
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
              background: isEitherConnected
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
                  background: isEitherConnected ? "rgba(34,197,94,0.16)" : "rgba(6,182,212,0.14)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  border: `1px solid ${isEitherConnected ? "rgba(34,197,94,0.4)" : "rgba(6,182,212,0.35)"}`,
                }}
              >
                <Smartphone size={19} color={isEitherConnected ? "#22c55e" : "#22d3ee"} />
              </div>
              <div>
                <h3 style={{ margin: 0, color: "#fff", fontSize: 15, fontWeight: 800 }}>
                  SDOES Mobile Companion
                </h3>
                <div
                  style={{
                    color: isEitherConnected ? "#4ade80" : "#94a3b8",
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
                      background: isEitherConnected ? "#22c55e" : "#f59e0b",
                      display: "inline-block",
                    }}
                  />
                  {status.connected
                    ? `LAN Connected: ${status.deviceName || "Android Phone"}${
                        status.lastSyncAgoSecs != null ? ` (${status.lastSyncAgoSecs}s ago)` : ""
                      }`
                    : cloud.connectedMobilePeer
                      ? `Cloud Verified: ${cloud.connectedMobilePeer.deviceName} (${cloud.connectedMobilePeer.lastSeenAgoSecs}s ago)`
                      : "Pair via Option 1 (Wi-Fi LAN) or Option 2 (Same-Gmail Cloud)"}
                </div>
              </div>
            </div>
            <div style={{ display: "flex", gap: 6 }}>
              <button
                onClick={() => {
                  void loadInfo();
                  void firebaseCloudSync.syncNow();
                }}
                title="Refresh LAN IP & Cloud status"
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

          {/* Dual Pairing Mode Switcher */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: 8,
              padding: "14px 20px 0",
            }}
          >
            <button
              onClick={() => setMode("lan")}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 7,
                padding: "10px 12px",
                borderRadius: 14,
                cursor: "pointer",
                fontWeight: 700,
                fontSize: 12,
                background:
                  mode === "lan"
                    ? "linear-gradient(135deg, rgba(6,182,212,0.22), rgba(59,130,246,0.16))"
                    : "rgba(255,255,255,0.04)",
                border: `1px solid ${mode === "lan" ? "rgba(34,211,238,0.55)" : "rgba(255,255,255,0.10)"}`,
                color: mode === "lan" ? "#22d3ee" : "#94a3b8",
              }}
            >
              <Wifi size={15} />
              Option 1: Wi-Fi LAN
            </button>
            <button
              onClick={() => setMode("cloud")}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 7,
                padding: "10px 12px",
                borderRadius: 14,
                cursor: "pointer",
                fontWeight: 700,
                fontSize: 12,
                background:
                  mode === "cloud"
                    ? "linear-gradient(135deg, rgba(139,92,246,0.25), rgba(6,182,212,0.16))"
                    : "rgba(255,255,255,0.04)",
                border: `1px solid ${mode === "cloud" ? "rgba(167,139,250,0.55)" : "rgba(255,255,255,0.10)"}`,
                color: mode === "cloud" ? "#c4b5fd" : "#94a3b8",
              }}
            >
              <Cloud size={15} />
              Option 2: Cloud Login
            </button>
          </div>

          {/* Body */}
          {mode === "lan" ? (
            <div style={{ padding: 22, display: "flex", flexDirection: "column", alignItems: "center", gap: 16 }}>
              <div style={{ textAlign: "center" }}>
                <h4 style={{ color: "#e2e8f0", margin: "0 0 6px 0", fontSize: 14 }}>
                  Scan with SDOES Android → Desktop Sync
                </h4>
                <p style={{ color: "#94a3b8", margin: 0, fontSize: 12, lineHeight: 1.5 }}>
                  Connect both PC and phone to the same Wi-Fi. Scanning pairs instantly with your secure LAN token.
                </p>
              </div>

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
                  <strong>SDOES (port {port})</strong> on your Private network in Windows Defender / Linux UFW firewall.
                </div>
              </div>
            </div>
          ) : (
            <div style={{ padding: 22, display: "flex", flexDirection: "column", gap: 14 }}>
              {/* Firebase Setup Status Banner */}
              {!cloud.configured ? (
                <div
                  style={{
                    background: "rgba(245,158,11,0.09)",
                    border: "1px solid rgba(245,158,11,0.35)",
                    borderRadius: 16,
                    padding: 14,
                    display: "flex",
                    flexDirection: "column",
                    gap: 10,
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 8, color: "#fde68a", fontWeight: 700, fontSize: 13 }}>
                    <FileCode2 size={16} color="#f59e0b" />
                    Paste Your Firebase API Keys Once
                  </div>
                  <p style={{ margin: 0, color: "#cbd5e1", fontSize: 11.5, lineHeight: 1.5 }}>
                    Open your centralized config file below, paste your Firebase Web App keys, and run{" "}
                    <code style={{ color: "#22d3ee" }}>.\apply_firebase_config.ps1</code> to sync both Desktop & Android — or paste the config JSON directly right here:
                  </p>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      background: "rgba(0,0,0,0.36)",
                      borderRadius: 10,
                      padding: "7px 10px",
                      border: "1px solid rgba(255,255,255,0.10)",
                    }}
                  >
                    <code style={{ flex: 1, color: "#67e8f9", fontSize: 11, wordBreak: "break-all" }}>
                      {MASTER_CONFIG_HINT_PATH}
                    </code>
                    <button
                      onClick={() => copyValue("cfgpath", MASTER_CONFIG_HINT_PATH)}
                      style={{
                        background: "rgba(6,182,212,0.16)",
                        border: "1px solid rgba(6,182,212,0.35)",
                        borderRadius: 8,
                        padding: "5px 8px",
                        color: copiedKey === "cfgpath" ? "#22c55e" : "#22d3ee",
                        fontSize: 11,
                        fontWeight: 700,
                        cursor: "pointer",
                        display: "flex",
                        alignItems: "center",
                        gap: 4,
                      }}
                    >
                      {copiedKey === "cfgpath" ? <Check size={12} /> : <Copy size={12} />}
                      Path
                    </button>
                  </div>

                  <button
                    onClick={() => setShowConfigPaste((v) => !v)}
                    style={{
                      background: "rgba(139,92,246,0.18)",
                      border: "1px solid rgba(139,92,246,0.4)",
                      borderRadius: 10,
                      padding: "8px 12px",
                      color: "#ddd6fe",
                      fontSize: 12,
                      fontWeight: 700,
                      cursor: "pointer",
                    }}
                  >
                    {showConfigPaste ? "Hide Direct Paste Box" : "Paste Firebase Config Snippet Here Now"}
                  </button>

                  {showConfigPaste && (
                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      <textarea
                        value={configSnippet}
                        onChange={(e) => setConfigSnippet(e.target.value)}
                        rows={5}
                        placeholder='Paste Firebase Console JS snippet or JSON with "apiKey" and "projectId"...'
                        style={{
                          width: "100%",
                          background: "rgba(0,0,0,0.45)",
                          border: "1px solid rgba(139,92,246,0.35)",
                          borderRadius: 12,
                          padding: 10,
                          color: "#e2e8f0",
                          fontSize: 11,
                          fontFamily: "monospace",
                          resize: "vertical",
                        }}
                      />
                      <button
                        onClick={handleSaveSnippet}
                        style={{
                          background: "linear-gradient(135deg, #06b6d4, #8b5cf6)",
                          border: "none",
                          borderRadius: 10,
                          padding: "9px 14px",
                          color: "#fff",
                          fontWeight: 700,
                          fontSize: 12,
                          cursor: "pointer",
                        }}
                      >
                        Activate Firebase Keys
                      </button>
                    </div>
                  )}
                </div>
              ) : !cloud.user ? (
                /* Signed-out Firebase Auth Card */
                <form onSubmit={handleAuthSubmit} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  <div style={{ textAlign: "center" }}>
                    <h4 style={{ color: "#e2e8f0", margin: "0 0 4px", fontSize: 14 }}>
                      Sign in with the Same Gmail / Account on Both Devices
                    </h4>
                    <p style={{ color: "#94a3b8", margin: 0, fontSize: 11.5 }}>
                      Project: <code style={{ color: "#22d3ee" }}>{cloud.projectId}</code> • Auto-links Laptop & Verified Android Phone anywhere + tracks Firebase Analytics.
                    </p>
                  </div>

                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                    <button
                      type="button"
                      onClick={() => setAuthTab("signin")}
                      style={{
                        padding: "7px",
                        borderRadius: 10,
                        border: `1px solid ${authTab === "signin" ? "#22d3ee" : "rgba(255,255,255,0.10)"}`,
                        background: authTab === "signin" ? "rgba(6,182,212,0.16)" : "transparent",
                        color: authTab === "signin" ? "#22d3ee" : "#94a3b8",
                        fontSize: 12,
                        fontWeight: 700,
                        cursor: "pointer",
                      }}
                    >
                      Sign In
                    </button>
                    <button
                      type="button"
                      onClick={() => setAuthTab("signup")}
                      style={{
                        padding: "7px",
                        borderRadius: 10,
                        border: `1px solid ${authTab === "signup" ? "#a78bfa" : "rgba(255,255,255,0.10)"}`,
                        background: authTab === "signup" ? "rgba(139,92,246,0.16)" : "transparent",
                        color: authTab === "signup" ? "#c4b5fd" : "#94a3b8",
                        fontSize: 12,
                        fontWeight: 700,
                        cursor: "pointer",
                      }}
                    >
                      Create Account
                    </button>
                  </div>

                  {authTab === "signup" && (
                    <input
                      type="text"
                      placeholder="Display Name (e.g. Ravi)"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      style={{
                        background: "rgba(0,0,0,0.36)",
                        border: "1px solid rgba(255,255,255,0.14)",
                        borderRadius: 12,
                        padding: "10px 12px",
                        color: "#f8fafc",
                        fontSize: 13,
                      }}
                    />
                  )}

                  <div style={{ position: "relative" }}>
                    <Mail
                      size={14}
                      color="#94a3b8"
                      style={{ position: "absolute", left: 12, top: 13 }}
                    />
                    <input
                      type="email"
                      required
                      placeholder="Gmail or Email address"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      style={{
                        width: "100%",
                        boxSizing: "border-box",
                        background: "rgba(0,0,0,0.36)",
                        border: "1px solid rgba(255,255,255,0.14)",
                        borderRadius: 12,
                        padding: "10px 12px 10px 36px",
                        color: "#f8fafc",
                        fontSize: 13,
                      }}
                    />
                  </div>

                  <div style={{ position: "relative" }}>
                    <Lock
                      size={14}
                      color="#94a3b8"
                      style={{ position: "absolute", left: 12, top: 13 }}
                    />
                    <input
                      type="password"
                      required
                      minLength={6}
                      placeholder="Password (min 6 chars)"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      style={{
                        width: "100%",
                        boxSizing: "border-box",
                        background: "rgba(0,0,0,0.36)",
                        border: "1px solid rgba(255,255,255,0.14)",
                        borderRadius: 12,
                        padding: "10px 12px 10px 36px",
                        color: "#f8fafc",
                        fontSize: 13,
                      }}
                    />
                  </div>

                  {cloud.cloudError && (
                    <div style={{ color: "#fda4af", fontSize: 11.5 }}>{cloud.cloudError}</div>
                  )}

                  <button
                    type="submit"
                    disabled={cloud.authLoading}
                    style={{
                      background: "linear-gradient(135deg, #06b6d4, #8b5cf6)",
                      border: "none",
                      borderRadius: 12,
                      padding: "11px 16px",
                      color: "#fff",
                      fontWeight: 800,
                      fontSize: 13,
                      cursor: cloud.authLoading ? "wait" : "pointer",
                    }}
                  >
                    {cloud.authLoading
                      ? "Connecting to Firebase…"
                      : authTab === "signup"
                        ? "Create SDOES Cloud Account"
                        : "Sign In & Auto-Pair Devices"}
                  </button>
                </form>
              ) : (
                /* Signed-in Cloud Sync & Genuine Mobile Verification Card */
                <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      background: "rgba(6,182,212,0.10)",
                      border: "1px solid rgba(6,182,212,0.28)",
                      borderRadius: 14,
                      padding: "12px 14px",
                    }}
                  >
                    <div>
                      <div style={{ color: "#f8fafc", fontSize: 13, fontWeight: 800 }}>
                        {cloud.user.displayName}
                      </div>
                      <div style={{ color: "#67e8f9", fontSize: 11.5 }}>{cloud.user.email}</div>
                    </div>
                    <button
                      onClick={() => firebaseCloudSync.signOut()}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 5,
                        background: "rgba(239,68,68,0.14)",
                        border: "1px solid rgba(239,68,68,0.35)",
                        borderRadius: 10,
                        padding: "6px 10px",
                        color: "#fca5a5",
                        fontSize: 11,
                        fontWeight: 700,
                        cursor: "pointer",
                      }}
                    >
                      <LogOut size={13} />
                      Sign Out
                    </button>
                  </div>

                  {/* Verified Mobile Peer List */}
                  <div style={{ fontSize: 11, fontWeight: 700, color: "#94a3b8", letterSpacing: 1 }}>
                    LINKED MOBILE COMPANIONS (HARDWARE VERIFIED)
                  </div>

                  {cloud.allMobilePeers.length === 0 ? (
                    <div
                      style={{
                        background: "rgba(255,255,255,0.03)",
                        border: "1px dashed rgba(255,255,255,0.14)",
                        borderRadius: 14,
                        padding: 16,
                        textAlign: "center",
                        color: "#94a3b8",
                        fontSize: 12,
                      }}
                    >
                      Sign in with <strong style={{ color: "#e2e8f0" }}>{cloud.user.email}</strong> inside{" "}
                      <strong>SDOES Android → Desktop Sync → Cloud Login</strong>. Your phone will automatically verify its Android hardware and appear here.
                    </div>
                  ) : (
                    cloud.allMobilePeers.map((peer) => {
                      const verified = peer.verdict.verified;
                      return (
                        <div
                          key={peer.deviceId}
                          style={{
                            background: verified
                              ? "rgba(34,197,94,0.09)"
                              : "rgba(245,158,11,0.09)",
                            border: `1px solid ${verified ? "rgba(34,197,94,0.38)" : "rgba(245,158,11,0.38)"}`,
                            borderRadius: 14,
                            padding: 12,
                            display: "flex",
                            flexDirection: "column",
                            gap: 6,
                          }}
                        >
                          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                              {verified ? (
                                <ShieldCheck size={17} color="#4ade80" />
                              ) : (
                                <ShieldAlert size={17} color="#fbbf24" />
                              )}
                              <span style={{ color: "#fff", fontSize: 13, fontWeight: 800 }}>
                                {peer.deviceName}
                              </span>
                            </div>
                            <span
                              style={{
                                fontSize: 10,
                                fontWeight: 800,
                                padding: "3px 8px",
                                borderRadius: 999,
                                background: peer.online
                                  ? "rgba(34,197,94,0.22)"
                                  : "rgba(148,163,184,0.2)",
                                color: peer.online ? "#4ade80" : "#cbd5e1",
                              }}
                            >
                              {peer.online ? `LIVE (${peer.lastSeenAgoSecs}s)` : `OFFLINE (${peer.lastSeenAgoSecs}s)`}
                            </span>
                          </div>
                          <div
                            style={{
                              fontSize: 11.5,
                              color: verified ? "#86efac" : "#fde68a",
                              fontWeight: 700,
                            }}
                          >
                            {peer.verdict.label} • Trust {peer.verdict.trustScore}/100
                          </div>
                          <div style={{ fontSize: 11, color: "#cbd5e1" }}>{peer.verdict.detail}</div>
                          <div style={{ fontSize: 11, color: "#94a3b8" }}>
                            Synced downloaded apps: <strong style={{ color: "#22d3ee" }}>{peer.mobileApps.length}</strong>
                          </div>
                        </div>
                      );
                    })
                  )}

                  {cloud.cloudError && (
                    <div style={{ color: "#fda4af", fontSize: 11.5 }}>{cloud.cloudError}</div>
                  )}
                </div>
              )}
            </div>
          )}
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
