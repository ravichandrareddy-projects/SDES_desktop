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
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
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
exports.useAppTelemetry = useAppTelemetry;
exports.useDashboardTelemetry = useDashboardTelemetry;
var react_1 = require("react");
var event_1 = require("@tauri-apps/api/event");
var constants_1 = require("../lib/constants");
var tauriApi_1 = require("../lib/tauriApi");
var emptySummary = function () { return ({
    focusScore: 100,
    focusLabel: "Optimal Focus",
    focusMessage: "Generate a schedule to begin tracking.",
    currentTask: {
        title: "No Active Session",
        timeRange: null,
        status: "idle",
        mode: "idle",
        modeLabel: "IDLE",
        isActive: false,
        remainingSeconds: 0,
        totalSeconds: 0,
        progressPercent: 0,
        scheduleId: null,
    },
    nextTask: {
        title: "No Upcoming Task",
        startTime: null,
        timeRange: null,
        status: "none",
    },
    todayMissionStatus: 0,
    todayMission: {
        percentComplete: 0,
        plannedFocusMinutes: 0,
        completedFocusMinutes: 0,
        missions: [],
    },
    missionEncouragement: "Run system discovery and generate your AI schedule.",
    productivityStats: {
        avgFocusScore: 100,
        totalFocusTime: "0m",
        tasksCompleted: 0,
        violationsToday: 0,
        trend: { scores: [100, 100, 100, 100, 100, 100, 100], labels: [] },
    },
    sessionItems: [],
    recommendedResources: [],
    upcomingSchedule: [],
}); };
function useAppTelemetry() {
    var _this = this;
    var isTauri = (0, tauriApi_1.inTauriShell)();
    var _a = (0, react_1.useState)(isTauri), loading = _a[0], setLoading = _a[1];
    var _b = (0, react_1.useState)(null), error = _b[0], setError = _b[1];
    var _c = (0, react_1.useState)(isTauri ? null : emptySummary()), summary = _c[0], setSummary = _c[1];
    var _d = (0, react_1.useState)(null), analytics = _d[0], setAnalytics = _d[1];
    var _e = (0, react_1.useState)([]), violations = _e[0], setViolations = _e[1];
    var _f = (0, react_1.useState)(null), health = _f[0], setHealth = _f[1];
    var _g = (0, react_1.useState)(Math.round(constants_1.HEALTH_POLL_MS / 60000)), healthPollIntervalMinutes = _g[0], setHealthPollIntervalMinutes = _g[1];
    var _h = (0, react_1.useState)(5), healthPollMinMinutes = _h[0], setHealthPollMinMinutes = _h[1];
    var _j = (0, react_1.useState)(90), healthPollMaxMinutes = _j[0], setHealthPollMaxMinutes = _j[1];
    var _k = (0, react_1.useState)({
        active: false, processName: "", graceSeconds: 15, timeRemaining: 15,
    }), warningOverlay = _k[0], setWarningOverlay = _k[1];
    var _l = (0, react_1.useState)(false), focusSessionActive = _l[0], setFocusSessionActive = _l[1];
    var _m = (0, react_1.useState)(false), refreshingHealth = _m[0], setRefreshingHealth = _m[1];
    var mounted = (0, react_1.useRef)(true);
    var warningIntervalRef = (0, react_1.useRef)(null);
    var refreshHealth = (0, react_1.useCallback)(function () { return __awaiter(_this, void 0, void 0, function () {
        var nextHealth;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!(0, tauriApi_1.inTauriShell)())
                        return [2 /*return*/];
                    return [4 /*yield*/, (0, tauriApi_1.fetchSystemHealth)()];
                case 1:
                    nextHealth = _a.sent();
                    if (mounted.current)
                        setHealth(nextHealth);
                    return [2 /*return*/];
            }
        });
    }); }, []);
    var forceRefreshHealth = (0, react_1.useCallback)(function () { return __awaiter(_this, void 0, void 0, function () {
        var result, e_1;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!(0, tauriApi_1.inTauriShell)())
                        return [2 /*return*/];
                    setRefreshingHealth(true);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, 4, 5]);
                    return [4 /*yield*/, (0, tauriApi_1.forceSystemRefresh)()];
                case 2:
                    result = _a.sent();
                    if (mounted.current) {
                        setHealth({
                            cpuUsagePercent: result.cpuUsagePercent,
                            memoryUsedPercent: result.memoryUsedPercent,
                            memoryTotalBytes: result.memoryTotalBytes,
                            memoryUsedBytes: result.memoryUsedBytes,
                            diskUsagePercent: result.diskUsagePercent,
                            uptimeSeconds: result.uptimeSeconds,
                            uptimeLabel: result.uptimeLabel,
                            lastCheckedAt: result.lastCheckedAt,
                        });
                    }
                    return [3 /*break*/, 5];
                case 3:
                    e_1 = _a.sent();
                    console.error("Force system refresh failed:", e_1);
                    return [3 /*break*/, 5];
                case 4:
                    if (mounted.current)
                        setRefreshingHealth(false);
                    return [7 /*endfinally*/];
                case 5: return [2 /*return*/];
            }
        });
    }); }, []);
    var setHealthPollInterval = (0, react_1.useCallback)(function (minutes) { return __awaiter(_this, void 0, void 0, function () {
        var settings;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!(0, tauriApi_1.inTauriShell)())
                        return [2 /*return*/];
                    return [4 /*yield*/, (0, tauriApi_1.saveHealthPollInterval)(minutes)];
                case 1:
                    settings = _a.sent();
                    if (!mounted.current)
                        return [2 /*return*/];
                    setHealthPollIntervalMinutes(settings.intervalMinutes);
                    setHealthPollMinMinutes(settings.minMinutes);
                    setHealthPollMaxMinutes(settings.maxMinutes);
                    return [2 /*return*/];
            }
        });
    }); }, []);
    var refresh = (0, react_1.useCallback)(function () { return __awaiter(_this, void 0, void 0, function () {
        var _a, nextSummary, nextAnalytics, nextViolations, nextHealth, pollSettings, err_1;
        var _b, _c;
        return __generator(this, function (_d) {
            switch (_d.label) {
                case 0:
                    if (!(0, tauriApi_1.inTauriShell)()) {
                        setLoading(false);
                        setSummary(emptySummary());
                        setError("SDES requires the Tauri desktop app. Run: npm run tauri dev");
                        return [2 /*return*/];
                    }
                    _d.label = 1;
                case 1:
                    _d.trys.push([1, 3, 4, 5]);
                    return [4 /*yield*/, Promise.all([
                            (0, tauriApi_1.fetchDashboardSummary)(),
                            (0, tauriApi_1.fetchAnalyticsSummary)(),
                            (0, tauriApi_1.fetchRecentViolations)(12),
                            (0, tauriApi_1.fetchSystemHealth)(),
                            (0, tauriApi_1.fetchHealthPollSettings)(),
                        ])];
                case 2:
                    _a = _d.sent(), nextSummary = _a[0], nextAnalytics = _a[1], nextViolations = _a[2], nextHealth = _a[3], pollSettings = _a[4];
                    if (!mounted.current)
                        return [2 /*return*/];
                    setSummary(nextSummary);
                    setAnalytics(nextAnalytics);
                    setViolations(nextViolations);
                    setHealth(nextHealth);
                    setHealthPollIntervalMinutes(pollSettings.intervalMinutes);
                    setHealthPollMinMinutes(pollSettings.minMinutes);
                    setHealthPollMaxMinutes(pollSettings.maxMinutes);
                    setFocusSessionActive((_c = (_b = nextSummary.currentTask) === null || _b === void 0 ? void 0 : _b.isActive) !== null && _c !== void 0 ? _c : false);
                    setError(null);
                    return [3 /*break*/, 5];
                case 3:
                    err_1 = _d.sent();
                    if (!mounted.current)
                        return [2 /*return*/];
                    setError(err_1 instanceof Error ? err_1.message : String(err_1));
                    return [3 /*break*/, 5];
                case 4:
                    if (mounted.current)
                        setLoading(false);
                    return [7 /*endfinally*/];
                case 5: return [2 /*return*/];
            }
        });
    }); }, []);
    var runDiscovery = (0, react_1.useCallback)(function () { return __awaiter(_this, void 0, void 0, function () {
        var runSystemDiscovery, result;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4 /*yield*/, Promise.resolve().then(function () { return __importStar(require("../lib/tauriApi")); })];
                case 1:
                    runSystemDiscovery = (_a.sent()).runSystemDiscovery;
                    return [4 /*yield*/, runSystemDiscovery()];
                case 2:
                    result = _a.sent();
                    return [4 /*yield*/, refresh()];
                case 3:
                    _a.sent();
                    return [2 /*return*/, result.message];
            }
        });
    }); }, [refresh]);
    (0, react_1.useEffect)(function () {
        mounted.current = true;
        void refresh();
        if (!isTauri) {
            return function () {
                mounted.current = false;
            };
        }
        var unlistenHealth;
        var unlistenWarning;
        var unlistenViolation;
        var unlistenViolationSilent;
        var unlistenSessionStart;
        var unlistenSessionStop;
        void (0, event_1.listen)("pc-health-update", function (event) {
            if (!mounted.current)
                return;
            var payload = event.payload;
            setHealth(function (prev) {
                var _a, _b, _c, _d, _e, _f, _g;
                return ({
                    cpuUsagePercent: payload.cpuUsagePercent,
                    memoryUsedPercent: payload.memoryUsedPercent,
                    memoryTotalBytes: (_b = (_a = payload.memoryTotalBytes) !== null && _a !== void 0 ? _a : prev === null || prev === void 0 ? void 0 : prev.memoryTotalBytes) !== null && _b !== void 0 ? _b : 0,
                    memoryUsedBytes: (_d = (_c = payload.memoryUsedBytes) !== null && _c !== void 0 ? _c : prev === null || prev === void 0 ? void 0 : prev.memoryUsedBytes) !== null && _d !== void 0 ? _d : 0,
                    diskUsagePercent: (_e = prev === null || prev === void 0 ? void 0 : prev.diskUsagePercent) !== null && _e !== void 0 ? _e : 0,
                    uptimeSeconds: (_f = prev === null || prev === void 0 ? void 0 : prev.uptimeSeconds) !== null && _f !== void 0 ? _f : 0,
                    uptimeLabel: (_g = prev === null || prev === void 0 ? void 0 : prev.uptimeLabel) !== null && _g !== void 0 ? _g : "—",
                    lastCheckedAt: payload.lastCheckedAt,
                });
            });
        }).then(function (fn) {
            unlistenHealth = fn;
        });
        void (0, event_1.listen)("warning-animation", function (event) {
            var _a, _b;
            if (!mounted.current)
                return;
            var p = event.payload;
            var name = (_a = p.process_name) !== null && _a !== void 0 ? _a : "Unknown process";
            var secs = (_b = p.grace_seconds) !== null && _b !== void 0 ? _b : 15;
            if (warningIntervalRef.current) {
                window.clearInterval(warningIntervalRef.current);
                warningIntervalRef.current = null;
            }
            setWarningOverlay({ active: true, processName: name, graceSeconds: secs, timeRemaining: secs });
            warningIntervalRef.current = window.setInterval(function () {
                if (!mounted.current)
                    return;
                setWarningOverlay(function (prev) {
                    var next = prev.timeRemaining - 1;
                    if (next <= 0) {
                        if (warningIntervalRef.current) {
                            window.clearInterval(warningIntervalRef.current);
                            warningIntervalRef.current = null;
                        }
                        return __assign(__assign({}, prev), { timeRemaining: 0 });
                    }
                    return __assign(__assign({}, prev), { timeRemaining: next });
                });
            }, 1000);
        }).then(function (fn) {
            unlistenWarning = fn;
        });
        var clearOverlay = function () {
            if (warningIntervalRef.current) {
                window.clearInterval(warningIntervalRef.current);
                warningIntervalRef.current = null;
            }
            setWarningOverlay({ active: false, processName: "", graceSeconds: 15, timeRemaining: 15 });
        };
        void (0, event_1.listen)("enforcement-violation", function () {
            if (!mounted.current)
                return;
            clearOverlay();
            void (0, tauriApi_1.fetchRecentViolations)(12)
                .then(function (data) {
                if (mounted.current)
                    setViolations(data);
            })
                .catch(function () { return undefined; });
            void (0, tauriApi_1.fetchDashboardSummary)()
                .then(function (s) {
                if (mounted.current)
                    setSummary(s);
            })
                .catch(function () { return undefined; });
        }).then(function (fn) {
            unlistenViolation = fn;
        });
        void (0, event_1.listen)("enforcement-violation-silent", function () {
            if (!mounted.current)
                return;
            clearOverlay();
            void (0, tauriApi_1.fetchRecentViolations)(12)
                .then(function (data) {
                if (mounted.current)
                    setViolations(data);
            })
                .catch(function () { return undefined; });
            void (0, tauriApi_1.fetchDashboardSummary)()
                .then(function (s) {
                if (mounted.current)
                    setSummary(s);
            })
                .catch(function () { return undefined; });
        }).then(function (fn) {
            unlistenViolationSilent = fn;
        });
        void (0, event_1.listen)("focus-session-started", function () {
            if (mounted.current)
                setFocusSessionActive(true);
        }).then(function (fn) {
            unlistenSessionStart = fn;
        });
        void (0, event_1.listen)("focus-session-stopped", function () {
            if (mounted.current)
                setFocusSessionActive(false);
        }).then(function (fn) {
            unlistenSessionStop = fn;
        });
        var summaryTimer = window.setInterval(function () {
            void Promise.all([(0, tauriApi_1.fetchDashboardSummary)(), (0, tauriApi_1.fetchAnalyticsSummary)()])
                .then(function (_a) {
                var s = _a[0], a = _a[1];
                if (!mounted.current)
                    return;
                setSummary(s);
                setAnalytics(a);
            })
                .catch(function () { return undefined; });
        }, constants_1.TELEMETRY_POLL_MS);
        var violationsTimer = window.setInterval(function () {
            void (0, tauriApi_1.fetchRecentViolations)(12)
                .then(function (data) {
                if (mounted.current)
                    setViolations(data);
            })
                .catch(function () { return undefined; });
        }, constants_1.VIOLATIONS_POLL_MS);
        return function () {
            mounted.current = false;
            unlistenHealth === null || unlistenHealth === void 0 ? void 0 : unlistenHealth();
            unlistenWarning === null || unlistenWarning === void 0 ? void 0 : unlistenWarning();
            unlistenViolation === null || unlistenViolation === void 0 ? void 0 : unlistenViolation();
            unlistenViolationSilent === null || unlistenViolationSilent === void 0 ? void 0 : unlistenViolationSilent();
            unlistenSessionStart === null || unlistenSessionStart === void 0 ? void 0 : unlistenSessionStart();
            unlistenSessionStop === null || unlistenSessionStop === void 0 ? void 0 : unlistenSessionStop();
            window.clearInterval(summaryTimer);
            window.clearInterval(violationsTimer);
            if (warningIntervalRef.current) {
                window.clearInterval(warningIntervalRef.current);
            }
        };
    }, [isTauri, refresh]);
    (0, react_1.useEffect)(function () {
        if (!isTauri)
            return;
        var healthTimer = window.setInterval(function () {
            void refreshHealth().catch(function () { return undefined; });
        }, healthPollIntervalMinutes * 60000);
        return function () {
            window.clearInterval(healthTimer);
        };
    }, [isTauri, healthPollIntervalMinutes, refreshHealth]);
    return {
        loading: loading,
        error: error,
        isTauri: isTauri,
        summary: summary,
        analytics: analytics,
        violations: violations,
        health: health,
        healthPollIntervalMinutes: healthPollIntervalMinutes,
        healthPollMinMinutes: healthPollMinMinutes,
        healthPollMaxMinutes: healthPollMaxMinutes,
        warningOverlay: warningOverlay,
        focusSessionActive: focusSessionActive,
        refreshingHealth: refreshingHealth,
        refresh: refresh,
        refreshHealth: refreshHealth,
        forceRefreshHealth: forceRefreshHealth,
        setHealthPollInterval: setHealthPollInterval,
        runDiscovery: runDiscovery,
    };
}
/** @deprecated use useAppTelemetry */
function useDashboardTelemetry() {
    var telemetry = useAppTelemetry();
    return {
        loading: telemetry.loading,
        error: telemetry.error,
        isTauri: telemetry.isTauri,
        summary: telemetry.summary,
        violations: telemetry.violations,
        health: telemetry.health,
        refresh: telemetry.refresh,
    };
}
