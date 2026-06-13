"use strict";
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
exports.inTauriShell = exports.runningInTauri = exports.saveHealthPollInterval = exports.fetchHealthPollSettings = exports.fetchSystemHealth = exports.fetchRecentViolations = exports.fetchDashboardSummary = void 0;
exports.fetchInstalledApps = fetchInstalledApps;
exports.fetchAnalyticsSummary = fetchAnalyticsSummary;
exports.fetchDaySchedule = fetchDaySchedule;
exports.runSystemDiscovery = runSystemDiscovery;
exports.checkInitStatus = checkInitStatus;
exports.getSystemSettings = getSystemSettings;
exports.getLatestWorkspaceSnapshot = getLatestWorkspaceSnapshot;
exports.resumeWorkspace = resumeWorkspace;
exports.captureWorkspace = captureWorkspace;
exports.generateSchedule = generateSchedule;
exports.saveScheduleBlock = saveScheduleBlock;
exports.toggleAppWhitelist = toggleAppWhitelist;
exports.openResourcePath = openResourcePath;
exports.openWorkspaceResources = openWorkspaceResources;
exports.exportProductivityReport = exportProductivityReport;
exports.updateAppCategory = updateAppCategory;
exports.updateSystemSetting = updateSystemSetting;
exports.changePassword = changePassword;
exports.factoryReset = factoryReset;
exports.fetchActiveProcesses = fetchActiveProcesses;
exports.assessWorkspaceWithAI = assessWorkspaceWithAI;
exports.startFocusSession = startFocusSession;
exports.stopFocusSession = stopFocusSession;
exports.getFocusSessionStatus = getFocusSessionStatus;
exports.getFocusHistoryTrends = getFocusHistoryTrends;
exports.modifyFocusScore = modifyFocusScore;
exports.completeScheduleBlock = completeScheduleBlock;
exports.getSystemScanStats = getSystemScanStats;
exports.saveScheduleBulk = saveScheduleBulk;
exports.forceSystemRefresh = forceSystemRefresh;
exports.resumePreviousTask = resumePreviousTask;
exports.getMostRecentSession = getMostRecentSession;
exports.saveManualAssessment = saveManualAssessment;
exports.loadManualAssessment = loadManualAssessment;
exports.triggerEnforcementTest = triggerEnforcementTest;
exports.checkBrowserExtensionConnection = checkBrowserExtensionConnection;
var core_1 = require("@tauri-apps/api/core");
var plugin_opener_1 = require("@tauri-apps/plugin-opener");
var dashboard_1 = require("./dashboard");
Object.defineProperty(exports, "fetchDashboardSummary", { enumerable: true, get: function () { return dashboard_1.fetchDashboardSummary; } });
Object.defineProperty(exports, "fetchRecentViolations", { enumerable: true, get: function () { return dashboard_1.fetchRecentViolations; } });
Object.defineProperty(exports, "fetchSystemHealth", { enumerable: true, get: function () { return dashboard_1.fetchSystemHealth; } });
Object.defineProperty(exports, "fetchHealthPollSettings", { enumerable: true, get: function () { return dashboard_1.fetchHealthPollSettings; } });
Object.defineProperty(exports, "saveHealthPollInterval", { enumerable: true, get: function () { return dashboard_1.saveHealthPollInterval; } });
Object.defineProperty(exports, "runningInTauri", { enumerable: true, get: function () { return dashboard_1.runningInTauri; } });
Object.defineProperty(exports, "inTauriShell", { enumerable: true, get: function () { return dashboard_1.inTauriShell; } });
function fetchInstalledApps(search) {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            return [2 /*return*/, (0, core_1.invoke)("get_installed_apps", { search: search !== null && search !== void 0 ? search : null })];
        });
    });
}
function fetchAnalyticsSummary() {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            return [2 /*return*/, (0, core_1.invoke)("get_analytics_summary")];
        });
    });
}
function fetchDaySchedule() {
    return __awaiter(this, void 0, void 0, function () {
        var blocks;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4 /*yield*/, (0, core_1.invoke)("get_current_day_schedule")];
                case 1:
                    blocks = _a.sent();
                    return [2 /*return*/, (blocks || []).filter(function (b) { return b.status !== "deleted"; })];
            }
        });
    });
}
function runSystemDiscovery() {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            return [2 /*return*/, (0, core_1.invoke)("trigger_system_discovery")];
        });
    });
}
function checkInitStatus() {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            return [2 /*return*/, (0, core_1.invoke)("check_init_status")];
        });
    });
}
function getSystemSettings() {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            return [2 /*return*/, (0, core_1.invoke)("get_system_settings")];
        });
    });
}
function getLatestWorkspaceSnapshot() {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            return [2 /*return*/, (0, core_1.invoke)("get_latest_workspace_snapshot")];
        });
    });
}
function resumeWorkspace(snapshotId) {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            return [2 /*return*/, (0, core_1.invoke)("cmd_resume_workspace", { snapshot_id: snapshotId })];
        });
    });
}
function captureWorkspace() {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            return [2 /*return*/, (0, core_1.invoke)("cmd_capture_workspace")];
        });
    });
}
function generateSchedule(goals, hours, subjects, breakMinutes) {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            return [2 /*return*/, (0, core_1.invoke)("generate_ai_schedule", {
                    goals: goals,
                    hours: hours,
                    subjects: subjects !== null && subjects !== void 0 ? subjects : null,
                    break_minutes: breakMinutes !== null && breakMinutes !== void 0 ? breakMinutes : null,
                })];
        });
    });
}
function saveScheduleBlock(block) {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            return [2 /*return*/, (0, core_1.invoke)("update_schedule_block", { block: block })];
        });
    });
}
function toggleAppWhitelist(appId, whitelisted) {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            return [2 /*return*/, (0, core_1.invoke)("set_app_whitelist", { app_id: appId, whitelisted: whitelisted })];
        });
    });
}
function openResourcePath(path) {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!(path.startsWith("http://") || path.startsWith("https://"))) return [3 /*break*/, 2];
                    return [4 /*yield*/, (0, plugin_opener_1.openUrl)(path)];
                case 1:
                    _a.sent();
                    return [3 /*break*/, 4];
                case 2: return [4 /*yield*/, (0, plugin_opener_1.openPath)(path)];
                case 3:
                    _a.sent();
                    _a.label = 4;
                case 4: return [2 /*return*/];
            }
        });
    });
}
function openWorkspaceResources(resources) {
    return __awaiter(this, void 0, void 0, function () {
        var priority, _loop_1, _i, priority_1, type, state_1;
        var _a;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    priority = ["ide", "documentation_folder", "book_folder", "pdf_viewer", "toolchain"];
                    _loop_1 = function (type) {
                        var match;
                        return __generator(this, function (_c) {
                            switch (_c.label) {
                                case 0:
                                    match = resources.find(function (r) { return r.resourceType === type; });
                                    if (!(match === null || match === void 0 ? void 0 : match.resourceValue)) return [3 /*break*/, 2];
                                    return [4 /*yield*/, openResourcePath(match.resourceValue)];
                                case 1:
                                    _c.sent();
                                    return [2 /*return*/, { value: void 0 }];
                                case 2: return [2 /*return*/];
                            }
                        });
                    };
                    _i = 0, priority_1 = priority;
                    _b.label = 1;
                case 1:
                    if (!(_i < priority_1.length)) return [3 /*break*/, 4];
                    type = priority_1[_i];
                    return [5 /*yield**/, _loop_1(type)];
                case 2:
                    state_1 = _b.sent();
                    if (typeof state_1 === "object")
                        return [2 /*return*/, state_1.value];
                    _b.label = 3;
                case 3:
                    _i++;
                    return [3 /*break*/, 1];
                case 4:
                    if (!((_a = resources[0]) === null || _a === void 0 ? void 0 : _a.resourceValue)) return [3 /*break*/, 6];
                    return [4 /*yield*/, openResourcePath(resources[0].resourceValue)];
                case 5:
                    _b.sent();
                    _b.label = 6;
                case 6: return [2 /*return*/];
            }
        });
    });
}
function exportProductivityReport(format) {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            return [2 /*return*/, (0, core_1.invoke)("export_productivity_report", { format: format })];
        });
    });
}
function updateAppCategory(exeName, category, isWhitelisted) {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            return [2 /*return*/, (0, core_1.invoke)("update_app_category", { exe_name: exeName, category: category, is_whitelisted: isWhitelisted })];
        });
    });
}
function updateSystemSetting(key, value) {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            return [2 /*return*/, (0, core_1.invoke)("update_system_setting", { key: key, value: value })];
        });
    });
}
function changePassword(newPassword) {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            return [2 /*return*/, (0, core_1.invoke)("change_password", { newPassword: newPassword })];
        });
    });
}
function factoryReset() {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            return [2 /*return*/, (0, core_1.invoke)("factory_reset")];
        });
    });
}
function fetchActiveProcesses() {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            return [2 /*return*/, (0, core_1.invoke)("get_active_processes")];
        });
    });
}
function assessWorkspaceWithAI(currentTask, scannedApps) {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            return [2 /*return*/, (0, core_1.invoke)("assess_workspace_with_ai", {
                    currentTask: currentTask,
                    scannedApps: scannedApps,
                })];
        });
    });
}
function startFocusSession(scheduleId) {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            return [2 /*return*/, (0, core_1.invoke)("start_focus_session", {
                    scheduleId: scheduleId !== null && scheduleId !== void 0 ? scheduleId : null,
                })];
        });
    });
}
function stopFocusSession() {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            return [2 /*return*/, (0, core_1.invoke)("stop_focus_session")];
        });
    });
}
function getFocusSessionStatus() {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            return [2 /*return*/, (0, core_1.invoke)("get_focus_session_status")];
        });
    });
}
function getFocusHistoryTrends() {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            return [2 /*return*/, (0, core_1.invoke)("get_focus_history_trends")];
        });
    });
}
function modifyFocusScore(delta, reason) {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            return [2 /*return*/, (0, core_1.invoke)("modify_focus_score", { delta: delta, reason: reason })];
        });
    });
}
function completeScheduleBlock(durationMinutes, taskType) {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            return [2 /*return*/, (0, core_1.invoke)("complete_schedule_block", { durationMinutes: durationMinutes, taskType: taskType })];
        });
    });
}
function getSystemScanStats() {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            return [2 /*return*/, (0, core_1.invoke)("get_system_scan_stats")];
        });
    });
}
/* ── Bulk Schedule Save ── */
function saveScheduleBulk(blocks) {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            return [2 /*return*/, (0, core_1.invoke)("save_schedule_bulk", { blocks: blocks })];
        });
    });
}
function forceSystemRefresh() {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            return [2 /*return*/, (0, core_1.invoke)("force_system_refresh")];
        });
    });
}
function resumePreviousTask() {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            return [2 /*return*/, (0, core_1.invoke)("resume_previous_task")];
        });
    });
}
function getMostRecentSession() {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            return [2 /*return*/, (0, core_1.invoke)("get_most_recent_session")];
        });
    });
}
function saveManualAssessment(scheduleId, apps, urls) {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            return [2 /*return*/, (0, core_1.invoke)("save_manual_assessment", {
                    schedule_id: scheduleId,
                    apps: apps,
                    urls: urls,
                })];
        });
    });
}
function loadManualAssessment(scheduleId) {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            return [2 /*return*/, (0, core_1.invoke)("load_manual_assessment", {
                    schedule_id: scheduleId,
                })];
        });
    });
}
function triggerEnforcementTest() {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            return [2 /*return*/, (0, core_1.invoke)("trigger_enforcement_test")];
        });
    });
}
/* ── Browser Extension Integration ── */
function checkBrowserExtensionConnection() {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            // MOCK: This simulates checking if the browser extension is connected.
            // In reality, you'd check a WebSocket status or send an IPC ping.
            // Currently mocked to randomly succeed after 1.5 seconds, or you can force return true/false.
            return [2 /*return*/, new Promise(function (resolve) {
                    setTimeout(function () {
                        // For now, randomly succeed or fail so the user can test both states
                        // Or we can just default to false to force the UI error state, 
                        // but let's make it pass if the user sets a localStorage override
                        var forcePass = localStorage.getItem("MOCK_EXT_CONNECTED") === "true";
                        resolve(forcePass);
                    }, 1500);
                })];
        });
    });
}
