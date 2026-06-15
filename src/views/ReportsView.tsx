import { useState, useMemo, useCallback } from "react";
import type { CSSProperties } from "react";
import {
  Clock, Calendar, Star, CheckCircle2,
  Download, ChevronDown, TrendingUp, TrendingDown,
  AlertTriangle, Info, ExternalLink, CheckCircle,
} from "lucide-react";
import { motion } from "framer-motion";
import { FadeIn, MiniSparkline } from "../components/shared";
import { useTelemetry } from "../context/TelemetryContext";
import { useAnimations } from "../context/AnimationContext";
import { exportProductivityReport } from "../lib/tauriApi";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  AreaChart, Area,
} from "recharts";
import { invoke } from "@tauri-apps/api/core";

interface ReportsViewProps {
  showDemo?: boolean;
  onNavigate?: (view: string) => void;
}

const TABS = [
  "Overview", "Focus Analysis", "Sessions", "Productivity",
  "Distractions", "Applications", "Websites", "System", "AI Insights",
] as const;

const DEMO_KPIS = [
  { icon: Clock, title: "Total Focus Time", value: "32h 45m", trend: "+18%", up: true, color: "#06b6d4", sparkline: [12, 18, 10, 24, 16, 14, 22] },
  { icon: Calendar, title: "Focus Score", value: "86%", trend: "+12%", up: true, color: "#a855f7", sparkline: [62, 68, 58, 72, 70, 76, 86] },
  { icon: Star, title: "Tasks Completed", value: "42", trend: "+24%", up: true, color: "#22c55e", sparkline: [3, 6, 4, 8, 5, 7, 9] },
  { icon: CheckCircle2, title: "Distractions Blocked", value: "124", trend: "-8%", up: false, color: "#f59e0b", sparkline: [22, 18, 16, 20, 14, 12, 22] },
];

const DEMO_FOCUS_TREND = [
  { day: "20 May", hours: 6.5, label: "6h 30m" },
  { day: "21 May", hours: 8.75, label: "8h 45m" },
  { day: "22 May", hours: 4.25, label: "4h 15m" },
  { day: "23 May", hours: 9.0, label: "9h 00m" },
  { day: "24 May", hours: 7.33, label: "7h 20m" },
  { day: "25 May", hours: 5.75, label: "5h 45m" },
  { day: "26 May", hours: 8.5, label: "8h 30m" },
];

const DEMO_TIME_DIST = [
  { label: "Deep Focus", value: 45, color: "#06b6d4" },
  { label: "Light Focus", value: 25, color: "#a855f7" },
  { label: "Learning", value: 15, color: "#22c55e" },
  { label: "Breaks", value: 15, color: "#f59e0b" },
];

const DEMO_SCORE_TREND = [
  { day: "20 May", score: 72 },
  { day: "21 May", score: 78 },
  { day: "22 May", score: 65 },
  { day: "23 May", score: 82 },
  { day: "24 May", score: 80 },
  { day: "25 May", score: 76 },
  { day: "26 May", score: 86 },
];

const DEMO_PRODUCTIVITY = [
  { label: "Focused Time", value: "26h 20m" },
  { label: "Productive Tasks", value: "42 tasks" },
  { label: "Distractions", value: "124 blocked" },
  { label: "Break Time", value: "6h 25m" },
];

const DEMO_TASKS = [
  { name: "Architecture Design", time: "8h 45m", pct: 26 },
  { name: "Code Review", time: "6h 30m", pct: 20 },
  { name: "Database Optimization", time: "5h 15m", pct: 16 },
  { name: "API Integration", time: "4h 45m", pct: 14 },
  { name: "UI Components", time: "4h 00m", pct: 12 },
];

const DEMO_WEBSITES = [
  { name: "youtube.com", count: 18, pct: 32 },
  { name: "instagram.com", count: 12, pct: 21 },
  { name: "x.com", count: 9, pct: 16 },
  { name: "reddit.com", count: 7, pct: 12 },
];

const DEMO_DISTRACTIONS = [
  { label: "Websites", count: 58, pct: 47, color: "#06b6d4" },
  { label: "Applications", count: 34, pct: 27, color: "#a855f7" },
  { label: "Social Media", count: 22, pct: 18, color: "#f59e0b" },
  { label: "Other", count: 10, pct: 8, color: "var(--text-muted, #64748b)" },
];

const DEMO_INSIGHTS = [
  { type: "success", text: "Your focus score improved 14% this week. Morning sessions show 23% higher productivity." },
  { type: "warning", text: "YouTube remains your top distraction. Consider adding it to the restricted list." },
  { type: "success", text: "You maintained a 7-day streak. Consistency builds neural pathways for deep work." },
];

const DEMO_HEATMAP = (() => {
  const rows: number[][] = [];
  for (let d = 0; d < 7; d++) {
    const row: number[] = [];
    for (let h = 0; h < 24; h++) {
      if (h < 6 || h >= 23) row.push(0);
      else if (h >= 9 && h <= 12) row.push(Math.random() > 0.3 ? 3 + Math.floor(Math.random() * 2) : 1);
      else if (h >= 14 && h <= 17) row.push(Math.random() > 0.4 ? 2 + Math.floor(Math.random() * 2) : 0);
      else row.push(Math.random() > 0.5 ? 1 : 0);
    }
    rows.push(row);
  }
  return rows;
})();

