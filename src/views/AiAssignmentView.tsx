import { ArrowRight, Sparkles, Loader2 } from "lucide-react";
import { FadeIn } from "../components/shared";

interface AiAssignmentViewProps {
  onNavigate?: (view: string) => void;
}

export default function AiAssignmentView({ onNavigate }: AiAssignmentViewProps) {
  return (
    <FadeIn delay={0}>
      <div style={{ display: "flex", flexDirection: "column", gap: 16, alignItems: "center", justifyContent: "center", height: "100%", padding: 40 }}>
        <div className="dashboard-card" style={{ padding: 40, maxWidth: 560, width: "100%", textAlign: "center" }}>
          <div style={{
            width: 64, height: 64, borderRadius: 16,
            background: "linear-gradient(135deg, rgba(6,182,212,0.2), rgba(139,92,246,0.2))",
            border: "1px solid rgba(6,182,212,0.3)",
            display: "flex", alignItems: "center", justifyContent: "center",
            margin: "0 auto 20px",
            boxShadow: "0 0 30px rgba(6,182,212,0.15)",
          }}>
            <Sparkles size={28} color="#06b6d4" />
          </div>
          <h2 style={{ color: "#fff", fontSize: 22, fontWeight: 700, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.06em", marginBottom: 12 }}>
            AI Assignment
          </h2>
          <p style={{ color: "#94a3b8", fontSize: 14, marginBottom: 24, lineHeight: 1.6 }}>
            Your personalized AI-powered resource assignment engine is being prepared.
            This module will automatically match learning materials, tools, and focus
            resources to your schedule blocks.
          </p>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, color: "#06b6d4", fontSize: 13, fontWeight: 600, marginBottom: 24 }}>
            <Loader2 size={16} style={{ animation: "rotate-ring 1s linear infinite" }} />
            Initializing resource assignment engine…
          </div>
          <button
            onClick={() => onNavigate?.("Schedule")}
            className="sdes-btn-ghost"
            style={{ margin: "0 auto" }}
          >
            Back to Schedule <ArrowRight size={12} />
          </button>
        </div>
      </div>
    </FadeIn>
  );
}
