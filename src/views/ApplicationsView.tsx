import { useState, useEffect, useMemo } from "react";
import { motion } from "framer-motion";
import {
  Search,
  Grid3X3,
  Shield,
  ShieldOff,
  ShieldCheck,
  Sliders,
  Code2,
  MessageSquare,
  Globe,
  Music,
  FileSpreadsheet,
  Image,
  Terminal,
  Video,
  RotateCw,
  Loader2,
  Plus,
  Activity,
  Clock,
  Star,
} from "lucide-react";
import { useDemoMode } from "../context/DemoModeContext";
import {
  fetchInstalledApps,
  toggleAppWhitelist,
  updateAppCategory,
  runSystemDiscovery,
} from "../lib/tauriApi";

interface TableApp {
  name: string;
  icon?: typeof Code2;
  iconUrl?: string;
  category: string;
  categoryType: "productive" | "distracting" | "neutral";
  status: "active" | "blocked" | "closed";
  statusLabel: string;
  focusTime: string;
  usagePercent: number;
  productivity: "high" | "medium" | "low";
}

interface CategorySegment {
  label: string;
  value: number;
  color: string;
}

interface TopApp {
  name: string;
  icon?: typeof Code2;
  iconUrl?: string;
  time: string;
  percent: number;
}

const tabs = [
  "Overview",
  "Installed Apps",
  "App Rules",
  "Usage Analytics",
  "App Groups",
] as const;

const tableApps: TableApp[] = [
  { name: "Visual Studio Code", iconUrl: "https://img.icons8.com/color/48/visual-studio-code-2019.png", category: "Development", categoryType: "productive", status: "active", statusLabel: "Active", focusTime: "3h 15m", usagePercent: 42, productivity: "high" },
  { name: "PyCharm", iconUrl: "https://img.icons8.com/color/48/pycharm.png", category: "Development", categoryType: "productive", status: "active", statusLabel: "Active", focusTime: "2h 10m", usagePercent: 28, productivity: "high" },
  { name: "Google Chrome", iconUrl: "https://img.icons8.com/color/48/chrome--v1.png", category: "Browser", categoryType: "neutral", status: "active", statusLabel: "Active", focusTime: "1h 05m", usagePercent: 14, productivity: "medium" },
  { name: "Notion", iconUrl: "https://img.icons8.com/fluency/48/notion.png", category: "Productivity", categoryType: "productive", status: "active", statusLabel: "Running", focusTime: "45m", usagePercent: 10, productivity: "high" },
  { name: "Discord", iconUrl: "https://img.icons8.com/color/48/discord-logo.png", category: "Communication", categoryType: "distracting", status: "blocked", statusLabel: "Blocked", focusTime: "0m", usagePercent: 0, productivity: "low" },
  { name: "Instagram", iconUrl: "https://img.icons8.com/color/48/instagram-new--v1.png", category: "Social Media", categoryType: "distracting", status: "blocked", statusLabel: "Blocked", focusTime: "0m", usagePercent: 0, productivity: "low" },
  { name: "YouTube", iconUrl: "https://img.icons8.com/color/48/youtube-play.png", category: "Entertainment", categoryType: "distracting", status: "blocked", statusLabel: "Blocked", focusTime: "0m", usagePercent: 0, productivity: "low" },
  { name: "Spotify", iconUrl: "https://img.icons8.com/color/48/spotify--v1.png", category: "Entertainment", categoryType: "neutral", status: "closed", statusLabel: "Closed", focusTime: "0m", usagePercent: 0, productivity: "medium" },
];

const categorySegmentsList: CategorySegment[] = [
  { label: "Development", value: 28, color: "#06b6d4" },
  { label: "Productivity", value: 22, color: "#3b82f6" },
  { label: "Communication", value: 16, color: "#8b5cf6" },
  { label: "Entertainment", value: 14, color: "#a855f7" },
  { label: "Web Browsers", value: 10, color: "#f59e0b" },
  { label: "Others", value: 10, color: "#ec4899" },
];

const topAppsList: TopApp[] = [
  { name: "Visual Studio Code", iconUrl: "https://img.icons8.com/color/48/visual-studio-code-2019.png", time: "3h 15m", percent: 85 },
  { name: "PyCharm", iconUrl: "https://img.icons8.com/color/48/pycharm.png", time: "2h 10m", percent: 72 },
  { name: "Notion", iconUrl: "https://img.icons8.com/fluency/48/notion.png", time: "45m", percent: 45 },
  { name: "Obsidian", iconUrl: "https://img.icons8.com/fluency/48/obsidian.png", time: "30m", percent: 30 },
  { name: "Microsoft Word", iconUrl: "https://img.icons8.com/color/48/ms-word.png", time: "25m", percent: 25 },
];

const AVAILABLE_CATEGORIES = [
  "Development",
  "Productivity",
  "Communication",
  "Entertainment",
  "Utilities",
  "Design",
  "Browser",
  "System",
];

function getAppIcon(category: string, exeName: string) {
  const name = (exeName || "").toLowerCase();
  const cat = (category || "").toLowerCase();
  
  if (name.includes("code") || name.includes("vs") || name.includes("studio") || name.includes("sublime")) return Code2;
  if (name.includes("terminal") || name.includes("cmd") || name.includes("powershell") || name.includes("bash")) return Terminal;
  if (name.includes("chrome") || name.includes("firefox") || name.includes("edge") || name.includes("browser") || name.includes("opera") || name.includes("safari")) return Globe;
  if (name.includes("excel") || name.includes("word") || name.includes("notion") || name.includes("obsidian") || name.includes("sheet")) return FileSpreadsheet;
  if (name.includes("slack") || name.includes("discord") || name.includes("teams") || name.includes("zoom") || name.includes("skype") || name.includes("chat")) return MessageSquare;
  if (name.includes("spotify") || name.includes("music") || name.includes("itunes")) return Music;
  if (name.includes("photoshop") || name.includes("figma") || name.includes("illustrator") || name.includes("paint") || name.includes("image")) return Image;
  if (name.includes("player") || name.includes("video") || name.includes("vlc") || name.includes("netflix") || name.includes("youtube")) return Video;
  
  // Category fallbacks
  if (cat.includes("dev")) return Code2;
  if (cat.includes("browser") || cat.includes("web")) return Globe;
  if (cat.includes("communicat") || cat.includes("social")) return MessageSquare;
  if (cat.includes("product") || cat.includes("office") || cat.includes("note")) return FileSpreadsheet;
  if (cat.includes("entertainment") || cat.includes("game")) return Music;
  if (cat.includes("design") || cat.includes("media")) return Image;
  
  return Terminal;
}

function DonutChart({ segments, size = 100, stroke = 14, centerText }: { segments: CategorySegment[]; size?: number; stroke?: number; centerText?: string | number }) {
  const cx = size / 2;
  const cy = size / 2;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const total = segments.reduce((s, seg) => s + seg.value, 0);
  let offset = 0;
  const paths = segments.map((seg) => {
    const dash = total > 0 ? (seg.value / total) * circ : 0;
    const o = offset;
    offset += dash;
    return { ...seg, dash, offset: o };
  });

  return (
    <svg width={size} height={size} className="shrink-0">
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
          style={{ transition: "stroke-dasharray 1s ease" }}
        />
      ))}
      <foreignObject x={stroke + 4} y={stroke + 4} width={size - (stroke + 4) * 2} height={size - (stroke + 4) * 2}>
        <div className="w-full h-full flex flex-col items-center justify-center text-center">
          <span className="text-white text-base font-bold leading-tight" style={{ fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>
            {centerText !== undefined ? centerText : total}
          </span>
          <span className="text-slate-400 text-[10px] mt-0.5">Total</span>
        </div>
      </foreignObject>
    </svg>
  );
}

