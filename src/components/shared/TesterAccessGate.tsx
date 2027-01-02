import { useState } from "react";
import { ShieldCheck, KeyRound, ArrowRight } from "lucide-react";

const TESTER_ACCESS_HASHES = new Set<string>([
  "4c0db386e3cd227e56c4f691e7692aa9eb836567c4e7bca9cb051a16788991c7",
  "43d59aa31f3e98c3cf6a261521b2ae41e42325cd9742e904d6237568e674a176",
  "e9998091c3783467aab396249512d305540c62687697a5cd5307aa6235cd2d29",
  "18c53e8de859329f87be8a4802d6b7571cf1f9c361fada4249dfdf331facd32a",
  "71d614bc3295d40ddea61f31b32174fadcf3001cb0c686ada6a6b86c1711f642",
  "fa348dcecbf808e2c20445939647e4f0ba2cc9915a8b8f0b968cfb01082e8bae",
  "0e5d5957b6052f6e16b742d22eeb0333e554b7b34e72264cf437c321a5638465",
]);

const STORAGE_KEY = "sdes_tester_access_hash";

export function isTesterAccessGranted(): boolean {
  try {
    const saved = window.localStorage?.getItem(STORAGE_KEY);
    return !!saved && TESTER_ACCESS_HASHES.has(saved);
  } catch {
    return false;
  }
}

export function formatAccessCode(raw: string): string {
  const clean = raw.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 16);
  const parts = clean.match(/.{1,4}/g) ?? [];
  return parts.join("-");
}

async function sha256Hex(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export default function TesterAccessGate({ onUnlocked }: { onUnlocked: () => void }) {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  const handleVerify = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const normalized = formatAccessCode(code);
    if (normalized.length !== 14 && normalized.length !== 19) {
      setError("Enter a complete tester access code (12 or 16 characters)");
      return;
    }
    setChecking(true);
    setError(null);
    try {
      const hash = await sha256Hex(normalized);
      if (TESTER_ACCESS_HASHES.has(hash)) {
        try {
          window.localStorage?.setItem(STORAGE_KEY, hash);
        } catch {}
        onUnlocked();
      } else {
        setError("Invalid tester access code");
      }
    } catch {
      setError("Verification failed — please try again");
    } finally {
      setChecking(false);
    }
  };

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "radial-gradient(circle at 50% 35%, rgba(6, 182, 212, 0.14), rgba(3, 7, 18, 0.98) 65%)",
        padding: 20,
      }}
    >
      <form
        onSubmit={(e) => void handleVerify(e)}
        style={{
          width: "100%",
          maxWidth: 420,
          background: "rgba(8, 13, 28, 0.92)",
          border: "1.5px solid rgba(6, 182, 212, 0.42)",
          borderRadius: 22,
          padding: "28px 26px",
          boxShadow: "0 24px 64px rgba(0,0,0,0.75), 0 0 40px rgba(6,182,212,0.16)",
          backdropFilter: "blur(20px)",
          fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 16 }}>
          <div
            style={{
              width: 44,
              height: 44,
              borderRadius: 14,
              background: "linear-gradient(135deg, rgba(6,182,212,0.22), rgba(139,92,246,0.22))",
              border: "1px solid rgba(6,182,212,0.45)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            <ShieldCheck size={22} color="#22d3ee" />
          </div>
          <div>
            <div style={{ color: "#ffffff", fontSize: 18, fontWeight: 800, letterSpacing: "0.05em" }}>
              SDOES — Tester Access
            </div>
            <div style={{ color: "#22d3ee", fontSize: 11, fontWeight: 700, letterSpacing: "0.08em" }}>
              PRIVATE PRE-RELEASE BUILD
            </div>
          </div>
        </div>

        <p style={{ color: "#94a3b8", fontSize: 13, lineHeight: 1.5, margin: "0 0 18px" }}>
          Enter your tester access code (<code style={{ color: "#e2e8f0" }}>XXXX-XXXX-XXXX</code> or <code style={{ color: "#e2e8f0" }}>XXXX-XXXX-XXXX-XXXX</code>) to unlock SDOES.
        </p>

        <div style={{ position: "relative", marginBottom: 10 }}>
          <KeyRound
            size={16}
            color="#64748b"
            style={{ position: "absolute", left: 13, top: "50%", transform: "translateY(-50%)", pointerEvents: "none" }}
          />
          <input
            autoFocus
            type="text"
            value={code}
            onChange={(e) => {
              setCode(formatAccessCode(e.target.value));
              if (error) setError(null);
            }}
            placeholder="XXXX-XXXX-XXXX-XXXX"
            maxLength={19}
            spellCheck={false}
            autoComplete="off"
            style={{
              width: "100%",
              padding: "12px 14px 12px 38px",
              borderRadius: 12,
              background: "rgba(3, 7, 18, 0.78)",
              border: `1.5px solid ${error ? "rgba(239,68,68,0.65)" : "rgba(6,182,212,0.35)"}`,
              color: "#ffffff",
              fontSize: 16,
              fontWeight: 700,
              letterSpacing: "0.14em",
              fontFamily: "var(--app-mono, 'JetBrains Mono', monospace)",
              outline: "none",
              boxSizing: "border-box",
            }}
          />
        </div>

        {error && (
          <div style={{ color: "#f87171", fontSize: 12, fontWeight: 600, marginBottom: 12 }}>
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={checking}
          style={{
            width: "100%",
            marginTop: 6,
            padding: "12px 16px",
            borderRadius: 12,
            border: "1px solid rgba(6,182,212,0.55)",
            background: "linear-gradient(135deg, rgba(6,182,212,0.3), rgba(139,92,246,0.3))",
            color: "#ffffff",
            fontSize: 14,
            fontWeight: 800,
            letterSpacing: "0.08em",
            cursor: checking ? "wait" : "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
          }}
        >
          {checking ? "VERIFYING..." : "UNLOCK TESTER BUILD"}
          <ArrowRight size={16} />
        </button>
      </form>
    </div>
  );
}
