import { useEffect } from "react";
import { motion } from "framer-motion";

interface StartupSplashProps {
  /** Called once the entrance animation completes (or user clicks Skip). */
  onComplete: () => void;
  /** Duration before automatic handoff in ms (default ~2100ms). */
  durationMs?: number;
  statusText?: string;
}

export default function StartupSplash({
  onComplete,
  durationMs = 2100,
  statusText = "Initializing focus engine & local shield...",
}: StartupSplashProps) {
  useEffect(() => {
    const timer = setTimeout(onComplete, durationMs);
    return () => clearTimeout(timer);
  }, [onComplete, durationMs]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.02 }}
      transition={{ duration: 0.32, ease: "easeOut" }}
      style={{
        width: "100%",
        height: "100%",
        position: "relative",
        overflow: "hidden",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        background:
          "radial-gradient(circle at 50% 42%, rgba(12,18,40,0.98) 0%, rgba(3,5,12,1) 70%)",
        fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
        userSelect: "none",
      }}
    >
      {/* Ambient violet -> cyan aura pulse behind the SDOES logo */}
      <motion.div
        animate={{
          scale: [0.88, 1.16, 0.96],
          opacity: [0.3, 0.55, 0.35],
        }}
        transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
        style={{
          position: "absolute",
          width: 420,
          height: 420,
          borderRadius: "50%",
          background:
            "radial-gradient(circle, rgba(139,92,246,0.28) 0%, rgba(6,182,212,0.22) 45%, transparent 72%)",
          filter: "blur(32px)",
          pointerEvents: "none",
        }}
      />

      {/* Animated SDOES Mobile Logo Emblem */}
      <div
        style={{
          position: "relative",
          width: 176,
          height: 176,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          marginBottom: 22,
        }}
      >
        {/* Rotating neon orbital halo */}
        <motion.svg
          width={176}
          height={176}
          viewBox="0 0 176 176"
          style={{ position: "absolute", inset: 0 }}
          animate={{ rotate: 360 }}
          transition={{ duration: 6.5, repeat: Infinity, ease: "linear" }}
        >
          <defs>
            <linearGradient id="sdesLogoHalo" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#8b5cf6" stopOpacity="1" />
              <stop offset="50%" stopColor="#06b6d4" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#06b6d4" stopOpacity="0" />
            </linearGradient>
          </defs>
          <circle
            cx={88}
            cy={88}
            r={80}
            fill="none"
            stroke="rgba(255,255,255,0.06)"
            strokeWidth={1.5}
          />
          <motion.circle
            cx={88}
            cy={88}
            r={80}
            fill="none"
            stroke="url(#sdesLogoHalo)"
            strokeWidth={3}
            strokeLinecap="round"
            strokeDasharray="280 510"
            initial={{ pathLength: 0.15, opacity: 0 }}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={{ duration: 1.0, ease: "easeOut" }}
          />
        </motion.svg>

        {/* Official SDOES 3D S-emblem */}
        <motion.div
          initial={{ scale: 0.58, opacity: 0, y: 10 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          transition={{ type: "spring", stiffness: 155, damping: 16, delay: 0.08 }}
          style={{
            width: 126,
            height: 126,
            borderRadius: 32,
            overflow: "hidden",
            position: "relative",
            background: "#03050c",
            border: "1px solid rgba(103,232,249,0.4)",
            boxShadow:
              "0 0 46px rgba(6,182,212,0.34), 0 0 28px rgba(139,92,246,0.24), inset 0 1px 0 rgba(255,255,255,0.22)",
          }}
        >
          <motion.img
            src="/sdes-logo.png"
            alt="SDOES Logo"
            animate={{ scale: [1, 1.04, 1] }}
            transition={{ duration: 2.8, repeat: Infinity, ease: "easeInOut" }}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
              display: "block",
            }}
          />
          {/* Specular light sweep across the emblem */}
          <motion.div
            initial={{ x: -150 }}
            animate={{ x: 170 }}
            transition={{ duration: 1.1, delay: 0.4, ease: "easeInOut" }}
            style={{
              position: "absolute",
              top: -24,
              bottom: -24,
              width: 38,
              background:
                "linear-gradient(90deg, transparent, rgba(255,255,255,0.24), transparent)",
              transform: "rotate(22deg)",
              pointerEvents: "none",
            }}
          />
        </motion.div>
      </div>

      {/* Wordmark */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, delay: 0.25 }}
        style={{
          fontSize: 42,
          fontWeight: 900,
          letterSpacing: "0.26em",
          paddingLeft: "0.26em",
          background: "linear-gradient(90deg, #c4b5fd 0%, #67e8f9 55%, #ffffff 100%)",
          WebkitBackgroundClip: "text",
          WebkitTextFillColor: "transparent",
          lineHeight: 1.05,
        }}
      >
        SDOES
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, delay: 0.4 }}
        style={{
          marginTop: 7,
          fontSize: 12.5,
          fontWeight: 700,
          letterSpacing: "0.2em",
          textTransform: "uppercase",
          color: "#94a3b8",
        }}
      >
        Strict Discipline Obsessed EGO System
      </motion.div>

      {/* Progress Shimmer */}
      <div
        style={{
          marginTop: 26,
          width: 220,
          height: 3,
          borderRadius: 999,
          background: "rgba(255,255,255,0.08)",
          overflow: "hidden",
        }}
      >
        <motion.div
          initial={{ width: "0%" }}
          animate={{ width: "100%" }}
          transition={{ duration: Math.max(0.8, (durationMs - 250) / 1000), ease: "easeInOut" }}
          style={{
            height: "100%",
            borderRadius: 999,
            background: "linear-gradient(90deg, #8b5cf6, #06b6d4, #22d3ee)",
            boxShadow: "0 0 14px rgba(6,182,212,0.65)",
          }}
        />
      </div>

      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 0.8 }}
        transition={{ delay: 0.48 }}
        style={{
          marginTop: 10,
          fontSize: 11,
          color: "#64748b",
          letterSpacing: "0.04em",
        }}
      >
        {statusText}
      </motion.div>

      <button
        type="button"
        onClick={onComplete}
        style={{
          position: "absolute",
          bottom: 20,
          right: 24,
          background: "rgba(255,255,255,0.05)",
          border: "1px solid rgba(255,255,255,0.12)",
          borderRadius: 999,
          padding: "5px 12px",
          color: "#94a3b8",
          fontSize: 11,
          fontWeight: 700,
          cursor: "pointer",
        }}
      >
        Skip Intro
      </button>
    </motion.div>
  );
}