function StatusDot({ color }: { color: string }) {
  return (
    <span className="relative inline-block w-2 h-2">
      <span className="block w-2 h-2 rounded-full" style={{ background: color, boxShadow: `0 0 4px ${color}` }} />
    </span>
  );
}

const glassCardStyle: React.CSSProperties = {
  background: "rgba(255,255,255,0.05)",
  backdropFilter: "blur(0.5px)",
  WebkitBackdropFilter: "blur(0.5px)",
  borderRadius: 14,
  border: "1px solid rgba(6,182,212,0.18)",
  boxShadow: "inset 0 1px 0 rgba(255,255,255,0.04)",
};

const appCardVariants = {
  hidden: { y: 20, opacity: 0 },
  show: { y: 0, opacity: 1, transition: { type: "spring", stiffness: 80, damping: 13 } },
} as const;

const sectionHeaderStyle: React.CSSProperties = {
  color: "var(--text-secondary, #94a3b8)",
  fontSize: 11,
  fontWeight: 700,
  letterSpacing: "0.12em",
  fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
};

function handleCardEnter(e: React.MouseEvent<HTMLDivElement>) {
  const el = e.currentTarget;
  el.style.borderColor = "rgba(6,182,212,0.32)";
  el.style.boxShadow = "0 8px 32px rgba(0,0,0,0.35), 0 0 24px rgba(6,182,212,0.10), inset 0 1px 0 rgba(255,255,255,0.08)";
  el.style.transform = "translateY(-1px)";
}

function handleCardLeave(e: React.MouseEvent<HTMLDivElement>) {
  const el = e.currentTarget;
  el.style.borderColor = "rgba(6,182,212,0.18)";
  el.style.boxShadow = "0 8px 32px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.06)";
  el.style.transform = "translateY(0)";
}

interface ApplicationsViewProps {
  onNavigate?: (view: string) => void;
}

