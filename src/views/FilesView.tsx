import { useState, useEffect, useCallback } from "react";
import {
  HardDrive, Loader2, RefreshCw, FileText, Image as ImageIcon, Film, Music,
  Archive, Code2, Package, Table2, FileQuestion, FolderOpen, Trash2,
  XCircle, Clock, Files, Database, Layers, CheckCircle2, Info, Search,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { listen } from "@tauri-apps/api/event";
import { useAnimations } from "../context/AnimationContext";
import {
  getLatestFileScanReport, startFileScan, cancelFileScan, openResourcePath,
  listScanRoots, searchScannedFiles, inTauriShell, getHostOsLabel,
  type FileScanReport, type FileEntryLite, type ScanRootsInfo,
} from "../lib/tauriApi";

const CATEGORY_COLORS: Record<string, string> = {
  PDF: "#ef4444",
  Documents: "#8b5cf6",
  Images: "#06b6d4",
  Videos: "#f59e0b",
  Audio: "#ec4899",
  Archives: "#eab308",
  Code: "#22c55e",
  Installers: "#64748b",
  "Spreadsheets & Slides": "#3b82f6",
  Other: "#94a3b8",
};

const CATEGORY_ICONS: Record<string, typeof FileText> = {
  PDF: FileText, Documents: FileText, Images: ImageIcon, Videos: Film,
  Audio: Music, Archives: Archive, Code: Code2, Installers: Package,
  "Spreadsheets & Slides": Table2, Other: FileQuestion,
};

const TABS = [
  { id: "overview", label: "Overview & Storage", icon: HardDrive },
  { id: "search", label: "Search All Files", icon: Search },
  { id: "breakdown", label: "Storage Breakdown", icon: Layers },
  { id: "junk", label: "Junk Cleaner", icon: Trash2 },
  { id: "biggest", label: "Biggest Files", icon: Files },
] as const;

type TabId = typeof TABS[number]["id"];

const fmtBytes = (bytes: number): string => {
  if (!bytes || bytes < 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let i = 0;
  let v = bytes;
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
  return `${v.toFixed(v >= 100 || i === 0 ? 0 : 1)} ${units[i]}`;
};

const fmtDate = (ts: number): string => {
  if (!ts) return "—";
  return new Date(ts * 1000).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
};

export default function FilesView() {
  const { prefs } = useAnimations();
  const animOn = prefs.globalMotion;

  const [report, setReport] = useState<FileScanReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [scannedCount, setScannedCount] = useState(0);
  const [currentScanPath, setCurrentScanPath] = useState<string>("");
  const [scanScope, setScanScope] = useState<"all_drives" | "quick">("all_drives");
  const [scanRootsInfo, setScanRootsInfo] = useState<ScanRootsInfo | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<FileEntryLite[]>([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [filter, setFilter] = useState<string>("all");
  const [activeTab, setActiveTab] = useState<TabId>("overview");

  useEffect(() => {
    if (!inTauriShell()) {
      setLoading(false);
      return;
    }
    void listScanRoots().then(setScanRootsInfo).catch(() => {});
    getLatestFileScanReport()
      .then(r => { setReport(r ?? null); })
      .catch(e => setError(String(e)))
      .finally(() => setLoading(false));
  }, []);

  // Live SQLite file search across all scanned laptop files
  useEffect(() => {
    if (activeTab !== "search") return;
    if (!inTauriShell()) return;
    let cancelled = false;
    setSearching(true);
    const id = setTimeout(() => {
      void searchScannedFiles(searchQuery, filter, 100)
        .then(rows => { if (!cancelled) setSearchResults(rows); })
        .catch(() => {})
        .finally(() => { if (!cancelled) setSearching(false); });
    }, 180);
    return () => { cancelled = true; clearTimeout(id); };
  }, [activeTab, searchQuery, filter, report?.scannedAt]);

  // progress events
  useEffect(() => {
    if (!inTauriShell()) return;
    const unlisteners: Array<() => void> = [];
    void listen<{ scanned_files: number; current_root?: string }>("file-scan-progress", ev => {
      setScannedCount(ev.payload.scanned_files);
      if (ev.payload.current_root) setCurrentScanPath(ev.payload.current_root);
    }).then(fn => unlisteners.push(fn)).catch(() => {});
    void listen<FileScanReport>("file-scan-complete", ev => {
      setReport(ev.payload);
      setScanning(false);
      setCurrentScanPath("");
    }).then(fn => unlisteners.push(fn)).catch(() => {});
    return () => unlisteners.forEach(fn => { try { fn(); } catch { /* noop */ } });
  }, []);

  const runScan = useCallback(async (scopeOverride?: "all_drives" | "quick") => {
    setError(null);
    setNotice(null);
    if (!inTauriShell()) {
      setNotice(`Disk scanning requires the SDOES ${getHostOsLabel()} desktop runtime.`);
      return;
    }
    const mode = scopeOverride ?? scanScope;
    setScanning(true);
    setScannedCount(0);
    setCurrentScanPath("");
    try {
      const r = await startFileScan({ allDrives: mode === "all_drives", includeDev: true });
      setReport(r);
    } catch (e) {
      setError(`Scan failed: ${e}`);
    } finally {
      setScanning(false);
      setCurrentScanPath("");
    }
  }, [scanScope]);

  const openFile = (path: string) => {
    if (!inTauriShell()) {
      setNotice(`File preview path: ${path} (opening folders is available inside the SDOES ${getHostOsLabel()} desktop app).`);
      return;
    }
    void openResourcePath(path).catch(() => {});
  };

  const activeReport: FileScanReport | null = report;

  const getFileSize = (f: FileEntryLite): number => f.sizeBytes ?? f.size_bytes ?? 0;
  const getFileModTs = (f: FileEntryLite): number => f.modifiedTs ?? f.modified_ts ?? 0;

  const filteredLargest: FileEntryLite[] = (activeReport?.largest ?? []).filter(
    f => filter === "all" || f.category === filter,
  );

  const totalBytes = activeReport?.totalBytes ?? 0;

  return (
    <div className="flex w-full flex-col gap-5 pb-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-cyan-400/25 bg-cyan-500/15 text-cyan-300 shadow-[0_8px_24px_rgba(0,0,0,0.2)]">
            <HardDrive size={21} />
          </div>
          <div className="flex flex-col gap-0.5">
            <h1 className="text-[20px] font-extrabold tracking-[0.08em] text-white leading-tight" style={{ fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>
              FILES &amp; STORAGE
            </h1>
            <p className="text-[11px] leading-5 text-slate-400">
              Scan your laptop drives — inspect storage, find junk, and clear giant space eaters.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-lg border border-white/10 bg-white/[0.04] p-0.5 text-[11px]">
            <button
              onClick={() => setScanScope("all_drives")}
              className={`rounded-md px-2.5 py-1 font-bold transition-colors ${scanScope === "all_drives" ? "bg-cyan-500/25 text-cyan-200" : "text-slate-400 hover:text-slate-200"}`}
              title={scanRootsInfo?.fixedDrives?.length ? `Drives: ${scanRootsInfo.fixedDrives.join(", ")}` : "All fixed drives"}
            >
              All Drives{scanRootsInfo?.fixedDrives?.length ? ` (${scanRootsInfo.fixedDrives.length})` : ""}
            </button>
            <button
              onClick={() => setScanScope("quick")}
              className={`rounded-md px-2.5 py-1 font-bold transition-colors ${scanScope === "quick" ? "bg-cyan-500/25 text-cyan-200" : "text-slate-400 hover:text-slate-200"}`}
            >
              Personal Folders
            </button>
          </div>
          {scanning ? (
            <button onClick={() => { void cancelFileScan(); }}
              className="inline-flex items-center gap-2 rounded-lg border border-red-400/30 bg-red-500/15 px-4 py-2 text-xs font-bold text-red-300 transition-all hover:border-red-300/45 hover:bg-red-500/25 active:scale-[0.98]">
              <XCircle size={14} /> Cancel Scan
            </button>
          ) : (
            <button onClick={() => void runScan()}
              className="inline-flex items-center gap-2 rounded-lg border border-cyan-300/25 bg-cyan-500/15 px-4 py-2 text-xs font-bold text-cyan-100 shadow-[0_8px_22px_rgba(6,182,212,0.12)] transition-all hover:bg-cyan-500/25 hover:border-cyan-300/40 active:scale-[0.98]">
              <RefreshCw size={14} className={scanning ? "animate-spin" : ""} /> {activeReport ? "Rescan Files" : "Scan Laptop Files"}
            </button>
          )}
        </div>
      </div>

      {/* Navigation Tabs Bar */}
      <div className="sdes-glass flex flex-wrap items-center gap-2 self-start px-3 py-2">
        {TABS.map(tab => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`sdes-tab flex items-center gap-2 ${isActive ? "active" : ""}`}
            >
              <Icon size={14} />
              {tab.label}
            </button>
          );
        })}
      </div>

      {notice && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-cyan-400/25 bg-cyan-500/10 px-4 py-3 text-xs text-cyan-200">
          <span className="inline-flex items-center gap-2">
            <Info size={15} className="shrink-0 text-cyan-300" />
            {notice}
          </span>
          <button onClick={() => setNotice(null)} className="shrink-0 text-[11px] font-bold text-cyan-300 hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Scanning Live Progress Banner (visible during both initial scan and rescan) */}
      <AnimatePresence>
        {scanning && (
          <motion.div
            initial={animOn ? { y: -10, opacity: 0 } : false} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }}
            className="flex flex-wrap items-center gap-3 rounded-xl border border-cyan-400/30 bg-cyan-400/10 px-4 py-3">
            <Loader2 size={16} className="animate-spin text-cyan-300" />
            <span className="text-xs font-bold text-cyan-200">
              {scanScope === "all_drives" ? "Scanning all fixed laptop drives…" : "Indexing personal folders…"}
            </span>
            <span className="text-[11px] font-semibold text-white">{scannedCount.toLocaleString()} files found</span>
            {currentScanPath && (
              <span className="truncate font-mono text-[10px] text-slate-400 max-w-md" title={currentScanPath}>
                {currentScanPath}
              </span>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {loading ? (
        <div className="dashboard-card flex h-64 items-center justify-center gap-3 p-8 text-slate-400">
          <Loader2 size={20} className="animate-spin text-cyan-400" /> Loading file report…
        </div>
      ) : error && !activeReport ? (
        <div className="dashboard-card p-10 text-center text-sm text-red-300">{error}</div>
      ) : !activeReport ? (
        /* Empty State */
        <div className="dashboard-card flex min-h-[420px] flex-col items-center justify-center gap-3 p-10 text-center">
          <motion.div
            initial={animOn ? { scale: 0.85, opacity: 0 } : false}
            animate={{ scale: 1, opacity: 1 }}
            className="mb-2 rounded-2xl border border-cyan-400/25 bg-cyan-400/10 p-5 text-cyan-300"
          >
            <HardDrive size={38} />
          </motion.div>
          <h2 className="text-lg font-bold tracking-wide text-white">No File Scan Report</h2>
          <p className="max-w-md text-xs leading-relaxed text-slate-400">
            {scanScope === "all_drives"
              ? "SDOES indexes all fixed drives on your laptop — categorizing every file and surfacing space hogs, searchable paths, and stale junk."
              : "SDOES indexes Downloads, Documents, Desktop, Pictures, Videos and Music folders — categorizing every file and surfacing space hogs and stale junk."}
          </p>
          <button onClick={() => void runScan()} disabled={scanning}
            className="mt-3 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-cyan-500/25 transition-all hover:brightness-110 active:scale-95 disabled:opacity-60">
            <RefreshCw size={15} className={scanning ? "animate-spin" : ""} /> {scanning ? "Scanning…" : "Start Initial Scan"}
          </button>
        </div>
      ) : (
        <div className="flex w-full flex-col gap-5">
          {/* Top Summary Stat Cards */}
          <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-4">
            {[
              { icon: Files, label: "Files Indexed", value: (activeReport.totalFiles ?? 0).toLocaleString(), color: "#06b6d4", sub: (activeReport.roots || []).join(", ") || "All Fixed Drives" },
              { icon: Database, label: "Total Size", value: fmtBytes(totalBytes), color: "#8b5cf6", sub: "Occupied Disk" },
              { icon: Clock, label: "Scan Duration", value: `${((activeReport.durationMs ?? 0) / 1000).toFixed(1)}s`, color: "#22c55e", sub: "Indexed Lightning Fast" },
              { icon: Trash2, label: "Junk Candidates", value: String(activeReport.junk?.length ?? 0), color: "#f59e0b", sub: "Stale (>60d) & Huge (>50MB)" },
            ].map(card => (
              <div key={card.label} className="dashboard-card flex min-h-[96px] items-center gap-4 px-5 py-4">
                <span className="shrink-0 rounded-xl p-2.5" style={{ background: `${card.color}20`, color: card.color, border: `1px solid ${card.color}30` }}>
                  <card.icon size={22} />
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <div className="truncate text-[21px] font-black leading-tight text-white" style={{ fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>{card.value}</div>
                  <div className="truncate text-[10px] font-bold uppercase tracking-[0.12em] leading-tight text-slate-400">{card.label}</div>
                  <div className="truncate text-[10px] font-medium leading-tight text-slate-500">{card.sub}</div>
                </div>
              </div>
            ))}
          </div>

          {/* ──────────────── TAB: OVERVIEW & STORAGE ──────────────── */}
          {(activeTab === "overview" || activeTab === "breakdown") && (
            <div className="grid w-full grid-cols-1 items-start gap-4 md:grid-cols-2">
              {/* Left Column: STORAGE BY TYPE */}
              <div className="dashboard-card flex w-full flex-col gap-4 p-5">
                <div className="flex items-start justify-between gap-4 border-b border-white/[0.08] pb-3">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-200">Storage by type</span>
                    <div className="mt-1 text-[10px] text-slate-400">Distribution across indexed files</div>
                  </div>
                  <span className="text-[10px] text-slate-400">Click to filter table</span>
                </div>

                <div className="flex flex-col gap-3.5">
                  {(activeReport.categories ?? []).slice(0, activeTab === "breakdown" ? 15 : 8).map(cat => {
                    const pct = totalBytes > 0 ? Math.max((cat.bytes / totalBytes) * 100, 0.6) : 0;
                    const color = CATEGORY_COLORS[cat.category] ?? "#94a3b8";
                    const isSelected = filter === cat.category;
                    return (
                      <button
                        key={cat.category}
                        onClick={() => setFilter(isSelected ? "all" : cat.category)}
                        className={`group w-full rounded-lg px-2 py-1 text-left transition-all ${isSelected ? "bg-white/[0.06] opacity-100" : "opacity-90 hover:bg-white/[0.04] hover:opacity-100"}`}
                      >
                        <div className="mb-1.5 flex items-center justify-between gap-3 text-[11px]">
                          <span className="inline-flex items-center gap-2 font-semibold text-slate-200">
                            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: color, boxShadow: `0 0 6px ${color}` }} />
                            {cat.category}
                            {isSelected && <span className="text-[11px] font-bold text-cyan-300">· active filter</span>}
                          </span>
                          <span className="font-mono text-[11px] text-slate-400">
                            {fmtBytes(cat.bytes)} · {cat.count.toLocaleString()} files
                          </span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full border border-white/10 bg-black/30">
                          <div className="h-full rounded-full transition-all group-hover:brightness-125"
                            style={{ width: `${pct}%`, background: `linear-gradient(90deg, ${color}, ${color}aa)` }} />
                        </div>
                      </button>
                    );
                  })}
                </div>

                {activeTab === "overview" && (
                  <div className="border-t border-white/[0.07] pt-3 text-right">
                    <button onClick={() => setActiveTab("breakdown")} className="text-xs font-bold text-cyan-400 hover:underline">
                      View full category breakdown →
                    </button>
                  </div>
                )}
              </div>

              {/* Right Column: POSSIBLE JUNK */}
              <div className="dashboard-card flex w-full flex-col gap-4 p-5">
                <div className="flex items-start justify-between gap-4 border-b border-white/[0.08] pb-3">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-200">Possible junk</span>
                    <div className="mt-1 text-[10px] text-slate-400">Old or unusually large files</div>
                  </div>
                  <span className="text-[10px] text-slate-400">untouched 60+ days · &gt;50 MB</span>
                </div>

                {(activeReport.junk ?? []).length === 0 ? (
                  <div className="flex flex-col items-center gap-2 py-14 text-center text-xs italic text-slate-400">
                    <CheckCircle2 size={24} className="text-emerald-400" />
                    Nothing suspicious — nice and tidy.
                  </div>
                ) : (
                  <div className="flex max-h-72 flex-col gap-2.5 overflow-auto pr-1 scrollbar-thin">
                    {(activeReport.junk ?? []).slice(0, 8).map(f => (
                      <div key={f.path} className="group grid grid-cols-[auto_minmax(0,1fr)_auto_auto_auto] items-center gap-3 rounded-xl border border-white/[0.08] bg-white/[0.04] px-3.5 py-2.5 transition-all hover:border-cyan-300/25 hover:bg-white/[0.08]">
                        <Trash2 size={15} className="shrink-0 text-amber-400" />
                        <span className="grow truncate text-xs font-medium text-slate-200" title={f.path}>{f.name}</span>
                        <span className="shrink-0 font-mono text-[11px] text-slate-400">{fmtDate(getFileModTs(f))}</span>
                        <span className="w-20 shrink-0 text-right font-mono text-[11px] font-bold text-amber-300">{fmtBytes(getFileSize(f))}</span>
                        <button onClick={() => openFile(f.path)} title="Open location"
                          className="shrink-0 rounded-lg border border-white/10 bg-white/[0.05] p-1.5 text-slate-400 transition-all hover:border-cyan-300/25 hover:bg-white/10 hover:text-cyan-300">
                          <FolderOpen size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {activeTab === "overview" && (activeReport.junk ?? []).length > 4 && (
                  <div className="border-t border-white/[0.07] pt-3 text-right">
                    <button onClick={() => setActiveTab("junk")} className="text-xs font-bold text-amber-400 hover:underline">
                      View all {activeReport.junk.length} junk files →
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ──────────────── TAB: JUNK CLEANER (EXPANDED) ──────────────── */}
          {activeTab === "junk" && (
            <div className="dashboard-card flex w-full flex-col gap-4 p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3.5">
                <div>
                  <h2 className="text-sm font-bold uppercase tracking-widest text-amber-400">Junk Candidates Catalog</h2>
                  <p className="mt-1 text-xs text-slate-400">Files older than 60 days exceeding 50 MB in size</p>
                </div>
                <span className="rounded-lg border border-amber-500/25 bg-amber-500/10 px-3 py-1 font-mono text-xs font-bold text-amber-300">
                  {activeReport.junk?.length ?? 0} Files Found
                </span>
              </div>
              {(activeReport.junk ?? []).length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400">No junk files found! Your disk is clean.</div>
              ) : (
                <div className="flex flex-col gap-2.5">
                  {activeReport.junk.map(f => (
                    <div key={f.path} className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-white/[0.08] bg-white/[0.04] p-4 transition-all hover:border-amber-300/25 hover:bg-white/[0.08]">
                      <div className="flex min-w-0 flex-1 items-center gap-3.5 pr-4">
                        <div className="shrink-0 rounded-lg border border-amber-500/20 bg-amber-500/10 p-2.5 text-amber-400">
                          <Trash2 size={16} />
                        </div>
                        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                          <div className="truncate text-xs font-bold text-white" title={f.name}>{f.name}</div>
                          <div className="truncate font-mono text-[10px] text-slate-400" title={f.path}>{f.path}</div>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-5">
                        <div className="text-right">
                          <div className="font-mono text-xs font-bold text-amber-300">{fmtBytes(getFileSize(f))}</div>
                          <div className="text-[10px] text-slate-400">Mod: {fmtDate(getFileModTs(f))}</div>
                        </div>
                        <button
                          onClick={() => openFile(f.path)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-300/25 bg-cyan-400/10 px-3 py-2 text-[11px] font-bold text-cyan-200 transition-all hover:border-cyan-300/40 hover:bg-cyan-400/20"
                        >
                          <FolderOpen size={13} /> Open Location
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ──────────────── TAB: SEARCH ALL FILES ──────────────── */}
          {activeTab === "search" && (
            <div className="dashboard-card flex w-full flex-col gap-4 p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-3">
                <div className="flex items-center gap-2">
                  <Search size={14} className="text-cyan-400" />
                  <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-200">
                    Search All Indexed Files
                  </span>
                  {activeReport?.indexedCount !== undefined && (
                    <span className="text-[11px] text-slate-400">
                      ({activeReport.indexedCount.toLocaleString()} indexed across {(activeReport.roots || []).join(", ")})
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <input
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    placeholder="Search any filename or folder path…"
                    className="sdes-input px-3 py-1.5 text-xs w-64"
                  />
                  {filter !== "all" && (
                    <button onClick={() => setFilter("all")}
                      className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/30 bg-cyan-400/10 px-2.5 py-1 text-xs font-bold text-cyan-300">
                      {filter} <XCircle size={12} />
                    </button>
                  )}
                </div>
              </div>
              {searching ? (
                <div className="flex items-center justify-center gap-2 py-10 text-xs text-slate-400">
                  <Loader2 size={14} className="animate-spin text-cyan-400" /> Searching indexed laptop files…
                </div>
              ) : searchResults.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400">
                  No indexed files matched "{searchQuery}". Run All-Drives scan or clear your filter.
                </div>
              ) : (
                <div className="flex flex-col gap-2 max-h-[420px] overflow-auto scrollbar-thin">
                  {searchResults.map(f => {
                    const I = CATEGORY_ICONS[f.category] ?? FileQuestion;
                    const color = CATEGORY_COLORS[f.category] ?? "#94a3b8";
                    return (
                      <div key={f.path} className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-white/[0.04] px-4 py-2.5 hover:border-cyan-300/25">
                        <div className="flex min-w-0 flex-1 items-center gap-3">
                          <span className="shrink-0 rounded-lg border border-white/10 p-2" style={{ background: `${color}20`, color }}>
                            <I size={15} />
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-xs font-semibold text-slate-100">{f.name}</div>
                            <div className="truncate font-mono text-[10px] text-slate-400" title={f.path}>{f.path}</div>
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-3">
                          <span className="font-mono text-xs font-bold text-cyan-300">{fmtBytes(getFileSize(f))}</span>
                          <button onClick={() => openFile(f.path)} title="Open location"
                            className="inline-flex items-center gap-1 rounded-md border border-cyan-300/25 bg-cyan-400/10 px-2.5 py-1 text-[11px] font-bold text-cyan-200 hover:bg-cyan-400/20">
                            <FolderOpen size={12} /> Open
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ──────────────── BIGGEST FILES TABLE ──────────────── */}
          {(activeTab === "overview" || activeTab === "biggest") && (
            <div className="dashboard-card flex w-full flex-col gap-4 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-3">
                <div className="flex items-center gap-3">
                  <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-200">Biggest files</span>
                  <span className="text-[11px] text-slate-400">Sorted by file size</span>
                </div>
                {filter !== "all" && (
                  <button onClick={() => setFilter("all")}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/30 bg-cyan-400/10 px-3 py-1 text-xs font-bold text-cyan-300 transition-colors hover:bg-cyan-400/20">
                    Filter: {filter} <XCircle size={12} />
                  </button>
                )}
              </div>

              {filteredLargest.length === 0 ? (
                <div className="py-12 text-center text-xs italic text-slate-400">No files in this category.</div>
              ) : (
                <div className="flex flex-col gap-2">
                  {/* Table Header */}
                  <div className="grid grid-cols-12 items-center gap-3 rounded-lg border border-white/[0.08] bg-white/[0.06] px-4 py-2.5 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">
                    <div className="col-span-6 sm:col-span-5">File Name &amp; Type</div>
                    <div className="col-span-2 hidden justify-center sm:flex">Category</div>
                    <div className="col-span-2 hidden text-center md:block">Last Modified</div>
                    <div className="col-span-6 text-right sm:col-span-3 md:col-span-3">Size &amp; Action</div>
                  </div>

                  {/* Table Rows */}
                  <div className="flex flex-col gap-2">
                    {filteredLargest.slice(0, activeTab === "biggest" ? 60 : 30).map(f => {
                      const I = CATEGORY_ICONS[f.category] ?? FileQuestion;
                      const color = CATEGORY_COLORS[f.category] ?? "#94a3b8";
                      const sizeNum = getFileSize(f);
                      const modTs = getFileModTs(f);

                      return (
                        <div key={f.path} className="group grid grid-cols-12 items-center gap-3 rounded-xl border border-white/[0.07] bg-white/[0.04] px-4 py-2.5 transition-all hover:border-cyan-300/20 hover:bg-white/[0.08]">
                          <div className="col-span-6 flex min-w-0 items-center gap-3 sm:col-span-5">
                            <span className="shrink-0 rounded-lg border border-white/10 p-2" style={{ background: `${color}20`, color }}>
                              <I size={15} />
                            </span>
                            <span className="truncate text-xs font-semibold text-slate-200" title={f.path}>{f.name}</span>
                          </div>
                          <div className="col-span-2 hidden justify-center sm:flex">
                            <span className="rounded-md border border-white/10 bg-white/[0.06] px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.08em]" style={{ color }}>
                              {f.category}
                            </span>
                          </div>
                          <div className="col-span-2 hidden text-center font-mono text-[11px] text-slate-400 md:block">
                            {fmtDate(modTs)}
                          </div>
                          <div className="col-span-6 flex min-w-0 items-center justify-end gap-3 sm:col-span-3 md:col-span-3">
                            <span className="font-mono text-xs font-bold text-cyan-300">{fmtBytes(sizeNum)}</span>
                            <button onClick={() => openFile(f.path)} title="Open location"
                              className="rounded-md border border-white/10 bg-white/[0.05] p-1.5 text-slate-400 transition-all hover:border-cyan-300/25 hover:bg-cyan-400/10 hover:text-cyan-300">
                              <FolderOpen size={14} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {activeReport.scannedAt && (
            <div className="border-t border-white/[0.07] pt-3 text-center text-[10px] text-slate-400">Last scanned: {activeReport.scannedAt}</div>
          )}
        </div>
      )}
    </div>
  );
}
