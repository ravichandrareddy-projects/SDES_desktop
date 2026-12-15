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
  Check,
  X,
  Copy,
  Download,
  FolderInput,
} from "lucide-react";
import { toast } from "sonner";
import {
  fetchInstalledApps,
  toggleAppWhitelist,
  updateAppCategory,
  runSystemDiscovery,
  inTauriShell,
  toAppIconSrc,
} from "../lib/tauriApi";

const popoverStyle: React.CSSProperties = {
  position: "absolute", right: 0, top: "calc(100% + 6px)", zIndex: 60, minWidth: 170, padding: 6,
  borderRadius: 10, background: "rgba(8,15,35,0.97)", border: "1px solid rgba(255,255,255,0.1)",
  boxShadow: "0 12px 32px rgba(0,0,0,0.45)", backdropFilter: "blur(18px)",
  display: "flex", flexDirection: "column", gap: 2,
};
const popoverItem: React.CSSProperties = {
  display: "flex", alignItems: "center", gap: 8, padding: "7px 10px", borderRadius: 7, fontSize: 12,
  color: "#cbd5e1", background: "transparent", border: "none", textAlign: "left", cursor: "pointer", width: "100%",
  whiteSpace: "nowrap",
};
const isWindowsHost = typeof navigator !== "undefined" && /Windows/i.test(navigator.userAgent);
const GROUP_COLORS = ["#06b6d4", "#8b5cf6", "#f59e0b", "#ef4444", "#22c55e", "#64748b", "#ec4899", "#3b82f6"];

interface CategorySegment {
  label: string;
  value: number;
  color: string;
}

const tabs = [
  "Overview",
  "Installed Apps",
  "App Rules",
  "Usage Analytics",
  "App Groups",
] as const;

const AVAILABLE_CATEGORIES = [
  "Development",
  "Office",
  "Productivity",
  "Communication",
  "Media",
  "Entertainment",
  "Utilities",
  "Design",
  "Browser",
  "System",
];

const BRAND_LOGOS: Array<{ keywords: string[]; url: string }> = [
  { keywords: ["code", "vscode", "visual studio code"], url: "https://img.icons8.com/color/48/visual-studio-code-2019.png" },
  { keywords: ["chrome", "google chrome"], url: "https://img.icons8.com/color/48/chrome--v1.png" },
  { keywords: ["pycharm"], url: "https://img.icons8.com/color/48/pycharm.png" },
  { keywords: ["notion"], url: "https://img.icons8.com/fluency/48/notion.png" },
  { keywords: ["discord"], url: "https://img.icons8.com/color/48/discord-logo.png" },
  { keywords: ["spotify"], url: "https://img.icons8.com/color/48/spotify--v1.png" },
  { keywords: ["firefox"], url: "https://img.icons8.com/color/48/firefox.png" },
  { keywords: ["edge", "msedge"], url: "https://img.icons8.com/color/48/ms-edge.png" },
  { keywords: ["brave"], url: "https://img.icons8.com/color/48/brave-web-browser.png" },
  { keywords: ["opera"], url: "https://img.icons8.com/color/48/opera.png" },
  { keywords: ["slack"], url: "https://img.icons8.com/color/48/slack-new.png" },
  { keywords: ["teams"], url: "https://img.icons8.com/color/48/microsoft-teams.png" },
  { keywords: ["zoom"], url: "https://img.icons8.com/color/48/zoom.png" },
  { keywords: ["postman"], url: "https://img.icons8.com/external-tal-revivo-color-tal-revivo/48/external-postman-is-the-only-complete-api-development-environment-logo-color-tal-revivo.png" },
  { keywords: ["docker"], url: "https://img.icons8.com/color/48/docker.png" },
  { keywords: ["git", "bash"], url: "https://img.icons8.com/color/48/git.png" },
  { keywords: ["python"], url: "https://img.icons8.com/color/48/python.png" },
  { keywords: ["node"], url: "https://img.icons8.com/color/48/nodejs.png" },
  { keywords: ["sublime"], url: "https://img.icons8.com/color/48/sublime-text.png" },
  { keywords: ["intellij", "idea"], url: "https://img.icons8.com/color/48/intellij-idea.png" },
  { keywords: ["android", "studio64"], url: "https://img.icons8.com/color/48/android-studio.png" },
  { keywords: ["word", "winword"], url: "https://img.icons8.com/color/48/ms-word.png" },
  { keywords: ["excel"], url: "https://img.icons8.com/color/48/ms-excel.png" },
  { keywords: ["powerpoint", "powerpnt"], url: "https://img.icons8.com/color/48/ms-powerpoint.png" },
  { keywords: ["photoshop"], url: "https://img.icons8.com/color/48/adobe-photoshop.png" },
  { keywords: ["figma"], url: "https://img.icons8.com/color/48/figma.png" },
  { keywords: ["vlc"], url: "https://img.icons8.com/color/48/vlc.png" },
  { keywords: ["steam"], url: "https://img.icons8.com/color/48/steam.png" },
  { keywords: ["telegram"], url: "https://img.icons8.com/color/48/telegram-app.png" },
  { keywords: ["whatsapp"], url: "https://img.icons8.com/color/48/whatsapp.png" },
  { keywords: ["calc", "calculator"], url: "https://img.icons8.com/color/48/calculator.png" },
  { keywords: ["notepad"], url: "https://img.icons8.com/color/48/notepad.png" },
  { keywords: ["terminal", "cmd", "powershell"], url: "https://img.icons8.com/color/48/console.png" },
];