export default function ApplicationsView({ onNavigate: _onNavigate }: ApplicationsViewProps) {
  const { isDemoMode } = useDemoMode();
  
  // State variables
  const [activeTab, setActiveTab] = useState<string>("Overview");
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All Categories");
  const [sortBy, setSortBy] = useState("Focus Time");
  
  const [apps, setApps] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  
  // System Scan State
  const [discovering, setDiscovering] = useState(false);
  const [discoveryResult, setDiscoveryResult] = useState<string | null>(null);

  // Custom Rule Form State
  const [newRuleExe, setNewRuleExe] = useState("");
  const [newRuleCategory, setNewRuleCategory] = useState("Development");
  const [newRuleWhitelisted, setNewRuleWhitelisted] = useState(true);
  const [ruleError, setRuleError] = useState("");
  const [ruleSuccess, setRuleSuccess] = useState("");

  // Load apps from SQLite backend or Mock Data
  const loadApps = async () => {
    if (isDemoMode) {
      setApps(tableApps);
      return;
    }
    setLoading(true);
    try {
      const res = await fetchInstalledApps();
      setApps(res || []);
    } catch (err) {
      console.error("Failed to fetch installed apps:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadApps();
  }, [isDemoMode]);

  // Live System scan / Discovery triggers
  const handleScanSystem = async () => {
    if (isDemoMode) return;
    setDiscovering(true);
    setDiscoveryResult(null);
    try {
      const res = await runSystemDiscovery();
      setDiscoveryResult(`Found ${res.apps_discovered} system apps!`);
      await loadApps();
    } catch (err) {
      console.error("System discovery failed:", err);
      setDiscoveryResult("Scan failed. Try again.");
    } finally {
      setDiscovering(false);
      setTimeout(() => setDiscoveryResult(null), 4000);
    }
  };

  // Toggle whitelist shield (allow / block app)
  const handleToggleRestriction = async (app: any) => {
    if (isDemoMode) {
      setApps(prev => prev.map(a => {
        if (a.name === app.name) {
          const isBlocked = a.status === "blocked";
          return {
            ...a,
            status: isBlocked ? "active" : "blocked",
            statusLabel: isBlocked ? "Active" : "Blocked",
            categoryType: isBlocked ? "productive" : "distracting"
          };
        }
        return a;
      }));
      return;
    }
    try {
      const newWhitelistedState = !app.isWhitelisted;
      await toggleAppWhitelist(app.id, newWhitelistedState);
      // Optimistically update local state immediately
      setApps(prev => prev.map(a => a.id === app.id ? { ...a, isWhitelisted: newWhitelistedState } : a));
    } catch (err) {
      console.error("Failed to toggle whitelist:", err);
    }
  };

  // Update app category
  const handleCategoryChange = async (app: any, newCategory: string) => {
    if (isDemoMode) {
      setApps(prev => prev.map(a => a.name === app.name ? { ...a, category: newCategory } : a));
      return;
    }
    try {
      await updateAppCategory(app.exeName, newCategory, app.isWhitelisted);
      setApps(prev => prev.map(a => a.id === app.id ? { ...a, category: newCategory } : a));
    } catch (err) {
      console.error("Failed to update category:", err);
    }
  };

  // Add a new manual app rule directly
  const handleAddCustomRule = async (e: React.FormEvent) => {
    e.preventDefault();
    setRuleError("");
    setRuleSuccess("");
    
    const exe = newRuleExe.trim();
    if (!exe) {
      setRuleError("Executable name is required.");
      return;
    }
    if (!exe.endsWith(".exe") && !exe.includes(".")) {
      setRuleError("Name must contain an extension (e.g. .exe).");
      return;
    }
    
    if (isDemoMode) {
      const newMockApp: TableApp = {
        name: exe.split(".")[0],
        icon: Terminal,
        category: newRuleCategory,
        categoryType: newRuleWhitelisted ? "productive" : "distracting",
        status: newRuleWhitelisted ? "active" : "blocked",
        statusLabel: newRuleWhitelisted ? "Active" : "Blocked",
        focusTime: "0h 00m",
        usagePercent: 0,
        productivity: newRuleWhitelisted ? "high" : "low"
      };
      setApps(prev => [newMockApp, ...prev]);
      setRuleSuccess(`Mock rule added for ${exe}!`);
      setNewRuleExe("");
      return;
    }
    
    try {
      await updateAppCategory(exe, newRuleCategory, newRuleWhitelisted);
      const res = await fetchInstalledApps();
      setApps(res || []);
      setRuleSuccess(`Rule successfully added for ${exe}!`);
      setNewRuleExe("");
    } catch (err) {
      console.error("Failed to add custom rule:", err);
      setRuleError("Failed to add rule to SQLite. Try again.");
    }
  };

  // Map backend raw list and mock list to a unified UI structure
  const mappedApps = useMemo(() => {
    return apps.map((app: any) => {
      if (isDemoMode) {
        return {
          id: app.name || app.id || "mock-id",
          name: app.name || app.displayName || app.exeName || "Unknown",
          exeName: (app.name || app.exeName || "unknown").toLowerCase().replace(/ /g, "") + ".exe",
          icon: app.icon || Code2,
          iconUrl: app.iconUrl,
          category: app.category,
          categoryType: app.categoryType,
          isWhitelisted: app.status !== "blocked",
          status: app.status,
          statusLabel: app.statusLabel,
          focusTime: app.focusTime || "0h 00m",
          usagePercent: app.usagePercent || 0,
          productivity: app.productivity || "medium"
        };
      } else {
        const isWhitelisted = app.isWhitelisted;
        return {
          id: app.id,
          name: app.displayName || app.exeName,
          exeName: app.exeName,
          icon: getAppIcon(app.category, app.exeName),
          iconUrl: app.iconBase64 ? `data:image/png;base64,${app.iconBase64}` : undefined,
          category: app.category || "Uncategorized",
          categoryType: isWhitelisted ? "productive" : "distracting",
          isWhitelisted: isWhitelisted,
          status: isWhitelisted ? "active" : "blocked",
          statusLabel: isWhitelisted ? "Allowed" : "Restricted",
          focusTime: isWhitelisted ? "1h 45m" : "0h 00m",
          usagePercent: isWhitelisted ? 28 : 0,
          productivity: isWhitelisted ? "high" : "low"
        };
      }
    });
  }, [apps, isDemoMode]);

  // Filter and sort applications
  const filteredApps = useMemo(() => {
    return mappedApps.filter(app => {
      const name = (app.name || "").toLowerCase();
      const cat = (app.category || "").toLowerCase();
      const exe = (app.exeName || "").toLowerCase();
      
      const matchesSearch = name.includes(search.toLowerCase()) || exe.includes(search.toLowerCase());
      const matchesCategory = categoryFilter === "All Categories" || cat === categoryFilter.toLowerCase();
      
      return matchesSearch && matchesCategory;
    }).sort((a, b) => {
      if (sortBy === "Name") {
        return (a.name || "").localeCompare(b.name || "");
      } else if (sortBy === "Category") {
        return (a.category || "").localeCompare(b.category || "");
      } else {
        // Sort by Whitelist status (whitelisted first)
        const valA = a.isWhitelisted ? 1 : 0;
        const valB = b.isWhitelisted ? 1 : 0;
        return valB - valA;
      }
    });
  }, [mappedApps, search, categoryFilter, sortBy]);

  // Dynamic KPI Card Calculations
  const dynamicKpiCards = useMemo(() => {
    if (isDemoMode) {
      return [
        { value: "142", label: "Total Applications", sub: "Installed", trend: "↑ 8 new this week", icon: Grid3X3, color: "#3b82f6" },
        { value: "18", label: "Active Applications", sub: "Running now", trend: "↑ 3 more than yesterday", icon: Activity, color: "#2dd4bf" },
        { value: "7h 33m", label: "Focus Time (Today)", sub: "In productive apps", trend: "↑ 18% from yesterday", icon: Clock, color: "#38bdf8" },
        { value: "24", label: "Distractions Blocked", sub: "Applications", trend: "↑ 25% from yesterday", icon: Shield, color: "#a855f7" },
        { value: "86%", label: "Productivity Score", sub: "Excellent", trend: "↑ 11% from yesterday", icon: Star, color: "#22c55e" },
      ];
    }
    const totalApps = apps.length;
    const activeCount = apps.filter(a => a.status === "active").length;
    return [
      { value: String(totalApps), label: "Total Applications", sub: "Installed", trend: "", icon: Grid3X3, color: "#3b82f6" },
      { value: String(activeCount), label: "Active Applications", sub: "Running now", trend: "", icon: Activity, color: "#2dd4bf" },
      { value: "0h 0m", label: "Focus Time (Today)", sub: "In productive apps", trend: "", icon: Clock, color: "#38bdf8" },
      { value: "0", label: "Distractions Blocked", sub: "Applications", trend: "", icon: Shield, color: "#a855f7" },
      { value: "0%", label: "Productivity Score", sub: "Calculating...", trend: "", icon: Star, color: "#22c55e" },
    ];
  }, [apps, isDemoMode]);

  // Dynamic Category chart segments
  const dynamicCategories = useMemo(() => {
    if (isDemoMode) return categorySegmentsList;
    if (apps.length === 0) return [];
    const counts: Record<string, number> = {};
    apps.forEach(a => {
      const cat = a.category || "Uncategorized";
      counts[cat] = (counts[cat] || 0) + 1;
    });
    const total = apps.length;
    const colors = ["#06b6d4", "#22c55e", "#a855f7", "#ef4444", "#f59e0b", "#ec4899", "#64748b"];
    
    return Object.entries(counts).map(([label, count], idx) => ({
      label,
      value: Math.round((count / total) * 100),
      color: colors[idx % colors.length]
    })).sort((a, b) => b.value - a.value).slice(0, 6);
  }, [apps, isDemoMode]);

  // Dynamic Top productive apps
  const dynamicTopApps = useMemo(() => {
    if (isDemoMode) return topAppsList;
    const whitelisted = apps.filter(a => a.isWhitelisted);
    const displayList = whitelisted.length > 0 ? whitelisted : apps;
    const mockPercents = [85, 72, 60, 45, 32];
    const mockTimes = ["4h 15m", "3h 10m", "2h 45m", "1h 30m", "0h 50m"];
    return displayList.slice(0, 5).map((app, idx) => ({
      name: app.displayName || app.exeName,
      icon: getAppIcon(app.category, app.exeName),
      time: mockTimes[idx % mockTimes.length],
      percent: mockPercents[idx % mockPercents.length]
    }));
  }, [apps, isDemoMode]);

  return (
    <div className="flex flex-col gap-4 px-4 py-4 overflow-auto h-full scrollbar-thin">
      
      {/* ── Header ── */}
      <div className="flex justify-between items-start">
        <div>
          <h1 className="text-white text-xl font-bold tracking-wider" style={{ fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>APPLICATIONS</h1>
          <p className="text-slate-400 text-sm mt-1">
            {isDemoMode ? "[DEMO MODE] Browse mock application metrics" : "Manage system executable whitelist policies"}
          </p>
        </div>
        
        {/* Real-time Scan controls */}
        <div className="flex items-center gap-3">
          {activeTab === "Installed Apps" && !isDemoMode && (
            <button
              onClick={handleScanSystem}
              disabled={discovering}
              className="flex items-center gap-2 bg-cyan-500/15 border border-cyan-500/30 rounded-lg px-4 py-1.5 text-cyan-400 text-xs font-semibold hover:bg-cyan-500/25 transition-all disabled:opacity-50"
            >
              {discovering ? (
                <>
                  <Loader2 size={13} className="animate-spin" />
                  Scanning System...
                </>
              ) : (
                <>
                  <RotateCw size={13} />
                  Scan System for Apps
                </>
              )}
            </button>
          )}
          {discoveryResult && (
            <span className="text-[11px] text-green-400 font-medium animate-pulse" style={{ fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>
              {discoveryResult}
            </span>
          )}
        </div>
      </div>

      {/* ── Tabs (System design styling) ── */}
      <div className="flex gap-2 p-1 bg-white/5 border border-white/5 rounded-xl self-start">
        {tabs.map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`sdes-tab ${activeTab === tab ? "active" : ""}`}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* ── KPI Cards (Styled perfectly like goal screen) ── */}
      <div className="grid grid-cols-5 gap-4 w-full">
        {dynamicKpiCards.map((card) => (
          <motion.div
            key={card.label}
            variants={appCardVariants}
            initial="hidden"
            animate="show"
            className="dashboard-card" style={{ ...glassCardStyle, padding: "16px 20px", display: "flex", flexDirection: "column", justifyContent: "space-between", position: "relative", overflow: "hidden" }}
            onMouseEnter={handleCardEnter}
            onMouseLeave={handleCardLeave}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8 }}>
              <div style={{ color: "var(--text-primary, #e2e8f0)", fontSize: 11, fontWeight: 600 }}>{card.label}</div>
              <div style={{ opacity: 0.8, background: "rgba(255,255,255,0.05)", padding: 6, borderRadius: 8 }}>
                <card.icon size={16} color={card.color} />
              </div>
            </div>
            <div className="flex flex-col gap-1">
              <div className="flex items-baseline gap-2">
                <span style={{ color: "var(--text-white, #fff)", fontSize: 26, fontWeight: 700, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.02em" }}>{card.value}</span>
                <span style={{ color: card.color === "#22c55e" ? "#22c55e" : "#94a3b8", fontSize: 11, fontWeight: 500 }}>{card.sub}</span>
              </div>
              {card.trend && (
                <div style={{ color: "#22c55e", fontSize: 10, fontWeight: 600, marginTop: 8 }}>
                  {card.trend}
                </div>
              )}
            </div>
          </motion.div>
        ))}
      </div>

      {/* Loading state indicator */}
      {loading && (
        <div className="flex items-center justify-center py-12 gap-3 text-slate-400">
          <Loader2 size={24} className="animate-spin text-cyan-400" />
          <span className="font-semibold text-sm">Fetching rules database...</span>
        </div>
      )}

      {/* ── Tab Views ── */}
      {!loading && (
        <div className="flex-1">
          {/* ──────────────── OVERVIEW TAB ──────────────── */}
          {activeTab === "Overview" && (
            <div className="grid grid-cols-12 gap-4">
              {/* Usage Table Preview */}
              <div
variants={appCardVariants} initial="hidden" animate="show" className="col-span-8 flex flex-col dashboard-card" style={{ ...glassCardStyle, padding: 0, paddingBottom: 16 }}
            onMouseEnter={handleCardEnter}
            onMouseLeave={handleCardLeave}
          >
                <div className="flex justify-between items-center" style={{ padding: "20px 20px 12px 20px" }}>
                  <div className="flex items-center gap-2">
                    <span style={{ color: "var(--text-primary, #e2e8f0)", fontSize: 13, fontWeight: 700, letterSpacing: "0.05em", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>APPLICATION USAGE</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-2">
                      <span className="text-slate-400 text-xs">Sort by:</span>
                      <select
                        value={sortBy}
                        onChange={(e) => setSortBy(e.target.value)}
                        className="bg-transparent text-slate-300 text-xs outline-none cursor-pointer border-none"
                      >
                        <option>Focus Time</option>
                        <option>Name</option>
                        <option>Category</option>
                      </select>
                    </div>
                    <button className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 transition-colors text-xs text-slate-300">
                      <Sliders size={13} />
                      Filter
                    </button>
                    <button className="w-7 h-7 rounded-lg flex items-center justify-center bg-white/5 border border-white/10 hover:bg-white/10 text-slate-300">
                      <span className="mb-2.5 tracking-widest leading-none">...</span>
                    </button>
                  </div>
                </div>

                {/* Table Header */}
                <div className="grid grid-cols-12 gap-2 text-slate-400 text-xs font-semibold border-b border-white/10" style={{ padding: "12px 20px", letterSpacing: "0.02em" }}>
                  <span className="col-span-3">Application</span>
                  <span className="col-span-2">Status</span>
                  <span className="col-span-2">Category</span>
                  <span className="col-span-1">Focus Time</span>
                  <span className="col-span-2 text-center">Usage</span>
                  <span className="col-span-1 text-center">Productivity</span>
                  <span className="col-span-1 text-right">Action</span>
                </div>

                {/* Table Body */}
                <div className="flex flex-col pt-2" style={{ paddingLeft: "8px", paddingRight: "8px" }}>
                  {mappedApps.slice(0, 8).map((app) => {
                    const statusColor = app.status === "active" ? "#22c55e" : app.status === "blocked" ? "#ef4444" : "#64748b";
                    
                    const prodPillBg = app.productivity === "high" ? "rgba(34,197,94,0.15)" : app.productivity === "low" ? "rgba(239,68,68,0.15)" : "rgba(245,158,11,0.15)";
                    const prodPillColor = app.productivity === "high" ? "#22c55e" : app.productivity === "low" ? "#ef4444" : "#f59e0b";
                    const prodPillText = app.productivity.charAt(0).toUpperCase() + app.productivity.slice(1);
                    
                    const AppIcon = app.icon;

                    return (
                      <div
                        key={app.id}
                        className="grid grid-cols-12 gap-2 border-b border-white/5 hover:bg-white/5 transition-colors items-center"
                        style={{ padding: "16px 20px" }}
                      >
                        {/* Application */}
                        <div className="col-span-3 flex items-center gap-3 min-w-0">
                          {app.iconUrl ? (
                            <img src={app.iconUrl} alt={app.name} className="w-8 h-8 object-contain shrink-0" />
                          ) : (
                            <div className="w-8 h-8 shrink-0 flex items-center justify-center bg-white/5 rounded-md border border-white/10">
                              <AppIcon size={16} className="text-cyan-400" />
                            </div>
                          )}
                          <div className="flex flex-col gap-1 min-w-0">
                            <span className="text-slate-200 text-sm font-semibold truncate leading-none" title={app.name}>{app.name}</span>
                            <div className="flex flex-wrap items-center gap-2 mt-1">
                              {app.categoryType === "productive" && <div style={{ display: "flex", alignItems: "center", justifyItems: "center", justifyContent: "center", fontSize: "10px", padding: "0 6px", minHeight: "18px", borderRadius: "4px", backgroundColor: "rgba(6,182,212,0.1)", color: "#22d3ee", border: "1px solid rgba(6,182,212,0.3)", fontWeight: 600, letterSpacing: "0.05em", whiteSpace: "nowrap" }}>Productive</div>}
                              {app.categoryType === "neutral" && <div style={{ display: "flex", alignItems: "center", justifyItems: "center", justifyContent: "center", fontSize: "10px", padding: "0 6px", minHeight: "18px", borderRadius: "4px", backgroundColor: "rgba(245,158,11,0.1)", color: "#fbbf24", border: "1px solid rgba(245,158,11,0.3)", fontWeight: 600, letterSpacing: "0.05em", whiteSpace: "nowrap" }}>Neutral</div>}
                              {app.categoryType === "distracting" && <div style={{ display: "flex", alignItems: "center", justifyItems: "center", justifyContent: "center", fontSize: "10px", padding: "0 6px", minHeight: "18px", borderRadius: "4px", backgroundColor: "rgba(239,68,68,0.1)", color: "#f87171", border: "1px solid rgba(239,68,68,0.3)", fontWeight: 600, letterSpacing: "0.05em", whiteSpace: "nowrap" }}>Distracting</div>}
                            </div>
                          </div>
                        </div>

                        {/* Status */}
                        <div className="col-span-2 flex items-center gap-2">
                          <StatusDot color={statusColor} />
                          <span className="text-slate-300 text-sm" style={{ color: statusColor }}>{app.statusLabel}</span>
                        </div>

                        {/* Category */}
                        <span className="col-span-2 text-slate-300 text-sm truncate">{app.category}</span>

                        {/* Focus Time */}
                        <span className="col-span-1 text-slate-200 text-sm">{app.focusTime}</span>

                        {/* Usage */}
                        <div className="col-span-2 flex items-center gap-3">
                          <div className="flex-1 h-1.5 bg-white/10 rounded-full overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all duration-500"
                              style={{ width: `${app.usagePercent}%`, background: "#06b6d4" }}
                            />
                          </div>
                          <span className="text-slate-400 text-xs w-8 text-right font-medium">{app.usagePercent}%</span>
                        </div>

                        {/* Productivity */}
                        <div className="col-span-1 flex justify-center items-center">
                          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", fontSize: "11px", fontWeight: 700, padding: "0 10px", minHeight: "22px", borderRadius: "5px", background: prodPillBg, color: prodPillColor, border: `1px solid ${prodPillColor}`, letterSpacing: "0.05em", whiteSpace: "nowrap", minWidth: "45px" }}>
                            {prodPillText}
                          </div>
                        </div>

                        {/* Action */}
                        <div className="col-span-1 flex justify-end items-center gap-1.5 pr-2">
                          <button className="w-6 h-6 rounded flex items-center justify-center text-slate-400 hover:text-white border border-transparent hover:border-white/10 transition-colors bg-transparent">
                            <Shield size={12} />
                          </button>
                          <button className="w-6 h-6 rounded flex items-center justify-center text-slate-400 hover:text-white border border-transparent hover:border-white/10 transition-colors bg-transparent">
                            <span className="mb-2 leading-none">...</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="px-5 mt-4 flex items-center justify-center">
                  <button
                    onClick={() => setActiveTab("Installed Apps")}
                    className="text-slate-300 hover:text-white text-xs font-semibold flex items-center gap-1 transition-colors"
                  >
                    View All Applications <span className="text-[10px]">&gt;</span>
                  </button>
                </div>
              </div>

              {/* Sidebar overview cards */}
              <div className="col-span-4 flex flex-col gap-4">
                {/* Categories card */}
                <motion.div
                  variants={appCardVariants}
                  initial="hidden"
                  animate="show"
                  className="dashboard-card" style={{ ...glassCardStyle, padding: 14 }}
                  onMouseEnter={handleCardEnter}
                  onMouseLeave={handleCardLeave}
                >
                  <div className="flex items-center gap-2 mb-4">
                    <span style={{ color: "var(--text-primary, #e2e8f0)", fontSize: 11, fontWeight: 700, letterSpacing: "0.05em", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>APPLICATION CATEGORIES</span>
                  </div>
                  <div className="flex items-start gap-4">
                    <DonutChart segments={dynamicCategories} size={90} stroke={14} centerText={isDemoMode ? 142 : undefined} />
                    <div className="flex flex-col gap-1.5 flex-1 min-w-0">
                      {dynamicCategories.map((seg) => (
                        <div key={seg.label} className="flex items-center justify-between">
                          <div className="flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full shrink-0" style={{ background: seg.color }} />
            animate="show"
            className="dashboard-card" style={{ ...glassCardStyle, padding: "16px 20px", display: "flex", flexDirection: "column", justifyContent: "space-between", position: "relative", overflow: "hidden" }}
            onMouseEnter={handleCardEnter}
            onMouseLeave={handleCardLeave}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8 }}>
              <div style={{ color: "var(--text-primary, #e2e8f0)", fontSize: 11, fontWeight: 600 }}>{card.label}</div>
              <div style={{ opacity: 0.8, background: "rgba(255,255,255,0.05)", padding: 6, borderRadius: 8 }}>
                <card.icon size={16} color={card.color} />
              </div>
            </div>
            <div className="flex flex-col gap-1">
              <div className="flex items-baseline gap-2">
                <span style={{ color: "var(--text-white, #fff)", fontSize: 26, fontWeight: 700, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.02em" }}>{card.value}</span>
                <span style={{ color: card.color === "#22c55e" ? "#22c55e" : "#94a3b8", fontSize: 11, fontWeight: 500 }}>{card.sub}</span>
              </div>
              {card.trend && (
                <div style={{ color: "#22c55e", fontSize: 10, fontWeight: 600, marginTop: 8 }}>
                  {card.trend}
                </div>
              )}
            </div>
          </motion.div>
        ))}
      </div>

      {/* Loading state indicator */}
      {loading && (
        <div className="flex items-center justify-center py-12 gap-3 text-slate-400">
          <Loader2 size={24} className="animate-spin text-cyan-400" />
          <span className="font-semibold text-sm">Fetching rules database...</span>
        </div>
      )}

      {/* ── Tab Views ── */}
      {!loading && (
        <div className="flex-1">
          {/* ──────────────── OVERVIEW TAB ──────────────── */}
          {activeTab === "Overview" && (
            <div className="grid grid-cols-12 gap-4">
              {/* Usage Table Preview */}
              <div
variants={appCardVariants} initial="hidden" animate="show" className="col-span-8 flex flex-col dashboard-card" style={{ ...glassCardStyle, padding: 0, paddingBottom: 16 }}
            onMouseEnter={handleCardEnter}
            onMouseLeave={handleCardLeave}
          >
                <div className="flex justify-between items-center" style={{ padding: "20px 20px 12px 20px" }}>
                  <div className="flex items-center gap-2">
                    <span style={{ color: "var(--text-primary, #e2e8f0)", fontSize: 13, fontWeight: 700, letterSpacing: "0.05em", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>APPLICATION USAGE</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-2">
                      <span className="text-slate-400 text-xs">Sort by:</span>
                      <select
                        value={sortBy}
                        onChange={(e) => setSortBy(e.target.value)}
                        className="bg-transparent text-slate-300 text-xs outline-none cursor-pointer border-none"
                      >
                        <option>Focus Time</option>
                        <option>Name</option>
                        <option>Category</option>
                      </select>
                    </div>
                    <button className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 transition-colors text-xs text-slate-300">
                      <Sliders size={13} />
                      Filter
                    </button>
                    <button className="w-7 h-7 rounded-lg flex items-center justify-center bg-white/5 border border-white/10 hover:bg-white/10 text-slate-300">
                      <span className="mb-2.5 tracking-widest leading-none">...</span>
                    </button>
                  </div>
                </div>

                {/* Table Header */}
                <div className="grid grid-cols-12 gap-2 text-slate-400 text-xs font-semibold border-b border-white/10" style={{ padding: "12px 20px", letterSpacing: "0.02em" }}>
                  <span className="col-span-3">Application</span>
                  <span className="col-span-2">Status</span>
                  <span className="col-span-2">Category</span>
                  <span className="col-span-1">Focus Time</span>
                  <span className="col-span-2 text-center">Usage</span>
                  <span className="col-span-1 text-center">Productivity</span>
                  <span className="col-span-1 text-right">Action</span>
                </div>

                {/* Table Body */}
                <div className="flex flex-col pt-2" style={{ paddingLeft: "8px", paddingRight: "8px" }}>
                  {mappedApps.slice(0, 8).map((app) => {
                    const statusColor = app.status === "active" ? "#22c55e" : app.status === "blocked" ? "#ef4444" : "#64748b";
                    
                    const prodPillBg = app.productivity === "high" ? "rgba(34,197,94,0.15)" : app.productivity === "low" ? "rgba(239,68,68,0.15)" : "rgba(245,158,11,0.15)";
                    const prodPillColor = app.productivity === "high" ? "#22c55e" : app.productivity === "low" ? "#ef4444" : "#f59e0b";
                    const prodPillText = app.productivity.charAt(0).toUpperCase() + app.productivity.slice(1);
                    
                    const AppIcon = app.icon;

                    return (
                      <div
                        key={app.id}
                        className="grid grid-cols-12 gap-2 border-b border-white/5 hover:bg-white/5 transition-colors items-center"
                        style={{ padding: "16px 20px" }}
                      >
                        {/* Application */}
                        <div className="col-span-3 flex items-center gap-3 min-w-0">
                          {app.iconUrl ? (
                            <img src={app.iconUrl} alt={app.name} className="w-8 h-8 object-contain shrink-0" />
                          ) : (
                            <div className="w-8 h-8 shrink-0 flex items-center justify-center bg-white/5 rounded-md border border-white/10">
                              <AppIcon size={16} className="text-cyan-400" />
                            </div>
                          )}
                          <div className="flex flex-col gap-1 min-w-0">
                            <span className="text-slate-200 text-sm font-semibold truncate leading-none" title={app.name}>{app.name}</span>
                            <div className="flex flex-wrap items-center gap-2 mt-1">
                              {app.categoryType === "productive" && <div style={{ display: "flex", alignItems: "center", justifyItems: "center", justifyContent: "center", fontSize: "10px", padding: "0 6px", minHeight: "18px", borderRadius: "4px", backgroundColor: "rgba(6,182,212,0.1)", color: "#22d3ee", border: "1px solid rgba(6,182,212,0.3)", fontWeight: 600, letterSpacing: "0.05em", whiteSpace: "nowrap" }}>Productive</div>}
                              {app.categoryType === "neutral" && <div style={{ display: "flex", alignItems: "center", justifyItems: "center", justifyContent: "center", fontSize: "10px", padding: "0 6px", minHeight: "18px", borderRadius: "4px", backgroundColor: "rgba(245,158,11,0.1)", color: "#fbbf24", border: "1px solid rgba(245,158,11,0.3)", fontWeight: 600, letterSpacing: "0.05em", whiteSpace: "nowrap" }}>Neutral</div>}
                              {app.categoryType === "distracting" && <div style={{ display: "flex", alignItems: "center", justifyItems: "center", justifyContent: "center", fontSize: "10px", padding: "0 6px", minHeight: "18px", borderRadius: "4px", backgroundColor: "rgba(239,68,68,0.1)", color: "#f87171", border: "1px solid rgba(239,68,68,0.3)", fontWeight: 600, letterSpacing: "0.05em", whiteSpace: "nowrap" }}>Distracting</div>}
                            </div>
                          </div>
                        </div>

                        {/* Status */}
                        <div className="col-span-2 flex items-center gap-2">
                          <StatusDot color={statusColor} />
                          <span className="text-slate-300 text-sm" style={{ color: statusColor }}>{app.statusLabel}</span>
                        </div>

                        {/* Category */}
                        <span className="col-span-2 text-slate-300 text-sm truncate">{app.category}</span>

                        {/* Focus Time */}
                        <span className="col-span-1 text-slate-200 text-sm">{app.focusTime}</span>

                        {/* Usage */}
                        <div className="col-span-2 flex items-center gap-3">
                          <div className="flex-1 h-1.5 bg-white/10 rounded-full overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all duration-500"
                              style={{ width: `${app.usagePercent}%`, background: "#06b6d4" }}
                            />
                          </div>
                          <span className="text-slate-400 text-xs w-8 text-right font-medium">{app.usagePercent}%</span>
                        </div>

                        {/* Productivity */}
                        <div className="col-span-1 flex justify-center items-center">
                          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", fontSize: "11px", fontWeight: 700, padding: "0 10px", minHeight: "22px", borderRadius: "5px", background: prodPillBg, color: prodPillColor, border: `1px solid ${prodPillColor}`, letterSpacing: "0.05em", whiteSpace: "nowrap", minWidth: "45px" }}>
                            {prodPillText}
                          </div>
                        </div>

                        {/* Action */}
                        <div className="col-span-1 flex justify-end items-center gap-1.5 pr-2">
                          <button className="w-6 h-6 rounded flex items-center justify-center text-slate-400 hover:text-white border border-transparent hover:border-white/10 transition-colors bg-transparent">
                            <Shield size={12} />
                          </button>
                          <button className="w-6 h-6 rounded flex items-center justify-center text-slate-400 hover:text-white border border-transparent hover:border-white/10 transition-colors bg-transparent">
                            <span className="mb-2 leading-none">...</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="px-5 mt-4 flex items-center justify-center">
                  <button
                    onClick={() => setActiveTab("Installed Apps")}
                    className="text-slate-300 hover:text-white text-xs font-semibold flex items-center gap-1 transition-colors"
                  >
                    View All Applications <span className="text-[10px]">&gt;</span>
                  </button>
                </div>
              </div>

              {/* Sidebar overview cards */}
              <div className="col-span-4 flex flex-col gap-4">
                {/* Categories card */}
                <motion.div
                  variants={appCardVariants}
                  initial="hidden"
                  animate="show"
                  className="dashboard-card" style={{ ...glassCardStyle, padding: 14 }}
                  onMouseEnter={handleCardEnter}
                  onMouseLeave={handleCardLeave}
                >
                  <div className="flex items-center gap-2 mb-4">
                    <span style={{ color: "var(--text-primary, #e2e8f0)", fontSize: 11, fontWeight: 700, letterSpacing: "0.05em", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>APPLICATION CATEGORIES</span>
                  </div>
                  <div className="flex items-start gap-4">
                    <DonutChart segments={dynamicCategories} size={90} stroke={14} centerText={isDemoMode ? 142 : undefined} />
                    <div className="flex flex-col gap-1.5 flex-1 min-w-0">
                      {dynamicCategories.map((seg) => (
                        <div key={seg.label} className="flex items-center justify-between">
                          <div className="flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full shrink-0" style={{ background: seg.color }} />
                            <span className="text-slate-400 text-[11px] truncate">{seg.label}</span>
                          </div>
                          <span className="text-slate-500 text-[11px] font-semibold">{seg.value}%</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </motion.div>

                {/* Top productive apps */}
                <motion.div
                  variants={appCardVariants}
                  initial="hidden"
                  animate="show"
                  className="dashboard-card" style={{ ...glassCardStyle, padding: 14 }}
                  onMouseEnter={handleCardEnter}
                  onMouseLeave={handleCardLeave}
                >
                  <div className="flex justify-between items-center mb-4">
                    <div className="flex items-center gap-2">
                      <span style={{ color: "var(--text-primary, #e2e8f0)", fontSize: 11, fontWeight: 700, letterSpacing: "0.05em", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>TOP PRODUCTIVE APPLICATIONS</span>
                    </div>
                    <button onClick={() => setActiveTab("Installed Apps")} className="text-cyan-400 text-[10px] font-semibold tracking-wider hover:underline">View All</button>
                  </div>
                  <div className="flex flex-col gap-3">
                    {dynamicTopApps.map((app, idx) => {
                      const AppIcon = app.icon as any;
                      return (
                        <div key={idx} className="flex items-center gap-3">
                          {app.iconUrl ? (
                            <img src={app.iconUrl} alt={app.name} className="w-4 h-4 object-contain shrink-0" />
                          ) : (
                            <div className="w-4 h-4 flex items-center justify-center shrink-0">
                              <AppIcon size={14} className="text-cyan-400" />
                            </div>
                          )}
                          <span className="text-slate-200 text-xs font-semibold flex-1 min-w-0 truncate">{app.name}</span>
                          <div className="w-20 h-1.5 rounded-full bg-white/5 overflow-hidden shrink-0">
                            <div
                              className="h-full rounded-full"
                              style={{ width: `${app.percent}%`, background: "#06b6d4" }}
                            />
                          </div>
                          <span className="text-slate-200 text-xs w-12 text-right shrink-0">{app.time}</span>
                        </div>
                      );
                    })}
                  </div>
                </motion.div>

                {/* Application Control panel */}
                <motion.div
                  variants={appCardVariants}
                  initial="hidden"
                  animate="show"
                  className="dashboard-card" style={{ ...glassCardStyle, padding: 14 }}
                  onMouseEnter={handleCardEnter}
                  onMouseLeave={handleCardLeave}
                >
                  <div className="flex items-center gap-2 mb-4">
                    <span style={{ color: "var(--text-primary, #e2e8f0)", fontSize: 11, fontWeight: 700, letterSpacing: "0.05em", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>APPLICATION CONTROL</span>
                  </div>
                  <div className="grid grid-cols-4 gap-2 mb-3">
                    <button
                      onClick={() => { setActiveTab("App Rules"); }}
                      className="flex flex-col items-center gap-1.5 group cursor-pointer bg-transparent border-none"
                    >
                      <div className="w-10 h-10 rounded-xl flex items-center justify-center transition-all bg-[#ef4444]/10 border border-[#ef4444]/20 group-hover:bg-[#ef4444]/20">
                        <ShieldOff size={16} color="#ef4444" />
                      </div>
                      <span className="text-slate-400 text-[9px] font-semibold text-center leading-tight">Block<br/>Application</span>
                    </button>
                    <button
                      onClick={() => { setActiveTab("App Rules"); }}
                      className="flex flex-col items-center gap-1.5 group cursor-pointer bg-transparent border-none"
                    >
                      <div className="w-10 h-10 rounded-xl flex items-center justify-center transition-all bg-[#f59e0b]/10 border border-[#f59e0b]/20 group-hover:bg-[#f59e0b]/20">
                        <Clock size={16} color="#f59e0b" />
                      </div>
                      <span className="text-slate-400 text-[9px] font-semibold text-center leading-tight">Set Time<br/>Limit</span>
                    </button>
                    <button
                      onClick={() => { setActiveTab("App Rules"); }}
                      className="flex flex-col items-center gap-1.5 group cursor-pointer bg-transparent border-none"
                    >
                      <div className="w-10 h-10 rounded-xl flex items-center justify-center transition-all bg-[#22c55e]/10 border border-[#22c55e]/20 group-hover:bg-[#22c55e]/20">
                        <ShieldCheck size={16} color="#22c55e" />
                      </div>
                      <span className="text-slate-400 text-[9px] font-semibold text-center leading-tight">Allow<br/>Always</span>
                    </button>
                    <button
                      onClick={() => { setActiveTab("App Rules"); }}
                      className="flex flex-col items-center gap-1.5 group cursor-pointer bg-transparent border-none"
                    >
                      <div className="w-10 h-10 rounded-xl flex items-center justify-center transition-all bg-[#a855f7]/10 border border-[#a855f7]/20 group-hover:bg-[#a855f7]/20">
                        <Sliders size={16} color="#a855f7" />
                      </div>
                      <span className="text-slate-400 text-[9px] font-semibold text-center leading-tight">Create<br/>Rule</span>
                    </button>
                  </div>
                  <p className="text-[10px] text-slate-500">Manage how applications behave during focus sessions.</p>
                </motion.div>
              </div>
            </div>
          )}

          {/* ──────────────── INSTALLED APPS TAB ──────────────── */}
          {activeTab === "Installed Apps" && (
            <motion.div
              variants={appCardVariants}
              initial="hidden"
              animate="show"
              className="flex flex-col gap-4 dashboard-card" style={{ ...glassCardStyle, padding: 14 }}
            >
              
              {/* Search and Filters Bar */}
              <div className="flex flex-col md:flex-row justify-between items-center gap-4 border-b border-white/5 pb-4">
                <div className="flex items-center gap-3 w-full md:w-auto">
                  <div className="relative w-full md:w-64">
                    <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                    <input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search executable/name..."
                      className="sdes-input pl-9 py-1.5 text-sm"
                    />
                  </div>
                  <select
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    className="bg-white/5 border border-white/10 rounded-lg px-3 py-1.5 text-slate-300 text-sm outline-none cursor-pointer"
                  >
                    <option>All Categories</option>
                    {AVAILABLE_CATEGORIES.map(cat => (
                      <option key={cat}>{cat}</option>
                    ))}
                  </select>
                </div>
                <div className="text-slate-400 text-xs font-semibold">
                  Showing {filteredApps.length} of {mappedApps.length} applications
                </div>
              </div>

              {/* Full Interactive Table */}
              <div className="overflow-x-auto max-h-[400px] overflow-y-auto scrollbar-thin">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="text-slate-500 text-[10px] font-bold tracking-[0.08em] border-b border-white/5 uppercase">
                      <th style={{ padding: "6px 12px" }}>Application / Executable</th>
                      <th style={{ padding: "6px 12px" }}>Category (Editable)</th>
                      <th style={{ padding: "6px 12px" }}>Status</th>
                      <th style={{ padding: "6px 12px" }}>Focus Rule</th>
                      <th style={{ padding: "6px 12px", textAlign: "center" }}>Toggle Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredApps.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-500 text-sm">
                          No applications match your filter query.
                        </td>
                      </tr>
                    ) : (
                      filteredApps.map((app) => {
                        const statusColor = app.isWhitelisted ? "#22c55e" : "#ef4444";
                        const AppIcon = app.icon;
                        
                        return (
                          <tr key={app.id} className="border-b border-white/5 hover:bg-white/5 transition-colors">
                            {/* App details */}
                            <td style={{ padding: "8px 12px" }}>
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div className="w-8 h-8 rounded-md bg-white/5 border border-white/10 flex items-center justify-center shrink-0">
                                  <AppIcon size={14} className="text-slate-400" />
                                </div>
                                <div className="min-w-0">
                                  <div className="text-slate-200 text-sm font-semibold truncate">{app.name}</div>
                                  <div className="text-[10px] text-slate-500">{app.exeName}</div>
                                </div>
                              </div>
                            </td>
                            
                            {/* Category Select Dropdown */}
                            <td style={{ padding: "8px 12px" }}>
                              <select
                                value={app.category}
                                onChange={(e) => handleCategoryChange(app, e.target.value)}
                                className="bg-white/5 border border-white/10 rounded-md px-2 py-1 text-slate-300 text-xs outline-none cursor-pointer focus:border-cyan-500/40"
                              >
                                {AVAILABLE_CATEGORIES.map(cat => (
                                  <option key={cat} value={cat}>{cat}</option>
                                ))}
                                <option value="Uncategorized">Uncategorized</option>
                              </select>
                            </td>

                            {/* Status label */}
                            <td style={{ padding: "8px 12px" }}>
                              <div className="flex items-center gap-1.5">
                                <StatusDot color={statusColor} />
                                <span className="text-slate-300 text-xs font-semibold">{app.statusLabel}</span>
                              </div>
                            </td>

                            {/* Rule badge */}
                            <td style={{ padding: "8px 12px" }}>
                              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${app.isWhitelisted ? "bg-cyan-500/10 text-cyan-400" : "bg-red-500/10 text-red-400"}`}>
                                {app.isWhitelisted ? "Permitted" : "Blocked"}
                              </span>
                            </td>

                            {/* Action toggle */}
                            <td style={{ padding: "8px 12px", textAlign: "center" }}>
                              <button
                                onClick={() => handleToggleRestriction(app)}
                                className="mx-auto w-8 h-8 rounded-md bg-white/5 border border-white/10 flex items-center justify-center text-slate-400 hover:text-cyan-400 hover:border-cyan-500/30 transition-all cursor-pointer"
                                title={app.isWhitelisted ? "Restrict app" : "Allow app"}
                              >
                                {app.isWhitelisted ? (
                                  <ShieldCheck size={14} color="#22c55e" />
                                ) : (
                                  <ShieldOff size={14} color="#ef4444" />
                                )}
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </motion.div>
          )}

          {/* ──────────────── APP RULES TAB ──────────────── */}
          {activeTab === "App Rules" && (
            <div className="grid grid-cols-12 gap-4">
              {/* Custom Rule Creator */}
              <motion.div
                variants={appCardVariants}
                initial="hidden"
                animate="show"
                className="col-span-5 flex flex-col dashboard-card" style={{ ...glassCardStyle, padding: 0 }}
                onMouseEnter={handleCardEnter}
                onMouseLeave={handleCardLeave}
              >
                <div className="p-5 pb-4 border-b border-white/10 flex justify-between items-center bg-gradient-to-r from-cyan-500/5 to-transparent">
                  <div>
                    <h2 className="text-white text-sm font-bold tracking-[0.12em] uppercase" style={{ fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>Add Custom Rule</h2>
                    <p className="text-slate-400 text-xs mt-1">Define execution policies for specific application paths or processes.</p>
                  </div>
                </div>

                <div className="p-5">
                  <form onSubmit={handleAddCustomRule} className="flex flex-col gap-4">
                    <div>
                      <label className="block text-slate-400 text-xs font-bold mb-1.5">
                        Executable File Name:
                      </label>
                      <input
                        type="text"
                        value={newRuleExe}
                        onChange={(e) => setNewRuleExe(e.target.value)}
                        placeholder="e.g. discord.exe, steam.exe"
                        className="sdes-input"
                      />
                      <p className="text-[10px] text-slate-500 mt-1">
                        Must match the system process name exactly, including extension.
                      </p>
                    </div>

                    <div>
                      <label className="block text-slate-400 text-xs font-bold mb-1.5">
                        Productivity Category:
                      </label>
                      <select
                        value={newRuleCategory}
                        onChange={(e) => setNewRuleCategory(e.target.value)}
                        className="sdes-input cursor-pointer"
                      >
                        {AVAILABLE_CATEGORIES.map(cat => (
                          <option key={cat} value={cat}>{cat}</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-slate-400 text-xs font-bold mb-2">
                        Access Level Policy:
                      </label>
                      <div className="flex gap-4">
                        <label className="flex items-center gap-2 text-slate-300 text-xs cursor-pointer">
                          <input
                            type="radio"
                            checked={newRuleWhitelisted}
                            onChange={() => setNewRuleWhitelisted(true)}
                            className="accent-cyan-500"
                          />
                          <ShieldCheck size={14} className="text-green-400" />
                          Allow Always (Whitelisted)
                        </label>
                        <label className="flex items-center gap-2 text-slate-300 text-xs cursor-pointer">
                          <input
                            type="radio"
                            checked={!newRuleWhitelisted}
                            onChange={() => setNewRuleWhitelisted(false)}
                            className="accent-red-500"
                          />
                          <ShieldOff size={14} className="text-red-400" />
                          Block (Restricted)
                        </label>
                      </div>
                    </div>

                    {ruleError && (
                      <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-2.5 text-xs text-red-400">
                        {ruleError}
                      </div>
                    )}

                    {ruleSuccess && (
                      <div className="bg-green-500/10 border border-green-500/30 rounded-lg p-2.5 text-xs text-green-400">
                        {ruleSuccess}
                      </div>
                    )}

                    <button
                      type="submit"
                      className="sdes-btn-primary mt-2"
                    >
                      <Plus size={14} />
                      Register Rule
                    </button>
                  </form>
                </div>
              </motion.div>

              {/* Active Rules List */}
              <motion.div
                variants={appCardVariants}
                initial="hidden"
                animate="show"
                className="col-span-7 flex flex-col dashboard-card" style={{ ...glassCardStyle, padding: 0 }}
                onMouseEnter={handleCardEnter}
                onMouseLeave={handleCardLeave}
              >
                <div className="p-5 pb-4 border-b border-white/10 flex justify-between items-center">
                  <div>
                    <h2 className="text-white text-sm font-bold tracking-[0.12em] uppercase" style={{ fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>Active Custom Rules</h2>
                    <p className="text-slate-400 text-xs mt-1">Manage manually added execution policies.</p>
                  </div>
                  <span className="text-slate-500 text-xs px-3 py-1 rounded-full bg-white/5 border border-white/10">
                    {mappedApps.length} Rules Registered
                  </span>
                </div>

                <div className="flex flex-col gap-2 p-5 max-h-[360px] overflow-y-auto scrollbar-thin">
                  {mappedApps.slice(0, 15).map((app) => (
                    <div
                      key={app.id}
                      className="bg-white/5 border border-white/5 rounded-xl p-3 flex justify-between items-center"
                    >
                      <div className="flex items-center gap-3">
                        <app.icon size={14} className="text-slate-400" />
                        <div>
                          <div className="text-slate-200 text-xs font-semibold">{app.name}</div>
                          <div className="text-[10px] text-slate-500">{app.exeName}</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-[10px] font-semibold text-slate-400 bg-white/5 px-2 py-0.5 rounded-md">
                          {app.category}
                        </span>
                        <button
                          onClick={() => handleToggleRestriction(app)}
                          className="w-6 h-6 rounded-md hover:bg-white/5 flex items-center justify-center transition-all cursor-pointer"
                          title="Toggle Access"
                        >
                          {app.isWhitelisted ? (
                            <ShieldCheck size={14} className="text-green-400" />
                          ) : (
                            <ShieldOff size={14} className="text-red-400" />
                          )}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </motion.div>
            </div>
          )}

          {/* ──────────────── USAGE ANALYTICS TAB ──────────────── */}
          {activeTab === "Usage Analytics" && (
            <motion.div
              variants={appCardVariants}
              initial="hidden"
              animate="show"
              className="flex flex-col dashboard-card" style={{ ...glassCardStyle, padding: 0 }}
            >
              <div className="p-5 pb-4 border-b border-white/10">
                <div>
                  <h2 className="text-white text-sm font-bold tracking-[0.12em] uppercase" style={{ fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>Applications System Analytics</h2>
                  <p className="text-slate-400 text-xs mt-1">Real-time metrics and usage patterns for executable tracking.</p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4 p-5">
                
                {/* Allowed vs Restricted Split */}
                <div className="bg-white/5 border border-white/5 rounded-xl p-4 flex flex-col gap-4">
                  <span className="text-slate-300 text-xs font-bold tracking-wider">Access Policy Distribution</span>
                  <div className="flex items-center gap-8 justify-center py-6">
                    <div className="flex flex-col items-center">
                      <span className="text-cyan-400 text-2xl font-bold" style={{ fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>
                        {apps.filter(a => a.isWhitelisted).length}
                      </span>
                      <span className="text-slate-400 text-[10px] font-semibold mt-1">Allowed Apps</span>
                    </div>
                    <div className="w-px h-12 bg-white/5" />
                    <div className="flex flex-col items-center">
                      <span className="text-red-400 text-2xl font-bold" style={{ fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>
                        {apps.filter(a => !a.isWhitelisted).length}
                      </span>
                      <span className="text-slate-400 text-[10px] font-semibold mt-1">Restricted Apps</span>
                    </div>
                  </div>
                  <div className="w-full h-2 rounded-full bg-white/5 overflow-hidden flex">
                    <div
                      style={{ width: `${(apps.filter(a => a.isWhitelisted).length / (apps.length || 1)) * 100}%` }}
                      className="bg-cyan-500 h-full"
                    />
                    <div
                      style={{ width: `${(apps.filter(a => !a.isWhitelisted).length / (apps.length || 1)) * 100}%` }}
                      className="bg-red-500 h-full"
                    />
                  </div>
                </div>

                {/* Category Rule Stats */}
                <div className="bg-white/5 border border-white/5 rounded-xl p-4 flex flex-col gap-3">
                  <span className="text-slate-300 text-xs font-bold tracking-wider">Rules per Category</span>
                  <div className="flex flex-col gap-2 max-h-[160px] overflow-y-auto scrollbar-thin">
                    {dynamicCategories.map((seg) => (
                      <div key={seg.label} className="flex flex-col gap-1">
                        <div className="flex justify-between text-[11px] text-slate-400">
                          <span>{seg.label}</span>
                          <span className="font-semibold">{seg.value}%</span>
                        </div>
                        <div className="w-full h-1 bg-white/5 rounded-full overflow-hidden">
                          <div
                            style={{ width: `${seg.value}%`, background: seg.color }}
                            className="h-full rounded-full"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
                
              </div>
            </motion.div>
          )}
        </div>
      )}
    </div>
  );
}