const glassCardStyle: CSSProperties = {
  background: "rgba(255,255,255,0.05)",
  borderRadius: 14,
  border: "1px solid rgba(6,182,212,0.18)",
  boxShadow: "inset 0 1px 0 rgba(255,255,255,0.04)",
};

const dropdownBtn = "flex items-center gap-2 px-3 py-1.5 rounded-lg border border-white/10 hover:bg-white/[0.04] text-slate-400 hover:text-white text-xs font-semibold transition-all cursor-pointer";

const sectionHeaderStyle: CSSProperties = {
  color: "var(--text-secondary, #94a3b8)",
  fontSize: 11,
  fontWeight: 700,
  letterSpacing: "0.12em",
  fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
};

function handleCardEnter(e: React.MouseEvent<HTMLDivElement>) {
  const el = e.currentTarget;
  el.style.borderColor = "rgba(6,182,212,0.32)";
  el.style.boxShadow = "0 10px 40px rgba(0,0,0,0.35), 0 0 16px rgba(6,182,212,0.08), inset 0 1px 0 rgba(255,255,255,0.08)";
  el.style.transform = "translateY(-1px)";
}

function handleCardLeave(e: React.MouseEvent<HTMLDivElement>) {
  const el = e.currentTarget;
  el.style.borderColor = "rgba(6,182,212,0.18)";
  el.style.boxShadow = "0 8px 32px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.06)";
  el.style.transform = "translateY(0)";
}

