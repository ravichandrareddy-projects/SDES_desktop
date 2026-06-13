"use strict";
var __assign = (this && this.__assign) || function () {
    __assign = Object.assign || function(t) {
        for (var s, i = 1, n = arguments.length; i < n; i++) {
            s = arguments[i];
            for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p))
                t[p] = s[p];
        }
        return t;
    };
    return __assign.apply(this, arguments);
};
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __generator = (this && this.__generator) || function (thisArg, body) {
    var _ = { label: 0, sent: function() { if (t[0] & 1) throw t[1]; return t[1]; }, trys: [], ops: [] }, f, y, t, g = Object.create((typeof Iterator === "function" ? Iterator : Object).prototype);
    return g.next = verb(0), g["throw"] = verb(1), g["return"] = verb(2), typeof Symbol === "function" && (g[Symbol.iterator] = function() { return this; }), g;
    function verb(n) { return function (v) { return step([n, v]); }; }
    function step(op) {
        if (f) throw new TypeError("Generator is already executing.");
        while (g && (g = 0, op[0] && (_ = 0)), _) try {
            if (f = 1, y && (t = op[0] & 2 ? y["return"] : op[0] ? y["throw"] || ((t = y["return"]) && t.call(y), 0) : y.next) && !(t = t.call(y, op[1])).done) return t;
            if (y = 0, t) op = [op[0] & 2, t.value];
            switch (op[0]) {
                case 0: case 1: t = op; break;
                case 4: _.label++; return { value: op[1], done: false };
                case 5: _.label++; y = op[1]; op = [0]; continue;
                case 7: op = _.ops.pop(); _.trys.pop(); continue;
                default:
                    if (!(t = _.trys, t = t.length > 0 && t[t.length - 1]) && (op[0] === 6 || op[0] === 2)) { _ = 0; continue; }
                    if (op[0] === 3 && (!t || (op[1] > t[0] && op[1] < t[3]))) { _.label = op[1]; break; }
                    if (op[0] === 6 && _.label < t[1]) { _.label = t[1]; t = op; break; }
                    if (t && _.label < t[2]) { _.label = t[2]; _.ops.push(op); break; }
                    if (t[2]) _.ops.pop();
                    _.trys.pop(); continue;
            }
            op = body.call(thisArg, _);
        } catch (e) { op = [6, e]; y = 0; } finally { f = t = 0; }
        if (op[0] & 5) throw op[1]; return { value: op[0] ? op[1] : void 0, done: true };
    }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.default = DashboardView;
var jsx_runtime_1 = require("react/jsx-runtime");
var react_1 = require("react");
var core_1 = require("@tauri-apps/api/core");
var lucide_react_1 = require("lucide-react");
var shared_1 = require("../components/shared");
var framer_motion_1 = require("framer-motion");
var TelemetryContext_1 = require("../context/TelemetryContext");
var DemoModeContext_1 = require("../context/DemoModeContext");
var AnimationContext_1 = require("../context/AnimationContext");
var tauriApi_1 = require("../lib/tauriApi");
var glassCard = {
    background: "rgba(255,255,255,0.05)",
    backdropFilter: "blur(0.5px)",
    WebkitBackdropFilter: "blur(0.5px)",
    borderRadius: 14,
    border: "1px solid rgba(6,182,212,0.18)",
    boxShadow: "inset 0 1px 0 rgba(255,255,255,0.04)",
};
var containerVariants = {
    hidden: { opacity: 0 },
    show: { opacity: 1, transition: { staggerChildren: 0.1 } },
    static: { opacity: 1 },
};
var leftItemVariants = {
    hidden: { x: -50, opacity: 0 },
    show: { x: 0, opacity: 1, transition: { type: "spring", stiffness: 100, damping: 15 } },
    static: { x: 0, opacity: 1 },
};
var rightItemVariants = {
    hidden: { x: 50, opacity: 0 },
    show: { x: 0, opacity: 1, transition: { type: "spring", stiffness: 100, damping: 15 } },
    static: { x: 0, opacity: 1 },
};
var bottomItemVariants = {
    hidden: { y: 50, opacity: 0 },
    show: { y: 0, opacity: 1, transition: { type: "spring", stiffness: 100, damping: 15 } },
    static: { y: 0, opacity: 1 },
};
var centerTimerVariants = {
    hidden: { scale: 0.8, opacity: 0 },
    show: {
        scale: 1, opacity: 1,
        transition: { type: "spring", stiffness: 100, damping: 15, delay: 0.3 },
    },
    static: { scale: 1, opacity: 1 },
};
var sectionHeader = {
    color: "var(--text-secondary, #94a3b8)",
    fontSize: 11,
    fontWeight: 700,
    letterSpacing: "0.12em",
    fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
};
var resourceIcon = function (type) {
    var t = type.toLowerCase();
    if (t.includes("ide") || t.includes("code"))
        return { Icon: lucide_react_1.Code2, color: "#007acc" };
    if (t.includes("chrome") || t.includes("browser"))
        return { Icon: lucide_react_1.Chrome, color: "#4285f4" };
    if (t.includes("youtube") || t.includes("video"))
        return { Icon: lucide_react_1.Youtube, color: "#ff0000" };
    if (t.includes("folder") || t.includes("book"))
        return { Icon: lucide_react_1.FolderOpen, color: "#fbbf24" };
    if (t.includes("doc") || t.includes("pdf"))
        return { Icon: lucide_react_1.FileText, color: "#22c55e" };
    if (t.includes("website") || t.includes("url"))
        return { Icon: lucide_react_1.Globe, color: "#8b5cf6" };
    if (t.includes("learn") || t.includes("course"))
        return { Icon: lucide_react_1.BookOpen, color: "#06b6d4" };
    return { Icon: lucide_react_1.Activity, color: "#8b5cf6" };
};
function DashboardView(_a) {
    var _this = this;
    var _b, _c, _d, _e, _f, _g, _h, _j, _k, _l, _m, _o, _p, _q, _r, _s, _t, _u, _v, _w, _x, _y, _z, _0, _1, _2, _3, _4, _5, _6;
    var onNavigate = _a.onNavigate;
    var isDemoMode = (0, DemoModeContext_1.useDemoMode)().isDemoMode;
    var prefs = (0, AnimationContext_1.useAnimations)().prefs;
    var _7 = (0, TelemetryContext_1.useTelemetry)(), loading = _7.loading, summary = _7.summary, violations = _7.violations, health = _7.health, focusSessionActive = _7.focusSessionActive, refreshingHealth = _7.refreshingHealth, refresh = _7.refresh, forceRefreshHealth = _7.forceRefreshHealth;
    var _8 = (0, react_1.useState)(focusSessionActive), isPlaying = _8[0], setIsPlaying = _8[1];
    var _9 = (0, react_1.useState)(null), actionMsg = _9[0], setActionMsg = _9[1];
    var _10 = (0, react_1.useState)("apps"), resourceTab = _10[0], setResourceTab = _10[1];
    var _11 = (0, react_1.useState)("7 Days"), trendPeriod = _11[0], setTrendPeriod = _11[1];
    var _12 = (0, react_1.useState)(false), showCongrats = _12[0], setShowCongrats = _12[1];
    var _13 = (0, react_1.useState)(null), congratsData = _13[0], setCongratsData = _13[1];
    var s = (0, react_1.useMemo)(function () { return (isDemoMode ? DemoModeContext_1.DEMO_SUMMARY : summary); }, [isDemoMode, summary]);
    var h = (0, react_1.useMemo)(function () { return (isDemoMode ? DemoModeContext_1.DEMO_HEALTH : health); }, [isDemoMode, health]);
    var v = (0, react_1.useMemo)(function () { return (isDemoMode ? DemoModeContext_1.DEMO_VIOLATIONS : violations); }, [isDemoMode, violations]);
    var restartLimit = (s === null || s === void 0 ? void 0 : s.healthRestartLimitHours) || 4;
    var uptimeHours = ((h === null || h === void 0 ? void 0 : h.uptimeSeconds) || 0) / 3600;
    var uptimeColor = "#06b6d4";
    var needsRestart = false;
    if (uptimeHours >= restartLimit) {
        uptimeColor = "#ef4444";
        needsRestart = true;
    }
    else if (uptimeHours >= restartLimit * 0.75) {
        uptimeColor = "#eab308";
    }
    var hasPromptedRestart = (0, react_1.useRef)(false);
    var _14 = (0, react_1.useState)(false), showRestartPrompt = _14[0], setShowRestartPrompt = _14[1];
    (0, react_1.useEffect)(function () {
        if (needsRestart && !hasPromptedRestart.current) {
            setShowRestartPrompt(true);
            hasPromptedRestart.current = true;
        }
    }, [needsRestart]);
    var prevScheduleRef = (0, react_1.useRef)(s === null || s === void 0 ? void 0 : s.upcomingSchedule);
    (0, react_1.useEffect)(function () {
        if (isDemoMode)
            return;
        var currentSchedule = s === null || s === void 0 ? void 0 : s.upcomingSchedule;
        if (currentSchedule && prevScheduleRef.current) {
            var _loop_1 = function (curr) {
                if (curr.status === "completed") {
                    var prev = prevScheduleRef.current.find(function (item) { return item.scheduleId === curr.scheduleId; });
                    if (prev && prev.status !== "completed") {
                        var nextItem = currentSchedule.find(function (i) { return i.status === "next" || i.status === "upcoming"; });
                        setCongratsData({
                            completed: curr.task,
                            next: nextItem ? nextItem.task : "No upcoming tasks",
                            score: 5,
                        });
                        setShowCongrats(true);
                        setTimeout(function () { return setShowCongrats(false); }, 6000);
                        return "break";
                    }
                }
            };
            for (var _i = 0, currentSchedule_1 = currentSchedule; _i < currentSchedule_1.length; _i++) {
                var curr = currentSchedule_1[_i];
                var state_1 = _loop_1(curr);
                if (state_1 === "break")
                    break;
            }
        }
        prevScheduleRef.current = currentSchedule;
    }, [s === null || s === void 0 ? void 0 : s.upcomingSchedule, isDemoMode]);
    var current = s === null || s === void 0 ? void 0 : s.currentTask;
    var _15 = (0, shared_1.useCountdownTimer)((_b = current === null || current === void 0 ? void 0 : current.remainingSeconds) !== null && _b !== void 0 ? _b : 0, !isPlaying), timerDisplay = _15.display, currentSeconds = _15.seconds;
    (0, react_1.useEffect)(function () {
        var _a;
        if (isPlaying && currentSeconds === 0 && ((_a = current === null || current === void 0 ? void 0 : current.totalSeconds) !== null && _a !== void 0 ? _a : 0) > 0) {
            (0, tauriApi_1.completeScheduleBlock)(Math.round(((current === null || current === void 0 ? void 0 : current.totalSeconds) || 0) / 60), (current === null || current === void 0 ? void 0 : current.title) || "").then(function () {
                (0, tauriApi_1.stopFocusSession)().then(function () {
                    setIsPlaying(false);
                    refresh();
                });
            }).catch(function (e) { return console.error("Failed to complete block:", e); });
        }
    }, [isPlaying, currentSeconds, current === null || current === void 0 ? void 0 : current.totalSeconds, current === null || current === void 0 ? void 0 : current.title, refresh]);
    var timerPct = (current === null || current === void 0 ? void 0 : current.totalSeconds)
        ? ((current.totalSeconds - current.remainingSeconds) / current.totalSeconds) * 100
        : 0;
    var flash = function (msg) {
        setActionMsg(msg);
        setTimeout(function () { return setActionMsg(null); }, 3000);
    };
    var handlePlayPause = function () { return __awaiter(_this, void 0, void 0, function () {
        var e_1;
        var _a;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    _b.trys.push([0, 6, , 7]);
                    if (!isPlaying) return [3 /*break*/, 2];
                    return [4 /*yield*/, (0, tauriApi_1.stopFocusSession)()];
                case 1:
                    _b.sent();
                    flash("Focus session paused");
                    return [3 /*break*/, 4];
                case 2: return [4 /*yield*/, (0, tauriApi_1.startFocusSession)((_a = current === null || current === void 0 ? void 0 : current.scheduleId) !== null && _a !== void 0 ? _a : undefined)];
                case 3:
                    _b.sent();
                    flash("Focus session started — enforcement active");
                    _b.label = 4;
                case 4:
                    setIsPlaying(!isPlaying);
                    return [4 /*yield*/, refresh()];
                case 5:
                    _b.sent();
                    return [3 /*break*/, 7];
                case 6:
                    e_1 = _b.sent();
                    flash("Error: ".concat(e_1));
                    return [3 /*break*/, 7];
                case 7: return [2 /*return*/];
            }
        });
    }); };
    var handleResume = function () { return __awaiter(_this, void 0, void 0, function () {
        var result, snap, e_2;
        var _a;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    _b.trys.push([0, 11, , 12]);
                    return [4 /*yield*/, (0, tauriApi_1.resumePreviousTask)()];
                case 1:
                    result = _b.sent();
                    if (!result.restored) return [3 /*break*/, 2];
                    flash(result.message || "Previous task restored!");
                    return [3 /*break*/, 10];
                case 2:
                    if (!result.snapshotAvailable) return [3 /*break*/, 7];
                    return [4 /*yield*/, (0, tauriApi_1.getLatestWorkspaceSnapshot)()];
                case 3:
                    snap = _b.sent();
                    if (!snap) return [3 /*break*/, 5];
                    return [4 /*yield*/, (0, tauriApi_1.resumeWorkspace)(snap.id)];
                case 4:
                    _b.sent();
                    flash("Workspace snapshot restored!");
                    return [3 /*break*/, 6];
                case 5:
                    flash("No previous session data available");
                    _b.label = 6;
                case 6: return [3 /*break*/, 10];
                case 7:
                    if (!((_a = s === null || s === void 0 ? void 0 : s.sessionItems) === null || _a === void 0 ? void 0 : _a.length)) return [3 /*break*/, 9];
                    return [4 /*yield*/, (0, tauriApi_1.openWorkspaceResources)(s.sessionItems)];
                case 8:
                    _b.sent();
                    flash("Resources opened!");
                    return [3 /*break*/, 10];
                case 9:
                    flash("No previous task to resume");
                    _b.label = 10;
                case 10: return [3 /*break*/, 12];
                case 11:
                    e_2 = _b.sent();
                    flash("Resume failed: ".concat(e_2));
                    return [3 /*break*/, 12];
                case 12: return [2 /*return*/];
            }
        });
    }); };
    var handleOptimizeMemory = function () { return __awaiter(_this, void 0, void 0, function () {
        var _a;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    _b.trys.push([0, 2, , 3]);
                    return [4 /*yield*/, forceRefreshHealth()];
                case 1:
                    _b.sent();
                    flash("System cache cleared & health refreshed");
                    return [3 /*break*/, 3];
                case 2:
                    _a = _b.sent();
                    flash("System refresh completed");
                    return [3 /*break*/, 3];
                case 3: return [2 /*return*/];
            }
        });
    }); };
    var trendScores = isDemoMode
        ? [50, 65, 52, 90, 60, 75, 52, 86]
        : (((_e = (_d = (_c = s === null || s === void 0 ? void 0 : s.productivityStats) === null || _c === void 0 ? void 0 : _c.trend) === null || _d === void 0 ? void 0 : _d.scores) === null || _e === void 0 ? void 0 : _e.length)
            ? s.productivityStats.trend.scores
            : [0, 0, 0, 0, 0, 0, 0, 0]);
    var enforcementIcon = function (type) {
        if (type === "terminated")
            return { Icon: lucide_react_1.XCircle, color: "#ef4444" };
        if (type === "blocked")
            return { Icon: lucide_react_1.Ban, color: "#ef4444" };
        return { Icon: lucide_react_1.AlertTriangle, color: "#eab308" };
    };
    var titleLines = (0, react_1.useMemo)(function () {
        var _a;
        var t = (_a = current === null || current === void 0 ? void 0 : current.title) !== null && _a !== void 0 ? _a : "No Active Session";
        var words = t.toUpperCase().split(" ");
        if (words.length <= 2)
            return [t.toUpperCase()];
        var mid = Math.ceil(words.length / 2);
        return [words.slice(0, mid).join(" "), words.slice(mid).join(" ")];
    }, [current === null || current === void 0 ? void 0 : current.title]);
    var filteredResources = (0, react_1.useMemo)(function () {
        if (!(s === null || s === void 0 ? void 0 : s.recommendedResources))
            return [];
        return s.recommendedResources.filter(function (r) {
            var t = r.resourceType.toLowerCase();
            if (resourceTab === "apps")
                return t.includes("ide") || t.includes("code") || t.includes("toolchain") || t.includes("browser");
            if (resourceTab === "websites")
                return t.includes("website") || t.includes("url") || t.includes("doc") || t.includes("github") || t.includes("stackoverflow");
            if (resourceTab === "videos")
                return t.includes("youtube") || t.includes("video") || t.includes("learn") || t.includes("course");
            return true;
        });
    }, [s === null || s === void 0 ? void 0 : s.recommendedResources, resourceTab]);
    var zeroState = !isDemoMode && (!s || (s.focusScore === 0 && !((_f = s.sessionItems) === null || _f === void 0 ? void 0 : _f.length) && !((_g = s.upcomingSchedule) === null || _g === void 0 ? void 0 : _g.length)));
    var dAnim = prefs.globalMotion && prefs.dashboardMotion ? "show" : "static";
    if (loading && !s) {
        return ((0, jsx_runtime_1.jsx)("div", { style: { display: "flex", alignItems: "center", justifyContent: "center", height: "100%", color: "var(--text-muted, #64748b)" }, children: "Loading dashboard\u2026" }));
    }
    var hoverCard = function (e, enter) {
        var el = e.currentTarget;
        if (enter) {
            el.style.borderColor = "rgba(6,182,212,0.32)";
            el.style.boxShadow = "0 10px 40px rgba(0,0,0,0.35), 0 0 16px rgba(6,182,212,0.08), inset 0 1px 0 rgba(255,255,255,0.08)";
            el.style.transform = "translateY(-1px)";
        }
        else {
            el.style.borderColor = "rgba(6,182,212,0.18)";
            el.style.boxShadow = "0 8px 32px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.06)";
            el.style.transform = "translateY(0)";
        }
    };
    return ((0, jsx_runtime_1.jsxs)(framer_motion_1.motion.div, { variants: containerVariants, initial: dAnim === "show" ? "hidden" : false, animate: dAnim, style: { display: "flex", flexDirection: "column", gap: 12, height: "100%", overflow: "hidden", justifyContent: "space-between" }, children: [actionMsg && ((0, jsx_runtime_1.jsx)("div", { style: {
                    padding: "8px 16px", borderRadius: 10,
                    background: "rgba(6,182,212,0.1)", border: "1px solid rgba(6,182,212,0.3)",
                    color: "#06b6d4", fontSize: 12, fontWeight: 600,
                    animation: "fade-in-up 0.3s ease",
                }, children: actionMsg })), (0, jsx_runtime_1.jsxs)("div", { style: { display: "grid", gridTemplateColumns: "repeat(12, 1fr)", gap: 12, minHeight: 0 }, children: [(0, jsx_runtime_1.jsxs)("div", { style: { gridColumn: "span 3", display: "flex", flexDirection: "column", gap: 12, minHeight: 0 }, children: [(0, jsx_runtime_1.jsx)(framer_motion_1.motion.div, { variants: leftItemVariants, initial: "hidden", animate: "show", className: "dashboard-card", style: glassCard, onMouseEnter: function (e) { return hoverCard(e, true); }, onMouseLeave: function (e) { return hoverCard(e, false); }, children: (0, jsx_runtime_1.jsxs)("div", { style: { padding: 12 }, children: [(0, jsx_runtime_1.jsx)("div", { style: sectionHeader, children: "FOCUS SCORE" }), (0, jsx_runtime_1.jsx)("div", { style: { display: "flex", justifyContent: "center", position: "relative", marginTop: 20 }, children: (0, jsx_runtime_1.jsx)("div", { style: { position: "relative" }, children: (0, jsx_runtime_1.jsx)(shared_1.ArcGauge, { pct: zeroState ? 0 : ((_h = s === null || s === void 0 ? void 0 : s.focusScore) !== null && _h !== void 0 ? _h : 0), size: 180, stroke: 14, children: (0, jsx_runtime_1.jsxs)("div", { style: { textAlign: "center", transform: "translateY(10px)" }, children: [(0, jsx_runtime_1.jsx)("div", { style: {
                                                                    color: "var(--text-white, #fff)", fontSize: 36, fontWeight: 900,
                                                                    fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", textShadow: "0 0 20px #06b6d4",
                                                                    lineHeight: 1
                                                                }, children: zeroState ? 0 : ((_j = s === null || s === void 0 ? void 0 : s.focusScore) !== null && _j !== void 0 ? _j : 0) }), (0, jsx_runtime_1.jsx)("div", { style: { color: "#06b6d4", fontSize: 13, letterSpacing: "0.05em", fontWeight: 700, marginTop: 4 }, children: zeroState ? "No Data" : ((_k = s === null || s === void 0 ? void 0 : s.focusLabel) !== null && _k !== void 0 ? _k : "Optimal Focus") })] }) }) }) }), (0, jsx_runtime_1.jsx)("div", { style: { marginTop: 24, padding: "0 10px" }, children: (0, jsx_runtime_1.jsxs)("svg", { width: "100%", height: "24", viewBox: "0 0 200 24", preserveAspectRatio: "none", children: [(0, jsx_runtime_1.jsx)("defs", { children: (0, jsx_runtime_1.jsxs)("linearGradient", { id: "waveGrad", x1: "0%", y1: "0%", x2: "100%", y2: "0%", children: [(0, jsx_runtime_1.jsx)("stop", { offset: "0%", stopColor: "#22c55e" }), (0, jsx_runtime_1.jsx)("stop", { offset: "100%", stopColor: "#8b5cf6" })] }) }), (0, jsx_runtime_1.jsx)("path", { d: "M0 12 Q 25 0, 50 12 T 100 12 T 150 12 T 200 12", fill: "none", stroke: "url(#waveGrad)", strokeWidth: "2", strokeLinecap: "round" })] }) }), (0, jsx_runtime_1.jsx)("p", { style: {
                                                color: "var(--text-muted, #94a3b8)", fontSize: 12, textAlign: "center", marginTop: 12, letterSpacing: "0.02em",
                                            }, children: zeroState ? "No sessions recorded yet" : ((_l = s === null || s === void 0 ? void 0 : s.focusMessage) !== null && _l !== void 0 ? _l : "Keep going! You are doing awesome.") })] }) }), (0, jsx_runtime_1.jsx)(framer_motion_1.motion.div, { variants: leftItemVariants, initial: "hidden", animate: "show", className: "dashboard-card", style: glassCard, onMouseEnter: function (e) { return hoverCard(e, true); }, onMouseLeave: function (e) { return hoverCard(e, false); }, children: (0, jsx_runtime_1.jsxs)("div", { style: { padding: 12 }, children: [(0, jsx_runtime_1.jsx)("div", { style: sectionHeader, children: "RESUME PREVIOUS SESSION" }), (0, jsx_runtime_1.jsxs)("div", { style: { display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap", paddingBottom: 6 }, children: [(zeroState ? [] : ((_o = (_m = s === null || s === void 0 ? void 0 : s.sessionItems) !== null && _m !== void 0 ? _m : s === null || s === void 0 ? void 0 : s.recommendedResources) !== null && _o !== void 0 ? _o : [])).slice(0, 8).map(function (item, i) {
                                                    var _a = resourceIcon(item.resourceType), Icon = _a.Icon, color = _a.color;
                                                    return ((0, jsx_runtime_1.jsx)("div", { title: item.label, className: "resource-card", onClick: handleResume, style: {
                                                            width: 38, height: 38, borderRadius: 10, background: "".concat(color, "15"),
                                                            border: "1px solid ".concat(color, "30"), display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer",
                                                            transition: "all 0.2s ease"
                                                        }, children: (0, jsx_runtime_1.jsx)(Icon, { size: 20, color: color }) }, i));
                                                }), zeroState && ((0, jsx_runtime_1.jsx)("div", { style: { color: "var(--text-muted, #475569)", fontSize: 12, width: "100%", textAlign: "center", padding: "12px 0" }, children: "No previous sessions" }))] }), (0, jsx_runtime_1.jsxs)("button", { onClick: function () { return void handleResume(); }, className: "glow-cyan", style: {
                                                width: "100%", marginTop: 10, padding: "9px 0",
                                                background: "linear-gradient(135deg, rgba(6,182,212,0.25), rgba(139,92,246,0.15))",
                                                border: "1px solid rgba(6,182,212,0.4)", borderRadius: 10,
                                                color: "#06b6d4", fontSize: 13, fontWeight: 700, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                                                letterSpacing: "0.08em", cursor: "pointer",
                                                display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
                                            }, children: [(0, jsx_runtime_1.jsx)(lucide_react_1.Play, { size: 13, fill: "#06b6d4" }), " Resume Workspace"] })] }) })] }), (0, jsx_runtime_1.jsx)("div", { style: { gridColumn: "span 5", display: "flex", justifyContent: "center", alignItems: "center", minHeight: 0 }, children: (0, jsx_runtime_1.jsx)(framer_motion_1.motion.div, { variants: centerTimerVariants, style: {
                                width: "100%",
                                minHeight: 0,
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                background: "transparent",
                                border: "none",
                                boxShadow: "none",
                                padding: 0,
                            }, className: "timer-ring-active", children: (0, jsx_runtime_1.jsxs)("div", { className: "timer-orbit-wrap", children: [(0, jsx_runtime_1.jsx)("div", { className: "timer-orbit-outer" }), (0, jsx_runtime_1.jsx)("div", { className: "timer-orbit", children: (0, jsx_runtime_1.jsx)("span", { className: "timer-orbit-dot" }) }), (0, jsx_runtime_1.jsxs)("div", { className: "timer-orbit-inner", children: [(0, jsx_runtime_1.jsx)("div", { className: "timer-label", children: "CURRENT TASK" }), (0, jsx_runtime_1.jsx)("div", { className: "timer-title", children: zeroState ? ((0, jsx_runtime_1.jsxs)(jsx_runtime_1.Fragment, { children: [(0, jsx_runtime_1.jsx)("span", { children: "NO ACTIVE" }), (0, jsx_runtime_1.jsx)("br", {}), (0, jsx_runtime_1.jsx)("span", { children: "SESSION" })] })) : (titleLines.map(function (line, i) { return ((0, jsx_runtime_1.jsxs)("span", { children: [line, (0, jsx_runtime_1.jsx)("br", {})] }, i)); })) }), (0, jsx_runtime_1.jsxs)("div", { className: "timer-mode", style: { display: "flex", alignItems: "center", gap: 6 }, children: [(0, jsx_runtime_1.jsx)(lucide_react_1.Zap, { size: 12, fill: !zeroState && (current === null || current === void 0 ? void 0 : current.isActive) ? "#22d3ee" : "#94a3b8" }), zeroState ? "STANDBY" : ((_p = current === null || current === void 0 ? void 0 : current.modeLabel) !== null && _p !== void 0 ? _p : "DEEP WORK MODE")] }), (0, jsx_runtime_1.jsx)("div", { className: "timer-value", children: zeroState ? "00:00:00" : timerDisplay }), (0, jsx_runtime_1.jsx)("button", { className: "timer-play", onClick: function () { return void handlePlayPause(); }, children: isPlaying ? (0, jsx_runtime_1.jsx)(lucide_react_1.Pause, { size: 20, color: "#fff", fill: "#fff" }) : (0, jsx_runtime_1.jsx)(lucide_react_1.Play, { size: 20, color: "#fff", fill: "#fff" }) })] })] }) }) }), (0, jsx_runtime_1.jsxs)("div", { style: { gridColumn: "span 4", display: "flex", flexDirection: "column", gap: 12, minHeight: 0 }, children: [(0, jsx_runtime_1.jsx)(framer_motion_1.motion.div, { variants: rightItemVariants, initial: "hidden", animate: "show", className: "dashboard-card", style: glassCard, onMouseEnter: function (e) { return hoverCard(e, true); }, onMouseLeave: function (e) { return hoverCard(e, false); }, children: (0, jsx_runtime_1.jsxs)("div", { style: { padding: 12 }, children: [(0, jsx_runtime_1.jsxs)("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center" }, children: [(0, jsx_runtime_1.jsx)("div", { style: sectionHeader, children: "UPCOMING SCHEDULE" }), (0, jsx_runtime_1.jsx)(lucide_react_1.Calendar, { size: 14, color: "#06b6d4" })] }), (0, jsx_runtime_1.jsxs)("div", { style: { display: "flex", flexDirection: "column", gap: 2, marginTop: 10 }, children: [(zeroState ? [] : (_q = s === null || s === void 0 ? void 0 : s.upcomingSchedule) !== null && _q !== void 0 ? _q : [])
                                                    .filter(function (item) { return item.status !== "completed"; })
                                                    .slice(0, 2)
                                                    .map(function (item, i) {
                                                    var isCurrent = item.status === "current" || item.status === "in_progress";
                                                    var isNext = item.status === "next";
                                                    return ((0, jsx_runtime_1.jsx)("div", { style: {
                                                            padding: "10px 10px", borderRadius: 8, marginBottom: 4,
                                                            background: isCurrent ? "rgba(6,182,212,0.08)" : isNext ? "rgba(139,92,246,0.06)" : "transparent",
                                                            borderLeft: "2px solid ".concat(isCurrent ? "#06b6d4" : isNext ? "#8b5cf6" : "transparent"),
                                                        }, children: (0, jsx_runtime_1.jsxs)("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "flex-start" }, children: [(0, jsx_runtime_1.jsxs)("div", { children: [isCurrent && ((0, jsx_runtime_1.jsxs)("div", { style: { display: "flex", alignItems: "center", gap: 5, marginBottom: 3 }, children: [(0, jsx_runtime_1.jsx)(shared_1.PulseDot, { color: "#22c55e" }), (0, jsx_runtime_1.jsx)("span", { style: { color: "#22c55e", fontSize: 10, letterSpacing: "0.1em", fontWeight: 700 }, children: "Current" })] })), isNext && (0, jsx_runtime_1.jsx)("div", { style: { color: "#8b5cf6", fontSize: 10, letterSpacing: "0.1em", fontWeight: 700, marginBottom: 3 }, children: "Next" }), (0, jsx_runtime_1.jsx)("div", { style: { color: isCurrent ? "#fff" : "#cbd5e1", fontSize: 13, fontWeight: 700 }, children: item.task }), (0, jsx_runtime_1.jsx)("div", { style: { color: "var(--text-muted, #475569)", fontSize: 10, marginTop: 2 }, children: item.time })] }), item.remaining && ((0, jsx_runtime_1.jsxs)("div", { style: { textAlign: "right" }, children: [(0, jsx_runtime_1.jsx)("div", { style: { color: "#06b6d4", fontSize: 12, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", fontWeight: 700 }, children: item.remaining }), (0, jsx_runtime_1.jsx)("div", { style: { color: "var(--text-muted, #475569)", fontSize: 9, letterSpacing: "0.08em" }, children: "remaining" })] }))] }) }, i));
                                                }), zeroState && ((0, jsx_runtime_1.jsx)("div", { style: { color: "var(--text-muted, #475569)", fontSize: 12, textAlign: "center", padding: 16 }, children: "No schedule yet \u2014 generate one in Schedule view" }))] }), (0, jsx_runtime_1.jsxs)("button", { className: "sdes-btn-ghost", style: { width: "100%", marginTop: 8 }, onClick: function () { return onNavigate === null || onNavigate === void 0 ? void 0 : onNavigate("Schedule"); }, children: ["View Full Schedule ", (0, jsx_runtime_1.jsx)(lucide_react_1.ArrowRight, { size: 12 })] })] }) }), (0, jsx_runtime_1.jsx)(framer_motion_1.motion.div, { variants: rightItemVariants, initial: "hidden", animate: "show", className: "dashboard-card", style: __assign(__assign({}, glassCard), { cursor: "pointer" }), onClick: function () { return void handleOptimizeMemory(); }, onMouseEnter: function (e) { return hoverCard(e, true); }, onMouseLeave: function (e) { return hoverCard(e, false); }, children: (0, jsx_runtime_1.jsxs)("div", { style: { padding: 12 }, children: [(0, jsx_runtime_1.jsxs)("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center" }, children: [(0, jsx_runtime_1.jsxs)("div", { style: { display: "flex", alignItems: "center", gap: 7 }, children: [(0, jsx_runtime_1.jsx)(lucide_react_1.Cpu, { size: 13, color: "#06b6d4" }), (0, jsx_runtime_1.jsx)("span", { style: sectionHeader, children: "PC HEALTH" })] }), (0, jsx_runtime_1.jsxs)("div", { style: { display: "flex", alignItems: "center", gap: 6 }, children: [(0, jsx_runtime_1.jsx)("span", { style: {
                                                                color: refreshingHealth ? "#06b6d4" : "#475569", fontSize: 10, fontWeight: 700,
                                                                animation: refreshingHealth ? "spin 1s linear infinite" : "none",
                                                                display: "inline-block",
                                                            }, children: (0, jsx_runtime_1.jsx)(lucide_react_1.RefreshCw, { size: 12 }) }), (0, jsx_runtime_1.jsx)("span", { style: { color: "var(--text-muted, #475569)", fontSize: 10 }, children: refreshingHealth ? "Refreshing..." : ((h === null || h === void 0 ? void 0 : h.lastCheckedAt) ? new Date(h.lastCheckedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—") })] })] }), (0, jsx_runtime_1.jsxs)("div", { style: { display: "flex", justifyContent: "space-around", marginTop: 10, marginBottom: 10 }, children: [(0, jsx_runtime_1.jsx)(shared_1.HealthRing, { pct: h ? Math.round(h.cpuUsagePercent) : 0, label: "CPU", color: "#06b6d4" }), (0, jsx_runtime_1.jsx)(shared_1.HealthRing, { pct: h ? Math.round(h.memoryUsedPercent) : 0, label: "RAM", color: "#8b5cf6" }), (0, jsx_runtime_1.jsx)(shared_1.HealthRing, { pct: h ? Math.round(h.diskUsagePercent) : 0, label: "DISK", color: "#a855f7" }), (0, jsx_runtime_1.jsxs)("div", { style: { display: "flex", flexDirection: "column", alignItems: "center", gap: 1 }, children: [(0, jsx_runtime_1.jsx)(shared_1.Ring, { pct: 100, size: 72, stroke: 6, color: uptimeColor, glow: uptimeColor, bg: "#1e293b", children: (0, jsx_runtime_1.jsx)("span", { style: { color: uptimeColor, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", fontSize: 10, fontWeight: 700 }, children: (_r = h === null || h === void 0 ? void 0 : h.uptimeLabel) !== null && _r !== void 0 ? _r : "—" }) }), (0, jsx_runtime_1.jsx)("span", { style: { color: "var(--text-secondary, #94a3b8)", fontSize: 11, letterSpacing: "0.08em" }, children: "UPTIME" })] })] }), (!h || h.memoryUsedPercent >= 75) && ((0, jsx_runtime_1.jsxs)("div", { style: {
                                                display: "flex", alignItems: "center", gap: 8, padding: "10px 12px", borderRadius: 8,
                                                background: "rgba(234,179,8,0.08)", border: "1px solid rgba(234,179,8,0.2)",
                                            }, children: [(0, jsx_runtime_1.jsx)(lucide_react_1.AlertTriangle, { size: 14, color: "#eab308", style: { flexShrink: 0 } }), (0, jsx_runtime_1.jsxs)("div", { style: { flex: 1 }, children: [(0, jsx_runtime_1.jsx)("div", { style: { color: "#fde047", fontSize: 11, fontWeight: 700 }, children: !h ? "No health data available" : "High memory usage detected." }), (0, jsx_runtime_1.jsx)("div", { style: { color: "#a16207", fontSize: 10 }, children: !h ? "System monitoring will appear here" : "Consider closing unnecessary apps." })] }), (0, jsx_runtime_1.jsx)("button", { onClick: function () { return void handleOptimizeMemory(); }, style: {
                                                        padding: "6px 12px", borderRadius: 8,
                                                        background: "rgba(234,179,8,0.15)", border: "1px solid rgba(234,179,8,0.3)",
                                                        color: "#eab308", fontSize: 11, fontWeight: 700, cursor: "pointer",
                                                        fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.04em",
                                                        transition: "all 0.2s",
                                                    }, onMouseEnter: function (e) { e.currentTarget.style.background = "rgba(234,179,8,0.25)"; }, onMouseLeave: function (e) { e.currentTarget.style.background = "rgba(234,179,8,0.15)"; }, children: "Optimize Now" })] }))] }) })] })] }), (0, jsx_runtime_1.jsxs)("div", { style: { display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 12 }, children: [(0, jsx_runtime_1.jsx)(framer_motion_1.motion.div, { variants: bottomItemVariants, initial: "hidden", animate: "show", className: "dashboard-card", style: __assign(__assign({}, glassCard), { gridColumn: "span 2", display: "flex", flexDirection: "column" }), onMouseEnter: function (e) { return hoverCard(e, true); }, onMouseLeave: function (e) { return hoverCard(e, false); }, children: (0, jsx_runtime_1.jsxs)("div", { style: { padding: 14 }, children: [(0, jsx_runtime_1.jsxs)("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center" }, children: [(0, jsx_runtime_1.jsx)("div", { style: sectionHeader, children: "PRODUCTIVITY TREND" }), (0, jsx_runtime_1.jsxs)("select", { value: trendPeriod, onChange: function (e) { return setTrendPeriod(e.target.value); }, style: {
                                                background: "rgba(8,12,24,0.15)", border: "1px solid rgba(6,182,212,0.18)",
                                                borderRadius: 6, padding: "3px 8px", color: "var(--text-secondary, #94a3b8)", fontSize: 10,
                                                fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", fontWeight: 600, cursor: "pointer",
                                                outline: "none",
                                            }, children: [(0, jsx_runtime_1.jsx)("option", { children: "7 Days" }), (0, jsx_runtime_1.jsx)("option", { children: "30 Days" }), (0, jsx_runtime_1.jsx)("option", { children: "90 Days" })] })] }), (0, jsx_runtime_1.jsx)("div", { style: { marginTop: 16 }, children: (0, jsx_runtime_1.jsx)(shared_1.ProductivityChart, { data: zeroState ? [0, 0, 0, 0, 0, 0, 0, 0] : trendScores }) }), (0, jsx_runtime_1.jsx)("div", { style: { display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 10, marginTop: 16 }, children: [
                                        {
                                            label: "Avg Focus Score",
                                            value: zeroState ? 0 : ((_t = (_s = s === null || s === void 0 ? void 0 : s.productivityStats) === null || _s === void 0 ? void 0 : _s.avgFocusScore) !== null && _t !== void 0 ? _t : 82),
                                        },
                                        {
                                            label: "Total Focus Time",
                                            value: zeroState ? "0h 0m" : ((_v = (_u = s === null || s === void 0 ? void 0 : s.productivityStats) === null || _u === void 0 ? void 0 : _u.totalFocusTime) !== null && _v !== void 0 ? _v : "32h 45m"),
                                        },
                                        {
                                            label: "Tasks Completed",
                                            value: zeroState ? 0 : ((_x = (_w = s === null || s === void 0 ? void 0 : s.productivityStats) === null || _w === void 0 ? void 0 : _w.tasksCompleted) !== null && _x !== void 0 ? _x : 26),
                                        },
                                        {
                                            label: "Violations",
                                            value: zeroState ? 0 : ((_z = (_y = s === null || s === void 0 ? void 0 : s.productivityStats) === null || _y === void 0 ? void 0 : _y.violationsToday) !== null && _z !== void 0 ? _z : 3),
                                        },
                                    ].map(function (stat, i) { return ((0, jsx_runtime_1.jsxs)("div", { style: { display: "flex", flexDirection: "column" }, children: [(0, jsx_runtime_1.jsx)("div", { style: { color: "var(--text-muted, #94a3b8)", fontSize: 10, letterSpacing: "0.02em", marginBottom: 6 }, children: stat.label }), (0, jsx_runtime_1.jsx)("div", { style: { display: "flex", alignItems: "baseline", gap: 8 }, children: (0, jsx_runtime_1.jsx)("div", { style: { color: "var(--text-white, #fff)", fontSize: 20, fontWeight: 700, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }, children: stat.value }) })] }, i)); }) })] }) }), (0, jsx_runtime_1.jsx)(framer_motion_1.motion.div, { variants: bottomItemVariants, initial: "hidden", animate: "show", className: "dashboard-card", style: __assign(__assign({}, glassCard), { gridColumn: "span 1", aspectRatio: "1 / 1", overflow: "hidden", display: "flex", flexDirection: "column" }), onMouseEnter: function (e) { return hoverCard(e, true); }, onMouseLeave: function (e) { return hoverCard(e, false); }, children: (0, jsx_runtime_1.jsxs)("div", { style: { padding: 14 }, children: [(0, jsx_runtime_1.jsxs)("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center" }, children: [(0, jsx_runtime_1.jsx)("div", { style: sectionHeader, children: "ENFORCEMENT LOG" }), (0, jsx_runtime_1.jsx)("button", { onClick: function () { return onNavigate === null || onNavigate === void 0 ? void 0 : onNavigate("Enforcement"); }, style: {
                                                background: "none", border: "none", color: "#06b6d4", fontSize: 10,
                                                fontWeight: 700, cursor: "pointer", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                                                letterSpacing: "0.06em",
                                            }, children: "View All" })] }), (0, jsx_runtime_1.jsx)("div", { style: { display: "flex", flexDirection: "column", gap: 2, marginTop: 8 }, children: v.length === 0 ? ((0, jsx_runtime_1.jsx)("div", { style: { color: "var(--text-muted, #475569)", fontSize: 12, textAlign: "center", padding: 20 }, children: zeroState ? "No violations recorded" : "All clear — no violations" })) : v.slice(0, 4).map(function (item, i) {
                                        var _a = enforcementIcon(item.type), Icon = _a.Icon, color = _a.color;
                                        return ((0, jsx_runtime_1.jsxs)("div", { className: "enforce-row", style: {
                                                display: "flex", alignItems: "center", gap: 12, padding: "6px 4px"
                                            }, children: [(0, jsx_runtime_1.jsx)("div", { style: {
                                                        width: 32, height: 32, borderRadius: 8, background: "".concat(color, "15"),
                                                        display: "flex", alignItems: "center", justifyContent: "center"
                                                    }, children: (0, jsx_runtime_1.jsx)(Icon, { size: 16, color: color }) }), (0, jsx_runtime_1.jsxs)("div", { style: { flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 2 }, children: [(0, jsx_runtime_1.jsx)("div", { style: { color: "var(--text-primary, #e2e8f0)", fontSize: 12, fontWeight: 700 }, children: item.type.charAt(0).toUpperCase() + item.type.slice(1) }), (0, jsx_runtime_1.jsx)("div", { style: { color: "var(--text-muted, #94a3b8)", fontSize: 10, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }, children: item.site || item.label })] }), (0, jsx_runtime_1.jsx)("span", { style: { color: "var(--text-muted, #94a3b8)", fontSize: 10 }, children: item.time })] }, i));
                                    }) })] }) }), (0, jsx_runtime_1.jsx)(framer_motion_1.motion.div, { variants: bottomItemVariants, initial: "hidden", animate: "show", className: "dashboard-card", style: __assign(__assign({}, glassCard), { gridColumn: "span 1", aspectRatio: "1 / 1", overflow: "hidden", display: "flex", flexDirection: "column" }), onMouseEnter: function (e) { return hoverCard(e, true); }, onMouseLeave: function (e) { return hoverCard(e, false); }, children: (0, jsx_runtime_1.jsxs)("div", { style: { padding: 14 }, children: [(0, jsx_runtime_1.jsx)("div", { style: sectionHeader, children: "RECOMMENDED RESOURCES" }), (0, jsx_runtime_1.jsx)("div", { style: { display: "flex", gap: 4, marginTop: 8, marginBottom: 10 }, children: ["apps", "websites", "videos"].map(function (tab) { return ((0, jsx_runtime_1.jsx)("button", { className: "sdes-tab ".concat(resourceTab === tab ? "active" : ""), onClick: function () { return setResourceTab(tab); }, style: { flex: 1, padding: "5px 0", fontSize: 10 }, children: tab.charAt(0).toUpperCase() + tab.slice(1) }, tab)); }) }), (0, jsx_runtime_1.jsxs)("div", { style: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }, children: [(isDemoMode && resourceTab === "apps" && filteredResources.length === 0 ? [
                                            { label: "VS Code", Icon: lucide_react_1.Code2, color: "#3b82f6" },
                                            { label: "Jupyter", Icon: lucide_react_1.Terminal, color: "#f97316" },
                                            { label: "PyCharm", Icon: lucide_react_1.Code2, color: "#10b981" },
                                            { label: "Anaconda", Icon: lucide_react_1.Activity, color: "#84cc16" },
                                        ] : []).map(function (res, i) { return ((0, jsx_runtime_1.jsxs)("div", { className: "resource-card", style: {
                                                display: "flex", flexDirection: "column", alignItems: "center", gap: 6,
                                                padding: "14px 8px", borderRadius: 10,
                                                background: "transparent", cursor: "pointer",
                                            }, children: [(0, jsx_runtime_1.jsx)("div", { style: {
                                                        width: 42, height: 42, borderRadius: 10, background: "".concat(res.color, "18"),
                                                        display: "flex", alignItems: "center", justifyContent: "center",
                                                    }, children: (0, jsx_runtime_1.jsx)(res.Icon, { size: 22, color: res.color }) }), (0, jsx_runtime_1.jsx)("span", { style: { color: "var(--text-primary, #e2e8f0)", fontSize: 10, fontWeight: 600, textAlign: "center" }, children: res.label })] }, "demo-".concat(i))); }), (!isDemoMode && !zeroState && filteredResources.length > 0) && filteredResources.slice(0, 4).map(function (res, i) {
                                            var _a = resourceIcon(res.resourceType), Icon = _a.Icon, color = _a.color;
                                            return ((0, jsx_runtime_1.jsxs)("div", { className: "resource-card", style: {
                                                    display: "flex", flexDirection: "column", alignItems: "center", gap: 6,
                                                    padding: "14px 8px", borderRadius: 10,
                                                    background: "transparent", cursor: "pointer",
                                                }, children: [(0, jsx_runtime_1.jsx)("div", { style: {
                                                            width: 42, height: 42, borderRadius: 10, background: "".concat(color, "18"),
                                                            display: "flex", alignItems: "center", justifyContent: "center",
                                                        }, children: (0, jsx_runtime_1.jsx)(Icon, { size: 22, color: color }) }), (0, jsx_runtime_1.jsx)("span", { style: { color: "var(--text-primary, #e2e8f0)", fontSize: 10, fontWeight: 600, textAlign: "center" }, children: res.label })] }, i));
                                        }), ((zeroState && !isDemoMode) || (!isDemoMode && filteredResources.length === 0)) && ((0, jsx_runtime_1.jsx)("div", { style: { gridColumn: "1 / -1", color: "var(--text-muted, #475569)", fontSize: 12, textAlign: "center", padding: 20 }, children: zeroState ? "No resources available" : "No ".concat(resourceTab, " found") }))] }), (0, jsx_runtime_1.jsxs)("button", { className: "sdes-btn-ghost", style: { width: "100%", marginTop: 8 }, onClick: function () { return onNavigate === null || onNavigate === void 0 ? void 0 : onNavigate("AI Assignment"); }, children: ["Explore All Resources ", (0, jsx_runtime_1.jsx)(lucide_react_1.ArrowRight, { size: 12 })] })] }) }), (0, jsx_runtime_1.jsx)(framer_motion_1.motion.div, { variants: bottomItemVariants, initial: "hidden", animate: "show", className: "dashboard-card", style: __assign(__assign({}, glassCard), { gridColumn: "span 1", aspectRatio: "1 / 1", overflow: "hidden", display: "flex", flexDirection: "column" }), onMouseEnter: function (e) { return hoverCard(e, true); }, onMouseLeave: function (e) { return hoverCard(e, false); }, children: (0, jsx_runtime_1.jsxs)("div", { style: { padding: 14 }, children: [(0, jsx_runtime_1.jsx)("div", { style: sectionHeader, children: "TODAY'S MISSION" }), (0, jsx_runtime_1.jsx)("div", { style: { display: "flex", justifyContent: "center", marginTop: 8, marginBottom: 10 }, children: (0, jsx_runtime_1.jsx)(shared_1.Ring, { pct: zeroState ? 0 : ((_1 = (_0 = s === null || s === void 0 ? void 0 : s.todayMission) === null || _0 === void 0 ? void 0 : _0.percentComplete) !== null && _1 !== void 0 ? _1 : 0), size: 100, stroke: 8, color: "#06b6d4", glow: "#06b6d4", bg: "rgba(6,182,212,0.08)", children: (0, jsx_runtime_1.jsxs)("div", { style: { textAlign: "center" }, children: [(0, jsx_runtime_1.jsxs)("div", { style: { color: "var(--text-white, #fff)", fontSize: 22, fontWeight: 900, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }, children: [zeroState ? 0 : ((_3 = (_2 = s === null || s === void 0 ? void 0 : s.todayMission) === null || _2 === void 0 ? void 0 : _2.percentComplete) !== null && _3 !== void 0 ? _3 : 0), "%"] }), (0, jsx_runtime_1.jsx)("div", { style: { color: "#06b6d4", fontSize: 8, letterSpacing: "0.1em", fontWeight: 700 }, children: "COMPLETE" })] }) }) }), (0, jsx_runtime_1.jsxs)("div", { style: { display: "flex", flexDirection: "column", gap: 6 }, children: [(isDemoMode && (!((_4 = s === null || s === void 0 ? void 0 : s.todayMission) === null || _4 === void 0 ? void 0 : _4.missions) || s.todayMission.missions.length === 0) ? [
                                            { label: "Python Programming", done: true },
                                            { label: "DSA - Arrays & Strings", done: true },
                                            { label: "Machine Learning Basics", done: false },
                                        ] : (zeroState ? [] : (_6 = (_5 = s === null || s === void 0 ? void 0 : s.todayMission) === null || _5 === void 0 ? void 0 : _5.missions) !== null && _6 !== void 0 ? _6 : [])).map(function (m, i) { return ((0, jsx_runtime_1.jsxs)("div", { style: { display: "flex", alignItems: "center", gap: 8, padding: "4px 0" }, children: [m.done
                                                    ? (0, jsx_runtime_1.jsx)(lucide_react_1.CheckCircle, { size: 14, color: "#22c55e" })
                                                    : (0, jsx_runtime_1.jsx)(lucide_react_1.Circle, { size: 14, color: "#334155" }), (0, jsx_runtime_1.jsx)("span", { style: {
                                                        color: m.done ? "#94a3b8" : "#e2e8f0",
                                                        fontSize: 12, fontWeight: 600,
                                                    }, children: m.label })] }, i)); }), zeroState && ((0, jsx_runtime_1.jsx)("div", { style: { color: "var(--text-muted, #475569)", fontSize: 12, textAlign: "center", padding: 8 }, children: "No missions for today" }))] }), !zeroState && (s === null || s === void 0 ? void 0 : s.missionEncouragement) && ((0, jsx_runtime_1.jsx)("div", { style: {
                                        marginTop: 12, padding: "8px 12px", borderRadius: 8,
                                        background: "rgba(34,197,94,0.06)", border: "1px solid rgba(34,197,94,0.15)",
                                    }, children: (0, jsx_runtime_1.jsxs)("div", { style: { display: "flex", alignItems: "center", gap: 6 }, children: [(0, jsx_runtime_1.jsx)(lucide_react_1.Star, { size: 12, color: "#22c55e" }), (0, jsx_runtime_1.jsx)("span", { style: { color: "#86efac", fontSize: 11, fontWeight: 600 }, children: s.missionEncouragement })] }) }))] }) })] }), showRestartPrompt && ((0, jsx_runtime_1.jsx)("div", { style: { position: "fixed", inset: 0, zIndex: 9999, background: "rgba(0,0,0,0.8)", display: "flex", alignItems: "center", justifyContent: "center" }, children: (0, jsx_runtime_1.jsxs)("div", { className: "dashboard-card", style: __assign(__assign({}, glassCard), { width: 400, padding: 24, textAlign: "center" }), children: [(0, jsx_runtime_1.jsx)(lucide_react_1.AlertTriangle, { size: 36, color: "#ef4444", style: { margin: "0 auto 16px auto" } }), (0, jsx_runtime_1.jsx)("h2", { style: { color: "var(--text-white, #fff)", marginBottom: 8, fontSize: 18, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }, children: "System Restart Recommended" }), (0, jsx_runtime_1.jsxs)("p", { style: { color: "var(--text-secondary, #94a3b8)", fontSize: 13, marginBottom: 24 }, children: ["Your laptop has been running for over ", restartLimit, " hours. Would you like to store your previous work and restart now?"] }), (0, jsx_runtime_1.jsxs)("div", { style: { display: "flex", gap: 12, justifyContent: "center" }, children: [(0, jsx_runtime_1.jsx)("button", { className: "sdes-btn-ghost", onClick: function () { return setShowRestartPrompt(false); }, style: { flex: 1, padding: "8px 16px", borderRadius: 8, fontSize: 12, fontWeight: 600 }, children: "Ignore" }), (0, jsx_runtime_1.jsx)("button", { onClick: function () { return __awaiter(_this, void 0, void 0, function () {
                                        var e_3;
                                        return __generator(this, function (_a) {
                                            switch (_a.label) {
                                                case 0:
                                                    setShowRestartPrompt(false);
                                                    flash("Saving workspace and restarting...");
                                                    _a.label = 1;
                                                case 1:
                                                    _a.trys.push([1, 3, , 4]);
                                                    return [4 /*yield*/, (0, core_1.invoke)("cmd_cache_and_restart", { cache: true })];
                                                case 2:
                                                    _a.sent();
                                                    return [3 /*break*/, 4];
                                                case 3:
                                                    e_3 = _a.sent();
                                                    flash("Error: " + e_3);
                                                    return [3 /*break*/, 4];
                                                case 4: return [2 /*return*/];
                                            }
                                        });
                                    }); }, style: { flex: 1, padding: "8px 16px", borderRadius: 8, background: "#ef4444", color: "var(--text-white, #fff)", fontSize: 12, fontWeight: 700, border: "none", cursor: "pointer" }, children: "Store & Restart" })] })] }) })), showCongrats && congratsData && ((0, jsx_runtime_1.jsxs)(framer_motion_1.motion.div, { initial: { opacity: 0, y: 50, scale: 0.95 }, animate: { opacity: 1, y: 0, scale: 1 }, exit: { opacity: 0, y: 50, scale: 0.95 }, style: __assign(__assign({ position: "fixed", bottom: 40, right: 40, zIndex: 9999 }, glassCard), { padding: "20px 24px", width: 340, display: "flex", flexDirection: "column", gap: 12, border: "1px solid rgba(34,197,94,0.3)", boxShadow: "0 12px 40px rgba(0,0,0,0.4), inset 0 1px 0 rgba(255,255,255,0.1)" }), children: [(0, jsx_runtime_1.jsxs)("div", { style: { display: "flex", alignItems: "center", gap: 12 }, children: [(0, jsx_runtime_1.jsx)("div", { style: {
                                    width: 40, height: 40, borderRadius: "50%",
                                    background: "rgba(34,197,94,0.15)",
                                    display: "flex", alignItems: "center", justifyContent: "center",
                                    boxShadow: "0 0 15px rgba(34,197,94,0.3)"
                                }, children: (0, jsx_runtime_1.jsx)(lucide_react_1.CheckCircle, { size: 22, color: "#4ade80" }) }), (0, jsx_runtime_1.jsxs)("div", { children: [(0, jsx_runtime_1.jsx)("div", { style: { color: "#4ade80", fontSize: 13, fontWeight: 800, letterSpacing: "0.05em", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }, children: "MISSION ACCOMPLISHED" }), (0, jsx_runtime_1.jsx)("div", { style: { color: "#f8fafc", fontSize: 16, fontWeight: 700 }, children: congratsData.completed })] })] }), (0, jsx_runtime_1.jsxs)("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", background: "rgba(255,255,255,0.03)", padding: "8px 12px", borderRadius: 8 }, children: [(0, jsx_runtime_1.jsx)("span", { style: { color: "var(--text-secondary, #94a3b8)", fontSize: 11, fontWeight: 600 }, children: "Focus Score Increased" }), (0, jsx_runtime_1.jsxs)("span", { style: { color: "#22d3ee", fontSize: 14, fontWeight: 800 }, children: ["+", congratsData.score] })] }), congratsData.next !== "No upcoming tasks" && ((0, jsx_runtime_1.jsxs)("div", { style: { display: "flex", alignItems: "center", gap: 8, marginTop: 4 }, children: [(0, jsx_runtime_1.jsx)(lucide_react_1.ArrowRight, { size: 14, color: "#8b5cf6" }), (0, jsx_runtime_1.jsxs)("span", { style: { color: "#cbd5e1", fontSize: 12 }, children: ["Next up: ", (0, jsx_runtime_1.jsx)("strong", { style: { color: "var(--text-white, #fff)" }, children: congratsData.next })] })] }))] }))] }));
}
