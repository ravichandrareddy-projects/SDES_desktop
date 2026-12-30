import { AnimatePresence, motion } from "framer-motion";
import {
  CheckCircle2,
  Compass,
  Play,
  RotateCcw,
  Sparkles,
  X,
} from "lucide-react";
import { DESKTOP_TUTORIAL_FLOWS } from "../tutorials/tutorialCatalog";
import { useTutorial } from "../context/TutorialContext";

export default function TutorialHubModal() {
  const {
    hubOpen,
    closeHub,
    progress,
    startFlow,
    resumePausedTour,
    resetAllProgress,
  } = useTutorial();

  if (!hubOpen) return null;

  const pausedFlow = progress.pausedTour
    ? DESKTOP_TUTORIAL_FLOWS.find((f) => f.id === progress.pausedTour?.flowId)
    : null;

  const completedCount = progress.completedFlows.length;
  const totalCount = DESKTOP_TUTORIAL_FLOWS.length;

  return (
    <AnimatePresence>
      <div
        onClick={closeHub}
        style={{
          position: "fixed",
          inset: 0,
          zIndex: 100100,
          background: "rgba(3, 7, 18, 0.78)",
          backdropFilter: "blur(12px)",
          WebkitBackdropFilter: "blur(12px)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 20,
          fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
        }}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 12 }}
          transition={{ duration: 0.18 }}
          onClick={(e) => e.stopPropagation()}
          className="sdes-tour-hub"
          role="dialog"
          aria-modal="true"
          aria-label="SDOES Guided Tutorials"
          style={{
            width: "min(760px, 94vw)",
            maxHeight: "86vh",
            display: "flex",
            flexDirection: "column",
            borderRadius: 22,
            background: "rgba(10, 16, 34, 0.96)",
            border: "1px solid rgba(6,182,212,0.3)",
            boxShadow: "0 28px 80px rgba(0,0,0,0.65), 0 0 40px rgba(6,182,212,0.12)",
            overflow: "hidden",
          }}
        >
          {/* Header */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "16px 22px",
              borderBottom: "1px solid rgba(255,255,255,0.08)",
              background: "linear-gradient(90deg, rgba(6,182,212,0.12), rgba(139,92,246,0.1), transparent)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <div
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 11,
                  background: "rgba(6,182,212,0.16)",
                  border: "1px solid rgba(6,182,212,0.4)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Compass size={19} color="#22d3ee" />
              </div>
              <div>
                <div className="sdes-tour-hub-title" style={{ color: "#fff", fontSize: 17, fontWeight: 800, letterSpacing: "0.04em" }}>
                  Guided Tutorials & Feature Tours
                </div>
                <div className="sdes-tour-hub-muted" style={{ color: "#cbd5e1", fontSize: 11.5 }}>
                  Interactive spotlights inside your live SDOES workspace · {completedCount}/{totalCount} completed
                </div>
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <button
                type="button"
                onClick={resetAllProgress}
                title="Reset completed tutorial badges"
                style={{
                  padding: "6px 10px",
                  borderRadius: 8,
                  border: "1px solid rgba(255,255,255,0.12)",
                  background: "rgba(255,255,255,0.04)",
                  color: "#94a3b8",
                  fontSize: 11,
                  fontWeight: 700,
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 5,
                }}
              >
                <RotateCcw size={12} /> Reset
              </button>
              <button
                type="button"
                aria-label="Close tutorials hub"
                onClick={closeHub}
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 9,
                  border: "1px solid rgba(255,255,255,0.1)",
                  background: "rgba(255,255,255,0.05)",
                  color: "#cbd5e1",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <X size={15} />
              </button>
            </div>
          </div>

          {/* Body */}
          <div className="scrollbar-thin" style={{ padding: "18px 22px", overflowY: "auto", display: "flex", flexDirection: "column", gap: 14 }}>
            {/* Resume banner if paused/skipped */}
            {pausedFlow && progress.pausedTour && (
              <div
                style={{
                  padding: "12px 16px",
                  borderRadius: 14,
                  background: "linear-gradient(135deg, rgba(6,182,212,0.16), rgba(139,92,246,0.14))",
                  border: "1px solid rgba(6,182,212,0.45)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 12,
                }}
              >
                <div>
                  <div style={{ color: "#22d3ee", fontSize: 11, fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase" }}>
                    Resume Where You Left Off
                  </div>
                  <div style={{ color: "#fff", fontSize: 14, fontWeight: 700, marginTop: 2 }}>
                    {pausedFlow.title} · Step {progress.pausedTour.stepIndex + 1} of {pausedFlow.steps.length}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={resumePausedTour}
                  style={{
                    padding: "8px 16px",
                    borderRadius: 10,
                    border: "none",
                    background: "linear-gradient(135deg, #06b6d4, #8b5cf6)",
                    color: "#fff",
                    fontSize: 12,
                    fontWeight: 800,
                    cursor: "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    flexShrink: 0,
                  }}
                >
                  <Play size={12} fill="#fff" /> Resume Tour
                </button>
              </div>
            )}

            {/* Modular Flows Grid */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(310px, 1fr))", gap: 12 }}>
              {DESKTOP_TUTORIAL_FLOWS.map((flow) => {
                const done = progress.completedFlows.includes(flow.id);
                return (
                  <div
                    key={flow.id}
                    style={{
                      padding: 15,
                      borderRadius: 15,
                      background: "rgba(255,255,255,0.04)",
                      border: `1px solid ${done ? "rgba(34,197,94,0.32)" : `${flow.accentColor}38`}`,
                      display: "flex",
                      flexDirection: "column",
                      justifyContent: "space-between",
                      gap: 10,
                    }}
                  >
                    <div>
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 6 }}>
                        <span
                          style={{
                            fontSize: 10,
                            fontWeight: 800,
                            letterSpacing: "0.08em",
                            textTransform: "uppercase",
                            color: flow.accentColor,
                            background: `${flow.accentColor}1c`,
                            padding: "2px 8px",
                            borderRadius: 999,
                          }}
                        >
                          {flow.category} · {flow.steps.length} steps
                        </span>
                        {done && (
                          <span style={{ display: "inline-flex", alignItems: "center", gap: 4, color: "#4ade80", fontSize: 11, fontWeight: 700 }}>
                            <CheckCircle2 size={13} /> Done
                          </span>
                        )}
                      </div>
                      <div className="sdes-tour-hub-title" style={{ color: "#f8fafc", fontSize: 14.5, fontWeight: 800 }}>
                        {flow.title}
                      </div>
                      <div className="sdes-tour-hub-sub" style={{ color: "#cbd5e1", fontSize: 12, lineHeight: 1.45, marginTop: 4 }}>
                        {flow.subtitle}
                      </div>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", paddingTop: 4 }}>
                      <span style={{ color: "#64748b", fontSize: 11, fontWeight: 600 }}>
                        ~{flow.estimatedMinutes} interactive guide
                      </span>
                      <button
                        type="button"
                        onClick={() => startFlow(flow.id, 0)}
                        style={{
                          padding: "7px 14px",
                          borderRadius: 9,
                          border: `1px solid ${flow.accentColor}66`,
                          background: `${flow.accentColor}22`,
                          color: "#f8fafc",
                          fontSize: 11.5,
                          fontWeight: 800,
                          cursor: "pointer",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 5,
                        }}
                      >
                        <Sparkles size={12} color={flow.accentColor} /> {done ? "Replay" : "Start Tour"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
