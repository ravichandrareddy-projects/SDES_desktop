import { EgoWarning } from "./components/Ego";
import { useState, useEffect, useLayoutEffect, useRef } from "react";
import { Toaster } from "sonner";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  Bell,
  Settings,
  ChevronDown,
  Calendar,
  Activity,
  Shield,
  LayoutDashboard,
  Clock,
  History,
  BarChart2,
  AppWindow,
  Zap,
  ChevronRight,
  Coffee,
  Minus,
  Plus,
  Square,
  Menu,
  BookOpen,
  FolderSearch,
  Smartphone,
  Headphones,
  Play,
  Pause,
  HelpCircle,
  Flame,
} from "lucide-react";
import FocusMusicView from "./views/FocusMusicView";
import { useFocusMusic, musicAutoplayEnabled } from "./hooks/useFocusMusic";
import { focusMusic } from "./lib/focusAudio";
import { AnimatePresence, motion } from "framer-motion";
import { Glass, PulseDot, useCountdownTimer } from "./components/shared";
import { TelemetryProvider, useTelemetry } from "./context/TelemetryContext";
import { AnimationProvider, useAnimations } from "./context/AnimationContext";
import { useAppearance } from "./context/AppearanceContext";
import DashboardView from "./views/DashboardView";
import ScheduleView from "./views/ScheduleView";
import FocusHistoryView from "./views/FocusHistoryView";
import ReportsView from "./views/ReportsView";
import ApplicationsView from "./views/ApplicationsView";
import SettingsView from "./views/SettingsView";
import OnboardingView from "./views/OnboardingView";
import AiAssignmentView from "./views/AiAssignmentView";
import EnforcementView from "./views/EnforcementView";
import FilesView from "./views/FilesView";
import RulesView from "./views/RulesView";
import MobilePairingModal from "./views/MobilePairingModal";
import UpdateModal from "./components/shared/UpdateModal";
import WhatsNewModal from "./components/shared/WhatsNewModal";
import TesterAccessGate, { isTesterAccessGranted } from "./components/shared/TesterAccessGate";
import StartupSplash from "./components/StartupSplash";
import { TutorialProvider, useTutorial } from "./context/TutorialContext";
import TutorialOverlay from "./components/TutorialOverlay";
import TutorialHubModal from "./components/TutorialHubModal";
import EgoAiPanel from "./components/EgoAiPanel";
import { checkAppUpdate, getAuthSession, type SdesAuthSession, type UpdateCheckResult } from "./lib/sdesClientServices";
import { computeFocusStreak, type StreakStats } from "./lib/streak";
import { fetchAnalyticsSummary } from "./lib/tauriApi";
import { checkInitStatus } from "./lib/tauriApi";
import { verifyPassword } from "./lib/tauriApi";
import { inTauriShell, getSystemSettings, getExtensionStatus, type ExtensionStatus } from "./lib/tauriApi";
import "./App.css";
import "./themes/themes.css";

const IS_TESTING_APP = import.meta.env.VITE_APP_CHANNEL === "testing";
const PROD_TOURS_SEEN_KEY = "sdes_prod_tours_seen";

const navItems = [
  { icon: LayoutDashboard, label: "Dashboard" },
  { icon: Calendar, label: "Schedule" },
  { icon: History, label: "Focus History" },
  { icon: BarChart2, label: "Reports" },
  { icon: AppWindow, label: "Applications" },
  { icon: FolderSearch, label: "Files" },
  ...(IS_TESTING_APP ? [{ icon: Shield, label: "Enforcement" }] : []),
  { icon: Headphones, label: "Focus Music" },
  { icon: Settings, label: "Settings" },
  { icon: BookOpen, label: "Rules" },
];

async function windowMinimize() {
  try {
    const { getCurrentWindow } = await import("@tauri-apps/api/window");
    await getCurrentWindow().minimize();
  } catch {}
}

async function windowToggleMaximize() {
  try {
    const { getCurrentWindow } = await import("@tauri-apps/api/window");
    const win = getCurrentWindow();
    if (await win.isFullscreen()) {
      await win.setFullscreen(false);
    } else {
      await win.toggleMaximize();
    }
  } catch {}
}

async function windowToggleFullscreen(force?: boolean) {
  try {
    const { getCurrentWindow } = await import("@tauri-apps/api/window");
    const win = getCurrentWindow();
    const current = await win.isFullscreen();
    const next = typeof force === "boolean" ? force : !current;
    if (next !== current) {
      await win.setFullscreen(next);
    }
  } catch {}
}

async function windowClose() {
  try {
    const { getCurrentWindow } = await import("@tauri-apps/api/window");
    await getCurrentWindow().close();
  } catch {}
}

function isInteractiveTitlebarTarget(target: HTMLElement): boolean {
  return Boolean(
    target.closest("button") ||
      target.closest("input") ||
      target.closest("select") ||
      target.closest("textarea") ||
      target.closest(".win-caption-button") ||
      target.closest(".profile-pill-interactive")
  );
}

function handleWindowDrag(e: React.MouseEvent) {
  if (e.button !== 0 || e.detail >= 2) return;
  if (isInteractiveTitlebarTarget(e.target as HTMLElement)) return;
  e.preventDefault();
  try {
    void getCurrentWindow().startDragging();
  } catch {}
}

async function handleWindowDoubleClick(e: React.MouseEvent) {
  if (isInteractiveTitlebarTarget(e.target as HTMLElement)) return;
  await windowToggleMaximize();
}

async function startResize(e: React.MouseEvent, direction: any) {
  e.preventDefault();
  try {
    const { getCurrentWindow } = await import("@tauri-apps/api/window");
    await (getCurrentWindow() as any).startResizeDragging(direction);
  } catch {}
}

const pageVariants = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.25, ease: "easeOut" } },
  exit: { opacity: 0, y: -8, transition: { duration: 0.15, ease: "easeIn" } },
} as const;

