import { useState, useEffect } from "react";
import { Smartphone, RefreshCw, CheckCircle2, Clock, Shield, Sparkles, Send, Zap, Database, ArrowRight, Play, Pause, ChevronRight } from "lucide-react";
import { motion } from "framer-motion";

interface ScheduleItem {
  id: string;
  title: string;
  time: string;
  category: string;
  status: "active" | "scheduled" | "done";
  focusMode: string;
}

export default function MobileCompanionView() {
  const [activeTab, setActiveTab] = useState<"today" | "schedule" | "focus" | "agency">("today");
  const [syncStatus, setSyncStatus] = useState<"connected" | "syncing">("connected");
  const [breakTimer, setBreakTimer] = useState<number | null>(null);
  const [activeTask, setActiveTask] = useState("DSA Practice & Python Study");
  const [taskStatus, setTaskStatus] = useState<"active" | "done">("active");

  const [schedules, setSchedules] = useState<ScheduleItem[]>([
    { id: "1", title: "Morning Routine & Planning", time: "07:00 - 07:45", category: "Health", status: "done", focusMode: "off" },
    { id: "2", title: "DSA Practice & Python Study", time: "09:00 - 10:30", category: "Study", status: "active", focusMode: "strict" },
    { id: "3", title: "Take Supplement / Tablet", time: "10:45 - 11:00", category: "Health", status: "scheduled", focusMode: "off" },
    { id: "4", title: "Agency Cold Outreach", time: "15:00 - 16:30", category: "Agency", status: "scheduled", focusMode: "normal" },
    { id: "5", title: "Call Family", time: "18:30 - 19:00", category: "Personal", status: "scheduled", focusMode: "off" },
  ]);

  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (breakTimer !== null && breakTimer > 0) {
      interval = setInterval(() => {
        setBreakTimer((prev) => (prev && prev > 1 ? prev - 1 : null));
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [breakTimer]);

  const handleSync = () => {
    setSyncStatus("syncing");
    setTimeout(() => setSyncStatus("connected"), 800);
  };

  const handleMarkDone = (id: string) => {
    setSchedules((prev) =>
      prev.map((s) => (s.id === id ? { ...s, status: "done" } : s))
    );
    if (id === "2") setTaskStatus("done");
  };

  const start10MinBreak = () => {
    setBreakTimer(600); // 10 minutes (600 seconds)
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  return (
    <div className="mx-auto w-full max-w-7xl px-6 pb-16 pt-6">
      {/* Header */}
      <div className="mb-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Smartphone className="text-cyan-400" size={24} />
            <h1 className="text-2xl font-black tracking-wider text-white uppercase" style={{ fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>
              SDES Mobile Companion
            </h1>
            <span className="rounded-full bg-cyan-500/10 border border-cyan-500/30 px-3 py-0.5 text-xs font-bold text-cyan-300">
              Integrated Component
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Mobile execution engine & schedule sync simulator embedded directly inside SDES.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={handleSync}
            className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-xs font-bold text-slate-200 hover:bg-white/10 transition-all"
          >
            <RefreshCw size={14} className={syncStatus === "syncing" ? "animate-spin text-cyan-400" : "text-slate-400"} />
            {syncStatus === "syncing" ? "Syncing..." : "Sync Desktop State"}
          </button>
          <span className="flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-bold text-emerald-300">
            <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
            Host Port 4721 Active
          </span>
        </div>
      </div>

      {/* Main Grid: Phone Simulator + Dashboard Control */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">

        {/* 📱 Phone Frame Simulator (Left Column) */}
        <div className="lg:col-span-5 flex justify-center">
          <div
            className="relative w-full max-w-[360px] rounded-[40px] border-[6px] border-slate-800 bg-[#030712] p-4 shadow-2xl overflow-hidden"
            style={{ minHeight: "680px", boxShadow: "0 25px 50px -12px rgba(6,182,212,0.15)" }}
          >
            {/* Phone Notch */}
            <div className="mx-auto mb-4 h-4 w-28 rounded-b-xl bg-slate-900 border border-white/5" />

            {/* Phone Top Header */}
            <div className="mb-4 flex items-center justify-between border-b border-white/5 pb-3">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500">SDES Mobile</div>
                <div className="text-xs font-bold text-white">Execution Layer</div>
              </div>
              <div className="flex items-center gap-1.5 text-[10px] font-bold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-md">
                ● SYNCED
              </div>
            </div>

            {/* Phone Screen Tab Content */}
            {activeTab === "today" && (
              <div className="space-y-4">
                {/* NOW SECTION */}
                <div className="rounded-2xl border border-cyan-500/40 bg-cyan-500/10 p-4 shadow-lg">
                  <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-widest text-cyan-300">
                    <span>NOW ACTIVE</span>
                    <span className="flex items-center gap-1"><Shield size={12} /> Strict Focus</span>
                  </div>
                  <div className="mt-2 text-sm font-bold text-white">{activeTask}</div>
                  <div className="text-xs text-slate-400 mt-0.5">09:00 AM - 10:30 AM</div>

                  {/* 10-Minute Break System Widget */}
                  {breakTimer !== null ? (
                    <div className="mt-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-2.5 text-center">
                      <div className="text-[10px] font-bold text-amber-300 uppercase tracking-widest">10-MIN BREAK COUNTDOWN</div>
                      <div className="text-xl font-black text-amber-400 font-mono mt-0.5">{formatTimer(breakTimer)}</div>
                      <div className="text-[9px] text-amber-200/80 mt-0.5">Focus restrictions temporarily paused</div>
                    </div>
                  ) : (
                    <div className="mt-3 flex items-center gap-2">
                      <button
                        onClick={() => handleMarkDone("2")}
                        disabled={taskStatus === "done"}
                        className={`flex-1 rounded-xl py-2 text-xs font-bold transition-all ${
                          taskStatus === "done"
                            ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                            : "bg-cyan-500 text-black hover:bg-cyan-400"
                        }`}
                      >
                        {taskStatus === "done" ? "✓ Completed" : "Mark Complete"}
                      </button>
                      <button
                        onClick={start10MinBreak}
                        className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[11px] font-bold text-amber-300 hover:bg-amber-500/20"
                      >
                        10m Break
                      </button>
                    </div>
                  )}
                </div>

                {/* NEXT SECTION */}
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-2">Up Next</div>
                  <div className="rounded-xl border border-white/10 bg-white/5 p-3">
                    <div className="text-xs font-bold text-white">Take Supplement / Tablet</div>
                    <div className="text-[10px] text-slate-400 mt-0.5">10:45 AM - 11:00 AM · Health</div>
                  </div>
                </div>

                {/* TODAY'S TIMELINE */}
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-2">Today's Schedule</div>
                  <div className="space-y-2">
                    {schedules.map((s) => (
                      <div
                        key={s.id}
                        className={`flex items-center justify-between rounded-xl border p-2.5 transition-all ${
                          s.status === "done"
                            ? "border-emerald-500/20 bg-emerald-500/5 opacity-70"
                            : s.status === "active"
                            ? "border-cyan-500/30 bg-cyan-500/10"
                            : "border-white/5 bg-white/[0.02]"
                        }`}
                      >
                        <div>
                          <div className="text-xs font-bold text-white truncate max-w-[170px]">{s.title}</div>
                          <div className="text-[9px] text-slate-400 font-mono">{s.time}</div>
                        </div>
                        {s.status === "done" ? (
                          <CheckCircle2 size={16} className="text-emerald-400" />
                        ) : (
                          <button
                            onClick={() => handleMarkDone(s.id)}
                            className="rounded-lg bg-white/5 border border-white/10 px-2 py-1 text-[10px] font-bold text-slate-300 hover:text-cyan-300"
                          >
                            Done
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeTab === "focus" && (
              <div className="space-y-4 py-4">
                <div className="text-center">
                  <div className="text-[10px] font-bold text-cyan-400 uppercase tracking-widest">FOCUS MODE ENGINE</div>
                  <h3 className="text-base font-bold text-white mt-1">Strict Distraction Lock</h3>
                  <p className="text-[11px] text-slate-400 mt-1">Blocked apps: Instagram, YouTube, X, Reddit</p>
                </div>

                <div className="rounded-2xl border border-cyan-500/30 bg-cyan-500/5 p-4 text-center">
                  <Shield size={36} className="mx-auto text-cyan-400 mb-2" />
                  <div className="text-xs font-bold text-white">Focus Overlay Active</div>
                  <div className="text-[10px] text-slate-400 mt-1">Distracting apps interrupted on phone</div>
                </div>
              </div>
            )}

            {activeTab === "agency" && (
              <div className="space-y-3 py-2">
                <div className="flex items-center justify-between border-b border-white/10 pb-2">
                  <span className="text-xs font-bold text-amber-400 uppercase tracking-widest">AGENCY OUTREACH</span>
                  <span className="text-[10px] font-mono text-amber-300">10 Daily Batch</span>
                </div>
                {[
                  { name: "Royal Gems & Jewellery", city: "Mumbai", status: "Uncontacted" },
                  { name: "Aura Diamond Studio", city: "Ahmedabad", status: "Uncontacted" },
                  { name: "Heritage Gold Craft", city: "Delhi", status: "Follow-up Due" },
                ].map((p, i) => (
                  <div key={i} className="rounded-xl border border-white/5 bg-white/5 p-2.5">
                    <div className="text-xs font-bold text-white">{p.name}</div>
                    <div className="text-[10px] text-slate-400">{p.city} · {p.status}</div>
                  </div>
                ))}
              </div>
            )}

            {/* Bottom Nav Bar */}
            <div className="absolute bottom-3 left-3 right-3 flex items-center justify-around rounded-2xl border border-white/10 bg-slate-900/90 py-2 backdrop-blur-md">
              {[
                { id: "today", label: "Today", icon: Clock },
                { id: "focus", label: "Focus", icon: Shield },
                { id: "agency", label: "Agency", icon: Sparkles },
              ].map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id as any)}
                    className={`flex flex-col items-center gap-0.5 ${isActive ? "text-cyan-400" : "text-slate-500"}`}
                  >
                    <Icon size={16} />
                    <span className="text-[9px] font-bold">{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* 🛠️ Companion Architecture & Controls (Right Column) */}
        <div className="lg:col-span-7 space-y-6">
          {/* Status Box */}
          <div className="sdes-glass p-6">
            <h2 className="text-sm font-bold uppercase tracking-widest text-cyan-400 mb-3">
              Integrated Companion Architecture
            </h2>
            <p className="text-xs text-slate-300 leading-relaxed mb-4">
              The Mobile Companion is fully integrated into the SDES workspace directory (`/home/valtooy/sdes/sdes-mobile`).
              It runs as an official client sharing the same SQLite database schema, focus rules, and local network sync API on port `4721`.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                <div className="text-xs font-bold text-white mb-1">📁 Project Location</div>
                <div className="text-[11px] text-cyan-300 font-mono truncate">/home/valtooy/sdes/sdes-mobile</div>
                <div className="text-[10px] text-slate-400 mt-1">Directly inside main sdes workspace</div>
              </div>

              <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                <div className="text-xs font-bold text-white mb-1">⚡ Local Sync Endpoint</div>
                <div className="text-[11px] text-emerald-300 font-mono truncate">http://0.0.0.0:4721/api/mobile-sync</div>
                <div className="text-[10px] text-slate-400 mt-1">Bi-directional desktop-to-mobile sync</div>
              </div>
            </div>
          </div>

          {/* Core Feature Matrix */}
          <div className="sdes-glass p-6">
            <h3 className="text-xs font-bold uppercase tracking-widest text-slate-400 mb-4">
              Mobile Execution Layer Features
            </h3>

            <div className="space-y-3">
              {[
                { title: "NOW / NEXT Execution Engine", desc: "Always answers 'What should I be doing right now?' without calendar clutter." },
                { title: "10-Minute Break Countdown System", desc: "Pauses focus app restrictions for exactly 10 minutes with auto-return timer." },
                { title: "Exact Offline Alarms", desc: "Local SQLite + AlarmManager fire scheduled reminders even when laptop is powered off." },
                { title: "Agency Prospect Batching", desc: "Daily batches of 10 prospects with direct WhatsApp, Call, and Follow-up reminders." },
              ].map((feat, i) => (
                <div key={i} className="flex items-start gap-3 rounded-xl border border-white/5 bg-white/[0.02] p-3.5">
                  <div className="p-1.5 rounded-lg bg-cyan-500/10 text-cyan-400 shrink-0">
                    <CheckCircle2 size={16} />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-white">{feat.title}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">{feat.desc}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