function NeonDonut({ segments, total, centerLabel, size = 140, stroke = 18 }: {
  segments: { label: string; value: number; color: string }[];
  total: string;
  centerLabel: string;
  size?: number;
  stroke?: number;
}) {
  const cx = size / 2, cy = size / 2;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  
  const totalVal = segments.reduce((sum, seg) => sum + seg.value, 0);
  const displaySegments = totalVal === 0
    ? [{ label: "No Data", value: 100, color: "rgba(255, 255, 255, 0.08)" }]
    : segments;

  let offset = 0;
  const paths = displaySegments.map((seg) => {
    const dash = (seg.value / 100) * circ;
    const o = offset;
    offset += dash;
    return { ...seg, dash, offset: o };
  });

  return (
    <svg width={size} height={size}>
      <defs>
        <filter id="donutGlow">
          <feGaussianBlur stdDeviation="2.5" result="blur" />
          <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
      </defs>
      <circle cx={cx} cy={cy} r={r} fill="none" stroke="rgba(255,255,255,0.04)" strokeWidth={stroke} />
      {paths.map((seg, i) => (
        <circle
          key={i}
          cx={cx} cy={cy} r={r}
          fill="none"
          stroke={seg.color}
          strokeWidth={stroke}
          strokeDasharray={`${seg.dash} ${circ - seg.dash}`}
          strokeDashoffset={-seg.offset}
          transform={`rotate(-90 ${cx} ${cy})`}
          strokeLinecap="butt"
          filter={totalVal === 0 ? undefined : "url(#donutGlow)"}
          style={{ transition: "stroke-dasharray 1.2s ease" }}
        />
      ))}
      <foreignObject x={stroke + 4} y={stroke + 4} width={size - (stroke + 4) * 2} height={size - (stroke + 4) * 2}>
        <div className="w-full h-full flex flex-col items-center justify-center text-center">
          <span style={{ color: "var(--text-white, #fff)", fontSize: 16, fontWeight: 700, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", lineHeight: 1.2 }}>{total}</span>
          <span style={{ color: "var(--text-muted, #64748b)", fontSize: 9, letterSpacing: "0.06em", marginTop: 2 }}>{centerLabel}</span>
        </div>
      </foreignObject>
    </svg>
  );
}

function HeatmapGrid({ data }: { data: number[][] }) {
  const cellSize = 11, gap = 3;
  const w = 24 * (cellSize + gap);
  const h = 7 * (cellSize + gap);
  const getColor = (v: number) => {
    if (v === 0) return "rgba(255, 255, 255, 0.04)";
    if (v === 1) return "#0e4429";
    if (v === 2) return "#006d32";
    if (v === 3) return "#26a641";
    return "#39d353";
  };

  return (
    <svg width="100%" viewBox={`0 0 ${w} ${h}`}>
      {data.map((row, di) =>
        row.map((val, hi) => (
          <rect
            key={`${di}-${hi}`}
            x={hi * (cellSize + gap)}
            y={di * (cellSize + gap)}
            width={cellSize}
            height={cellSize}
            rx={2}
            fill={getColor(val)}
          />
        ))
      )}
    </svg>
  );
}

function DistractionsRing({ segments, total, size = 130, stroke = 16 }: {
  segments: { label: string; count: number; pct: number; color: string }[];
  total: number;
  size?: number;
  stroke?: number;
}) {
  const cx = size / 2, cy = size / 2;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  
  const sumPct = segments.reduce((sum, seg) => sum + seg.pct, 0);
  const displaySegments = sumPct === 0
    ? [{ label: "No Distractions", count: 0, pct: 100, color: "rgba(255, 255, 255, 0.08)" }]
    : segments;
    
  const totalPct = displaySegments.reduce((s, seg) => s + seg.pct, 0) || 1;
  let offset = 0;
  const paths = displaySegments.map((seg) => {
    const dash = (seg.pct / totalPct) * circ;
    const o = offset;
    offset += dash;
    return { ...seg, dash, offset: o };
  });

  return (
    <svg width={size} height={size}>
      <circle cx={cx} cy={cy} r={r} fill="none" stroke="rgba(255,255,255,0.04)" strokeWidth={stroke} />
      {paths.map((seg, i) => (
        <circle
          key={i}
          cx={cx} cy={cy} r={r}
          fill="none"
          stroke={seg.color}
          strokeWidth={stroke}
          strokeDasharray={`${seg.dash} ${circ - seg.dash}`}
          strokeDashoffset={-seg.offset}
          transform={`rotate(-90 ${cx} ${cy})`}
          strokeLinecap="butt"
        />
      ))}
      <foreignObject x={stroke + 4} y={stroke + 4} width={size - (stroke + 4) * 2} height={size - (stroke + 4) * 2}>
        <div className="w-full h-full flex flex-col items-center justify-center text-center">
          <span style={{ color: "var(--text-white, #fff)", fontSize: 20, fontWeight: 700, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>{total}</span>
          <span style={{ color: "var(--text-muted, #64748b)", fontSize: 8, letterSpacing: "0.06em", marginTop: 1 }}>Total Blocked</span>
        </div>
      </foreignObject>
    </svg>
  );
}

const reportsStagger = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { staggerChildren: 0.07, delayChildren: 0.03 } },
  static: { opacity: 1 },
} as const;
const rDropDown = {
  hidden: { y: -30, opacity: 0 },
  show: { y: 0, opacity: 1, transition: { type: "spring", stiffness: 100, damping: 15 } },
  static: { y: 0, opacity: 1 },
} as const;
const rSlideLeft = {
  hidden: { x: -40, opacity: 0 },
  show: { x: 0, opacity: 1, transition: { type: "spring", stiffness: 100, damping: 15 } },
  static: { x: 0, opacity: 1 },
} as const;
const rSlideRight = {
  hidden: { x: 40, opacity: 0 },
  show: { x: 0, opacity: 1, transition: { type: "spring", stiffness: 100, damping: 15 } },
  static: { x: 0, opacity: 1 },
} as const;
const rSlideUp = {
  hidden: { y: 40, opacity: 0 },
  show: { y: 0, opacity: 1, transition: { type: "spring", stiffness: 100, damping: 15 } },
  static: { y: 0, opacity: 1 },
} as const;

export default function ReportsView({ showDemo = false, onNavigate }: ReportsViewProps) {
  const { analytics, summary } = useTelemetry();
  const { prefs } = useAnimations();
  const rAnim = prefs.globalMotion && prefs.reportsMotion ? "show" : "static";
  const [activeTab, setActiveTab] = useState<typeof TABS[number]>("Overview");
  const [showDatePicker, setShowDatePicker] = useState(false);
  const today = new Date();
  const lastWeek = new Date(today);
  lastWeek.setDate(today.getDate() - 6);
  const fmt = (d: Date) => d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  const [dateRange, setDateRange] = useState(`${fmt(lastWeek)} - ${fmt(today)}`);
  const [focusTrendRange, setFocusTrendRange] = useState("7 Days");
  const [scoreTrendRange, setScoreTrendRange] = useState("7 Days");

  const stats = summary?.productivityStats;
  const dailyFocus = analytics?.dailyFocus ?? [];

  const data = useMemo(() => {
    if (showDemo) {
      return {
        kpis: DEMO_KPIS,
        focusTrend: DEMO_FOCUS_TREND,
        timeDist: DEMO_TIME_DIST,
        scoreTrend: DEMO_SCORE_TREND,
        productivity: DEMO_PRODUCTIVITY,
        tasks: DEMO_TASKS,
        websites: DEMO_WEBSITES,
        distractions: DEMO_DISTRACTIONS,
        insights: DEMO_INSIGHTS,
        heatmap: DEMO_HEATMAP,
      };
    }

    const hasData = !!stats;
    const fmtTime = (minutes: number) => {
      const h = Math.floor(minutes / 60);
      const m = minutes % 60;
      return `${h}h ${m}m`;
    };

    if (hasData) {
      const focusTrend = dailyFocus.length > 0
        ? dailyFocus.map((d: { label: string; hours: number }) => ({
          day: d.label,
          hours: d.hours,
          label: fmtTime(d.hours * 60),
        }))
        : DEMO_FOCUS_TREND.map(() => ({ day: "", hours: 0, label: "0h 0m" }));

      const getSessionDuration = (s: any) => {
        if (!s.startTime || !s.endTime) return 45;
        const [sh, sm] = s.startTime.split(":").map(Number);
        const [eh, em] = s.endTime.split(":").map(Number);
        if (isNaN(sh) || isNaN(sm) || isNaN(eh) || isNaN(em)) return 45;
        const diff = (eh * 60 + em) - (sh * 60 + sm);
        return diff > 0 ? diff : 45;
      };

      // 1. Focus Time Donut (timeDist)
      let deep = 0;
      let light = 0;
      let learn = 0;
      let brk = 0;
      const sessions = analytics?.sessions ?? [];
      for (const s of sessions) {
        const task = (s.task || "").toLowerCase();
        const status = (s.status || "").toLowerCase();
        const dur = getSessionDuration(s);
        if (status === "break" || task.includes("break") || task.includes("lunch") || task.includes("rest") || task.includes("coffee")) {
          brk += dur;
        } else if (task.includes("code") || task.includes("dev") || task.includes("program") || task.includes("focus") || task.includes("ai") || task.includes("architecture") || task.includes("database")) {
          deep += dur;
        } else if (task.includes("study") || task.includes("read") || task.includes("learn") || task.includes("course") || task.includes("book") || task.includes("math")) {
          learn += dur;
        } else {
          light += dur;
        }
      }
      const totalDur = deep + light + learn + brk;
      const timeDist = totalDur > 0 ? [
        { label: "Deep Focus", value: Math.round((deep / totalDur) * 100), color: "#06b6d4" },
        { label: "Light Focus", value: Math.round((light / totalDur) * 100), color: "#a855f7" },
        { label: "Learning", value: Math.round((learn / totalDur) * 100), color: "#22c55e" },
        { label: "Breaks", value: Math.round((brk / totalDur) * 100), color: "#f59e0b" },
      ] : DEMO_TIME_DIST.map(d => ({ ...d, value: 0 }));

      // 2. Distractions Overview Ring (distractions)
      let webCount = 0;
      let appCount = 0;
      let socialCount = 0;
      let otherCount = 0;
      const socialDomains = ["youtube.com", "instagram.com", "x.com", "reddit.com", "facebook.com", "twitter.com", "tiktok.com"];
      for (const item of analytics?.distractionSites ?? []) {
        const target = item.site.toLowerCase();
        if (target.endsWith(".exe")) {
          appCount += item.count;
        } else if (socialDomains.some(d => target.includes(d))) {
          socialCount += item.count;
        } else if (target.includes(".") || target.startsWith("http")) {
          webCount += item.count;
        } else {
          otherCount += item.count;
        }
      }
      const totalDist = webCount + appCount + socialCount + otherCount;
      const distractions = totalDist > 0 ? [
        { label: "Websites", count: webCount, pct: Math.round((webCount / totalDist) * 100), color: "#06b6d4" },
        { label: "Applications", count: appCount, pct: Math.round((appCount / totalDist) * 100), color: "#a855f7" },
        { label: "Social Media", count: socialCount, pct: Math.round((socialCount / totalDist) * 100), color: "#f59e0b" },
        { label: "Other", count: otherCount, pct: Math.round((otherCount / totalDist) * 100), color: "var(--text-muted, #64748b)" },
      ] : DEMO_DISTRACTIONS.map(d => ({ ...d, count: 0, pct: 0 }));

      // 3. Top Distracting Websites
      const websitesList = (analytics?.distractionSites ?? [])
        .filter(item => !item.site.toLowerCase().endsWith(".exe"))
        .map(item => ({
          name: item.site,
          count: item.count,
          pct: 0
        }));
      const totalWeb = websitesList.reduce((acc, w) => acc + w.count, 0);
      const websites = websitesList.map(w => ({
        ...w,
        pct: totalWeb > 0 ? Math.round((w.count / totalWeb) * 100) : 0
      })).slice(0, 5);

      // 4. Completed Tasks List (tasks)
      const taskMap: Record<string, number> = {};
      for (const s of sessions) {
        if (s.task && s.status === "completed") {
          const dur = getSessionDuration(s);
          taskMap[s.task] = (taskMap[s.task] || 0) + dur;
        }
      }
      const totalTaskMins = Object.values(taskMap).reduce((acc, v) => acc + v, 0);
      const tasks = Object.entries(taskMap)
        .map(([name, mins]) => ({
          name,
          time: fmtTime(mins),
          pct: totalTaskMins > 0 ? Math.round((mins / totalTaskMins) * 100) : 0
        }))
        .sort((a, b) => b.pct - a.pct)
        .slice(0, 5);

      // 5. AI Insights List (insights)
      const insights = [] as { type: string; text: string }[];
      if (stats && stats.avgFocusScore >= 80) {
        insights.push({ type: "success", text: `Your average focus score is a high ${stats.avgFocusScore}%. Excellent system discipline!` });
      } else if (stats && stats.avgFocusScore < 60) {
        insights.push({ type: "warning", text: `Your focus score is currently ${stats.avgFocusScore}%. Avoid launching restricted applications during focus blocks.` });
      } else {
        insights.push({ type: "success", text: "You are maintaining a steady focus score. Keep consistency to build strong focus habits." });
      }
      const topWeb = websites.length > 0 ? websites[0].name : null;
      if (topWeb) {
        insights.push({ type: "warning", text: `"${topWeb}" is your top tracked web distraction. Consider placing it under Whitelisted URLs or scheduling rules.` });
      }
      if (stats && stats.tasksCompleted >= 5) {
        insights.push({ type: "success", text: `Great job completing ${stats.tasksCompleted} focus blocks! Consistent deep work builds focus stamina.` });
      }

      // 6. Contribution Heatmap (heatmap)
      const heatmap = (() => {
        const grid = Array.from({ length: 7 }, () => Array(24).fill(0));
        for (const s of sessions) {
          if (s.status !== "completed") continue;
          if (!s.dateStamp || !s.startTime || !s.endTime) continue;
          // Parse date stamp in local timezone to avoid UTC timezone-shifting bugs
          const parts = s.dateStamp.split("-").map(Number);
          if (parts.length !== 3 || parts.some(isNaN)) continue;
          const date = new Date(parts[0], parts[1] - 1, parts[2]);
          if (isNaN(date.getTime())) continue;
          const dayIdx = (date.getDay() + 6) % 7;
          const startHour = parseInt(s.startTime.split(":")[0], 10);
          const endHour = parseInt(s.endTime.split(":")[0], 10);
          if (isNaN(startHour) || isNaN(endHour)) continue;
          for (let h = startHour; h <= endHour && h < 24; h++) {
            grid[dayIdx][h] += 1;
          }
        }
        return grid.map(row => row.map(v => Math.min(v, 4)));
      })();

      return {
        kpis: [
          { icon: Clock, title: "Total Focus Time", value: stats?.totalFocusTime || "0h 0m", trend: "--", up: true, color: "#06b6d4", sparkline: [] as number[] },
          { icon: Calendar, title: "Focus Score", value: `${stats?.avgFocusScore ?? 0}%`, trend: "--", up: true, color: "#a855f7", sparkline: [] as number[] },
          { icon: Star, title: "Tasks Completed", value: String(stats?.tasksCompleted ?? 0), trend: "--", up: true, color: "#22c55e", sparkline: [] as number[] },
          { icon: CheckCircle2, title: "Distractions Blocked", value: String(analytics?.totalDistractions ?? 0), trend: "--", up: true, color: "#f59e0b", sparkline: [] as number[] },
        ],
        focusTrend,
        timeDist,
        scoreTrend: (stats?.trend?.scores ?? []).map((s: number, i: number) => ({ day: stats?.trend?.labels?.[i] ?? `Day ${i + 1}`, score: s })),
        productivity: [
          { label: "Focused Time", value: stats?.totalFocusTime || "0h 0m" },
          { label: "Productive Tasks", value: `${stats?.tasksCompleted ?? 0} tasks` },
          { label: "Distractions", value: `${analytics?.totalDistractions ?? 0} blocked` },
          { label: "Break Time", value: "0h 0m" },
        ],
        tasks,
        websites,
        distractions,
        insights,
        heatmap,
      };
    }

    return null;
  }, [showDemo, stats, dailyFocus, analytics]);

  const handleExport = useCallback(async () => {
    try {
      await invoke("export_analytics_report");
    } catch {
      try {
        await exportProductivityReport("pdf");
      } catch {}
    }
  }, []);

  if (activeTab !== "Overview") {
    return (
      <motion.div variants={reportsStagger} initial={rAnim === "show" ? "hidden" : false} animate={rAnim} className="flex flex-col gap-4 antialiased tracking-wide">
        <FadeIn delay={0}>
          <div className="flex items-center justify-between mb-6">
            <div>
              <h1 style={{ color: "var(--text-white, #fff)", fontSize: 18, fontWeight: 700, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.06em" }}>REPORTS</h1>
              <p style={{ color: "var(--text-muted, #64748b)", fontSize: 11, marginTop: 2, letterSpacing: "0.04em" }}>Deep insights into your focus, productivity and system discipline</p>
            </div>
            <div className="flex items-center gap-3">
              <div className="relative">
                <button onClick={() => setShowDatePicker(!showDatePicker)} className={dropdownBtn}>
                  <Calendar size={12} />
                  <span>{dateRange}</span>
                  <ChevronDown size={10} />
                </button>
              </div>
              <button onClick={handleExport} className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-white/10 hover:bg-white/5 text-slate-400 hover:text-white text-xs font-semibold transition-all">
                <Download size={12} />
                Export Report
              </button>
            </div>
          </div>
        </FadeIn>
        <div 
          className="sdes-glass flex items-center gap-2 overflow-x-auto whitespace-nowrap scrollbar-thin" 
          style={{ 
            padding: "6px 12px", 
            marginBottom: 24,
            width: "100%",
            boxSizing: "border-box",
          }}
        >
          {TABS.map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`sdes-tab ${activeTab === tab ? "active" : ""}`}
            >
              {tab}
            </button>
          ))}
        </div>
        <div className="flex flex-col items-center justify-center py-20">
          <Info size={32} style={{ color: "#334155", marginBottom: 12 }} />
          <p style={{ color: "var(--text-muted, #475569)", fontSize: 14, fontWeight: 600, letterSpacing: "0.04em" }}>Coming Soon</p>
          <p style={{ color: "#334155", fontSize: 11, marginTop: 4 }}>This section is under development</p>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div variants={reportsStagger} initial={rAnim === "show" ? "hidden" : false} animate={rAnim} className="flex flex-col gap-4 antialiased tracking-wide">
      {/* ═══ HEADER ═══ */}
      <motion.div variants={rDropDown} initial="hidden" animate="show">
      <FadeIn delay={0}>
        <div className="flex items-center justify-between mb-4">
          <div>
            <h1 style={{ color: "var(--text-white, #fff)", fontSize: 18, fontWeight: 700, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.06em" }}>REPORTS</h1>
            <p style={{ color: "var(--text-muted, #64748b)", fontSize: 11, marginTop: 2, letterSpacing: "0.04em" }}>
              Deep insights into your focus, productivity and system discipline
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="relative">
              <button onClick={() => setShowDatePicker(!showDatePicker)} className={dropdownBtn}>
                <Calendar size={12} />
                <span>{dateRange}</span>
                <ChevronDown size={10} />
              </button>
              {showDatePicker && (
                <div style={{
                  position: "absolute", right: 0, top: "100%", marginTop: 4, zIndex: 50,
                  background: "rgba(8,15,35,0.95)", backdropFilter: "blur(24px)",
                  border: "1px solid rgba(255,255,255,0.1)", borderRadius: 12, padding: 8, minWidth: 200,
                }}>
                  {["18 May - 24 May 2026", "20 May - 26 May 2026", "25 May - 31 May 2026", "This Month"].map((r) => (
                    <div
                      key={r}
                      onClick={() => { setDateRange(r); setShowDatePicker(false); }}
                      style={{
                        padding: "8px 12px", borderRadius: 8, cursor: "pointer", color: dateRange === r ? "#06b6d4" : "#94a3b8",
                        fontSize: 12, fontWeight: 600, transition: "all 0.15s",
                      }}
                      onMouseEnter={e => { e.currentTarget.style.background = "rgba(6,182,212,0.1)"; }}
                      onMouseLeave={e => { e.currentTarget.style.background = "transparent"; }}
                    >
                      {r}
                    </div>
                  ))}
                </div>
              )}
            </div>
            <button onClick={handleExport} className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-white/10 hover:bg-white/5 text-slate-400 hover:text-white text-xs font-semibold transition-all cursor-pointer">
              <Download size={12} />
              Export Report
            </button>
          </div>
        </div>
      </FadeIn>

      </motion.div>

      {/* ═══ TABS ═══ */}
      <motion.div variants={rDropDown}>
      <FadeIn delay={30}>
        <div 
          className="sdes-glass flex items-center gap-2 overflow-x-auto whitespace-nowrap scrollbar-thin" 
          style={{ 
            padding: "6px 12px", 
            width: "100%",
            boxSizing: "border-box",
          }}
        >
          {TABS.map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`sdes-tab ${activeTab === tab ? "active" : ""}`}
            >
              {tab}
            </button>
          ))}
        </div>
      </FadeIn>

      </motion.div>

      {/* ═══ TIER 1: 6 KPI CARDS ═══ */}
      <motion.div variants={rDropDown} initial="hidden" animate="show">
      <FadeIn delay={60}>
        <div className="grid grid-cols-4 gap-4 w-full">
          {(data?.kpis ?? DEMO_KPIS).map((kpi, i) => (
            <div
              key={i}
              className="dashboard-card" style={{ ...glassCardStyle, padding: 14, display: "flex", flexDirection: "column", justifyContent: "space-between", position: "relative", overflow: "hidden" }}
              onMouseEnter={handleCardEnter}
              onMouseLeave={handleCardLeave}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                <div>
                  <div style={{ color: "var(--text-muted, #64748b)", fontSize: 10, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", marginBottom: 4 }}>{kpi.title}</div>
                  <div style={{ color: "var(--text-white, #fff)", fontSize: 18, fontWeight: 900, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.02em" }}>{kpi.value}</div>
                  <div style={{ color: kpi.up ? "#22c55e" : "#ef4444", fontSize: 11, fontWeight: 600, marginTop: 2 }}>
                    {kpi.up ? <TrendingUp size={11} className="inline mr-0.5" /> : <TrendingDown size={11} className="inline mr-0.5" />}
                    {kpi.trend}
                  </div>
                </div>
                <div style={{ opacity: 0.15 }}>
                  <kpi.icon size={28} color={kpi.color} />
                </div>
              </div>
              <div style={{ marginTop: 8, height: 24 }}>
                {(data?.kpis ? data.kpis[i].sparkline : kpi.sparkline).length > 0 ? (
                  <MiniSparkline data={data?.kpis ? data.kpis[i].sparkline : kpi.sparkline} color={kpi.color} />
                ) : (
                  <div style={{ height: 24 }} />
                )}
              </div>
              <div style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: 2, background: `linear-gradient(90deg, transparent, ${kpi.color}, transparent)`, opacity: 0.4 }} />
            </div>
          ))}
        </div>
      </FadeIn>

      </motion.div>

      {/* ═══ TIER 2: MAIN TREND CHARTS ═══ */}
      <motion.div variants={rDropDown} initial="hidden" animate="show" style={{ display: "contents" }}>
      <FadeIn delay={90}>
        <div className="grid grid-cols-12 gap-4 w-full">
          {/* Left: Focus Time Trend (col-span-8) */}
          <motion.div variants={rSlideLeft} initial="hidden" animate="show" className="col-span-8 dashboard-card" style={{ ...glassCardStyle, padding: 16 }} onMouseEnter={handleCardEnter} onMouseLeave={handleCardLeave}>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <div style={{ width: 12, height: 12, borderRadius: 3, background: "linear-gradient(135deg, #06b6d4, #a855f7)" }} />
                <span style={sectionHeaderStyle}>FOCUS TIME TREND</span>
              </div>
              <div className="relative">
                <button className={dropdownBtn} onClick={() => setFocusTrendRange(focusTrendRange === "7 Days" ? "14 Days" : "7 Days")}>
                  {focusTrendRange}
                  <ChevronDown size={10} />
                </button>
              </div>
            </div>
            {(data?.focusTrend ?? DEMO_FOCUS_TREND).some(d => d.hours > 0) ? (
              <ResponsiveContainer width="100%" height={190}>
                <BarChart data={data?.focusTrend ?? DEMO_FOCUS_TREND} barCategoryGap="20%">
                  <defs>
                    <linearGradient id="barGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#06b6d4" stopOpacity={1} />
                      <stop offset="100%" stopColor="#a855f7" stopOpacity={0.4} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" vertical={false} />
                  <XAxis dataKey="day" tick={{ fill: "#64748b", fontSize: 10, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }} axisLine={false} tickLine={false} />
                  <YAxis domain={[0, 12]} tick={{ fill: "#64748b", fontSize: 10, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }} axisLine={false} tickLine={false} tickFormatter={(v: number) => `${v}h`} />
                  <Tooltip
                    cursor={{ fill: "rgba(255, 255, 255, 0.05)" }}
                    contentStyle={{ background: "rgba(8,15,35,0.95)", border: "1px solid rgba(6,182,212,0.3)", borderRadius: 8, color: "var(--text-primary, #e2e8f0)", fontSize: 11 }}
                  />
                  <Bar dataKey="hours" fill="url(#barGradient)" radius={[4, 4, 0, 0]} maxBarSize={36} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex items-center justify-center" style={{ height: 190 }}>
                <p style={{ color: "var(--text-muted, #475569)", fontSize: 12 }}>No focus time data available</p>
              </div>
            )}
          </motion.div>

          {/* Right: Time Distribution (col-span-4) */}
          <motion.div variants={rSlideRight} initial="hidden" animate="show" className="col-span-4 dashboard-card" style={{ ...glassCardStyle, padding: 16 }} onMouseEnter={handleCardEnter} onMouseLeave={handleCardLeave}>
            <div className="flex items-center gap-2 mb-4">
              <div style={{ width: 12, height: 12, borderRadius: 3, background: "linear-gradient(135deg, #06b6d4, #22c55e)" }} />
              <span style={sectionHeaderStyle}>TIME DISTRIBUTION</span>
            </div>
            <div className="flex items-start gap-4">
              <NeonDonut
                segments={data?.timeDist ?? DEMO_TIME_DIST}
                total={showDemo ? "32h 45m" : (stats?.totalFocusTime || "0h 0m")}
                centerLabel="Total"
                size={130}
                stroke={16}
              />
              <div className="flex flex-col gap-2 flex-1 pt-2">
                {(data?.timeDist ?? DEMO_TIME_DIST).map((seg, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <div style={{ width: 8, height: 8, borderRadius: "50%", background: seg.color, boxShadow: `0 0 6px ${seg.color}` }} />
                    <span style={{ color: "var(--text-secondary, #94a3b8)", fontSize: 10, fontWeight: 600, flex: 1, letterSpacing: "0.04em" }}>{seg.label}</span>
                    <span style={{ color: "var(--text-primary, #e2e8f0)", fontSize: 11, fontWeight: 700, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>{seg.value}%</span>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        </div>
      </FadeIn>
      </motion.div>


      {/* ═══ TIER 4: ENFORCEMENT & INSIGHTS ═══ */}
      <motion.div variants={rSlideUp} initial="hidden" animate="show">
      <FadeIn delay={150}>
        <div className="grid grid-cols-12 gap-4 w-full pb-6">
          {/* Panel 1: Distractions Overview (col-span-4) */}
          <div className="col-span-4 dashboard-card" style={{ ...glassCardStyle, padding: 16 }} onMouseEnter={handleCardEnter} onMouseLeave={handleCardLeave}>
            <div className="flex items-center gap-2 mb-4">
              <div style={{ width: 12, height: 12, borderRadius: 3, background: "#f59e0b" }} />
              <span style={sectionHeaderStyle}>DISTRACTIONS OVERVIEW</span>
            </div>
            <div className="flex items-center gap-3">
              <DistractionsRing
                segments={data?.distractions ?? DEMO_DISTRACTIONS}
                total={(data?.distractions ?? DEMO_DISTRACTIONS).reduce((s, d) => s + d.count, 0)}
                size={110}
                stroke={14}
              />
              <div className="flex flex-col gap-1.5 flex-1">
                {(data?.distractions ?? DEMO_DISTRACTIONS).map((d, i) => (
                  <div key={i} className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <div style={{ width: 6, height: 6, borderRadius: "50%", background: d.color }} />
                      <span style={{ color: "var(--text-secondary, #94a3b8)", fontSize: 9, fontWeight: 600, letterSpacing: "0.03em" }}>{d.label}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <span style={{ color: "var(--text-primary, #e2e8f0)", fontSize: 9, fontWeight: 700, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>{d.count}</span>
                      <span style={{ color: "var(--text-muted, #64748b)", fontSize: 8, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>({d.pct}%)</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Panel 2: Most Distracting Websites (col-span-4) */}
          <div className="col-span-4 dashboard-card" style={{ ...glassCardStyle, padding: 16 }} onMouseEnter={handleCardEnter} onMouseLeave={handleCardLeave}>
            <div className="flex items-center gap-2 mb-4">
              <div style={{ width: 12, height: 12, borderRadius: 3, background: "#ef4444" }} />
              <span style={sectionHeaderStyle}>MOST DISTRACTING WEBSITES</span>
            </div>
            <div className="flex flex-col gap-2.5">
              {(data?.websites ?? DEMO_WEBSITES).length > 0 ? (
                (data?.websites ?? DEMO_WEBSITES).map((site, i) => {
                  const favicons: Record<string, string> = {
                    "youtube.com": "Y", "instagram.com": "I", "x.com": "X", "reddit.com": "R",
                  };
                  const colors: Record<string, string> = {
                    "youtube.com": "#ff0000", "instagram.com": "#e4405f", "x.com": "#1da1f2", "reddit.com": "#ff4500",
                  };
                  const maxCount = Math.max(...(data?.websites ?? DEMO_WEBSITES).map(s => s.count));
                  return (
                    <div key={i}>
                      <div className="flex items-center gap-2 mb-1">
                        <div style={{
                          width: 18, height: 18, borderRadius: 4,
                          background: `${colors[site.name] || "#64748b"}30`,
                          display: "flex", alignItems: "center", justifyContent: "center",
                          fontSize: 9, fontWeight: 700, color: colors[site.name] || "#64748b",
                          fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                        }}>
                          {favicons[site.name] || "W"}
                        </div>
                        <span style={{ color: "var(--text-primary, #e2e8f0)", fontSize: 11, fontWeight: 600, flex: 1, letterSpacing: "0.03em" }}>{site.name}</span>
                        <span style={{ color: "var(--text-secondary, #94a3b8)", fontSize: 10, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>{site.count} times</span>
                      </div>
                      <div style={{ height: 3, borderRadius: 2, background: "rgba(8,12,24,0.15)", overflow: "hidden" }}>
                        <div style={{
                          height: "100%", borderRadius: 2,
                          background: "linear-gradient(90deg, #06b6d4, #a855f7)",
                          width: `${maxCount > 0 ? (site.count / maxCount) * 100 : 0}%`,
                          transition: "width 0.8s ease",
                        }} />
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="flex items-center justify-center py-6">
                  <p style={{ color: "var(--text-muted, #475569)", fontSize: 12 }}>No distraction data</p>
                </div>
              )}
            </div>
          </div>

          {/* Panel 3: Session Consistency (col-span-4) */}
          <div className="col-span-4 dashboard-card" style={{ ...glassCardStyle, padding: 16 }} onMouseEnter={handleCardEnter} onMouseLeave={handleCardLeave}>
            <div className="flex items-center gap-2 mb-4">
              <div style={{ width: 12, height: 12, borderRadius: 3, background: "linear-gradient(135deg, #06b6d4, #a855f7)" }} />
              <span style={sectionHeaderStyle}>SESSION CONSISTENCY</span>
            </div>
            <div className="flex gap-1">
              <div className="flex flex-col gap-[3px] pt-1 pr-1">
                {["Mon", "", "Wed", "", "Fri", "", ""].map((d, i) => (
                  <span key={i} style={{ color: "var(--text-muted, #94a3b8)", fontSize: 9, fontWeight: 500, height: 11, display: "flex", alignItems: "center" }}>{d}</span>
                ))}
              </div>
              <div className="flex-1">
                <HeatmapGrid data={data?.heatmap ?? DEMO_HEATMAP} />
              </div>
            </div>
            <div className="flex items-center justify-end gap-[3px] mt-2">
              <span style={{ color: "var(--text-muted, #94a3b8)", fontSize: 10, marginRight: 4 }}>Less</span>
              {[0, 1, 2, 3, 4].map((v) => (
                <div key={v} style={{
                  width: 11, height: 11, borderRadius: 2,
                  background: v === 0 ? "rgba(255, 255, 255, 0.04)" : v === 1 ? "#0e4429" : v === 2 ? "#006d32" : v === 3 ? "#26a641" : "#39d353",
                }} />
              ))}
              <span style={{ color: "var(--text-muted, #94a3b8)", fontSize: 10, marginLeft: 4 }}>More</span>
            </div>
          </div>


        </div>
      </FadeIn>
      </motion.div>
    </motion.div>
  );
}
