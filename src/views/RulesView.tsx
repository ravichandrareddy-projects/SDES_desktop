import { motion } from "framer-motion";
import { Shield, Target, AlertTriangle, XOctagon, BookOpen, Clock, Activity, Zap, CheckCircle } from "lucide-react";

interface RulesViewProps {
  onNavigate: (view: string) => void;
}

const pageVariants = {
  initial: { opacity: 0, y: 15 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.4, staggerChildren: 0.1 } },
  exit: { opacity: 0, y: -10, transition: { duration: 0.2 } },
};

const cardVariants = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
};

const glassCard: React.CSSProperties = {
  background: "rgba(255,255,255,0.05)",
  backdropFilter: "blur(0.5px)",
  WebkitBackdropFilter: "blur(0.5px)",
  borderRadius: 14,
  border: "1px solid rgba(6,182,212,0.18)",
  boxShadow: "inset 0 1px 0 rgba(255,255,255,0.04)",
  padding: 24,
  position: "relative",
  overflow: "hidden",
};

export default function RulesView({ onNavigate }: RulesViewProps) {
  return (
    <motion.div
      variants={pageVariants}
      initial="initial"
      animate="animate"
      exit="exit"
      style={{ display: "flex", flexDirection: "column", gap: 24, paddingBottom: 40 }}
    >
      <motion.div variants={cardVariants} initial="initial" animate="animate" style={{ display: "flex", alignItems: "center", gap: 16, marginBottom: 10 }}>
        <div style={{
          width: 48, height: 48, borderRadius: 14,
          border: "1px solid rgba(6,182,212,0.3)",
          display: "flex", alignItems: "center", justifyContent: "center",
          boxShadow: "0 0 20px rgba(6,182,212,0.2)",
        }}>
          <BookOpen size={24} color="#06b6d4" />
        </div>
        <div>
          <h1 style={{ fontSize: 28, fontWeight: 700, margin: 0, color: "var(--text-white, #fff)", letterSpacing: "0.02em" }}>
            System Rules & Enforcement
          </h1>
          <p style={{ color: "var(--text-secondary, #94a3b8)", fontSize: 14, margin: 0, marginTop: 4 }}>
            The laws governing your Focus Engine and Guardian Mode.
          </p>
        </div>
      </motion.div>

      {/* Grid of Rules */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", gap: 24 }}>

        {/* 1. Score System */}
        <motion.div variants={cardVariants} initial="initial" animate="animate" className="dashboard-card" style={glassCard}>
          <div style={{ position: "absolute", top: 0, left: 0, width: "100%", height: 3, background: "linear-gradient(90deg, #3b82f6, #06b6d4)" }} />
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 16 }}>
            <Target size={22} color="#06b6d4" />
            <h2 style={{ fontSize: 18, fontWeight: 700, margin: 0, color: "var(--text-white, #fff)" }}>Focus Score Progression</h2>
          </div>
          <p style={{ color: "#cbd5e1", fontSize: 13, lineHeight: 1.6, marginBottom: 16 }}>
            Your Focus Score determines your system standing. It resets to 0 every morning. You must earn your score by completing schedules.
          </p>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <div style={{ display: "flex", justifyContent: "space-between", background: "rgba(255,255,255,0.03)", padding: "8px 12px", borderRadius: 6 }}>
              <span style={{ color: "var(--text-secondary, #94a3b8)", fontSize: 13 }}>Deep Work (≥ 60 mins)</span>
              <span style={{ color: "#22c55e", fontWeight: 700, fontSize: 13 }}>+25 Points</span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", background: "rgba(255,255,255,0.03)", padding: "8px 12px", borderRadius: 6 }}>
              <span style={{ color: "var(--text-secondary, #94a3b8)", fontSize: 13 }}>Medium Work (30-59 mins)</span>
              <span style={{ color: "#22c55e", fontWeight: 700, fontSize: 13 }}>+15 Points</span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", background: "rgba(255,255,255,0.03)", padding: "8px 12px", borderRadius: 6 }}>
              <span style={{ color: "var(--text-secondary, #94a3b8)", fontSize: 13 }}>Short Tasks (&lt; 30 mins)</span>
              <span style={{ color: "#22c55e", fontWeight: 700, fontSize: 13 }}>+10 Points</span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", background: "rgba(255,255,255,0.03)", padding: "8px 12px", borderRadius: 6 }}>
              <span style={{ color: "var(--text-secondary, #94a3b8)", fontSize: 13 }}>Scheduled Break</span>
              <span style={{ color: "#22c55e", fontWeight: 700, fontSize: 13 }}>+5 Points</span>
            </div>
          </div>
        </motion.div>

        {/* 2. Guardian Mode */}
        <motion.div variants={cardVariants} initial="initial" animate="animate" className="dashboard-card" style={{ ...glassCard, border: "1px solid rgba(139,92,246,0.3)" }}>
          <div style={{ position: "absolute", top: 0, left: 0, width: "100%", height: 3, background: "linear-gradient(90deg, #8b5cf6, #d946ef)" }} />
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 16 }}>
            <Shield size={22} color="#a855f7" />
            <h2 style={{ fontSize: 18, fontWeight: 700, margin: 0, color: "var(--text-white, #fff)" }}>Guardian Enforcement</h2>
          </div>
          <p style={{ color: "#cbd5e1", fontSize: 13, lineHeight: 1.6, marginBottom: 16 }}>
            When a Focus Session is active, SDES Guardian takes control of your machine to enforce strict discipline.
          </p>
          <ul style={{ color: "var(--text-secondary, #94a3b8)", fontSize: 13, lineHeight: 1.7, margin: 0, paddingLeft: 20 }}>
            <li style={{ marginBottom: 6 }}><strong style={{ color: "var(--text-primary, #e2e8f0)" }}>No Exits:</strong> You cannot minimize or close the SDES window during an active session.</li>
            <li style={{ marginBottom: 6 }}><strong style={{ color: "var(--text-primary, #e2e8f0)" }}>Process Monitoring:</strong> Guardian constantly scans running applications against your blocklist.</li>
            <li style={{ marginBottom: 6 }}><strong style={{ color: "var(--text-primary, #e2e8f0)" }}>Auto-Termination:</strong> Any blocked application detected is forcefully terminated without warning.</li>
          </ul>
        </motion.div>

        {/* 3. Penalties & Violations */}
        <motion.div variants={cardVariants} initial="initial" animate="animate" className="dashboard-card" style={{ ...glassCard, border: "1px solid rgba(239,68,68,0.3)" }}>
          <div style={{ position: "absolute", top: 0, left: 0, width: "100%", height: 3, background: "linear-gradient(90deg, #ef4444, #f97316)" }} />
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 16 }}>
            <AlertTriangle size={22} color="#ef4444" />
            <h2 style={{ fontSize: 18, fontWeight: 700, margin: 0, color: "var(--text-white, #fff)" }}>Violations & Penalties</h2>
          </div>
          <p style={{ color: "#cbd5e1", fontSize: 13, lineHeight: 1.6, marginBottom: 16 }}>
            Discipline is enforced strictly. Breaking the rules results in immediate consequences to your score.
          </p>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12, background: "rgba(239,68,68,0.05)", padding: "10px 12px", borderRadius: 6, border: "1px solid rgba(239,68,68,0.1)" }}>
              <XOctagon size={18} color="#ef4444" />
              <div style={{ flex: 1 }}>
                <div style={{ color: "var(--text-white, #fff)", fontSize: 13, fontWeight: 600 }}>Opening Blocked Apps</div>
                <div style={{ color: "#ef4444", fontSize: 11, fontWeight: 700, marginTop: 2 }}>-5 POINTS PER VIOLATION</div>
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 12, background: "rgba(239,68,68,0.05)", padding: "10px 12px", borderRadius: 6, border: "1px solid rgba(239,68,68,0.1)" }}>
              <Zap size={18} color="#f97316" />
              <div style={{ flex: 1 }}>
                <div style={{ color: "var(--text-white, #fff)", fontSize: 13, fontWeight: 600 }}>Aborting Session Early</div>
                <div style={{ color: "#ef4444", fontSize: 11, fontWeight: 700, marginTop: 2 }}>-10 POINTS</div>
              </div>
            </div>
          </div>
        </motion.div>

        {/* 4. Good Standing */}
        <motion.div variants={cardVariants} initial="initial" animate="animate" className="dashboard-card" style={{ ...glassCard, border: "1px solid rgba(34,197,94,0.3)" }}>
          <div style={{ position: "absolute", top: 0, left: 0, width: "100%", height: 3, background: "linear-gradient(90deg, #22c55e, #10b981)" }} />
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 16 }}>
            <CheckCircle size={22} color="#22c55e" />
            <h2 style={{ fontSize: 18, fontWeight: 700, margin: 0, color: "var(--text-white, #fff)" }}>Optimal Standing</h2>
          </div>
          <p style={{ color: "#cbd5e1", fontSize: 13, lineHeight: 1.6, marginBottom: 16 }}>
            Maintaining a high focus score unlocks features and provides a better experience.
          </p>
          <ul style={{ color: "var(--text-secondary, #94a3b8)", fontSize: 13, lineHeight: 1.7, margin: 0, paddingLeft: 20 }}>
            <li style={{ marginBottom: 6 }}><strong style={{ color: "var(--text-primary, #e2e8f0)" }}>Over 80 Points:</strong> Optimal Focus mode. Clean history and high efficiency.</li>
            <li style={{ marginBottom: 6 }}><strong style={{ color: "var(--text-primary, #e2e8f0)" }}>Below 40 Points:</strong> Danger zone. Guardian becomes stricter and AI assignments may increase.</li>
            <li style={{ marginBottom: 6 }}><strong style={{ color: "var(--text-primary, #e2e8f0)" }}>0 Points:</strong> Zero standing. Time to get to work.</li>
          </ul>
        </motion.div>

      </div>
    </motion.div>
  );
}