function AppShell() {
  const { summary, refresh, runDiscovery, focusSessionActive, warningOverlay } = useTelemetry();
  const { prefs } = useAnimations();
  const current = summary?.currentTask;
  const { display: sessionTime } = useCountdownTimer(current?.remainingSeconds ?? 0, !current?.isActive);
  // Next upcoming break block → count down live even while in STANDBY.
  const breakBlock = summary?.upcomingSchedule.find(
    (s) => s.task.toLowerCase().includes("break") && (s.startsInSeconds ?? 0) > 0,
  ) ?? summary?.upcomingSchedule.find((s) => s.task.toLowerCase().includes("break"));
  const breakTargetSecs =
    breakBlock?.startsInSeconds && breakBlock.startsInSeconds > 0
      ? breakBlock.startsInSeconds
      : breakBlock?.remaining
      ? parseRemaining(breakBlock.remaining)
      : 0;
  const { display: breakTime } = useCountdownTimer(breakTargetSecs, breakTargetSecs <= 0);
  // Next upcoming focus session (today, tomorrow, or future date) from backend telemetry.
  const nextTaskInfo = summary?.nextTask;
  const fallbackTodayNext = summary?.upcomingSchedule.find(
    (s) =>
      !s.task.toLowerCase().includes("break") &&
      s.status !== "current" &&
      s.status !== "completed" &&
      (s.startsInSeconds ?? 0) > 0,
  );
  const nextDayOffset =
    nextTaskInfo && typeof nextTaskInfo.dayOffset === "number"
      ? nextTaskInfo.dayOffset
      : fallbackTodayNext
      ? 0
      : -1;
  const nextSessionTargetSecs =
    nextTaskInfo && nextTaskInfo.status === "next"
      ? nextTaskInfo.startsInSeconds ?? 0
      : fallbackTodayNext?.startsInSeconds ?? 0;
  const { display: nextSessionCountdown } = useCountdownTimer(
    nextDayOffset === 0 ? nextSessionTargetSecs : 0,
    nextDayOffset !== 0 || nextSessionTargetSecs <= 0,
  );
  const nextSessionDisplay =
    nextDayOffset === 0 && nextSessionTargetSecs > 0
      ? nextSessionCountdown
      : nextDayOffset >= 1 && nextTaskInfo?.shortWhen
      ? nextTaskInfo.shortWhen
      : "00:00:00";
  const nextSessionTooltip =
    nextTaskInfo && nextTaskInfo.status === "next"
      ? `Next session: ${nextTaskInfo.title} · ${nextTaskInfo.smartLabel ?? nextTaskInfo.timeRange ?? ""}`
      : fallbackTodayNext
      ? `Next session: ${fallbackTodayNext.task} (${fallbackTodayNext.time})`
      : "No upcoming focus session scheduled";

  useEffect(() => {
    const hwCores = typeof navigator !== "undefined" ? navigator.hardwareConcurrency || 8 : 8;
    const memGb = typeof navigator !== "undefined" ? ((navigator as any).deviceMemory ?? 8) : 8;
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const isLowEnd = Boolean(summary?.isLowEndDevice) || hwCores <= 4 || memGb <= 4 || reduced;
    document.body.classList.toggle("low-end-device", isLowEnd);
    return () => document.body.classList.remove("low-end-device");
  }, [summary?.isLowEndDevice]);
  const [activeNav, setActiveNav] = useState("Dashboard");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [clock, setClock] = useState("");
  const [dateStr, setDateStr] = useState("");
  const [username, setUsername] = useState("");
  const [profilePic, setProfilePic] = useState<string | null>(null);
  const { bgUrl } = useAppearance();
  const [warningDismissed, setWarningDismissed] = useState(false);
  const [showMobilePairing, setShowMobilePairing] = useState(false);
  const [autoUpdateObj, setAutoUpdateObj] = useState<UpdateCheckResult | null>(null);
  const [showAutoUpdateModal, setShowAutoUpdateModal] = useState(false);
  const [authSession, setAuthSession] = useState<SdesAuthSession | null>(null);
  const [streak, setStreak] = useState<StreakStats>({ current: 0, best: 0, activeToday: false, totalDays: 0 });
  const isTestingBuild = IS_TESTING_APP;
  const [toursSeenProd, setToursSeenProd] = useState<boolean>(() => {
    try { return localStorage.getItem(PROD_TOURS_SEEN_KEY) === "1"; } catch { return false; }
  });
  const markProdToursSeen = () => {
    if (isTestingBuild) return;
    setToursSeenProd(true);
    try { localStorage.setItem(PROD_TOURS_SEEN_KEY, "1"); } catch {}
  };
  const [extStatus, setExtStatus] = useState<ExtensionStatus | null>(null);
  const music = useFocusMusic();
  const tutorial = useTutorial();
  const [page, setPage] = useState<HTMLDivElement | null>(null);
  const [autoScale, setAutoScale] = useState(1);
  const [uiScales, setUiScales] = useState<Record<string, "auto" | number>>(() => {
    try {
      const saved = localStorage.getItem("sdes_ui_scales");
      if (!saved) return {};
      const parsed = JSON.parse(saved);
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem("sdes_ui_scales", JSON.stringify(uiScales));
    } catch {}
  }, [uiScales]);

  const currentPageScale = uiScales[activeNav] ?? "auto";
  const effectiveScale = currentPageScale === "auto" ? autoScale : currentPageScale;

  useLayoutEffect(() => {
    const viewport = page?.parentElement;
    if (!page || !viewport || currentPageScale !== "auto") return;
    const dashboard = activeNav === "Dashboard";
    let lastSize = "";
    const updateScale = () => {
      if (!viewport.clientHeight || !viewport.clientWidth) return;
      const css = getComputedStyle(viewport);
      const width = viewport.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight);
      const height = viewport.clientHeight - parseFloat(css.paddingTop) - parseFloat(css.paddingBottom);
      const size = () => [width, height, page.offsetWidth, page.offsetHeight].join("/");
      if (size() === lastSize) return;

      // Measure the actual cards at a usable width. offsetHeight excludes CSS zoom
      // and motion transforms, so data changes and sidebar resizes can refit safely.
      const widthScale = Math.min(dashboard ? 1.18 : 1, width / (dashboard ? 1080 : 1040));
      page.style.zoom = String(widthScale);
      const fit = Math.min(widthScale, (height - 2) / Math.max(1, page.offsetHeight));
      // Long tables/settings must stay readable even when their contents grow.
      const longView = !dashboard && fit < 0.72;
      const target = longView ? Math.min(0.9, widthScale) : fit;
      let scale = Math.floor(Math.max(0.65, target) * 100) / 100;
      page.style.zoom = String(scale);
      // A fluid chart can get taller when zoom gives it more layout width.
      // Recheck after reflow, including fractional-pixel rounding in WebView2.
      if (!longView && page.offsetHeight * scale > height) {
        scale = Math.max(0.65, Math.floor((height - 2) * 100 / page.offsetHeight) / 100);
        page.style.zoom = String(scale);
      }
      lastSize = size();
      setAutoScale(scale);
    };
    updateScale();
    const ro = new ResizeObserver(updateScale);
    ro.observe(viewport);
    ro.observe(page);
    return () => ro.disconnect();
  }, [page, activeNav, currentPageScale]);

  const adjustUiScale = (delta: number) => {
    setUiScales((prev) => {
      const cur = prev[activeNav] ?? "auto";
      const base = cur === "auto" ? effectiveScale : cur;
      const next = Math.min(1.25, Math.max(0.7, Math.round((base + delta) * 20) / 20));
      return { ...prev, [activeNav]: next };
    });
  };
  const resetCurrentPageScale = () => {
    setUiScales((prev) => {
      const next = { ...prev };
      delete next[activeNav];
      return next;
    });
  };

  useEffect(() => {
    tutorial.attachNavigator(setActiveNav);
    return () => tutorial.attachNavigator(null);
  }, [tutorial.attachNavigator]);

  useEffect(() => {
    // Sequence first-launch tour after What's New modal if it hasn't been seen yet,
    // so WhatsNewModal's backdrop blur never obscures the tour spotlight.
    const lastSeen = localStorage.getItem("sdes_last_seen_version");
    if (lastSeen === "3.0.0") {
      tutorial.maybeStartWelcomeOnFirstLaunch();
    }
    // Only evaluate first-launch tour once on mounting AppShell (after onboarding).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    tutorial.onViewChanged(activeNav);
  }, [activeNav, tutorial.onViewChanged]);

  // "Start with focus blocks": follow the focus session on/off.
  const prevFocusRef = useRef<boolean | null>(null);
  useEffect(() => {
    const prev = prevFocusRef.current;
    prevFocusRef.current = focusSessionActive;
    if (prev === null || prev === focusSessionActive || !musicAutoplayEnabled()) return;
    if (focusSessionActive) void focusMusic.play(focusMusic.trackId ?? "brown-noise");
    else focusMusic.pause();
  }, [focusSessionActive]);

  // Browser extension status (connected / incognito access), polled every 5s.
  useEffect(() => {
    if (!inTauriShell()) return;
    let alive = true;
    const poll = () => getExtensionStatus().then(st => { if (alive) setExtStatus(st); }).catch(() => {});
    poll();
    const iv = setInterval(poll, 5000);
    return () => { alive = false; clearInterval(iv); };
  }, []);
  // Settings → Integrations → "Pair phone" opens the same pairing dialog as the sidebar.
  useEffect(() => {
    const open = () => setShowMobilePairing(true);
    window.addEventListener("open_mobile_pairing", open);
    window.addEventListener("sdes:open-mobile-pairing", open);
    return () => {
      window.removeEventListener("open_mobile_pairing", open);
      window.removeEventListener("sdes:open-mobile-pairing", open);
    };
  }, []);
  const extConnected = extStatus ? extStatus.active : !!summary?.extensionActive;
  const extNeedsIncognito = !!extStatus && extStatus.active && !extStatus.incognitoAllowed;
  const extColor = extNeedsIncognito ? "#f59e0b" : extConnected ? "#22c55e" : "#ef4444";
  const extLabel = extNeedsIncognito ? "NEEDS INCOGNITO" : extConnected ? "ACTIVE" : "INACTIVE";

  // ── Live settings: auto-updates gate, accent colour, compact mode, break reminders, lock ──
  const [locked, setLocked] = useState(false);
  const lockCfgRef = useRef<{ passwordSet: boolean; autoLockMin: number }>({ passwordSet: false, autoLockMin: 0 });
  const lastActivityRef = useRef(Date.now());

  useEffect(() => {
    if (!inTauriShell()) return;
    let cancelled = false;
    void (async () => {
      try {
        const s = await getSystemSettings();
        if (cancelled) return;

        // Auto-updates gate
        const autoUpdatesOff = ["0", "false", "no", "off"].includes((s.auto_updates ?? "").trim().toLowerCase());

        // Accent colour (live CSS var, Green Forest emerald default)
        document.documentElement.style.setProperty("--accent-color", s.accent_color || "#22c55e");

        // Compact mode body class
        const compactOn = ["1", "true", "yes", "on"].includes((s.compact_mode ?? "").trim().toLowerCase());
        document.body.classList.toggle("compact-mode", compactOn);
        (window as any).__sdesAutoUpdatesOff = autoUpdatesOff;
      } catch { /* non-fatal */ }
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    window.dispatchEvent(new CustomEvent("sdes-sidebar-state", { detail: sidebarOpen }));
  }, [sidebarOpen]);

  useEffect(() => {
    if (!inTauriShell()) return;
    let cancelled = false;
    const loadStreak = () => {
      void fetchAnalyticsSummary()
        .then((a) => {
          if (!cancelled) setStreak(computeFocusStreak(a?.sessions));
        })
        .catch(() => {});
    };
    loadStreak();
    const iv = setInterval(loadStreak, 60_000);
    return () => {
      cancelled = true;
      clearInterval(iv);
    };
  }, [current?.isActive]);

  useEffect(() => {
    if (!inTauriShell()) return;
    // Break reminder → in-app toast (backend enforces interval/quiet-hours/ON-OFF)
    let unlisten: (() => void) | undefined;
    void listen("break-reminder", (ev: any) => {
      import("sonner").then(({ toast }) => {
        toast.info(ev.payload?.message ?? "Time for a short break ☕", {
          description: `Suggested break length: ${ev.payload?.duration_minutes ?? 15} minutes`,
          duration: 5000,
        });
      });
    }).then(fn => { unlisten = fn; }).catch(() => {});
    void getAuthSession().then(setAuthSession).catch(() => {});
    let unlistenAuth: (() => void) | undefined;
    void listen<SdesAuthSession | null>("sdes-auth-updated", (ev) => {
      setAuthSession(ev.payload ?? null);
    }).then((fn) => { unlistenAuth = fn; }).catch(() => {});
    return () => { try { unlisten?.(); } catch {}; try { unlistenAuth?.(); } catch {}; };
  }, []);

  useEffect(() => {
    if (!inTauriShell()) return;
    // Lock overlay arming: needs a configured password + auto_lock_time != Never
    void (async () => {
      try {
        const s = await getSystemSettings();
        const pwdSet = !!s.enforcement_password && !["", "0", "false"].includes(s.enforcement_password.trim().toLowerCase());
        const label = (s.auto_lock_time ?? "Never").trim().toLowerCase();
        const min = /^(\d+)\s*min/.exec(label);
        const autoLockMin = min ? parseInt(min[1], 10) : 0;
        lockCfgRef.current = { passwordSet: pwdSet, autoLockMin };
      } catch { /* non-fatal */ }
    })();

    const bumpActivity = () => {
      lastActivityRef.current = Date.now();
    };
    window.addEventListener("mousemove", bumpActivity);
    window.addEventListener("keydown", bumpActivity);
    window.addEventListener("pointerdown", bumpActivity);

    const iv = setInterval(() => {
      const { passwordSet, autoLockMin } = lockCfgRef.current;
      if (!passwordSet || autoLockMin <= 0 || locked) {
        return;
      }
      if (Date.now() - lastActivityRef.current >= autoLockMin * 60_000) {
        setLocked(true);
      }
    }, 5000);
    return () => {
      clearInterval(iv);
      window.removeEventListener("mousemove", bumpActivity);
      window.removeEventListener("keydown", bumpActivity);
      window.removeEventListener("pointerdown", bumpActivity);
    };
  }, [locked]);

  useEffect(() => {
    if (inTauriShell()) {
      const runAutoUpdateCheck = async () => {
        try {
          if ((window as any).__sdesAutoUpdatesOff === true) return;
          const update = await checkAppUpdate();
          if (update?.update_available) {
            setAutoUpdateObj(update);
            setShowAutoUpdateModal(true);
          }
        } catch {}
      };
      const timer = setTimeout(runAutoUpdateCheck, 4000);
      return () => clearTimeout(timer);
    }
  }, []);

  useEffect(() => {
    if (warningOverlay.active) {
      setWarningDismissed(false);
    }
  }, [warningOverlay.active, warningOverlay.processName]);

  useEffect(() => {
    const loadUser = async () => {
      let un = "";
      if (inTauriShell()) {
        try {
          const s = await getSystemSettings();
          un = s.profile_username || "";
          const pic = s.profile_pic || null;
          setProfilePic(pic);
        } catch {}
      } else {
        un = localStorage.getItem("profile_username") || "";
        setProfilePic(localStorage.getItem("profile_pic") || null);
      }
      setUsername(un);
    };
    loadUser();
    window.addEventListener("profile_updated", loadUser);
    return () => window.removeEventListener("profile_updated", loadUser);
  }, []);

  useEffect(() => {
    const tick = () => {
      const d = new Date();
      setClock(d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
      setDateStr(d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }));
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  const modeLabel = current?.isActive ? (current.modeLabel ?? "DEEP FOCUS") : "STANDBY";

  const renderView = () => {
    switch (activeNav) {
      case "Dashboard": return <DashboardView onNavigate={setActiveNav} />;
      case "Schedule": return <ScheduleView onNavigate={setActiveNav} />;
      case "Focus Music": return <FocusMusicView />;
      case "Focus History": return <FocusHistoryView onNavigate={setActiveNav} />;
      case "Reports": return <ReportsView onNavigate={setActiveNav} />;
      case "Applications": return <ApplicationsView onNavigate={setActiveNav} />;
      case "Files": return <FilesView />;
      case "Enforcement": return isTestingBuild ? <EnforcementView onNavigate={setActiveNav} /> : <DashboardView onNavigate={setActiveNav} />;
      case "Rules": return <RulesView onNavigate={setActiveNav} />;
      case "AI Assignment": return <AiAssignmentView onNavigate={setActiveNav} />;
      case "Settings": return <SettingsView onRescan={() => void runDiscovery()} />;
      default: return <DashboardView onNavigate={setActiveNav} />;
    }
  };

  return (
    <div
      className="sdes-root"
      style={{
        width: "100%",
        height: "100%",
        fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
        position: "relative",
        background: "transparent",
      }}
    >
      {/* Aurora Background */}
      <div className="sdes-bg-layer" style={{
        position: "absolute", inset: 0, zIndex: 0,
        backgroundImage: `linear-gradient(180deg, rgba(3,7,18,0.34), rgba(3,7,18,0.40)), url('${encodeURI(bgUrl)}')`,
        backgroundSize: "cover",
        backgroundPosition: "center",
        backgroundRepeat: "no-repeat",
        opacity: 1,
      }} />

      {warningOverlay.active && warningOverlay.violatingApps.length > 0 && !warningDismissed && (
        <EgoWarning warning={warningOverlay} dismiss={() => setWarningDismissed(true)} />
      )}
      <Toaster
        position="top-right"
        visibleToasts={1}
        expand={false}
        closeButton={false}
        style={{
          top: 48,
          right: 20,
          zIndex: 999999,
        }}
        toastOptions={{
          duration: 5000,
          style: {
            background: "rgba(8,13,28,0.95)",
            border: "1.5px solid rgba(6,182,212,0.45)",
            color: "#e2e8f0",
            borderRadius: 12,
            fontSize: 13,
            fontWeight: 600,
            fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
            backdropFilter: "blur(20px)",
            WebkitBackdropFilter: "blur(20px)",
            boxShadow: "0 8px 32px rgba(0,0,0,0.6), 0 0 20px rgba(6,182,212,0.3)",
            padding: "12px 16px",
          },
        }}
      />
      <div style={{ position: "relative", zIndex: 3, display: "flex", flexDirection: "column", height: "100%" }}>

        {/* ═══ BODY (Full-Height Sidebar + Right Column) ═══ */}
        <div style={{ display: "flex", flex: 1, overflow: "hidden", minHeight: 0 }}>

          {/* ═══ SIDEBAR ═══ */}
          <div className="sdes-sidebar scrollbar-thin" style={{
            width: sidebarOpen ? 190 : 52, flexShrink: 0,
            display: "flex", flexDirection: "column",
            transition: "width 0.25s ease",
            overflowX: "hidden",
            overflowY: "auto",
          }}>
            {/* Integrated Brand + Sidebar Toggle Header (inside sidebar card, above Dashboard) */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: sidebarOpen ? "space-between" : "center",
                gap: sidebarOpen ? 8 : 0,
                height: 50,
                padding: sidebarOpen ? "0 10px 0 12px" : "0 6px",
                borderBottom: "1px solid rgba(255,255,255,0.08)",
                flexShrink: 0,
              }}
              onMouseDown={handleWindowDrag}
              onDoubleClick={handleWindowDoubleClick}
              data-tauri-drag-region
            >
              {sidebarOpen && (
                <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0, flex: 1 }} data-tauri-drag-region>
                  <div
                    style={{
                      width: 28, height: 28, borderRadius: 7,
                      overflow: "hidden",
                      border: "1px solid rgba(6,182,212,0.45)",
                      boxShadow: "0 0 10px rgba(6,182,212,0.24)",
                      background: "#03050c",
                      flexShrink: 0,
                    }}
                    data-tauri-drag-region
                  >
                    <img src="/sdes-logo.png" alt="SDOES" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} data-tauri-drag-region />
                  </div>
                  <div style={{ lineHeight: 1.05, minWidth: 0, overflow: "hidden" }} data-tauri-drag-region>
                    <div style={{ display: "flex", alignItems: "center", gap: 5, color: "var(--custom-heading-color, var(--text-white, #fff))", fontSize: 13.5, fontWeight: 800, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.06em", whiteSpace: "nowrap" }} data-tauri-drag-region>
                      <span data-tauri-drag-region>SD<span className="sdes-logo-letter-e" data-tauri-drag-region>OE</span>S{isTestingBuild ? " V3" : ""}</span>
                      {isTestingBuild && (
                        <span style={{ fontSize: 8.5, fontWeight: 800, padding: "1px 4px", borderRadius: 4, background: "rgba(234,179,8,0.2)", border: "1px solid rgba(234,179,8,0.5)", color: "#facc15", letterSpacing: "0.06em" }} data-tauri-drag-region>TEST</span>
                      )}
                    </div>
                    <div className="sdes-topbar-sub" style={{ color: "var(--custom-text-muted, var(--text-muted, #94a3b8))", fontSize: 9, fontWeight: 600, letterSpacing: "0.05em", whiteSpace: "nowrap" }} data-tauri-drag-region>Focus Engine</div>
                  </div>
                </div>
              )}
              <button
                type="button"
                aria-label="Toggle sidebar"
                title={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
                onClick={() => setSidebarOpen(o => !o)}
                style={{
                  display: "flex", alignItems: "center", justifyContent: "center",
                  width: sidebarOpen ? 28 : 32,
                  height: sidebarOpen ? 28 : 32,
                  background: "rgba(255,255,255,0.04)",
                  border: "1px solid rgba(255,255,255,0.08)",
                  borderRadius: 7,
                  color: "var(--custom-text-muted, #94a3b8)",
                  cursor: "pointer",
                  transition: "all 0.16s ease",
                  outline: "none",
                  flexShrink: 0,
                }}
                onMouseEnter={e => {
                  e.currentTarget.style.color = "#fff";
                  e.currentTarget.style.background = "rgba(255,255,255,0.1)";
                }}
                onMouseLeave={e => {
                  e.currentTarget.style.color = "var(--custom-text-muted, #94a3b8)";
                  e.currentTarget.style.background = "rgba(255,255,255,0.04)";
                }}
              >
                <Menu size={16} />
              </button>
            </div>

            {/* Navigation Items */}
            <div data-tour="sidebar-nav" style={{ flex: 1, display: "flex", flexDirection: "column", gap: 3, padding: sidebarOpen ? "10px 10px" : "10px 6px" }}>
              {navItems.map(({ icon: Icon, label }) => (
                <button
                  key={label}
                  data-tour={`nav-${label}`}
                  className={`nav-item ${activeNav === label ? "active" : ""}`}
                  onClick={() => setActiveNav(label)}
                  style={{
                    position: "relative",
                    display: "flex", alignItems: "center",
                    gap: sidebarOpen ? 12 : 0,
                    justifyContent: sidebarOpen ? "flex-start" : "center",
                    padding: sidebarOpen ? "9px 14px" : "9px",
                    borderRadius: 10, border: "none", cursor: "pointer",
                    background: activeNav === label ? "rgba(var(--tab-active-color-rgb, 6, 182, 212), 0.14)" : "transparent",
                    color: activeNav === label ? "var(--tab-active-color, #22d3ee)" : "var(--sidebar-text, #94a3b8)",
                    fontSize: 13, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", fontWeight: 600,
                    letterSpacing: "0.04em", transition: "all 0.2s ease", textAlign: "left",
                    width: "100%", outline: "none",
                  }}
                >
                  <Icon size={18} />
                  {sidebarOpen ? label : null}
                  {!sidebarOpen && <span className="nav-tooltip">{label}</span>}
                </button>
              ))}
            </div>

            {/* Bottom Section */}
            {sidebarOpen && (
              <div style={{ padding: "0 10px 10px", display: "flex", flexDirection: "column", gap: 7 }}>
                {/* SDOES Guardian (Testing build only — removed from clean Production sidebar) */}
                {isTestingBuild && (
                <div style={{
                  display: "flex", alignItems: "center", gap: 9,
                  padding: "8px 10px",
                  borderRadius: 10,
                  background: "rgba(6,182,212,0.06)",
                  border: "1px solid rgba(6,182,212,0.14)",
                }}>
                  <div style={{
                    width: 28, height: 28, borderRadius: 8, flexShrink: 0,
                    overflow: "hidden",
                    border: "1px solid rgba(6,182,212,0.3)",
                    background: "#03050c",
                  }}>
                    <img src="/sdes-logo.png" alt="SDOES" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
                  </div>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ color: "var(--custom-text-primary, var(--text-primary, #f1f5f9))", fontSize: 11.5, fontWeight: 700, letterSpacing: "0.03em", whiteSpace: "nowrap" }}>SDOES Guardian</div>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 2 }}>
                      <span style={{ flexShrink: 0, display: "inline-flex" }}>
                        <PulseDot color={focusSessionActive ? "#22c55e" : "var(--sidebar-text, #94a3b8)"} />
                      </span>
                      <span className="sidebar-muted-text" style={{ color: focusSessionActive ? "#22c55e" : "var(--sidebar-text, #cbd5e1)", fontSize: 9.5, letterSpacing: "0.02em", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                        {focusSessionActive ? "Active & Protected" : "Standby · Free"}
                      </span>
                    </div>
                  </div>
                </div>
                )}

                {/* Quick Actions */}
                <button
                  onClick={() => {
                    void runDiscovery()
                      .then((msg) => import("sonner").then(({ toast }) => toast.info(msg)))
                      .then(() => refresh())
                      .catch(() => {});
                  }}
                  className="glass-btn"
                  style={{
                    width: "100%", padding: "9px 12px",
                    background: "linear-gradient(135deg, rgba(6,182,212,0.2), rgba(139,92,246,0.2))",
                    border: "1px solid rgba(6,182,212,0.3)", borderRadius: 10,
                    display: "flex", alignItems: "center", justifyContent: "space-between",
                    color: "#06b6d4", fontSize: 12, fontWeight: 700, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                    letterSpacing: "0.06em", cursor: "pointer",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <Zap size={13} />
                    Quick Actions
                  </div>
                  <ChevronRight size={13} />
                </button>

                {/* Mobile Pairing Button */}
                <button
                  data-tour="sidebar-pair-mobile"
                  onClick={() => setShowMobilePairing(true)}
                  className="glass-btn"
                  style={{
                    width: "100%", padding: "9px 12px",
                    background: "linear-gradient(135deg, rgba(34,197,94,0.15), rgba(6,182,212,0.15))",
                    border: "1px solid rgba(34,197,94,0.3)", borderRadius: 10,
                    display: "flex", alignItems: "center", justifyContent: "space-between",
                    color: "#22c55e", fontSize: 12, fontWeight: 700, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                    letterSpacing: "0.06em", cursor: "pointer",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <Smartphone size={14} style={{ flexShrink: 0 }} />
                    Pair Mobile (Optional)
                  </div>
                  <ChevronRight size={13} />
                </button>

                {/* Browser Extension Status */}
                <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "4px 6px" }}>
                  <Shield size={12} color={extColor} />
                  <span className="sidebar-muted-text" style={{ color: "var(--sidebar-text, #cbd5e1)", fontSize: 11, fontWeight: 600, letterSpacing: "0.04em", marginRight: "auto" }}>Extension</span>
                  <span style={{
                    fontSize: 9,
                    fontWeight: 800,
                    letterSpacing: "0.05em",
                    padding: "2px 6px",
                    borderRadius: 4,
                    color: extColor,
                    background: `${extColor}1f`,
                    border: `1px solid ${extColor}40`
                  }} title={extNeedsIncognito ? "Turn on 'Allow in Incognito' for the SDOES extension" : undefined}>
                    {extLabel}
                  </span>
                </div>

              </div>
            )}

            {/* Collapsed Bottom Icons (Mobile & Extension Shield) */}
            {!sidebarOpen && (
              <div style={{
                padding: "8px 6px 10px",
                borderTop: "1px solid rgba(255,255,255,0.08)",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 6,
                flexShrink: 0,
              }}>
                <button
                  type="button"
                  data-tour="sidebar-pair-mobile"
                  className="nav-item"
                  aria-label="Pair Mobile (Optional)"
                  title="Pair Mobile (Optional)"
                  onClick={() => setShowMobilePairing(true)}
                  style={{
                    position: "relative",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    width: 36,
                    height: 36,
                    borderRadius: 10,
                    background: "linear-gradient(135deg, rgba(34,197,94,0.16), rgba(6,182,212,0.14))",
                    border: "1px solid rgba(34,197,94,0.32)",
                    color: "#22c55e",
                    cursor: "pointer",
                    outline: "none",
                  }}
                >
                  <Smartphone size={17} />
                  <span className="nav-tooltip">Pair Mobile (Optional)</span>
                </button>

                <div
                  className="nav-item"
                  aria-label={`Extension: ${extLabel}`}
                  title={extNeedsIncognito ? "Extension connected — turn on 'Allow in Incognito'" : `Extension: ${extLabel}`}
                  style={{
                    position: "relative",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    width: 36,
                    height: 36,
                    borderRadius: 10,
                    background: `${extColor}18`,
                    border: `1px solid ${extColor}40`,
                    color: extColor,
                    cursor: "default",
                  }}
                >
                  <Shield size={17} color={extColor} />
                  <span
                    style={{
                      position: "absolute",
                      right: 5,
                      bottom: 5,
                      width: 6,
                      height: 6,
                      borderRadius: "50%",
                      background: extColor,
                      boxShadow: `0 0 6px ${extColor}`,
                    }}
                  />
                  <span className="nav-tooltip">Extension: {extLabel}</span>
                </div>
              </div>
            )}
          </div>

          {/* ═══ RIGHT COLUMN (Title Bar + Main Content) ═══ */}
          <div style={{ display: "flex", flexDirection: "column", flex: 1, minWidth: 0, overflow: "hidden" }}>

            {/* ═══ TITLE BAR — Redesigned Glass Cards ═══ */}
            <div className="sdes-topbar" style={{
              display: "grid",
              gridTemplateColumns: "minmax(0, 1fr) auto minmax(max-content, 1fr)",
              alignItems: "center",
              columnGap: 10,
              padding: "4px 16px 0",
              height: 50,
              background: "transparent",
              borderBottom: "none",
              flexShrink: 0,
            }}
            onMouseDown={handleWindowDrag}
            onDoubleClick={handleWindowDoubleClick}
            >
              {/* Left: Tours Button (always visible in Testing; shown ONLY once in Production) */}
              <div style={{ justifySelf: "start", display: "flex", alignItems: "center", gap: 8 }} data-tauri-drag-region>
                {(isTestingBuild || !toursSeenProd) && (
                <button
                  type="button"
                  data-tour="topbar-help-btn"
                  onClick={() => {
                    tutorial.openHub();
                    markProdToursSeen();
                  }}
                  title="Guided Product Tours & Tutorials"
                  aria-label="Guided Product Tours & Tutorials"
                  className="sdes-topbar-chip"
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    height: 36,
                    background: "rgba(6,182,212,0.08)",
                    border: "1px solid rgba(6,182,212,0.28)",
                    borderRadius: 11,
                    padding: "0 12px",
                    color: "#22d3ee",
                    fontSize: 10.5,
                    fontWeight: 800,
                    letterSpacing: "0.08em",
                    fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                    cursor: "pointer",
                    backdropFilter: "blur(var(--glass-blur, 16px))",
                    transition: "all 0.2s",
                    whiteSpace: "nowrap",
                  }}
                >
                  <HelpCircle size={13} color="#22d3ee" />
                  <span className="sdes-topbar-tours-label">TOURS</span>
                </button>
                )}
              </div>
              {/* Center: Status Glass Card */}
              <div className="sdes-topbar-chip sdes-topbar-status-card" data-tour="topbar-status" style={{
                justifySelf: "center",
                display: "flex", alignItems: "center", gap: 12,
                height: 38,
                background: "rgba(255,255,255,0.04)",
                border: "1px solid rgba(255,255,255,0.08)",
                borderRadius: 11, padding: "4px 14px",
                backdropFilter: "blur(var(--glass-blur, 16px))",
              }}
              data-tauri-drag-region
              >
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 1 }} data-tauri-drag-region>
              <div style={{ display: "flex", alignItems: "center", gap: 5 }} data-tauri-drag-region>
                <Activity size={12} color="#06b6d4" className={focusSessionActive ? "animate-pulse" : ""} />
                <span style={{ color: "var(--custom-text-muted, var(--text-muted, #94a3b8))", fontSize: 9.5, letterSpacing: "0.1em", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", fontWeight: 600, textTransform: "uppercase", whiteSpace: "nowrap" }} data-tauri-drag-region>Active Mode</span>
              </div>
              <span style={{ color: "var(--custom-heading-color, var(--text-white, #fff))", fontSize: 13.5, fontWeight: 800, letterSpacing: "0.08em", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", textShadow: "0 0 8px rgba(6,182,212,0.3)", whiteSpace: "nowrap" }} data-tauri-drag-region>{modeLabel}</span>
            </div>
            <div style={{ width: 1, height: 24, background: "rgba(255,255,255,0.08)" }} />
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 1 }} data-tauri-drag-region>
              <div style={{ display: "flex", alignItems: "center", gap: 5 }} data-tauri-drag-region>
                <Clock size={12} color="#8b5cf6" />
                <span style={{ color: "var(--custom-text-muted, var(--text-muted, #94a3b8))", fontSize: 9.5, letterSpacing: "0.1em", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", fontWeight: 600, textTransform: "uppercase", whiteSpace: "nowrap" }} data-tauri-drag-region>Session Time</span>
              </div>
              <span style={{ color: "var(--custom-heading-color, var(--text-white, #fff))", fontSize: 14, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", fontWeight: 800, letterSpacing: "0.06em", whiteSpace: "nowrap" }} data-tauri-drag-region>{sessionTime}</span>
            </div>
            <div style={{ width: 1, height: 24, background: "rgba(255,255,255,0.08)" }} />
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 1 }} data-tauri-drag-region>
              <div style={{ display: "flex", alignItems: "center", gap: 5 }} data-tauri-drag-region>
                <Coffee size={12} color="#eab308" />
                <span style={{ color: "var(--custom-text-muted, var(--text-muted, #94a3b8))", fontSize: 9.5, letterSpacing: "0.1em", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", fontWeight: 600, textTransform: "uppercase", whiteSpace: "nowrap" }} data-tauri-drag-region>Break In</span>
              </div>
              <span style={{ color: "#eab308", fontSize: 14, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", fontWeight: 800, letterSpacing: "0.06em", whiteSpace: "nowrap" }} data-tauri-drag-region>{breakTime}</span>
            </div>
            <div style={{ width: 1, height: 24, background: "rgba(255,255,255,0.08)" }} />
            <div
              data-tour="topbar-next-session"
              title={nextSessionTooltip}
              style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 1 }}
              data-tauri-drag-region
            >
              <div style={{ display: "flex", alignItems: "center", gap: 5 }} data-tauri-drag-region>
                <Calendar size={12} color="#06b6d4" />
                <span style={{ color: "var(--custom-text-muted, var(--text-muted, #94a3b8))", fontSize: 9.5, letterSpacing: "0.1em", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", fontWeight: 600, textTransform: "uppercase", whiteSpace: "nowrap" }} data-tauri-drag-region>Next Session In</span>
              </div>
              <span
                style={{
                  color: nextSessionTargetSecs > 0 ? "#22d3ee" : "var(--custom-heading-color, var(--text-white, #fff))",
                  fontSize: 14,
                  fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                  fontWeight: 800,
                  letterSpacing: "0.06em",
                  textShadow: nextSessionTargetSecs > 0 ? "0 0 8px rgba(34,211,238,0.35)" : "none",
                  whiteSpace: "nowrap",
                }}
                data-tauri-drag-region
              >
                {nextSessionDisplay}
              </span>
            </div>
          </div>

          {/* Right: Icons + Profile Glass Card + Window Controls */}
          <div style={{ justifySelf: "end", display: "flex", alignItems: "center", gap: 8, height: "100%", minWidth: 0 }} data-tauri-drag-region>

            {/* Web shield = browser extension status (separate from the app Guardian) */}
            <div
              className="sdes-topbar-chip"
              data-tour="topbar-web-shield"
              title={extNeedsIncognito
                ? "Extension connected, but 'Allow in Incognito' is off — browsers will be closed during focus blocks"
                : extConnected ? "Browser extension connected — websites are filtered" : "Browser extension not connected"}
              style={{
                display: "flex", alignItems: "center", gap: 7,
                background: "rgba(255,255,255,0.04)",
                border: `1px solid ${extConnected ? `${extColor}40` : "rgba(255,255,255,0.08)"}`,
                borderRadius: 12, padding: "7px 11px",
                backdropFilter: "blur(var(--glass-blur, 16px))",
                transition: "all 0.2s",
              }}
            >
              <span
                className="extension-status-dot"
                style={{
                  width: 8, height: 8, borderRadius: "50%", display: "inline-block",
                  background: extConnected ? extColor : "#94a3b8",
                  boxShadow: extConnected ? `0 0 8px ${extColor}cc` : "none",
                }}
              />
              <span style={{
                color: extConnected ? extColor : "var(--custom-text-muted, var(--text-muted, #94a3b8))", fontSize: 9.5,
                fontWeight: 700, letterSpacing: "0.1em", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                whiteSpace: "nowrap",
              }}>
                {extNeedsIncognito ? "WEB SHIELD: INCOGNITO OFF" : extConnected ? "WEB SHIELD ON" : "WEB SHIELD OFF"}
              </span>
            </div>

            {/* Fire Streak Pill (left of Profile) */}
            <button
              type="button"
              data-tour="topbar-streak"
              title={`Current Streak: ${streak.current} day(s) · Best: ${streak.best} day(s) · Active Days: ${streak.totalDays}`}
              onClick={() => {
                import("sonner").then(({ toast }) => {
                  toast.info(`🔥 ${streak.current} Day Streak`, {
                    description: streak.current > 0
                      ? `Best streak: ${streak.best} day(s) · ${streak.activeToday ? "Today locked in!" : "Complete a session today to keep it burning!"}`
                      : "Start a focus session today to ignite your streak!",
                  });
                });
              }}
              className="sdes-topbar-chip"
              style={{
                display: "flex",
                alignItems: "center",
                gap: 6,
                height: 38,
                padding: "0 12px",
                borderRadius: 12,
                cursor: "pointer",
                background: streak.current > 0
                  ? "linear-gradient(135deg, rgba(249,115,22,0.22), rgba(239,68,68,0.16))"
                  : "rgba(255,255,255,0.04)",
                border: streak.current > 0
                  ? "1px solid rgba(251,146,60,0.55)"
                  : "1px solid rgba(255,255,255,0.08)",
                boxShadow: streak.current > 0 ? "0 0 18px rgba(249,115,22,0.22)" : "none",
                backdropFilter: "blur(var(--glass-blur, 16px))",
                color: streak.current > 0 ? "#fed7aa" : "var(--custom-text-muted, #94a3b8)",
                fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                fontWeight: 800,
                fontSize: 13.5,
                whiteSpace: "nowrap",
                flexShrink: 0,
              }}
            >
              <span className="sdes-fire-wrap">
                <Flame
                  size={16}
                  color={streak.current > 0 ? "#fb923c" : "#64748b"}
                  fill={streak.current > 0 ? "#f97316" : "none"}
                  className={streak.current > 0 ? "sdes-fire-active" : ""}
                />
                {streak.current > 0 && (
                  <>
                    <span className="sdes-fire-ember" />
                    <span className="sdes-fire-ember e2" />
                    <span className="sdes-fire-ember e3" />
                  </>
                )}
              </span>
              <span>{streak.current}</span>
            </button>

            {/* Profile Pill */}
            <div data-tour="topbar-profile" className="sdes-topbar-chip profile-pill-interactive" style={{
              display: "flex", alignItems: "center", gap: 10,
              background: "rgba(255,255,255,0.04)",
              border: "1px solid rgba(255,255,255,0.08)",
              borderRadius: 12, padding: "4px 12px 4px 6px",
              cursor: "pointer",
              transition: "all 0.2s",
              backdropFilter: "blur(var(--glass-blur, 16px))",
            }}
              onClick={() => setActiveNav("Settings")}
              onMouseEnter={e => {
                e.currentTarget.style.background = "rgba(255,255,255,0.08)";
                e.currentTarget.style.borderColor = "rgba(255,255,255,0.15)";
              }}
              onMouseLeave={e => {
                e.currentTarget.style.background = "rgba(255,255,255,0.04)";
                e.currentTarget.style.borderColor = "rgba(255,255,255,0.08)";
              }}
            >
              <div style={{
                width: 30, height: 30, borderRadius: "50%", flexShrink: 0,
                background: profilePic ? "transparent" : "linear-gradient(135deg, #06b6d4, #8b5cf6)",
                display: "flex", alignItems: "center", justifyContent: "center",
                fontSize: 12, fontWeight: 700, color: "#fff",
                boxShadow: "0 0 12px rgba(6,182,212,0.3)",
                overflow: "hidden",
              }}>
                {profilePic ? (
                  <img src={profilePic} alt="Profile" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                ) : (
                  username ? username.charAt(0).toUpperCase() : "?"
                )}
              </div>
              <div className="sdes-topbar-profile-text" style={{ minWidth: 0 }}>
                <div style={{ color: "var(--custom-text-muted, var(--text-muted, #94a3b8))", fontSize: 9, letterSpacing: "0.06em", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", fontWeight: 600, whiteSpace: "nowrap" }}>Welcome back,</div>
                <div style={{ color: "var(--custom-heading-color, var(--text-white, #fff))", fontSize: 12.5, fontWeight: 800, letterSpacing: "0.05em", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", lineHeight: 1.1, maxWidth: 110, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {username ? username.toUpperCase() : authSession?.display_name ? authSession.display_name.toUpperCase() : authSession?.email ? authSession.email.split("@")[0].toUpperCase() : "SIGN IN"}
                </div>
              </div>
              <ChevronDown size={14} color="var(--custom-text-muted, #94a3b8)" />
            </div>
            </div>
          </div>

            {/* ═══ MAIN CONTENT ═══ */}
            <div
              style={{
                flex: 1,
                minWidth: 0,
                overflow: "auto",
                padding: activeNav === "Dashboard" ? "8px 14px" : "14px 20px 14px 20px",
              }}
              className="sdes-viewport scrollbar-thin"
              data-view={activeNav}
            >
              {prefs.globalMotion ? (
                <AnimatePresence mode="wait">
                  <motion.div
                    key={activeNav}
                    variants={pageVariants}
                    initial="initial"
                    animate="animate"
                    exit="exit"
                    ref={setPage}
                    style={{ zoom: effectiveScale }}
                  >
                    {renderView()}
                  </motion.div>
                </AnimatePresence>
              ) : (
                <div ref={setPage} style={{ zoom: effectiveScale }}>
                  {renderView()}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* ═══ STATUS BAR ═══ */}
        <div className="sdes-statusbar" style={{
          display: "flex", alignItems: "center", justifyContent: "space-between",
          padding: "0 16px", height: 24,
          background: "rgba(3,7,18,0.85)", borderTop: "1px solid rgba(255,255,255,0.06)",
          flexShrink: 0,
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <PulseDot color="#22c55e" />
            <span style={{ color: "var(--custom-text-muted, var(--text-muted, #cbd5e1))", fontSize: 10, letterSpacing: "0.08em" }}>All systems operational</span>
          </div>
          {music.track ? (
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <button
                aria-label={music.playing ? "Pause focus music" : "Play focus music"}
                onClick={() => (music.playing ? music.pause() : void music.play(music.trackId ?? "brown-noise"))}
                style={{ background: "rgba(6,182,212,0.12)", border: "1px solid rgba(6,182,212,0.3)", borderRadius: 10, width: 20, height: 20, display: "flex", alignItems: "center", justifyContent: "center", color: "#06b6d4", cursor: "pointer" }}
              >
                {music.playing ? <Pause size={10} fill="#06b6d4" /> : <Play size={10} fill="#06b6d4" />}
              </button>
              <button onClick={() => setActiveNav("Focus Music")} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--custom-text-muted, var(--text-muted, #cbd5e1))", fontSize: 10, letterSpacing: "0.04em", display: "flex", alignItems: "center", gap: 5 }}>
                <Headphones size={11} color="#06b6d4" />
                {music.playing ? "Playing" : "Paused"}: {music.track.name}
              </button>
            </div>
          ) : (
            <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
              <Activity size={11} color="#06b6d4" />
              <span style={{ color: "var(--custom-text-muted, var(--text-muted, #cbd5e1))", fontSize: 10, letterSpacing: "0.04em" }}>Stay focused. Your future is being built.</span>
            </div>
          )}
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <div
              style={{
                display: "flex", alignItems: "center", gap: 4,
                background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)",
                borderRadius: 6, padding: "1px 4px",
              }}
              title={`Adjust ${activeNav} screen ratio (click percentage to reset to Auto)`}
            >
              <button
                type="button"
                aria-label="Decrease screen scale"
                onClick={() => adjustUiScale(-0.05)}
                style={{
                  background: "none", border: "none", color: "#94a3b8", cursor: "pointer",
                  display: "flex", alignItems: "center", justifyContent: "center", padding: 2,
                }}
              >
                <Minus size={10} />
              </button>
              <button
                type="button"
                onClick={resetCurrentPageScale}
                style={{
                  background: "none", border: "none", cursor: "pointer", padding: "0 3px",
                  color: currentPageScale === "auto" ? "#22d3ee" : "#e2e8f0",
                  fontSize: 9.5, fontWeight: 700, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                  letterSpacing: "0.04em",
                }}
              >
                {currentPageScale === "auto" ? `AUTO ${Math.round(effectiveScale * 100)}%` : `${Math.round(effectiveScale * 100)}%`}
              </button>
              <button
                type="button"
                aria-label="Increase screen scale"
                onClick={() => adjustUiScale(0.05)}
                style={{
                  background: "none", border: "none", color: "#94a3b8", cursor: "pointer",
                  display: "flex", alignItems: "center", justifyContent: "center", padding: 2,
                }}
              >
                <Plus size={10} />
              </button>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
              <Clock size={11} color="var(--custom-text-muted, #cbd5e1)" />
              <span style={{ color: "var(--custom-text-muted, var(--text-muted, #cbd5e1))", fontSize: 10, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>{clock}</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
              <Calendar size={11} color="var(--custom-text-muted, #cbd5e1)" />
              <span style={{ color: "var(--custom-text-muted, var(--text-muted, #cbd5e1))", fontSize: 10, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>{dateStr}</span>
            </div>
          </div>
        </div>

        {/* Modals */}
        {showMobilePairing && <MobilePairingModal onClose={() => setShowMobilePairing(false)} />}
        <UpdateModal
          isOpen={showAutoUpdateModal}
          onClose={() => setShowAutoUpdateModal(false)}
          updateInfo={autoUpdateObj}
        />
        <WhatsNewModal
          currentVersion="3.0.0"
          suppress={!!tutorial.activeFlow}
          onClose={() => {
            tutorial.maybeStartWelcomeOnFirstLaunch();
            markProdToursSeen();
          }}
        />
        <AnimatePresence>
          {locked && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              style={{
                position: "fixed", inset: 0, zIndex: 10050,
                background: "rgba(5,8,18,0.88)", backdropFilter: "blur(24px)",
                display: "flex", alignItems: "center", justifyContent: "center",
              }}
            >
              <LockOverlay onUnlock={() => setLocked(false)} />
            </motion.div>
          )}
        </AnimatePresence>

      </div>
    </div>
  );
}

function LockOverlay({ onUnlock }: { onUnlock: () => void }) {
  const [pwd, setPwd] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  const tryUnlock = async () => {
    if (!pwd.trim()) return;
    setChecking(true);
    setErr(null);
    try {
      const ok = await verifyPassword(pwd);
      if (ok) onUnlock();
      else setErr("Incorrect password — try again");
    } catch {
      setErr("Verification failed — try again");
    } finally {
      setChecking(false);
      setPwd("");
    }
  };

  return (
    <div
      className="sdes-glass"
      style={{
        width: 380, padding: 32, textAlign: "center",
        background: "rgba(10,15,28,0.95)", border: "1px solid rgba(6,182,212,0.25)",
      }}
      onKeyDown={e => { if (e.key === "Enter") void tryUnlock(); }}
    >
      <div style={{
        width: 52, height: 52, margin: "0 auto 16px", borderRadius: "50%",
        background: "rgba(6,182,212,0.12)", border: "1px solid rgba(6,182,212,0.4)",
        display: "flex", alignItems: "center", justifyContent: "center",
      }}>
        <LockIcon size={24} color="#06b6d4" />
      </div>
      <div style={{ color: "#fff", fontSize: 17, fontWeight: 800, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.06em", marginBottom: 6 }}>
        SDOES LOCKED
      </div>
      <div style={{ color: "#94a3b8", fontSize: 11.5, lineHeight: 1.5, marginBottom: 20 }}>
        Enter your enforcement password to continue your focus session.
      </div>
      <input
        autoFocus type="password" value={pwd} disabled={checking}
        onChange={e => setPwd(e.target.value)}
        placeholder="Password"
        style={{
          width: "100%", boxSizing: "border-box", padding: "11px 14px", marginBottom: err ? 8 : 14,
          borderRadius: 10, border: `1px solid ${err ? "rgba(239,68,68,0.5)" : "rgba(255,255,255,0.14)"}`,
          background: "rgba(0,0,0,0.35)", color: "#fff", fontSize: 14, outline: "none",
        }}
      />
      {err && <div style={{ color: "#f87171", fontSize: 11, fontWeight: 600, marginBottom: 10 }}>{err}</div>}
      <button
        onClick={() => void tryUnlock()}
        disabled={checking || !pwd.trim()}
        className="glass-btn"
        style={{
          width: "100%", padding: "11px", borderRadius: 10,
          background: "linear-gradient(135deg,#06b6d4,#3b82f6)", border: "none",
          color: "#fff", fontSize: 13, fontWeight: 800, cursor: pwd.trim() && !checking ? "pointer" : "not-allowed",
          letterSpacing: "0.08em", opacity: pwd.trim() && !checking ? 1 : 0.55,
          fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
        }}
      >
        {checking ? "VERIFYING…" : "UNLOCK"}
      </button>
    </div>
  );
}

function LockIcon({ size, color }: { size: number; color: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  );
}

function parseRemaining(hms: string): number {
  const [h, m, s] = hms.split(":").map(Number);
  return (h || 0) * 3600 + (m || 0) * 60 + (s || 0);
}

function App() {
  return (
    <TelemetryProvider>
      <AnimationProvider>
        <TutorialProvider>
          <BootGate />
        </TutorialProvider>
      </AnimationProvider>
    </TelemetryProvider>
  );
}

type BootPhase = "loading" | "onboarding" | "ready";

function DesktopTitleBar({
  isMaximized,
  isFullscreen,
  onSyncWindowState,
}: {
  isMaximized: boolean;
  isFullscreen: boolean;
  onSyncWindowState: () => void;
}) {
  const { summary } = useTelemetry();
  const current = summary?.currentTask;
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const isTestingBuild = IS_TESTING_APP;
  const [toursSeenProd, setToursSeenProd] = useState<boolean>(() => {
    try { return localStorage.getItem(PROD_TOURS_SEEN_KEY) === "1"; } catch { return false; }
  });
  const markProdToursSeen = () => {
    if (isTestingBuild) return;
    setToursSeenProd(true);
    try { localStorage.setItem(PROD_TOURS_SEEN_KEY, "1"); } catch {}
  };

  useEffect(() => {
    const onSidebar = (ev: Event) => {
      const custom = ev as CustomEvent<boolean>;
      setSidebarOpen(Boolean(custom.detail));
    };
    window.addEventListener("sdes-sidebar-state", onSidebar);
    return () => window.removeEventListener("sdes-sidebar-state", onSidebar);
  }, []);

  return (
    <div
      className="sdes-titlebar"
      style={{
        position: "relative",
        height: "28px",
        width: "100%",
        background: "#000000",
        borderBottom: "none",
        cursor: "default",
        display: "flex",
        alignItems: "center",
        justifyContent: "flex-end",
        flexShrink: 0,
        userSelect: "none",
        WebkitUserSelect: "none",
        zIndex: 10001,
      }}
      data-tauri-drag-region
      onMouseDown={handleWindowDrag}
      onDoubleClick={async (e) => {
        await handleWindowDoubleClick(e);
        onSyncWindowState();
      }}
    >
      {/* Collapsed-Sidebar Brand Label */}
      {!sidebarOpen && (
        <div
          data-tauri-drag-region
          style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            paddingLeft: 12,
            fontSize: 12,
            fontWeight: 800,
            letterSpacing: "0.08em",
            fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
            color: "#e2e8f0",
            whiteSpace: "nowrap",
          }}
        >
          <span data-tauri-drag-region>
            SD<span className="sdes-logo-letter-e" data-tauri-drag-region>OE</span>S{isTestingBuild ? " V3" : ""}
          </span>
        </div>
      )}

      {/* Drag Area */}
      <div
        data-tauri-drag-region
        style={{ flex: 1, height: "100%" }}
      />

      {/* Right: Desktop Caption Buttons (Minimize, Maximize/Restore, Full Screen, Close) */}
      <div style={{ display: "flex", height: "100%", alignItems: "stretch" }}>
        <button
          className="win-caption-button"
          style={{ height: "100%", width: "44px" }}
          onClick={() => void windowMinimize()}
          title="Minimize"
          aria-label="Minimize"
        >
          <svg width="10" height="10" viewBox="0 0 10 10" fill="currentColor" style={{ margin: "auto" }}>
            <rect x="0" y="4.5" width="10" height="1" />
          </svg>
        </button>
        <button
          className="win-caption-button"
          style={{ height: "100%", width: "44px" }}
          onClick={async () => {
            await windowToggleMaximize();
            onSyncWindowState();
          }}
          title={isFullscreen ? "Exit Full Screen" : isMaximized ? "Restore Down" : "Maximize"}
          aria-label={isFullscreen ? "Exit Full Screen" : isMaximized ? "Restore Down" : "Maximize"}
        >
          {isMaximized && !isFullscreen ? (
            <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.2" style={{ margin: "auto" }}>
              <path d="M1.5 2.5h6v6h-6z" />
              <path d="M3.5 2.5v-2h6v6h-2" />
            </svg>
          ) : (
            <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.2" style={{ margin: "auto" }}>
              <rect x="0.5" y="0.5" width="9" height="9" />
            </svg>
          )}
        </button>
        <button
          className="win-caption-button win-caption-close"
          style={{ height: "100%", width: "46px" }}
          onClick={async () => {
            if (current?.isActive) {
              await windowMinimize();
              import("sonner").then(({ toast }) => {
                toast.info("Minimized — session still running", {
                  description: `SDOES keeps guarding "${current.title}" in the background.`,
                  duration: 5000,
                });
              });
            } else {
              void windowClose();
            }
          }}
          title={current?.isActive ? "Minimize (session running)" : "Close"}
          aria-label={current?.isActive ? "Minimize (session running)" : "Close"}
        >
          <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.2" style={{ margin: "auto" }}>
            <path d="M1 1l8 8M9 1L1 9" />
          </svg>
        </button>
      </div>
    </div>
  );
}

function BootGate() {
  const [phase, setPhase] = useState<BootPhase>("loading");
  const [targetPhase, setTargetPhase] = useState<"onboarding" | "ready" | null>(null);
  const [splashDone, setSplashDone] = useState(false);
  const [testerUnlocked, setTesterUnlocked] = useState(() => isTesterAccessGranted());
  const { openHub } = useTutorial();
  const [isMaximized, setIsMaximized] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const syncWindowState = async () => {
    if (!inTauriShell()) return;
    try {
      const { getCurrentWindow } = await import("@tauri-apps/api/window");
      const win = getCurrentWindow();
      const [max, full] = await Promise.all([win.isMaximized(), win.isFullscreen()]);
      setIsMaximized(max);
      setIsFullscreen(full);
    } catch {}
  };

  useEffect(() => {
    if (!inTauriShell()) return;
    void syncWindowState();

    let unlisten: (() => void) | undefined;
    const setupListener = async () => {
      try {
        const { getCurrentWindow } = await import("@tauri-apps/api/window");
        unlisten = await getCurrentWindow().onResized(() => {
          void syncWindowState();
        });
      } catch {}
    };
    void setupListener();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F11") {
        e.preventDefault();
        void windowToggleFullscreen().then(() => syncWindowState());
      } else if (e.key === "Escape") {
        void windowToggleFullscreen(false).then(() => syncWindowState());
      }
    };
    window.addEventListener("keydown", onKeyDown);

    const interval = setInterval(() => void syncWindowState(), 500);
    return () => {
      unlisten?.();
      window.removeEventListener("keydown", onKeyDown);
      clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    const openOnboard = () => setPhase("onboarding");
    const openTutorial = () => openHub();
    const replaySplash = () => {
      setSplashDone(false);
      setPhase("loading");
    };
    window.addEventListener("open_onboarding", openOnboard);
    window.addEventListener("open_tutorial", openTutorial);
    window.addEventListener("open_splash_preview", replaySplash);

    const forceOnboarding =
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).get("onboarding") === "1";
    if (forceOnboarding) {
      setTargetPhase("onboarding");
      return () => {
        window.removeEventListener("open_onboarding", openOnboard);
        window.removeEventListener("open_tutorial", openTutorial);
        window.removeEventListener("open_splash_preview", replaySplash);
      };
    }

    if (!inTauriShell()) {
      const done =
        typeof window !== "undefined" &&
        window.localStorage?.getItem("sdes_onboarding_done") === "1";
      setTargetPhase(done ? "ready" : "onboarding");
      return () => {
        window.removeEventListener("open_onboarding", openOnboard);
        window.removeEventListener("open_tutorial", openTutorial);
        window.removeEventListener("open_splash_preview", replaySplash);
      };
    }
    void checkInitStatus()
      .then((status) => {
        setTargetPhase(status.initComplete ? "ready" : "onboarding");
      })
      .catch(() => setTargetPhase("ready"));
    return () => {
      window.removeEventListener("open_onboarding", openOnboard);
      window.removeEventListener("open_tutorial", openTutorial);
      window.removeEventListener("open_splash_preview", replaySplash);
    };
  }, []);

  useEffect(() => {
    if (phase === "loading" && splashDone && targetPhase) {
      setPhase(targetPhase);
    }
  }, [phase, splashDone, targetPhase]);

  let content: React.ReactNode;
  if (phase === "loading") {
    content = (
      <StartupSplash
        onComplete={() => setSplashDone(true)}
        statusText={
          targetPhase
            ? "Focus shield & local workspace ready"
            : "Initializing focus engine & local shield..."
        }
      />
    );
  } else if (!testerUnlocked) {
    content = <TesterAccessGate onUnlocked={() => setTesterUnlocked(true)} />;
  } else if (phase === "onboarding") {
    content = (
      <OnboardingView
        onComplete={() => {
          try {
            window.localStorage?.setItem("sdes_onboarding_done", "1");
          } catch {}
          setPhase("ready");
        }}
      />
    );
  } else {
    content = <AppShell />;
  }

  return (
    <div
      style={{
        width: "100vw",
        height: "100vh",
        display: "flex",
        flexDirection: "column",
        position: "relative",
        overflow: "hidden",
        background: "transparent",
      }}
    >
      {/* Absolute Resize Handles for Frameless Window */}
      {inTauriShell() && !isMaximized && !isFullscreen && (
        <>
          <div style={{ position: "absolute", top: 0, left: 6, right: 185, height: 4, cursor: "n-resize", zIndex: 10000 }} onMouseDown={(e) => startResize(e, "North")} />
          <div style={{ position: "absolute", bottom: 0, left: 6, right: 6, height: 4, cursor: "s-resize", zIndex: 10000 }} onMouseDown={(e) => startResize(e, "South")} />
          <div style={{ position: "absolute", top: 6, bottom: 6, left: 0, width: 4, cursor: "w-resize", zIndex: 10000 }} onMouseDown={(e) => startResize(e, "West")} />
          <div style={{ position: "absolute", top: 28, bottom: 6, right: 0, width: 4, cursor: "e-resize", zIndex: 10000 }} onMouseDown={(e) => startResize(e, "East")} />
          <div style={{ position: "absolute", top: 0, left: 0, width: 6, height: 6, cursor: "nw-resize", zIndex: 10000 }} onMouseDown={(e) => startResize(e, "NorthWest")} />
          <div style={{ position: "absolute", bottom: 0, left: 0, width: 6, height: 6, cursor: "sw-resize", zIndex: 10000 }} onMouseDown={(e) => startResize(e, "SouthWest")} />
          <div style={{ position: "absolute", bottom: 0, right: 0, width: 6, height: 6, cursor: "se-resize", zIndex: 10000 }} onMouseDown={(e) => startResize(e, "SouthEast")} />
        </>
      )}
      {inTauriShell() && (
        <DesktopTitleBar
          isMaximized={isMaximized}
          isFullscreen={isFullscreen}
          onSyncWindowState={() => void syncWindowState()}
        />
      )}
      <div style={{ flex: 1, minHeight: 0, position: "relative" }}>{content}</div>
      {inTauriShell() && <EgoAiPanel />}
      <TutorialOverlay />
      <TutorialHubModal />
    </div>
  );
}

export default App;