function getBrandIconUrl(exeName?: string, displayName?: string): string | undefined {
  const str = `${exeName || ""} ${displayName || ""}`.toLowerCase();
  for (const item of BRAND_LOGOS) {
    if (item.keywords.some(kw => str.includes(kw))) {
      return item.url;
    }
  }
  return undefined;
}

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

function AppLogoImg({
  iconUrl,
  FallbackIcon,
  alt,
  size = 32,
  iconSize = 15,
}: {
  iconUrl?: string;
  FallbackIcon: typeof Code2;
  alt: string;
  size?: number;
  iconSize?: number;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  useEffect(() => {
    setImgFailed(false);
  }, [iconUrl]);

  if (iconUrl && !imgFailed) {
    return (
      <img
        onError={() => setImgFailed(true)}
        src={iconUrl}
        alt={alt}
        style={{ width: size, height: size, objectFit: "contain", flexShrink: 0, borderRadius: size >= 24 ? 6 : 3 }}
      />
    );
  }
  return (
    <div
      className="bg-white/5 border border-white/10 flex items-center justify-center shrink-0"
      style={{ width: size, height: size, borderRadius: size >= 24 ? 7 : 4 }}
    >
      <FallbackIcon size={iconSize} className="text-cyan-400" />
    </div>
  );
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
  background: "rgba(var(--glass-tint-rgb, 10, 30, 16), var(--glass-opacity, 0.30))",
  backdropFilter: "blur(var(--glass-blur, 16px)) saturate(180%)",
  WebkitBackdropFilter: "blur(var(--glass-blur, 16px)) saturate(180%)",
  borderRadius: "var(--card-radius, 16px)",
  border: "1px solid rgba(255, 255, 255, 0.12)",
  boxShadow: "0 12px 40px rgba(0, 0, 0, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.15)",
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
  // State variables
  const [activeTab, setActiveTab] = useState<string>("Overview");
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All Categories");
  const [sortBy, setSortBy] = useState("Focus Time");
  
  const [apps, setApps] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  
  // Overview toolbar / row menus / groups
  const [overviewFilter, setOverviewFilter] = useState<"all" | "allowed" | "restricted">("all");
  const [openMenu, setOpenMenu] = useState<string | null>(null); // "filter" | "more" | `row:<id>`
  const [groupModal, setGroupModal] = useState(false);
  const [groupName, setGroupName] = useState("");
  const [groupAllowed, setGroupAllowed] = useState(true);
  const [groupPicks, setGroupPicks] = useState<Set<string>>(new Set());

  // System Scan State
  const [discovering, setDiscovering] = useState(false);
  const [discoveryResult, setDiscoveryResult] = useState<string | null>(null);

  // Custom Rule Form State
  const [newRuleExe, setNewRuleExe] = useState("");
  const [newRuleCategory, setNewRuleCategory] = useState("Development");
  const [newRuleWhitelisted, setNewRuleWhitelisted] = useState(true);
  const [ruleError, setRuleError] = useState("");
  const [ruleSuccess, setRuleSuccess] = useState("");

  // Load apps from SQLite backend
  const [autoBackfilled, setAutoBackfilled] = useState(false);
  const loadApps = async () => {
    if (!inTauriShell()) {
      setApps([]);
      return;
    }
    setLoading(true);
    try {
      const res = await fetchInstalledApps();
      setApps(res || []);
      // Auto-upgrade legacy DB rows missing native desktop icons
      if (
        !autoBackfilled &&
        res &&
        res.length > 0 &&
        res.filter((a: any) => a.iconBase64 || a.icon_base64).length < res.length * 0.4
      ) {
        setAutoBackfilled(true);
        void runSystemDiscovery()
          .then(() => fetchInstalledApps())
          .then((fresh) => { if (fresh) setApps(fresh); })
          .catch(() => {});
      }
    } catch (err) {
      console.error("Failed to fetch installed apps:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadApps();
  }, []);

  // Close open menus when clicking elsewhere
  useEffect(() => {
    if (!openMenu) return;
    const close = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      if (!t.closest(".sdes-popover") && !t.closest("[data-menu-toggle]")) setOpenMenu(null);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [openMenu]);

  // Live System scan / Discovery triggers
  const handleScanSystem = async () => {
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
    try {
      const newWhitelistedState = !app.isWhitelisted;
      await toggleAppWhitelist(app.id, newWhitelistedState);
      // Optimistically update local state immediately
      setApps(prev => prev.map(a => a.id === app.id ? { ...a, isWhitelisted: newWhitelistedState } : a));
    } catch (err) {
      console.error("Failed to toggle whitelist:", err);
    }
  };

  const MOVE_TO_CATEGORIES = ["Development", "Office", "Productivity", "Education", "Communication", "Media", "Entertainment", "Design", "Games", "Utilities"];

  const exportAppList = () => {
    const rows = [["Name", "Process", "Category", "Status"], ...mappedApps.map(a => [a.name, a.exeName, a.category, a.isWhitelisted ? "Allowed" : "Restricted"])];
    const csv = rows.map(r => r.map(v => `"${String(v ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url; a.download = `sdes-apps-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
    URL.revokeObjectURL(url);
    toast.success("App list exported");
  };

  const copyProcessName = async (exe: string) => {
    try { await navigator.clipboard.writeText(exe); toast.success(`Copied ${exe}`); }
    catch { toast.info(exe); }
  };

  const createGroup = async () => {
    const name = groupName.trim();
    if (!name) { toast.error("Give the group a name"); return; }
    if (groupPicks.size === 0) { toast.error("Pick at least one app"); return; }
    const picked = mappedApps.filter(a => groupPicks.has(String(a.id)));
    try {
      for (const app of picked) {
        await updateAppCategory(app.exeName, name, groupAllowed);
      }
      await loadApps();
      toast.success(`Group "${name}" created with ${picked.length} app${picked.length === 1 ? "" : "s"}`);
      setGroupModal(false); setGroupName(""); setGroupPicks(new Set());
    } catch (e) {
      toast.error(`Could not create group: ${e}`);
    }
  };

  // Update app category
  const handleCategoryChange = async (app: any, newCategory: string) => {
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

  // Map backend raw list to unified UI structure
  const mappedApps = useMemo(() => {
    return apps.map((app: any) => {
      const isWhitelisted = app.isWhitelisted;
      const base64Icon = app.iconBase64 || app.icon_base64 || app.iconData;
      const directUrl = app.iconUrl || app.icon_url;
      const brandLogo = getBrandIconUrl(app.exeName, app.displayName || app.name);
      
      return {
        id: app.id || app.exeName,
        name: app.displayName || app.name || app.exeName,
        exeName: app.exeName,
        icon: getAppIcon(app.category || "", app.exeName || ""),
        iconUrl: toAppIconSrc(base64Icon) || (directUrl || brandLogo),
        category: app.category || "Uncategorized",
        categoryType: isWhitelisted ? "productive" : "distracting",
        isWhitelisted: isWhitelisted,
        status: isWhitelisted ? "active" : "blocked",
        statusLabel: isWhitelisted ? "Allowed" : "Restricted",
        focusTime: "—",
        usagePercent: 0,
        productivity: isWhitelisted ? "high" : "low"
      };
    });
  }, [apps]);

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
    const totalApps = apps.length;
    const uwpCount = apps.filter(a => (a.category || "").toLowerCase() === "uwp").length;
    const win32Count = totalApps - uwpCount;
    const activeCount = apps.filter(a => a.status === "active" || a.status === "Allowed").length;
    return [
      { value: String(totalApps), label: "Total Software", sub: "Installed", trend: "Registry & Store", icon: Grid3X3, color: "#3b82f6" },
      isWindowsHost
        ? { value: String(win32Count), label: "Win32 Executables", sub: "Standard .exe files", trend: "Classic desktop", icon: FileSpreadsheet, color: "#38bdf8" }
        : { value: String(win32Count), label: "Desktop Apps", sub: "Installed applications", trend: "Classic desktop", icon: FileSpreadsheet, color: "#38bdf8" },
      isWindowsHost
        ? { value: String(uwpCount), label: "Windows UWP Apps", sub: "Windows Store packages", trend: "Modern platform", icon: Globe, color: "#a855f7" }
        : { value: String(uwpCount), label: "Store Apps", sub: "Store / sandboxed packages", trend: "Modern platform", icon: Globe, color: "#a855f7" },
      { value: String(activeCount), label: "Active Applications", sub: "Running now", trend: "Currently monitored", icon: Activity, color: "#2dd4bf" },
      { value: "0", label: "Distractions Blocked", sub: "Focus session violations", trend: "Enforced", icon: Shield, color: "#ef4444" },
    ];
  }, [apps]);

  // Dynamic Category chart segments
  const dynamicCategories = useMemo(() => {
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
  }, [apps]);

  // Dynamic Top productive apps
  const dynamicTopApps = useMemo(() => {
    const whitelisted = mappedApps.filter(a => a.isWhitelisted);
    const displayList = whitelisted.length > 0 ? whitelisted : mappedApps;
    // Per-app usage time isn't recorded yet, so show allow status instead of made-up hours.
    return displayList.slice(0, 5).map((app) => ({
      name: app.name,
      icon: app.icon,
      iconUrl: app.iconUrl,
      time: app.isWhitelisted ? "Allowed" : "Restricted",
      percent: app.isWhitelisted ? 100 : 15,
    }));
  }, [mappedApps]);

  // App groups = apps grouped by category (create a group = move apps into a new category)
  const realGroups = useMemo(() => {
    const byCat: Record<string, any[]> = {};
    mappedApps.forEach(a => { (byCat[a.category || "Uncategorized"] ||= []).push(a); });
    return Object.entries(byCat)
      .sort((x, y) => y[1].length - x[1].length)
      .map(([name, list], i) => {
        const allowed = list.filter(a => a.isWhitelisted).length;
        return {
          name,
          count: `${list.length} App${list.length === 1 ? "" : "s"}`,
          status: allowed === list.length ? "Whitelisted" : allowed === 0 ? "Restricted on Focus" : `${allowed} allowed · ${list.length - allowed} restricted`,
          color: GROUP_COLORS[i % GROUP_COLORS.length],
          description: list.slice(0, 5).map(a => a.name).join(", ") + (list.length > 5 ? ` +${list.length - 5} more` : ""),
        };
      });
  }, [mappedApps]);

  return (
    <div className="flex flex-col gap-4 px-4 py-4 overflow-auto h-full scrollbar-thin">
      {groupModal && (
        <div style={{ position: "fixed", inset: 0, zIndex: 400, background: "rgba(0,0,0,0.7)", backdropFilter: "blur(6px)", display: "flex", alignItems: "center", justifyContent: "center" }} onClick={() => setGroupModal(false)}>
          <div className="dashboard-card" style={{ ...glassCardStyle, width: 460, maxHeight: "80vh", padding: 22, display: "flex", flexDirection: "column", gap: 12 }} onClick={e => e.stopPropagation()}>
            <div className="flex justify-between items-center">
              <span className="text-white text-sm font-bold tracking-[0.1em]">CREATE APP GROUP</span>
              <button onClick={() => setGroupModal(false)} className="text-slate-400 hover:text-white"><X size={16} /></button>
            </div>
            <input autoFocus value={groupName} onChange={e => setGroupName(e.target.value)} placeholder="Group name, e.g. Coding Tools"
              className="w-full px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-sm text-white outline-none focus:border-cyan-500/50" />
            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input type="checkbox" checked={groupAllowed} onChange={e => setGroupAllowed(e.target.checked)} />
              Allow these apps during focus blocks (untick to restrict them)
            </label>
            <div className="text-[11px] text-slate-400">Pick apps ({groupPicks.size} selected)</div>
            <div className="flex flex-col gap-1 overflow-auto scrollbar-thin" style={{ maxHeight: 280 }}>
              {mappedApps.map(a => {
                const key = String(a.id);
                const on = groupPicks.has(key);
                return (
                  <label key={key} className="flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-white/5 cursor-pointer text-xs text-slate-200">
                    <input type="checkbox" checked={on} onChange={() => setGroupPicks(prev => { const n = new Set(prev); if (n.has(key)) { n.delete(key); } else { n.add(key); } return n; })} />
                    <AppLogoImg iconUrl={a.iconUrl} FallbackIcon={a.icon} alt={a.name} size={18} iconSize={11} />
                    <span className="truncate">{a.name}</span>
                    <span className="ml-auto text-[10px] text-slate-500">{a.category}</span>
                  </label>
                );
              })}
              {mappedApps.length === 0 && <div className="text-xs text-slate-500 py-4 text-center">No apps yet — run a scan from the Installed Apps tab.</div>}
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button className="sdes-btn-ghost" onClick={() => setGroupModal(false)}>Cancel</button>
              <button className="sdes-btn-primary" onClick={() => void createGroup()}>Create group</button>
            </div>
          </div>
        </div>
      )}
      
      {/* ── Header ── */}
      <div className="flex justify-between items-start">
        <div>
          <h1 className="text-white text-xl font-bold tracking-wider" style={{ fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>APPLICATIONS</h1>
          <p className="text-slate-400 text-sm mt-1">
            Manage system executable whitelist policies
          </p>
        </div>
        
        {/* Real-time Scan controls (always accessible from header) */}
        <div className="flex items-center gap-3">
          <button
              data-tour="apps-scan-btn"
              onClick={handleScanSystem}
              disabled={discovering}
              className="flex items-center gap-2 bg-cyan-500/15 border border-cyan-500/30 rounded-lg px-4 py-1.5 text-cyan-400 text-xs font-semibold hover:bg-cyan-500/25 transition-all disabled:opacity-50"
            >
              {discovering ? (
                <>
                  <Loader2 size={13} className="animate-spin" />
                  Scanning Desktop Apps...
                </>
              ) : (
                <>
                  <RotateCw size={13} />
                  Scan All Desktop Apps
                </>
              )}
            </button>
          {discoveryResult && (
            <span className="text-[11px] text-green-400 font-medium animate-pulse" style={{ fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>
              {discoveryResult}
            </span>
          )}
        </div>
      </div>

      {/* ── Tabs (System design styling) ── */}
      <div 
        data-tour="apps-tabs"
        className="sdes-glass flex gap-2 overflow-x-auto whitespace-nowrap scrollbar-thin self-start" 
        style={{ 
          padding: "6px 12px", 
        }}
      >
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
      <div data-tour="apps-kpi-grid" className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4 w-full mb-6">
        {dynamicKpiCards.map((card) => (
          <div
            key={card.label}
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
          </div>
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
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Usage Table Preview */}
              <div
   className="col-span-12 lg:col-span-8 flex flex-col dashboard-card" style={{ ...glassCardStyle, padding: 0, paddingBottom: 16 }}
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
                    <div className="relative">
                      <button data-menu-toggle onClick={() => setOpenMenu(openMenu === "filter" ? null : "filter")}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border transition-colors text-xs ${overviewFilter !== "all" ? "border-cyan-500/40 bg-cyan-500/10 text-cyan-300" : "border-white/10 bg-white/5 hover:bg-white/10 text-slate-300"}`}>
                        <Sliders size={13} />
                        Filter{overviewFilter !== "all" ? `: ${overviewFilter === "allowed" ? "Allowed" : "Restricted"}` : ""}
                      </button>
                      {openMenu === "filter" && (
                        <div className="sdes-popover" style={popoverStyle}>
                          {([["all", "All apps"], ["allowed", "Allowed only"], ["restricted", "Restricted only"]] as const).map(([v, label]) => (
                            <button key={v} style={popoverItem} onClick={() => { setOverviewFilter(v); setOpenMenu(null); }}>
                              {overviewFilter === v ? <Check size={12} /> : <span style={{ width: 12 }} />} {label}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="relative">
                      <button title="More actions" data-menu-toggle onClick={() => setOpenMenu(openMenu === "more" ? null : "more")}
                        className="w-7 h-7 rounded-lg flex items-center justify-center bg-white/5 border border-white/10 hover:bg-white/10 text-slate-300">
                        <span className="mb-2.5 tracking-widest leading-none">...</span>
                      </button>
                      {openMenu === "more" && (
                        <div className="sdes-popover" style={popoverStyle}>
                          <button style={popoverItem} onClick={() => { setOpenMenu(null); void handleScanSystem(); setActiveTab("Installed Apps"); }}><RotateCw size={12} /> Rescan installed apps</button>
                          <button style={popoverItem} onClick={() => { setOpenMenu(null); exportAppList(); }}><Download size={12} /> Export list (CSV)</button>
                          <button style={popoverItem} onClick={() => { setOpenMenu(null); setActiveTab("App Rules"); }}><Shield size={12} /> Add a custom rule</button>
                          <button style={popoverItem} onClick={() => { setOpenMenu(null); setActiveTab("Installed Apps"); }}><Grid3X3 size={12} /> Show all apps</button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Table Header */}
                <div className="grid text-slate-400 text-xs font-semibold border-b border-white/10" style={{ gridTemplateColumns: "2.2fr 0.9fr 1.1fr 1.15fr 1.35fr 1.1fr 0.8fr", gap: 10, padding: "12px 20px", letterSpacing: "0.02em", alignItems: "center" }}>
                  <span className="truncate">Application</span>
                  <span className="truncate">Status</span>
                  <span className="truncate">Category</span>
                  <span className="whitespace-nowrap">Focus Time</span>
                  <span className="text-center truncate">Usage</span>
                  <span className="text-center truncate">Productivity</span>
                  <span className="text-right truncate">Action</span>
                </div>

                {/* Table Body */}
                <div className="flex flex-col pt-2" style={{ paddingLeft: "8px", paddingRight: "8px" }}>
                  {mappedApps
                    .filter(a => overviewFilter === "all" || (overviewFilter === "allowed" ? a.isWhitelisted : !a.isWhitelisted))
                    .slice(0, 8).map((app) => {
                    const statusColor = app.status === "active" ? "#22c55e" : app.status === "blocked" ? "#ef4444" : "#64748b";
                    
                    const prodPillBg = app.productivity === "high" ? "rgba(34,197,94,0.15)" : app.productivity === "low" ? "rgba(239,68,68,0.15)" : "rgba(245,158,11,0.15)";
                    const prodPillColor = app.productivity === "high" ? "#22c55e" : app.productivity === "low" ? "#ef4444" : "#f59e0b";
                    const prodPillText = app.productivity.charAt(0).toUpperCase() + app.productivity.slice(1);
                    
                    const AppIcon = app.icon;

                    return (
                      <div
                        key={app.id}
                        className="grid border-b border-white/5 hover:bg-white/5 transition-colors items-center"
                        style={{ gridTemplateColumns: "2.2fr 0.9fr 1.1fr 1.15fr 1.35fr 1.1fr 0.8fr", gap: 10, padding: "14px 20px" }}
                      >
                        {/* Application */}
                        <div className="flex items-center gap-3 min-w-0">
                          <AppLogoImg iconUrl={app.iconUrl} FallbackIcon={AppIcon} alt={app.name} size={32} iconSize={16} />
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
                        <div className="flex items-center gap-2 min-w-0">
                          <StatusDot color={statusColor} />
                          <span className="text-slate-300 text-sm truncate" style={{ color: statusColor }}>{app.statusLabel}</span>
                        </div>

                        {/* Category */}
                        <span className="text-slate-300 text-sm truncate">{app.category}</span>

                        {/* Focus Time */}
                        <span className="text-slate-200 text-sm whitespace-nowrap">{app.focusTime}</span>

                        {/* Usage */}
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="flex-1 h-1.5 bg-white/10 rounded-full overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all duration-500"
                              style={{ width: `${app.usagePercent}%`, background: "#06b6d4" }}
                            />
                          </div>
                          <span className="text-slate-400 text-xs w-8 text-right font-medium shrink-0">{app.usagePercent}%</span>
                        </div>

                        {/* Productivity */}
                        <div className="flex justify-center items-center">
                          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", fontSize: "11px", fontWeight: 700, padding: "0 10px", minHeight: "22px", borderRadius: "5px", background: prodPillBg, color: prodPillColor, border: `1px solid ${prodPillColor}`, letterSpacing: "0.05em", whiteSpace: "nowrap", minWidth: "45px" }}>
                            {prodPillText}
                          </div>
                        </div>

                        {/* Action */}
                        <div className="flex justify-end items-center gap-1.5 pr-1">
                          <button
                            title={app.isWhitelisted ? "Allowed — click to restrict" : "Restricted — click to allow"}
                            onClick={() => { void handleToggleRestriction(app); toast.success(`${app.name} ${app.isWhitelisted ? "restricted" : "allowed"}`); }}
                            className="w-6 h-6 rounded flex items-center justify-center border border-transparent hover:border-white/10 transition-colors bg-transparent"
                            style={{ color: app.isWhitelisted ? "#22c55e" : "#ef4444" }}>
                            {app.isWhitelisted ? <ShieldCheck size={12} /> : <ShieldOff size={12} />}
                          </button>
                          <div className="relative">
                            <button title="More" data-menu-toggle onClick={() => setOpenMenu(openMenu === `row:${app.id}` ? null : `row:${app.id}`)}
                              className="w-6 h-6 rounded flex items-center justify-center text-slate-400 hover:text-white border border-transparent hover:border-white/10 transition-colors bg-transparent">
                              <span className="mb-2 leading-none">...</span>
                            </button>
                            {openMenu === `row:${app.id}` && (
                              <div className="sdes-popover" style={{ ...popoverStyle, minWidth: 190 }}>
                                <button style={popoverItem} onClick={() => { setOpenMenu(null); void handleToggleRestriction(app); }}>
                                  {app.isWhitelisted ? <ShieldOff size={12} /> : <ShieldCheck size={12} />} {app.isWhitelisted ? "Restrict app" : "Allow app"}
                                </button>
                                <div style={{ fontSize: 10, color: "#64748b", padding: "6px 10px 2px", letterSpacing: "0.06em" }}>MOVE TO CATEGORY</div>
                                {MOVE_TO_CATEGORIES.map(c => (
                                  <button key={c} style={popoverItem} onClick={() => { setOpenMenu(null); void handleCategoryChange(app, c); toast.success(`${app.name} → ${c}`); }}>
                                    {app.category === c ? <Check size={12} /> : <FolderInput size={12} />} {c}
                                  </button>
                                ))}
                                <button style={popoverItem} onClick={() => { setOpenMenu(null); void copyProcessName(app.exeName); }}><Copy size={12} /> Copy process name</button>
                              </div>
                            )}
                          </div>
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
                <div
                  
                  
                  
                  className="dashboard-card" style={{ ...glassCardStyle, padding: 14 }}
                  onMouseEnter={handleCardEnter}
                  onMouseLeave={handleCardLeave}
                >
                  <div className="flex items-center gap-2 mb-4">
                    <span style={{ color: "var(--text-primary, #e2e8f0)", fontSize: 11, fontWeight: 700, letterSpacing: "0.05em", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>APPLICATION CATEGORIES</span>
                  </div>
                  <div className="flex items-start gap-4">
                    <DonutChart segments={dynamicCategories} size={90} stroke={14} />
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
                </div>

                {/* Top productive apps */}
                <div
                  
                  
                  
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
                      const AppIcon = (app.icon || Code2) as any;
                      return (
                        <div key={idx} className="flex items-center gap-3">
                          <AppLogoImg iconUrl={(app as any).iconUrl} FallbackIcon={AppIcon} alt={app.name} size={18} iconSize={12} />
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
                </div>

                {/* Application Control panel */}
                <div
                  
                  
                  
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
                </div>
              </div>
            </div>
          )}

          {/* ──────────────── INSTALLED APPS TAB ──────────────── */}
          {activeTab === "Installed Apps" && (
            <div
              
              
              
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
                        const AppIcon = app.icon || Code2;
                        
                        return (
                          <tr key={app.id} className="border-b border-white/5 hover:bg-white/5 transition-colors">
                            {/* App details */}
                            <td style={{ padding: "8px 12px" }}>
                              <div className="flex items-center gap-2.5 min-w-0">
                                <AppLogoImg iconUrl={app.iconUrl} FallbackIcon={AppIcon} alt={app.name} size={32} iconSize={14} />
                                <div className="min-w-0">
                                  <div className="text-slate-200 text-sm font-semibold truncate">{app.name}</div>
                                  <div className="text-[10px] text-slate-500 truncate">{app.exeName}</div>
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
            </div>
          )}

          {/* ──────────────── APP RULES TAB ──────────────── */}
          {activeTab === "App Rules" && (
            <div className="grid grid-cols-12 gap-4">
              {/* Custom Rule Creator */}
              <div
                
                
                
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
              </div>

              {/* Active Rules List */}
              <div
                
                
                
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
                        <AppLogoImg iconUrl={app.iconUrl} FallbackIcon={app.icon} alt={app.name} size={24} iconSize={13} />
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
              </div>
            </div>
          )}

          {/* ──────────────── USAGE ANALYTICS TAB ──────────────── */}
          {activeTab === "Usage Analytics" && (
            <div
              className="flex flex-col dashboard-card" style={{ ...glassCardStyle, padding: 0 }}
            >
              <div className="p-5 pb-4 border-b border-white/10">
                <div>
                  <h2 className="text-white text-sm font-bold tracking-[0.12em] uppercase" style={{ fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>Applications System Analytics</h2>
                  <p className="text-slate-400 text-xs mt-1">Real-time metrics and usage patterns for executable tracking.</p>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-5">
                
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
            </div>
          )}

          {/* ──────────────── APP GROUPS TAB ──────────────── */}
          {activeTab === "App Groups" && (
            <div className="flex flex-col gap-6">
              <div className="dashboard-card p-6" style={{ ...glassCardStyle, padding: 24 }}>
                <div className="flex flex-wrap justify-between items-center gap-4 mb-4 border-b border-white/10 pb-4">
                  <div>
                    <h2 className="text-white text-sm font-bold tracking-[0.12em] uppercase" style={{ fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>APPLICATION GROUPS</h2>
                    <p className="text-slate-400 text-xs mt-1">Group applications together to apply blanket focus rules and execution limits.</p>
                  </div>
                  <button className="sdes-btn-primary py-2 px-4 text-xs font-bold" onClick={() => { setGroupModal(true); setGroupName(""); setGroupPicks(new Set()); }}>
                    <Plus size={14} /> Create App Group
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mt-4" style={{ gap: 16, marginTop: 16 }}>
                  {realGroups.map(group => (
                    <div key={group.name} className="dashboard-card p-5 flex flex-col justify-between hover:border-cyan-500/40 transition-all" style={{ ...glassCardStyle, padding: 18, minHeight: 130 }}>
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-sm font-bold text-white">{group.name}</span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md" style={{ background: `${group.color}20`, color: group.color, border: `1px solid ${group.color}40` }}>
                            {group.count}
                          </span>
                        </div>
                        <p className="text-xs text-slate-400 leading-relaxed mb-4">{group.description}</p>
                      </div>
                      <div className="flex items-center justify-between border-t border-white/5 pt-3">
                        <span className="text-[11px] font-medium text-slate-300">{group.status}</span>
                        <button className="text-xs font-bold text-cyan-400 hover:underline" onClick={() => { setCategoryFilter(group.name); setSearch(""); setActiveTab("Installed Apps"); }}>Manage Group →</button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
