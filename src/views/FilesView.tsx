import { useState, useEffect, useCallback } from "react";
import {
  HardDrive, Loader2, RefreshCw, FileText, Image as ImageIcon, Film, Music,
  Archive, Code2, Package, Table2, FileQuestion, FolderOpen, Trash2,
  XCircle, Clock, Files, Database, Layers, CheckCircle2,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { listen } from "@tauri-apps/api/event";
import { useAnimations } from "../context/AnimationContext";
import {
  getLatestFileScanReport, startFileScan, cancelFileScan, openResourcePath,
  type FileScanReport, type FileEntryLite,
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
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<string>("all");
  const [activeTab, setActiveTab] = useState<TabId>("overview");

  useEffect(() => {
    getLatestFileScanReport()
      .then(r => { setReport(r ?? null); })
      .catch(e => setError(String(e)))
      .finally(() => setLoading(false));
  }, []);

  // progress events
  useEffect(() => {
    const unlisteners: Array<() => void> = [];
    void listen<{ scanned_files: number }>("file-scan-progress", ev => {
      setScannedCount(ev.payload.scanned_files);
    }).then(fn => unlisteners.push(fn)).catch(() => {});
    void listen<FileScanReport>("file-scan-complete", ev => {
      setReport(ev.payload);
      setScanning(false);
    }).then(fn => unlisteners.push(fn)).catch(() => {});
    return () => unlisteners.forEach(fn => { try { fn(); } catch { /* noop */ } });
  }, []);

  const runScan = useCallback(async () => {
    setError(null);
    setScanning(true);
    setScannedCount(0);
    try {
      const r = await startFileScan();
      setReport(r);
    } catch (e) {
      setError(`Scan failed: ${e}`);
    } finally {
      setScanning(false);
    }
  }, []);

  const openFile = (path: string) => {
    void openResourcePath(path).catch(() => {});
  };

  const getFileSize = (f: FileEntryLite): number => f.sizeBytes ?? f.size_bytes ?? 0;
  const getFileModTs = (f: FileEntryLite): number => f.modifiedTs ?? f.modified_ts ?? 0;

  const filteredLargest: FileEntryLite[] = (report?.largest ?? []).filter(
    f => filter === "all" || f.category === filter,
  );

  const totalBytes = report?.totalBytes ?? 0;

  return (
    <div className="mx-auto w-full max-w-[1500px] px-5 pb-16 pt-5 lg:px-7">
      {/* Header */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-cyan-300/20 bg-[#0a203b] text-cyan-300 shadow-[0_8px_24px_rgba(0,0,0,0.25)]">
            <HardDrive size={22} />
          </div>
          <div>
            <h1 className="text-[21px] font-extrabold tracking-[0.08em] text-white" style={{ fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>
              FILES & STORAGE
            </h1>
            <p className="mt-0.5 text-[11px] leading-5 text-slate-400">
              Scan your personal folders — inspect storage, find junk, and clear giant space eaters.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {scanning ? (
            <button onClick={() => { void cancelFileScan(); }}
              className="inline-flex items-center gap-2 rounded-lg border border-red-400/25 bg-[#24121a] px-4 py-2.5 text-xs font-bold text-red-300 transition-all hover:border-red-300/40 hover:bg-[#32151f] active:scale-[0.98]">
              <XCircle size={14} /> Cancel Scan
            </button>
          ) : (
            <button onClick={() => void runScan()}
              className="inline-flex items-center gap-2 rounded-lg border border-cyan-300/20 bg-cyan-500/15 px-4 py-2.5 text-xs font-bold text-cyan-100 shadow-[0_8px_22px_rgba(6,182,212,0.12)] transition-all hover:bg-cyan-500/25 hover:border-cyan-300/35 active:scale-[0.98]">
              <RefreshCw size={14} className={scanning ? "animate-spin" : ""} /> {report ? "Rescan Files" : "Scan My Files"}
            </button>
          )}
        </div>
      </div>

      {/* Navigation Tabs Bar */}
      <div className="mb-5 flex w-full flex-wrap items-center gap-1.5 rounded-xl border border-white/10 bg-[#061226]/95 p-1.5 shadow-[0_10px_30px_rgba(0,0,0,0.22)]">
        {TABS.map(tab => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 rounded-lg border px-4 py-2.5 text-[11px] font-bold tracking-wide transition-all ${
                isActive ? "text-cyan-200 bg-[#0b2745] border-cyan-300/25 shadow-[inset_0_0_0_1px_rgba(34,211,238,0.04)]" : "border-transparent text-slate-500 hover:border-white/10 hover:bg-white/[0.03] hover:text-slate-200"
              }`}
            >
              <Icon size={14} className={isActive ? "text-cyan-400" : "text-slate-400"} />
              {tab.label}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="flex h-64 items-center justify-center gap-3 text-slate-400">
          <Loader2 size={20} className="animate-spin text-cyan-400" /> Loading file report…
        </div>
      ) : error && !report ? (
        <div className="rounded-2xl border border-white/[0.10] bg-[#07162d]/95 shadow-[0_14px_40px_rgba(0,0,0,0.30)] p-10 text-center text-sm text-red-300">{error}</div>
      ) : !report ? (
        /* Empty State */
        <div className="rounded-2xl border border-white/[0.10] bg-[#07162d]/95 shadow-[0_14px_40px_rgba(0,0,0,0.30)] flex flex-col items-center justify-center p-16 text-center">
          <motion.div
            initial={animOn ? { scale: 0.8, opacity: 0 } : false}
            animate={{ scale: 1, opacity: 1 }}
            className="mb-5 rounded-2xl border border-cyan-400/20 bg-cyan-400/10 p-5 text-cyan-300"
          >
            <HardDrive size={40} />
          </motion.div>
          <h2 className="mb-1.5 text-lg font-bold text-white">No File Scan Report</h2>
          <p className="max-w-md text-xs leading-relaxed text-slate-400">
            SDES indexes Downloads, Documents, Desktop, Pictures, Videos and Music folders —
            categorizing every file and surfacing space hogs and stale junk.
          </p>
          <button onClick={() => void runScan()}
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-cyan-500/25 transition-all hover:brightness-110 active:scale-95">
            <RefreshCw size={15} /> Start Initial Scan
          </button>
        </div>
      ) : (
        <div className="flex w-full flex-col gap-5">
          {/* Scanning Live Progress Banner */}
          <AnimatePresence>
            {scanning && (
              <motion.div
                initial={animOn ? { y: -10, opacity: 0 } : false} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }}
                className="flex items-center gap-3 rounded-xl border border-cyan-400/30 bg-cyan-400/10 px-4 py-3">
                <Loader2 size={16} className="animate-spin text-cyan-300" />
                <span className="text-xs font-bold text-cyan-200">Indexing personal files…</span>
                <span className="text-[11px] text-slate-400">{scannedCount.toLocaleString()} files cataloged</span>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Top Summary Stat Cards — matches Reports KPI spacing */}
          <div className="grid w-full grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[
              { icon: Files, label: "Files Indexed", value: (report.totalFiles ?? 0).toLocaleString(), color: "#06b6d4", sub: "Personal Folders" },
              { icon: Database, label: "Total Size", value: fmtBytes(totalBytes), color: "#8b5cf6", sub: "Occupied Disk" },
              { icon: Clock, label: "Scan Duration", value: `${((report.durationMs ?? 0) / 1000).toFixed(1)}s`, color: "#22c55e", sub: "Indexed Lightning Fast" },
              { icon: Trash2, label: "Junk Candidates", value: String(report.junk?.length ?? 0), color: "#f59e0b", sub: "Stale (>60d) & Huge (>50MB)" },
            ].map(card => (
              <div key={card.label} className="rounded-2xl border border-white/[0.10] bg-[#07162d]/95 shadow-[0_14px_40px_rgba(0,0,0,0.30)] min-h-[96px] flex items-center gap-4 px-5 py-4">
                <span className="shrink-0 rounded-xl p-2.5" style={{ background: `${card.color}20`, color: card.color, border: `1px solid ${card.color}30` }}>
                  <card.icon size={22} />
                </span>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="truncate text-[20px] font-black leading-none text-white" style={{ fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>{card.value}</div>
                  <div className="truncate text-[10px] font-bold uppercase tracking-[0.12em] leading-none text-slate-400">{card.label}</div>
                  <div className="truncate text-[9px] font-medium leading-none text-slate-500">{card.sub}</div>
                </div>
              </div>
            ))}
          </div>

          {/* ──────────────── TAB: OVERVIEW & STORAGE ──────────────── */}
          {(activeTab === "overview" || activeTab === "breakdown") && (
            <div className="grid w-full grid-cols-1 gap-5 lg:grid-cols-2 items-start">
              {/* Left Column: STORAGE BY TYPE */}
              <div className="rounded-2xl border border-white/[0.10] bg-[#07162d]/95 shadow-[0_14px_40px_rgba(0,0,0,0.30)] flex w-full flex-col gap-4 p-5">
                <div>
                  <div className="mb-4 flex items-start justify-between gap-4 border-b border-white/[0.07] pb-3">
                    <div><span className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-200">Storage by type</span><div className="mt-1 text-[10px] text-slate-500">Distribution across indexed files</div></div>
                    <span className="text-[10px] text-slate-500">Click to filter table</span>
                  </div>
                  <div className="space-y-3.5">
                    {(report.categories ?? []).slice(0, activeTab === "breakdown" ? 15 : 8).map(cat => {
                      const pct = totalBytes > 0 ? Math.max((cat.bytes / totalBytes) * 100, 0.6) : 0;
                      const color = CATEGORY_COLORS[cat.category] ?? "#94a3b8";
                      const isSelected = filter === cat.category;
                      return (
                        <button
                          key={cat.category}
                          onClick={() => setFilter(isSelected ? "all" : cat.category)}
                          className={`group w-full text-left transition-all ${isSelected ? "opacity-100 scale-[1.01]" : "opacity-90 hover:opacity-100"}`}
                        >
                          <div className="mb-1.5 flex items-center justify-between gap-3 text-[11px]">
                            <span className="inline-flex items-center gap-2 font-semibold text-slate-200">
                              <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ background: color, boxShadow: `0 0 6px ${color}` }} />
                              {cat.category}
                              {isSelected && <span className="text-cyan-300 font-bold text-[11px]">· active filter</span>}
                            </span>
                            <span className="text-slate-400 font-mono text-[11px]">
                              {fmtBytes(cat.bytes)} · {cat.count.toLocaleString()} files
                            </span>
                          </div>
                          <div className="h-2 overflow-hidden rounded-full border border-white/[0.06] bg-[#030b18]">
                            <div className="h-full rounded-full transition-all group-hover:brightness-125"
                              style={{ width: `${pct}%`, background: `linear-gradient(90deg, ${color}, ${color}aa)` }} />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
                {activeTab === "overview" && (
                  <div className="mt-5 border-t border-white/5 pt-3 text-right">
                    <button onClick={() => setActiveTab("breakdown")} className="text-xs text-cyan-400 font-bold hover:underline">
                      View full category breakdown →
                    </button>
                  </div>
                )}
              </div>

              {/* Right Column: POSSIBLE JUNK */}
              <div className="rounded-2xl border border-white/[0.10] bg-[#07162d]/95 shadow-[0_14px_40px_rgba(0,0,0,0.30)] flex w-full flex-col gap-4 p-5">
                <div>
                  <div className="mb-4 flex items-start justify-between gap-4 border-b border-white/[0.07] pb-3">
                    <div><span className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-200">Possible junk</span><div className="mt-1 text-[10px] text-slate-500">Old or unusually large files</div></div>
                    <span className="text-[10px] text-slate-500">untouched 60+ days · &gt;50 MB</span>
                  </div>
                  {(report.junk ?? []).length === 0 ? (
                    <div className="py-16 text-center text-xs italic text-slate-400 flex flex-col items-center gap-2">
                      <CheckCircle2 size={24} className="text-emerald-400" />
                      Nothing suspicious — nice and tidy.
                    </div>
                  ) : (
                    <div className="max-h-72 space-y-2 overflow-auto pr-1 scrollbar-thin">
                      {(report.junk ?? []).slice(0, 8).map(f => (
                        <div key={f.path} className="group grid grid-cols-[auto_minmax(0,1fr)_auto_auto_auto] items-center gap-3 rounded-lg border border-white/[0.07] bg-[#081a32] px-3 py-2.5 transition-all hover:border-cyan-300/15 hover:bg-[#0a213d]">
                          <Trash2 size={15} className="shrink-0 text-amber-400" />
                          <span className="grow truncate text-xs font-medium text-slate-200" title={f.path}>{f.name}</span>
                          <span className="shrink-0 text-[11px] text-slate-400 font-mono">{fmtDate(getFileModTs(f))}</span>
                          <span className="w-20 shrink-0 text-right text-[11px] font-bold text-amber-300 font-mono">{fmtBytes(getFileSize(f))}</span>
                          <button onClick={() => openFile(f.path)} title="Open location"
                            className="shrink-0 rounded-lg p-1.5 text-slate-400 transition-all hover:bg-white/10 hover:text-cyan-300">
                            <FolderOpen size={14} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                {activeTab === "overview" && (report.junk ?? []).length > 8 && (
                  <div className="mt-5 border-t border-white/5 pt-3 text-right">
                    <button onClick={() => setActiveTab("junk")} className="text-xs text-amber-400 font-bold hover:underline">
                      View all {report.junk.length} junk files →
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ──────────────── TAB: JUNK CLEANER (EXPANDED) ──────────────── */}
          {activeTab === "junk" && (
            <div className="rounded-2xl border border-white/[0.10] bg-[#07162d]/95 shadow-[0_14px_40px_rgba(0,0,0,0.30)] w-full p-5">
              <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3">
                <div>
                  <h2 className="text-sm font-bold uppercase tracking-widest text-amber-400">Junk Candidates Catalog</h2>
                  <p className="text-xs text-slate-400 mt-0.5">Files older than 60 days exceeding 50 MB in size</p>
                </div>
                <span className="text-xs font-mono font-bold text-amber-300 bg-amber-500/10 border border-amber-500/20 px-3 py-1 rounded-lg">
                  {report.junk?.length ?? 0} Files Found
                </span>
              </div>
              {(report.junk ?? []).length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400">No junk files found! Your disk is clean.</div>
              ) : (
                <div className="space-y-2">
                  {report.junk.map(f => (
                    <div key={f.path} className="flex items-center justify-between rounded-xl border border-white/[0.08] bg-[#081a32] p-3.5 transition-all hover:border-amber-300/15 hover:bg-[#0a213d]">
                      <div className="flex items-center gap-3 min-w-0 flex-1 pr-4">
                        <div className="p-2 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-400 shrink-0">
                          <Trash2 size={16} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold text-white truncate" title={f.name}>{f.name}</div>
                          <div className="text-[10px] text-slate-500 font-mono truncate" title={f.path}>{f.path}</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-6 shrink-0">
                        <div className="text-right">
                          <div className="text-xs font-bold text-amber-300 font-mono">{fmtBytes(getFileSize(f))}</div>
                          <div className="text-[10px] text-slate-400">Mod: {fmtDate(getFileModTs(f))}</div>
                        </div>
                        <button
                          onClick={() => openFile(f.path)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-300/20 bg-cyan-400/10 px-3 py-2 text-[11px] font-bold text-cyan-200 transition-all hover:border-cyan-300/35 hover:bg-cyan-400/20"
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

          {/* ──────────────── BIGGEST FILES TABLE — cleanly below both columns ──────────────── */}
          {(activeTab === "overview" || activeTab === "biggest") && (
            <div className="rounded-2xl border border-white/[0.10] bg-[#07162d]/95 shadow-[0_14px_40px_rgba(0,0,0,0.30)] w-full p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-300">Biggest files</span>
                  <span className="text-[11px] text-slate-500">Sorted by file size</span>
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
                <div>
                  {/* Table Header */}
                  <div className="grid grid-cols-12 items-center gap-3 rounded-lg border border-white/[0.07] bg-[#050f20] px-3 py-2.5 text-[9px] font-bold uppercase tracking-[0.12em] text-slate-500 mb-2">
                    <div className="col-span-6 sm:col-span-5">File Name & Type</div>
                    <div className="col-span-2 hidden sm:flex justify-center">Category</div>
                    <div className="col-span-2 hidden md:block text-center">Last Modified</div>
                    <div className="col-span-6 sm:col-span-3 md:col-span-3 text-right">Size & Action</div>
                  </div>

                  {/* Table Rows */}
                  <div className="space-y-1.5">
                    {filteredLargest.slice(0, activeTab === "biggest" ? 60 : 30).map(f => {
                      const I = CATEGORY_ICONS[f.category] ?? FileQuestion;
                      const color = CATEGORY_COLORS[f.category] ?? "#94a3b8";
                      const sizeNum = getFileSize(f);
                      const modTs = getFileModTs(f);

                      return (
                        <div key={f.path} className="group grid grid-cols-12 items-center gap-3 rounded-lg border border-white/[0.06] bg-[#081a32] px-3 py-2.5 transition-all hover:border-cyan-300/15 hover:bg-[#0a213d]">
                          <div className="col-span-6 sm:col-span-5 flex items-center gap-3 min-w-0">
                            <span className="shrink-0 rounded-lg border border-white/[0.06] p-2" style={{ background: `${color}20`, color }}>
                              <I size={15} />
                            </span>
                            <span className="truncate text-xs font-semibold text-slate-200" title={f.path}>{f.name}</span>
                          </div>
                          <div className="col-span-2 hidden sm:flex justify-center">
                            <span className="rounded-md border border-white/[0.10] bg-[#061226] px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.08em]" style={{ color }}>
                              {f.category}
                            </span>
                          </div>
                          <div className="col-span-2 hidden md:block text-center text-[11px] text-slate-400 font-mono">
                            {fmtDate(modTs)}
                          </div>
                          <div className="col-span-6 sm:col-span-3 md:col-span-3 flex items-center justify-end gap-3 min-w-0">
                            <span className="text-xs font-bold text-cyan-300 font-mono">{fmtBytes(sizeNum)}</span>
                            <button onClick={() => openFile(f.path)} title="Open location"
                              className="rounded-md border border-white/[0.07] bg-[#061226] p-1.5 text-slate-500 transition-all hover:border-cyan-300/20 hover:bg-cyan-400/10 hover:text-cyan-300">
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

          {report.scannedAt && (
            <div className="border-t border-white/[0.05] pt-3 text-center text-[10px] text-slate-600">Last scanned: {report.scannedAt}</div>
          )}
        </div>
      )}
    </div>
  );
}
