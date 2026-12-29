import { useState, useEffect } from "react";

/* ─────────────────────────────────────────
   SVG RING COMPONENT
───────────────────────────────────────── */
export interface RingProps {
  pct: number;
  size: number;
  stroke: number;
  color: string;
  glow?: string;
  bg?: string;
  children?: React.ReactNode;
  animate?: boolean;
}

export function Ring({ pct, size, stroke, color, glow, bg = "#0f172a55", children, animate = true }: RingProps) {
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const dash = (pct / 100) * circ;
  const [animDash, setAnimDash] = useState(0);

  useEffect(() => {
    if (!animate) { setAnimDash(dash); return; }
    const t = setTimeout(() => setAnimDash(dash), 120);
    return () => clearTimeout(t);
  }, [dash, animate]);

  return (
    <svg width={size} height={size} className="block" style={{ filter: glow ? `drop-shadow(0 0 8px ${glow})` : undefined }}>
      <defs>
        <linearGradient id={`grad-${color.replace("#", "")}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={color} stopOpacity="1" />
          <stop offset="100%" stopColor={color === "#06b6d4" ? "#a855f7" : color} stopOpacity="1" />
        </linearGradient>
      </defs>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={bg} strokeWidth={stroke} />
      <circle
        cx={size / 2} cy={size / 2} r={r}
        fill="none"
        stroke={`url(#grad-${color.replace("#", "")})`}
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={`${animDash} ${circ}`}
        strokeDashoffset={0}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
        style={{ transition: "stroke-dasharray 1.2s cubic-bezier(.4,0,.2,1)" }}
      />
      {children && (
        <foreignObject x={stroke} y={stroke} width={size - stroke * 2} height={size - stroke * 2}>
          <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}>
            {children}
          </div>
        </foreignObject>
      )}
    </svg>
  );
}

/* ─────────────────────────────────────────
   MINI HEALTH RING
───────────────────────────────────────── */
export function HealthRing({ pct, label, color, size = 62 }: { pct: number; label: string; color: string; size?: number }) {
  return (
    <div className="flex flex-col items-center gap-1">
      <Ring pct={pct} size={size} stroke={6} color={color} glow={color} bg="#1e293b">
        <span style={{ color, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", fontSize: 12, fontWeight: 700 }}>{pct}%</span>
      </Ring>
      <span style={{ color: "var(--custom-text-muted, var(--text-muted, #cbd5e1))", fontSize: 10.5, letterSpacing: "0.06em", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>{label}</span>
    </div>
  );
}

/* ─────────────────────────────────────────
   ANIMATED LINE CHART (SVG)
───────────────────────────────────────── */
export function MiniLineChart({ color = "#06b6d4", data }: { color?: string; data?: number[] }) {
  const points = data || [62, 70, 55, 80, 75, 90, 85, 78, 88, 95];
  const w = 260, h = 80;
  const minV = Math.min(...points), maxV = Math.max(...points);
  const toX = (i: number) => (i / (points.length - 1)) * w;
  const toY = (v: number) => h - ((v - minV) / (maxV - minV)) * (h - 10) - 5;
  
  let path = `M${toX(0).toFixed(1)},${toY(points[0]).toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const x0 = toX(i), y0 = toY(points[i]);
    const x1 = toX(i + 1), y1 = toY(points[i + 1]);
    const cx = x0 + (x1 - x0) / 2;
    path += ` C${cx.toFixed(1)},${y0.toFixed(1)} ${cx.toFixed(1)},${y1.toFixed(1)} ${x1.toFixed(1)},${y1.toFixed(1)}`;
  }
  const area = path + ` L${w},${h} L0,${h} Z`;

  return (
    <svg width="100%" viewBox={`0 0 ${w} ${h}`} className="overflow-visible">
      <defs>
        <linearGradient id={`chartGrad-${color.replace("#", "")}`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2={h}>
          <stop offset="0%" stopColor={color} stopOpacity="0.35" />
          <stop offset="100%" stopColor={color} stopOpacity="0.02" />
        </linearGradient>
        <linearGradient id={`lineGrad-${color.replace("#", "")}`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2={w} y2="0">
          <stop offset="0%" stopColor="#a855f7" />
          <stop offset="100%" stopColor={color} />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#chartGrad-${color.replace("#", "")})`} />
      <path d={path} fill="none" stroke={`url(#lineGrad-${color.replace("#", "")})`} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      {points.map((v, i) => {
        if (i !== points.length - 1) return null;
        return (
          <circle key={i} cx={toX(i)} cy={toY(v)} r={4}
            fill={color}
            style={{ filter: `drop-shadow(0 0 4px ${color})` }}
          />
        );
      })}
    </svg>
  );
}

/* ─────────────────────────────────────────
   ARC GAUGE (Half-Circle)
───────────────────────────────────────── */
export function ArcGauge({ pct, size = 160, stroke = 12, children }: { pct: number; size?: number; stroke?: number; children?: React.ReactNode }) {
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const dash = (pct / 100) * (circ / 2);
  const [animDash, setAnimDash] = useState(0);

  useEffect(() => {
    const t = setTimeout(() => setAnimDash(dash), 120);
    return () => clearTimeout(t);
  }, [dash]);

  return (
    <div style={{ position: "relative", width: size, height: size / 2 + stroke }}>
      <svg width={size} height={size / 2 + stroke} style={{ filter: "drop-shadow(0 0 10px rgba(6,182,212,0.3))" }}>
        <defs>
          <linearGradient id="arcGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#22c55e" />
            <stop offset="50%" stopColor="#06b6d4" />
            <stop offset="100%" stopColor="#8b5cf6" />
          </linearGradient>
        </defs>
        {/* Background Arc */}
        <circle
          cx={size / 2} cy={size / 2} r={r}
          fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth={stroke} strokeLinecap="butt"
          strokeDasharray={`${circ / 2} ${circ}`}
          strokeDashoffset={0}
          transform={`rotate(-180 ${size / 2} ${size / 2})`}
        />
        {/* Foreground Arc */}
        <circle
          cx={size / 2} cy={size / 2} r={r}
          fill="none" stroke="url(#arcGrad)" strokeWidth={stroke} strokeLinecap="butt"
          strokeDasharray={`${animDash} ${circ}`}
          strokeDashoffset={0}
          transform={`rotate(-180 ${size / 2} ${size / 2})`}
          style={{ transition: "stroke-dasharray 1.2s cubic-bezier(.4,0,.2,1)" }}
        />
      </svg>
      <div style={{
        position: "absolute", bottom: stroke, left: 0, right: 0,
        display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-end"
      }}>
        {children}
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────
   PRODUCTIVITY CHART (With Axes & Gradient)
───────────────────────────────────────── */
export function ProductivityChart({ data: points, labels }: { data: number[]; labels: string[] }) {
  const w = 500, h = 135;
  const chartStyle = { maxHeight: 105, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" };
  if (!points.length) {
    return (
      <svg width="100%" viewBox={`0 0 ${w} ${h}`} className="overflow-visible" style={chartStyle}>
        <text x={w / 2} y={h / 2} textAnchor="middle" fill="var(--text-muted, #64748b)" fontSize={14}>
          No focus score history available
        </text>
      </svg>
    );
  }

  const padding = { top: 20, right: 20, bottom: 25, left: 40 };
  const chartW = w - padding.left - padding.right;
  const chartH = h - padding.top - padding.bottom;
  
  const minV = 0, maxV = 100;
  const lastIndex = points.length - 1;
  const toX = (i: number) => padding.left + (i / Math.max(1, lastIndex)) * chartW;
  const toY = (v: number) => padding.top + chartH - ((v - minV) / (maxV - minV)) * chartH;
  
  let path = `M${toX(0).toFixed(1)},${toY(points[0]).toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const x0 = toX(i), y0 = toY(points[i]);
    const x1 = toX(i + 1), y1 = toY(points[i + 1]);
    const cx = x0 + (x1 - x0) / 2;
    path += ` C${cx.toFixed(1)},${y0.toFixed(1)} ${cx.toFixed(1)},${y1.toFixed(1)} ${x1.toFixed(1)},${y1.toFixed(1)}`;
  }
  const area = path + ` L${toX(points.length - 1)},${padding.top + chartH} L${toX(0)},${padding.top + chartH} Z`;

  const yLabels = [100, 75, 50, 25, 0];
  
  const tickCount = Math.min(7, points.length);
  const tickIndices = Array.from({ length: tickCount }, (_, i) =>
    Math.round(i * lastIndex / Math.max(1, tickCount - 1)),
  );
  const dense = points.length > 7;

  return (
    <svg width="100%" viewBox={`0 0 ${w} ${h}`} className="overflow-visible" style={chartStyle}>
      <defs>
        <linearGradient id="prodChartArea" gradientUnits="userSpaceOnUse" x1="0" y1={padding.top} x2="0" y2={padding.top + chartH}>
          <stop offset="0%" stopColor="#8b5cf6" stopOpacity="0.5" />
          <stop offset="100%" stopColor="#06b6d4" stopOpacity="0.0" />
        </linearGradient>
        <linearGradient id="prodChartLine" gradientUnits="userSpaceOnUse" x1={padding.left} y1="0" x2={w - padding.right} y2="0">
          <stop offset="0%" stopColor="#8b5cf6" />
          <stop offset="100%" stopColor="#06b6d4" />
        </linearGradient>
      </defs>
      
      {/* Grid Lines & Y-Axis */}
      {yLabels.map((val) => (
        <g key={`y-${val}`}>
          <text x={padding.left - 15} y={toY(val)} fill="#64748b" fontSize={11} textAnchor="end" alignmentBaseline="middle">{val}</text>
          <line x1={padding.left} y1={toY(val)} x2={w - padding.right} y2={toY(val)} stroke="rgba(255,255,255,0.04)" strokeWidth={1} />
        </g>
      ))}

      {/* X-Axis */}
      {tickIndices.map(i => (
        <text key={`x-${i}`} x={toX(i)} y={h - 5} fill="#94a3b8" fontSize={11} textAnchor="middle">{labels[i]}</text>
      ))}

      {/* Area & Line */}
      <path d={area} fill="url(#prodChartArea)" />
      <path d={path} fill="none" stroke="url(#prodChartLine)" strokeWidth={dense ? 2 : 3} strokeLinecap="round" strokeLinejoin="round" />
      
      {/* Points */}
      {points.map((v, i) => {
        const color = i > lastIndex / 2 ? "#06b6d4" : "#8b5cf6";
        return (
          <circle key={`p-${i}`} cx={toX(i)} cy={toY(v)} r={dense ? 2 : 4}
            fill={color} stroke="#fff" strokeWidth={dense ? 0.5 : 1.5}
            style={dense ? undefined : { filter: `drop-shadow(0 0 6px ${color})` }}
          >
            <title>{labels[i] ? `${labels[i]}: ${v}%` : `${v}%`}</title>
          </circle>
        );
      })}
    </svg>
  );
}

/* ─────────────────────────────────────────
   GLASS PANEL
───────────────────────────────────────── */
export function Glass({ children, className = "", style = {} }: { children: React.ReactNode; className?: string; style?: React.CSSProperties }) {
  return (
    <div
      className={`sdes-glass ${className}`}
      style={style}
    >
      {children}
    </div>
  );
}

/* ─────────────────────────────────────────
   ANIMATED FADE-IN
───────────────────────────────────────── */
export function FadeIn({ children, delay = 0, className = "" }: { children: React.ReactNode; delay?: number; className?: string }) {
  const [vis, setVis] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setVis(true), delay);
    return () => clearTimeout(t);
  }, [delay]);

  return (
    <div
      className={className}
      style={{
        opacity: vis ? 1 : 0,
        transform: vis ? "translateY(0)" : "translateY(18px)",
        transition: "opacity 0.6s ease, transform 0.6s ease",
      }}
    >
      {children}
    </div>
  );
}

/* ─────────────────────────────────────────
   PULSING DOT
───────────────────────────────────────── */
export function PulseDot({ color = "#22c55e" }: { color?: string }) {
  return (
    <span style={{ display: "inline-block", position: "relative", width: 10, height: 10 }}>
      <span style={{ display: "block", width: 10, height: 10, borderRadius: "50%", background: color, boxShadow: `0 0 6px ${color}` }} />
      <span style={{
        position: "absolute", inset: 0, borderRadius: "50%", background: color, opacity: 0.4,
        animation: "ping 1.4s cubic-bezier(0,0,0.2,1) infinite",
      }} />
    </span>
  );
}

/* ─────────────────────────────────────────
   LIVE TIMER HOOK
───────────────────────────────────────── */
export function useLiveTimer(init = 6141) {
  const [secs, setSecs] = useState(init);
  useEffect(() => {
    const id = setInterval(() => setSecs(s => Math.max(0, s - 1)), 1000);
    return () => clearInterval(id);
  }, []);
  const h = Math.floor(secs / 3600).toString().padStart(2, "0");
  const m = Math.floor((secs % 3600) / 60).toString().padStart(2, "0");
  const s = (secs % 60).toString().padStart(2, "0");
  return `${h}:${m}:${s}`;
}

/** Countdown driven by backend `remainingSeconds`; pauses when `paused` is true. */
export function useCountdownTimer(initialSeconds: number, paused = false) {
  const [secs, setSecs] = useState(Math.max(0, initialSeconds));

  useEffect(() => {
    setSecs(Math.max(0, initialSeconds));
  }, [initialSeconds]);

  useEffect(() => {
    if (paused) return;
    const id = setInterval(() => setSecs((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(id);
  }, [paused]);

  const h = Math.floor(secs / 3600).toString().padStart(2, "0");
  const m = Math.floor((secs % 3600) / 60).toString().padStart(2, "0");
  const s = (secs % 60).toString().padStart(2, "0");
  return { display: `${h}:${m}:${s}`, seconds: secs };
}

/* ─────────────────────────────────────────
   TOGGLE SWITCH COMPONENT
───────────────────────────────────────── */
export function ToggleSwitch({ enabled, onChange }: { enabled: boolean; onChange?: (v: boolean) => void }) {
  return (
    <button
      onClick={() => onChange?.(!enabled)}
      style={{
        width: 44, height: 24, borderRadius: 12,
        background: enabled ? "#06b6d4" : "#334155",
        border: "none", cursor: "pointer", position: "relative",
        transition: "background 0.2s ease",
      }}
    >
      <div style={{
        width: 18, height: 18, borderRadius: "50%", background: "#fff",
        position: "absolute", top: 3,
        left: enabled ? 23 : 3,
        transition: "left 0.2s ease",
        boxShadow: "0 1px 3px rgba(0,0,0,0.3)",
      }} />
    </button>
  );
}

/* ─────────────────────────────────────────
   MINI SPARKLINE (for stat cards)
───────────────────────────────────────── */
export function MiniSparkline({ data, color = "#06b6d4" }: { data: number[]; color?: string }) {
  const w = 100, h = 30;
  const min = Math.min(...data), max = Math.max(...data);
  const points = data.map((v, i) => {
    const x = (i / (data.length - 1)) * w;
    const y = h - ((v - min) / (max - min || 1)) * (h - 4) - 2;
    return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(" ");
  return (
    <svg width="100%" viewBox={`0 0 ${w} ${h}`} className="overflow-visible" style={{ opacity: 0.6 }}>
      <path d={points} fill="none" stroke={color} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
