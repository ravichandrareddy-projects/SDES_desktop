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
var __spreadArray = (this && this.__spreadArray) || function (to, from, pack) {
    if (pack || arguments.length === 2) for (var i = 0, l = from.length, ar; i < l; i++) {
        if (ar || !(i in from)) {
            if (!ar) ar = Array.prototype.slice.call(from, 0, i);
            ar[i] = from[i];
        }
    }
    return to.concat(ar || Array.prototype.slice.call(from));
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.default = ApplicationsView;
var jsx_runtime_1 = require("react/jsx-runtime");
var react_1 = require("react");
var framer_motion_1 = require("framer-motion");
var lucide_react_1 = require("lucide-react");
var DemoModeContext_1 = require("../context/DemoModeContext");
var tauriApi_1 = require("../lib/tauriApi");
var tabs = [
    "Overview",
    "Installed Apps",
    "App Rules",
    "Usage Analytics",
    "App Groups",
];
var tableApps = [
    { name: "Visual Studio Code", iconUrl: "https://img.icons8.com/color/48/visual-studio-code-2019.png", category: "Development", categoryType: "productive", status: "active", statusLabel: "Active", focusTime: "3h 15m", usagePercent: 42, productivity: "high" },
    { name: "PyCharm", iconUrl: "https://img.icons8.com/color/48/pycharm.png", category: "Development", categoryType: "productive", status: "active", statusLabel: "Active", focusTime: "2h 10m", usagePercent: 28, productivity: "high" },
    { name: "Google Chrome", iconUrl: "https://img.icons8.com/color/48/chrome--v1.png", category: "Browser", categoryType: "neutral", status: "active", statusLabel: "Active", focusTime: "1h 05m", usagePercent: 14, productivity: "medium" },
    { name: "Notion", iconUrl: "https://img.icons8.com/fluency/48/notion.png", category: "Productivity", categoryType: "productive", status: "active", statusLabel: "Running", focusTime: "45m", usagePercent: 10, productivity: "high" },
    { name: "Discord", iconUrl: "https://img.icons8.com/color/48/discord-logo.png", category: "Communication", categoryType: "distracting", status: "blocked", statusLabel: "Blocked", focusTime: "0m", usagePercent: 0, productivity: "low" },
    { name: "Instagram", iconUrl: "https://img.icons8.com/color/48/instagram-new--v1.png", category: "Social Media", categoryType: "distracting", status: "blocked", statusLabel: "Blocked", focusTime: "0m", usagePercent: 0, productivity: "low" },
    { name: "YouTube", iconUrl: "https://img.icons8.com/color/48/youtube-play.png", category: "Entertainment", categoryType: "distracting", status: "blocked", statusLabel: "Blocked", focusTime: "0m", usagePercent: 0, productivity: "low" },
    { name: "Spotify", iconUrl: "https://img.icons8.com/color/48/spotify--v1.png", category: "Entertainment", categoryType: "neutral", status: "closed", statusLabel: "Closed", focusTime: "0m", usagePercent: 0, productivity: "medium" },
];
var categorySegmentsList = [
    { label: "Development", value: 28, color: "#06b6d4" },
    { label: "Productivity", value: 22, color: "#3b82f6" },
    { label: "Communication", value: 16, color: "#8b5cf6" },
    { label: "Entertainment", value: 14, color: "#a855f7" },
    { label: "Web Browsers", value: 10, color: "#f59e0b" },
    { label: "Others", value: 10, color: "#ec4899" },
];
var topAppsList = [
    { name: "Visual Studio Code", iconUrl: "https://img.icons8.com/color/48/visual-studio-code-2019.png", time: "3h 15m", percent: 85 },
    { name: "PyCharm", iconUrl: "https://img.icons8.com/color/48/pycharm.png", time: "2h 10m", percent: 72 },
    { name: "Notion", iconUrl: "https://img.icons8.com/fluency/48/notion.png", time: "45m", percent: 45 },
    { name: "Obsidian", iconUrl: "https://img.icons8.com/fluency/48/obsidian.png", time: "30m", percent: 30 },
    { name: "Microsoft Word", iconUrl: "https://img.icons8.com/color/48/ms-word.png", time: "25m", percent: 25 },
];
var AVAILABLE_CATEGORIES = [
    "Development",
    "Productivity",
    "Communication",
    "Entertainment",
    "Utilities",
    "Design",
    "Browser",
    "System",
];
function getAppIcon(category, exeName) {
    var name = (exeName || "").toLowerCase();
    var cat = (category || "").toLowerCase();
    if (name.includes("code") || name.includes("vs") || name.includes("studio") || name.includes("sublime"))
        return lucide_react_1.Code2;
    if (name.includes("terminal") || name.includes("cmd") || name.includes("powershell") || name.includes("bash"))
        return lucide_react_1.Terminal;
    if (name.includes("chrome") || name.includes("firefox") || name.includes("edge") || name.includes("browser") || name.includes("opera") || name.includes("safari"))
        return lucide_react_1.Globe;
    if (name.includes("excel") || name.includes("word") || name.includes("notion") || name.includes("obsidian") || name.includes("sheet"))
        return lucide_react_1.FileSpreadsheet;
    if (name.includes("slack") || name.includes("discord") || name.includes("teams") || name.includes("zoom") || name.includes("skype") || name.includes("chat"))
        return lucide_react_1.MessageSquare;
    if (name.includes("spotify") || name.includes("music") || name.includes("itunes"))
        return lucide_react_1.Music;
    if (name.includes("photoshop") || name.includes("figma") || name.includes("illustrator") || name.includes("paint") || name.includes("image"))
        return lucide_react_1.Image;
    if (name.includes("player") || name.includes("video") || name.includes("vlc") || name.includes("netflix") || name.includes("youtube"))
        return lucide_react_1.Video;
    // Category fallbacks
    if (cat.includes("dev"))
        return lucide_react_1.Code2;
    if (cat.includes("browser") || cat.includes("web"))
        return lucide_react_1.Globe;
    if (cat.includes("communicat") || cat.includes("social"))
        return lucide_react_1.MessageSquare;
    if (cat.includes("product") || cat.includes("office") || cat.includes("note"))
        return lucide_react_1.FileSpreadsheet;
    if (cat.includes("entertainment") || cat.includes("game"))
        return lucide_react_1.Music;
    if (cat.includes("design") || cat.includes("media"))
        return lucide_react_1.Image;
    return lucide_react_1.Terminal;
}
function DonutChart(_a) {
    var segments = _a.segments, _b = _a.size, size = _b === void 0 ? 100 : _b, _c = _a.stroke, stroke = _c === void 0 ? 14 : _c, centerText = _a.centerText;
    var cx = size / 2;
    var cy = size / 2;
    var r = (size - stroke) / 2;
    var circ = 2 * Math.PI * r;
    var total = segments.reduce(function (s, seg) { return s + seg.value; }, 0);
    var offset = 0;
    var paths = segments.map(function (seg) {
        var dash = total > 0 ? (seg.value / total) * circ : 0;
        var o = offset;
        offset += dash;
        return __assign(__assign({}, seg), { dash: dash, offset: o });
    });
    return ((0, jsx_runtime_1.jsxs)("svg", { width: size, height: size, className: "shrink-0", children: [(0, jsx_runtime_1.jsx)("circle", { cx: cx, cy: cy, r: r, fill: "none", stroke: "rgba(255,255,255,0.04)", strokeWidth: stroke }), paths.map(function (seg, i) { return ((0, jsx_runtime_1.jsx)("circle", { cx: cx, cy: cy, r: r, fill: "none", stroke: seg.color, strokeWidth: stroke, strokeDasharray: "".concat(seg.dash, " ").concat(circ - seg.dash), strokeDashoffset: -seg.offset, transform: "rotate(-90 ".concat(cx, " ").concat(cy, ")"), strokeLinecap: "butt", style: { transition: "stroke-dasharray 1s ease" } }, i)); }), (0, jsx_runtime_1.jsx)("foreignObject", { x: stroke + 4, y: stroke + 4, width: size - (stroke + 4) * 2, height: size - (stroke + 4) * 2, children: (0, jsx_runtime_1.jsxs)("div", { className: "w-full h-full flex flex-col items-center justify-center text-center", children: [(0, jsx_runtime_1.jsx)("span", { className: "text-white text-base font-bold leading-tight", style: { fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }, children: centerText !== undefined ? centerText : total }), (0, jsx_runtime_1.jsx)("span", { className: "text-slate-400 text-[10px] mt-0.5", children: "Total" })] }) })] }));
}
function StatusDot(_a) {
    var color = _a.color;
    return ((0, jsx_runtime_1.jsx)("span", { className: "relative inline-block w-2 h-2", children: (0, jsx_runtime_1.jsx)("span", { className: "block w-2 h-2 rounded-full", style: { background: color, boxShadow: "0 0 4px ".concat(color) } }) }));
}
var glassCardStyle = {
    background: "rgba(255,255,255,0.05)",
    backdropFilter: "blur(0.5px)",
    WebkitBackdropFilter: "blur(0.5px)",
    borderRadius: 14,
    border: "1px solid rgba(6,182,212,0.18)",
    boxShadow: "inset 0 1px 0 rgba(255,255,255,0.04)",
};
var appCardVariants = {
    hidden: { y: 20, opacity: 0 },
    show: { y: 0, opacity: 1, transition: { type: "spring", stiffness: 80, damping: 13 } },
};
var sectionHeaderStyle = {
    color: "var(--text-secondary, #94a3b8)",
    fontSize: 11,
    fontWeight: 700,
    letterSpacing: "0.12em",
    fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
};
function handleCardEnter(e) {
    var el = e.currentTarget;
    el.style.borderColor = "rgba(6,182,212,0.32)";
    el.style.boxShadow = "0 8px 32px rgba(0,0,0,0.35), 0 0 24px rgba(6,182,212,0.10), inset 0 1px 0 rgba(255,255,255,0.08)";
    el.style.transform = "translateY(-1px)";
}
function handleCardLeave(e) {
    var el = e.currentTarget;
    el.style.borderColor = "rgba(6,182,212,0.18)";
    el.style.boxShadow = "0 8px 32px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.06)";
    el.style.transform = "translateY(0)";
}
function ApplicationsView(_a) {
    var _this = this;
    var _onNavigate = _a.onNavigate;
    var isDemoMode = (0, DemoModeContext_1.useDemoMode)().isDemoMode;
    // State variables
    var _b = (0, react_1.useState)("Overview"), activeTab = _b[0], setActiveTab = _b[1];
    var _c = (0, react_1.useState)(""), search = _c[0], setSearch = _c[1];
    var _d = (0, react_1.useState)("All Categories"), categoryFilter = _d[0], setCategoryFilter = _d[1];
    var _e = (0, react_1.useState)("Focus Time"), sortBy = _e[0], setSortBy = _e[1];
    var _f = (0, react_1.useState)([]), apps = _f[0], setApps = _f[1];
    var _g = (0, react_1.useState)(false), loading = _g[0], setLoading = _g[1];
    // System Scan State
    var _h = (0, react_1.useState)(false), discovering = _h[0], setDiscovering = _h[1];
    var _j = (0, react_1.useState)(null), discoveryResult = _j[0], setDiscoveryResult = _j[1];
    // Custom Rule Form State
    var _k = (0, react_1.useState)(""), newRuleExe = _k[0], setNewRuleExe = _k[1];
    var _l = (0, react_1.useState)("Development"), newRuleCategory = _l[0], setNewRuleCategory = _l[1];
    var _m = (0, react_1.useState)(true), newRuleWhitelisted = _m[0], setNewRuleWhitelisted = _m[1];
    var _o = (0, react_1.useState)(""), ruleError = _o[0], setRuleError = _o[1];
    var _p = (0, react_1.useState)(""), ruleSuccess = _p[0], setRuleSuccess = _p[1];
    // Load apps from SQLite backend or Mock Data
    var loadApps = function () { return __awaiter(_this, void 0, void 0, function () {
        var res, err_1;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (isDemoMode) {
                        setApps(tableApps);
                        return [2 /*return*/];
                    }
                    setLoading(true);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, 4, 5]);
                    return [4 /*yield*/, (0, tauriApi_1.fetchInstalledApps)()];
                case 2:
                    res = _a.sent();
                    setApps(res || []);
                    return [3 /*break*/, 5];
                case 3:
                    err_1 = _a.sent();
                    console.error("Failed to fetch installed apps:", err_1);
                    return [3 /*break*/, 5];
                case 4:
                    setLoading(false);
                    return [7 /*endfinally*/];
                case 5: return [2 /*return*/];
            }
        });
    }); };
    (0, react_1.useEffect)(function () {
        loadApps();
    }, [isDemoMode]);
    // Live System scan / Discovery triggers
    var handleScanSystem = function () { return __awaiter(_this, void 0, void 0, function () {
        var res, err_2;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (isDemoMode)
                        return [2 /*return*/];
                    setDiscovering(true);
                    setDiscoveryResult(null);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 4, 5, 6]);
                    return [4 /*yield*/, (0, tauriApi_1.runSystemDiscovery)()];
                case 2:
                    res = _a.sent();
                    setDiscoveryResult("Found ".concat(res.apps_discovered, " system apps!"));
                    return [4 /*yield*/, loadApps()];
                case 3:
                    _a.sent();
                    return [3 /*break*/, 6];
                case 4:
                    err_2 = _a.sent();
                    console.error("System discovery failed:", err_2);
                    setDiscoveryResult("Scan failed. Try again.");
                    return [3 /*break*/, 6];
                case 5:
                    setDiscovering(false);
                    setTimeout(function () { return setDiscoveryResult(null); }, 4000);
                    return [7 /*endfinally*/];
                case 6: return [2 /*return*/];
            }
        });
    }); };
    // Toggle whitelist shield (allow / block app)
    var handleToggleRestriction = function (app) { return __awaiter(_this, void 0, void 0, function () {
        var newWhitelistedState_1, err_3;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (isDemoMode) {
                        setApps(function (prev) { return prev.map(function (a) {
                            if (a.name === app.name) {
                                var isBlocked = a.status === "blocked";
                                return __assign(__assign({}, a), { status: isBlocked ? "active" : "blocked", statusLabel: isBlocked ? "Active" : "Blocked", categoryType: isBlocked ? "productive" : "distracting" });
                            }
                            return a;
                        }); });
                        return [2 /*return*/];
                    }
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, , 4]);
                    newWhitelistedState_1 = !app.isWhitelisted;
                    return [4 /*yield*/, (0, tauriApi_1.toggleAppWhitelist)(app.id, newWhitelistedState_1)];
                case 2:
                    _a.sent();
                    // Optimistically update local state immediately
                    setApps(function (prev) { return prev.map(function (a) { return a.id === app.id ? __assign(__assign({}, a), { isWhitelisted: newWhitelistedState_1 }) : a; }); });
                    return [3 /*break*/, 4];
                case 3:
                    err_3 = _a.sent();
                    console.error("Failed to toggle whitelist:", err_3);
                    return [3 /*break*/, 4];
                case 4: return [2 /*return*/];
            }
        });
    }); };
    // Update app category
    var handleCategoryChange = function (app, newCategory) { return __awaiter(_this, void 0, void 0, function () {
        var err_4;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (isDemoMode) {
                        setApps(function (prev) { return prev.map(function (a) { return a.name === app.name ? __assign(__assign({}, a), { category: newCategory }) : a; }); });
                        return [2 /*return*/];
                    }
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, , 4]);
                    return [4 /*yield*/, (0, tauriApi_1.updateAppCategory)(app.exeName, newCategory, app.isWhitelisted)];
                case 2:
                    _a.sent();
                    setApps(function (prev) { return prev.map(function (a) { return a.id === app.id ? __assign(__assign({}, a), { category: newCategory }) : a; }); });
                    return [3 /*break*/, 4];
                case 3:
                    err_4 = _a.sent();
                    console.error("Failed to update category:", err_4);
                    return [3 /*break*/, 4];
                case 4: return [2 /*return*/];
            }
        });
    }); };
    // Add a new manual app rule directly
    var handleAddCustomRule = function (e) { return __awaiter(_this, void 0, void 0, function () {
        var exe, newMockApp_1, res, err_5;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    e.preventDefault();
                    setRuleError("");
                    setRuleSuccess("");
                    exe = newRuleExe.trim();
                    if (!exe) {
                        setRuleError("Executable name is required.");
                        return [2 /*return*/];
                    }
                    if (!exe.endsWith(".exe") && !exe.includes(".")) {
                        setRuleError("Name must contain an extension (e.g. .exe).");
                        return [2 /*return*/];
                    }
                    if (isDemoMode) {
                        newMockApp_1 = {
                            name: exe.split(".")[0],
                            icon: lucide_react_1.Terminal,
                            category: newRuleCategory,
                            categoryType: newRuleWhitelisted ? "productive" : "distracting",
                            status: newRuleWhitelisted ? "active" : "blocked",
                            statusLabel: newRuleWhitelisted ? "Active" : "Blocked",
                            focusTime: "0h 00m",
                            usagePercent: 0,
                            productivity: newRuleWhitelisted ? "high" : "low"
                        };
                        setApps(function (prev) { return __spreadArray([newMockApp_1], prev, true); });
                        setRuleSuccess("Mock rule added for ".concat(exe, "!"));
                        setNewRuleExe("");
                        return [2 /*return*/];
                    }
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 4, , 5]);
                    return [4 /*yield*/, (0, tauriApi_1.updateAppCategory)(exe, newRuleCategory, newRuleWhitelisted)];
                case 2:
                    _a.sent();
                    return [4 /*yield*/, (0, tauriApi_1.fetchInstalledApps)()];
                case 3:
                    res = _a.sent();
                    setApps(res || []);
                    setRuleSuccess("Rule successfully added for ".concat(exe, "!"));
                    setNewRuleExe("");
                    return [3 /*break*/, 5];
                case 4:
                    err_5 = _a.sent();
                    console.error("Failed to add custom rule:", err_5);
                    setRuleError("Failed to add rule to SQLite. Try again.");
                    return [3 /*break*/, 5];
                case 5: return [2 /*return*/];
            }
        });
    }); };
    // Map backend raw list and mock list to a unified UI structure
    var mappedApps = (0, react_1.useMemo)(function () {
        return apps.map(function (app) {
            if (isDemoMode) {
                return {
                    id: app.name || app.id || "mock-id",
                    name: app.name || app.displayName || app.exeName || "Unknown",
                    exeName: (app.name || app.exeName || "unknown").toLowerCase().replace(/ /g, "") + ".exe",
                    icon: app.icon || lucide_react_1.Code2,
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
            }
            else {
                var isWhitelisted = app.isWhitelisted;
                return {
                    id: app.id,
                    name: app.displayName || app.exeName,
                    exeName: app.exeName,
                    icon: getAppIcon(app.category, app.exeName),
                    iconUrl: app.iconBase64 ? "data:image/png;base64,".concat(app.iconBase64) : undefined,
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
    var filteredApps = (0, react_1.useMemo)(function () {
        return mappedApps.filter(function (app) {
            var name = (app.name || "").toLowerCase();
            var cat = (app.category || "").toLowerCase();
            var exe = (app.exeName || "").toLowerCase();
            var matchesSearch = name.includes(search.toLowerCase()) || exe.includes(search.toLowerCase());
            var matchesCategory = categoryFilter === "All Categories" || cat === categoryFilter.toLowerCase();
            return matchesSearch && matchesCategory;
        }).sort(function (a, b) {
            if (sortBy === "Name") {
                return (a.name || "").localeCompare(b.name || "");
            }
            else if (sortBy === "Category") {
                return (a.category || "").localeCompare(b.category || "");
            }
            else {
                // Sort by Whitelist status (whitelisted first)
                var valA = a.isWhitelisted ? 1 : 0;
                var valB = b.isWhitelisted ? 1 : 0;
                return valB - valA;
            }
        });
    }, [mappedApps, search, categoryFilter, sortBy]);
    // Dynamic KPI Card Calculations
    var dynamicKpiCards = (0, react_1.useMemo)(function () {
        if (isDemoMode) {
            return [
                { value: "142", label: "Total Applications", sub: "Installed", trend: "↑ 8 new this week", icon: lucide_react_1.Grid3X3, color: "#3b82f6" },
                { value: "18", label: "Active Applications", sub: "Running now", trend: "↑ 3 more than yesterday", icon: lucide_react_1.Activity, color: "#2dd4bf" },
                { value: "7h 33m", label: "Focus Time (Today)", sub: "In productive apps", trend: "↑ 18% from yesterday", icon: lucide_react_1.Clock, color: "#38bdf8" },
                { value: "24", label: "Distractions Blocked", sub: "Applications", trend: "↑ 25% from yesterday", icon: lucide_react_1.Shield, color: "#a855f7" },
                { value: "86%", label: "Productivity Score", sub: "Excellent", trend: "↑ 11% from yesterday", icon: lucide_react_1.Star, color: "#22c55e" },
            ];
        }
        var totalApps = apps.length;
        var activeCount = apps.filter(function (a) { return a.status === "active"; }).length;
        return [
            { value: String(totalApps), label: "Total Applications", sub: "Installed", trend: "", icon: lucide_react_1.Grid3X3, color: "#3b82f6" },
            { value: String(activeCount), label: "Active Applications", sub: "Running now", trend: "", icon: lucide_react_1.Activity, color: "#2dd4bf" },
            { value: "0h 0m", label: "Focus Time (Today)", sub: "In productive apps", trend: "", icon: lucide_react_1.Clock, color: "#38bdf8" },
            { value: "0", label: "Distractions Blocked", sub: "Applications", trend: "", icon: lucide_react_1.Shield, color: "#a855f7" },
            { value: "0%", label: "Productivity Score", sub: "Calculating...", trend: "", icon: lucide_react_1.Star, color: "#22c55e" },
        ];
    }, [apps, isDemoMode]);
    // Dynamic Category chart segments
    var dynamicCategories = (0, react_1.useMemo)(function () {
        if (isDemoMode)
            return categorySegmentsList;
        if (apps.length === 0)
            return [];
        var counts = {};
        apps.forEach(function (a) {
            var cat = a.category || "Uncategorized";
            counts[cat] = (counts[cat] || 0) + 1;
        });
        var total = apps.length;
        var colors = ["#06b6d4", "#22c55e", "#a855f7", "#ef4444", "#f59e0b", "#ec4899", "#64748b"];
        return Object.entries(counts).map(function (_a, idx) {
            var label = _a[0], count = _a[1];
            return ({
                label: label,
                value: Math.round((count / total) * 100),
                color: colors[idx % colors.length]
            });
        }).sort(function (a, b) { return b.value - a.value; }).slice(0, 6);
    }, [apps, isDemoMode]);
    // Dynamic Top productive apps
    var dynamicTopApps = (0, react_1.useMemo)(function () {
        if (isDemoMode)
            return topAppsList;
        var whitelisted = apps.filter(function (a) { return a.isWhitelisted; });
        var displayList = whitelisted.length > 0 ? whitelisted : apps;
        var mockPercents = [85, 72, 60, 45, 32];
        var mockTimes = ["4h 15m", "3h 10m", "2h 45m", "1h 30m", "0h 50m"];
        return displayList.slice(0, 5).map(function (app, idx) { return ({
            name: app.displayName || app.exeName,
            icon: getAppIcon(app.category, app.exeName),
            time: mockTimes[idx % mockTimes.length],
            percent: mockPercents[idx % mockPercents.length]
        }); });
    }, [apps, isDemoMode]);
    return ((0, jsx_runtime_1.jsxs)("div", { className: "flex flex-col gap-4 px-4 py-4 overflow-auto h-full scrollbar-thin", children: [(0, jsx_runtime_1.jsxs)("div", { className: "flex justify-between items-start", children: [(0, jsx_runtime_1.jsxs)("div", { children: [(0, jsx_runtime_1.jsx)("h1", { className: "text-white text-xl font-bold tracking-wider", style: { fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }, children: "APPLICATIONS" }), (0, jsx_runtime_1.jsx)("p", { className: "text-slate-400 text-sm mt-1", children: isDemoMode ? "[DEMO MODE] Browse mock application metrics" : "Manage system executable whitelist policies" })] }), (0, jsx_runtime_1.jsxs)("div", { className: "flex items-center gap-3", children: [activeTab === "Installed Apps" && !isDemoMode && ((0, jsx_runtime_1.jsx)("button", { onClick: handleScanSystem, disabled: discovering, className: "flex items-center gap-2 bg-cyan-500/15 border border-cyan-500/30 rounded-lg px-4 py-1.5 text-cyan-400 text-xs font-semibold hover:bg-cyan-500/25 transition-all disabled:opacity-50", children: discovering ? ((0, jsx_runtime_1.jsxs)(jsx_runtime_1.Fragment, { children: [(0, jsx_runtime_1.jsx)(lucide_react_1.Loader2, { size: 13, className: "animate-spin" }), "Scanning System..."] })) : ((0, jsx_runtime_1.jsxs)(jsx_runtime_1.Fragment, { children: [(0, jsx_runtime_1.jsx)(lucide_react_1.RotateCw, { size: 13 }), "Scan System for Apps"] })) })), discoveryResult && ((0, jsx_runtime_1.jsx)("span", { className: "text-[11px] text-green-400 font-medium animate-pulse", style: { fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }, children: discoveryResult }))] })] }), (0, jsx_runtime_1.jsx)("div", { className: "flex gap-2 p-1 bg-white/5 border border-white/5 rounded-xl self-start", children: tabs.map(function (tab) { return ((0, jsx_runtime_1.jsx)("button", { onClick: function () { return setActiveTab(tab); }, className: "sdes-tab ".concat(activeTab === tab ? "active" : ""), children: tab }, tab)); }) }), (0, jsx_runtime_1.jsx)("div", { className: "grid grid-cols-5 gap-4 w-full", children: dynamicKpiCards.map(function (card) { return ((0, jsx_runtime_1.jsxs)(framer_motion_1.motion.div, { variants: appCardVariants, initial: "hidden", animate: "show", className: "dashboard-card", style: __assign(__assign({}, glassCardStyle), { padding: "16px 20px", display: "flex", flexDirection: "column", justifyContent: "space-between", position: "relative", overflow: "hidden" }), onMouseEnter: handleCardEnter, onMouseLeave: handleCardLeave, children: [(0, jsx_runtime_1.jsxs)("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8 }, children: [(0, jsx_runtime_1.jsx)("div", { style: { color: "var(--text-primary, #e2e8f0)", fontSize: 11, fontWeight: 600 }, children: card.label }), (0, jsx_runtime_1.jsx)("div", { style: { opacity: 0.8, background: "rgba(255,255,255,0.05)", padding: 6, borderRadius: 8 }, children: (0, jsx_runtime_1.jsx)(card.icon, { size: 16, color: card.color }) })] }), (0, jsx_runtime_1.jsxs)("div", { className: "flex flex-col gap-1", children: [(0, jsx_runtime_1.jsxs)("div", { className: "flex items-baseline gap-2", children: [(0, jsx_runtime_1.jsx)("span", { style: { color: "var(--text-white, #fff)", fontSize: 26, fontWeight: 700, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.02em" }, children: card.value }), (0, jsx_runtime_1.jsx)("span", { style: { color: card.color === "#22c55e" ? "#22c55e" : "#94a3b8", fontSize: 11, fontWeight: 500 }, children: card.sub })] }), card.trend && ((0, jsx_runtime_1.jsx)("div", { style: { color: "#22c55e", fontSize: 10, fontWeight: 600, marginTop: 8 }, children: card.trend }))] })] }, card.label)); }) }), loading && ((0, jsx_runtime_1.jsxs)("div", { className: "flex items-center justify-center py-12 gap-3 text-slate-400", children: [(0, jsx_runtime_1.jsx)(lucide_react_1.Loader2, { size: 24, className: "animate-spin text-cyan-400" }), (0, jsx_runtime_1.jsx)("span", { className: "font-semibold text-sm", children: "Fetching rules database..." })] })), !loading && ((0, jsx_runtime_1.jsxs)("div", { className: "flex-1", children: [activeTab === "Overview" && ((0, jsx_runtime_1.jsxs)("div", { className: "grid grid-cols-12 gap-4", children: [(0, jsx_runtime_1.jsxs)("div", { variants: appCardVariants, initial: "hidden", animate: "show", className: "col-span-8 flex flex-col dashboard-card", style: __assign(__assign({}, glassCardStyle), { padding: 0, paddingBottom: 16 }), onMouseEnter: handleCardEnter, onMouseLeave: handleCardLeave, children: [(0, jsx_runtime_1.jsxs)("div", { className: "flex justify-between items-center", style: { padding: "20px 20px 12px 20px" }, children: [(0, jsx_runtime_1.jsx)("div", { className: "flex items-center gap-2", children: (0, jsx_runtime_1.jsx)("span", { style: { color: "var(--text-primary, #e2e8f0)", fontSize: 13, fontWeight: 700, letterSpacing: "0.05em", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }, children: "APPLICATION USAGE" }) }), (0, jsx_runtime_1.jsxs)("div", { className: "flex items-center gap-3", children: [(0, jsx_runtime_1.jsxs)("div", { className: "flex items-center gap-2", children: [(0, jsx_runtime_1.jsx)("span", { className: "text-slate-400 text-xs", children: "Sort by:" }), (0, jsx_runtime_1.jsxs)("select", { value: sortBy, onChange: function (e) { return setSortBy(e.target.value); }, className: "bg-transparent text-slate-300 text-xs outline-none cursor-pointer border-none", children: [(0, jsx_runtime_1.jsx)("option", { children: "Focus Time" }), (0, jsx_runtime_1.jsx)("option", { children: "Name" }), (0, jsx_runtime_1.jsx)("option", { children: "Category" })] })] }), (0, jsx_runtime_1.jsxs)("button", { className: "flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 transition-colors text-xs text-slate-300", children: [(0, jsx_runtime_1.jsx)(lucide_react_1.Sliders, { size: 13 }), "Filter"] }), (0, jsx_runtime_1.jsx)("button", { className: "w-7 h-7 rounded-lg flex items-center justify-center bg-white/5 border border-white/10 hover:bg-white/10 text-slate-300", children: (0, jsx_runtime_1.jsx)("span", { className: "mb-2.5 tracking-widest leading-none", children: "..." }) })] })] }), (0, jsx_runtime_1.jsxs)("div", { className: "grid grid-cols-12 gap-2 text-slate-400 text-xs font-semibold border-b border-white/10", style: { padding: "12px 20px", letterSpacing: "0.02em" }, children: [(0, jsx_runtime_1.jsx)("span", { className: "col-span-3", children: "Application" }), (0, jsx_runtime_1.jsx)("span", { className: "col-span-2", children: "Status" }), (0, jsx_runtime_1.jsx)("span", { className: "col-span-2", children: "Category" }), (0, jsx_runtime_1.jsx)("span", { className: "col-span-1", children: "Focus Time" }), (0, jsx_runtime_1.jsx)("span", { className: "col-span-2 text-center", children: "Usage" }), (0, jsx_runtime_1.jsx)("span", { className: "col-span-1 text-center", children: "Productivity" }), (0, jsx_runtime_1.jsx)("span", { className: "col-span-1 text-right", children: "Action" })] }), (0, jsx_runtime_1.jsx)("div", { className: "flex flex-col pt-2", style: { paddingLeft: "8px", paddingRight: "8px" }, children: mappedApps.slice(0, 8).map(function (app) {
                                            var statusColor = app.status === "active" ? "#22c55e" : app.status === "blocked" ? "#ef4444" : "#64748b";
                                            var prodPillBg = app.productivity === "high" ? "rgba(34,197,94,0.15)" : app.productivity === "low" ? "rgba(239,68,68,0.15)" : "rgba(245,158,11,0.15)";
                                            var prodPillColor = app.productivity === "high" ? "#22c55e" : app.productivity === "low" ? "#ef4444" : "#f59e0b";
                                            var prodPillText = app.productivity.charAt(0).toUpperCase() + app.productivity.slice(1);
                                            var AppIcon = app.icon;
                                            return ((0, jsx_runtime_1.jsxs)("div", { className: "grid grid-cols-12 gap-2 border-b border-white/5 hover:bg-white/5 transition-colors items-center", style: { padding: "16px 20px" }, children: [(0, jsx_runtime_1.jsxs)("div", { className: "col-span-3 flex items-center gap-3 min-w-0", children: [app.iconUrl ? ((0, jsx_runtime_1.jsx)("img", { src: app.iconUrl, alt: app.name, className: "w-8 h-8 object-contain shrink-0" })) : ((0, jsx_runtime_1.jsx)("div", { className: "w-8 h-8 shrink-0 flex items-center justify-center bg-white/5 rounded-md border border-white/10", children: (0, jsx_runtime_1.jsx)(AppIcon, { size: 16, className: "text-cyan-400" }) })), (0, jsx_runtime_1.jsxs)("div", { className: "flex flex-col gap-1 min-w-0", children: [(0, jsx_runtime_1.jsx)("span", { className: "text-slate-200 text-sm font-semibold truncate leading-none", title: app.name, children: app.name }), (0, jsx_runtime_1.jsxs)("div", { className: "flex flex-wrap items-center gap-2 mt-1", children: [app.categoryType === "productive" && (0, jsx_runtime_1.jsx)("div", { style: { display: "flex", alignItems: "center", justifyItems: "center", justifyContent: "center", fontSize: "10px", padding: "0 6px", minHeight: "18px", borderRadius: "4px", backgroundColor: "rgba(6,182,212,0.1)", color: "#22d3ee", border: "1px solid rgba(6,182,212,0.3)", fontWeight: 600, letterSpacing: "0.05em", whiteSpace: "nowrap" }, children: "Productive" }), app.categoryType === "neutral" && (0, jsx_runtime_1.jsx)("div", { style: { display: "flex", alignItems: "center", justifyItems: "center", justifyContent: "center", fontSize: "10px", padding: "0 6px", minHeight: "18px", borderRadius: "4px", backgroundColor: "rgba(245,158,11,0.1)", color: "#fbbf24", border: "1px solid rgba(245,158,11,0.3)", fontWeight: 600, letterSpacing: "0.05em", whiteSpace: "nowrap" }, children: "Neutral" }), app.categoryType === "distracting" && (0, jsx_runtime_1.jsx)("div", { style: { display: "flex", alignItems: "center", justifyItems: "center", justifyContent: "center", fontSize: "10px", padding: "0 6px", minHeight: "18px", borderRadius: "4px", backgroundColor: "rgba(239,68,68,0.1)", color: "#f87171", border: "1px solid rgba(239,68,68,0.3)", fontWeight: 600, letterSpacing: "0.05em", whiteSpace: "nowrap" }, children: "Distracting" })] })] })] }), (0, jsx_runtime_1.jsxs)("div", { className: "col-span-2 flex items-center gap-2", children: [(0, jsx_runtime_1.jsx)(StatusDot, { color: statusColor }), (0, jsx_runtime_1.jsx)("span", { className: "text-slate-300 text-sm", style: { color: statusColor }, children: app.statusLabel })] }), (0, jsx_runtime_1.jsx)("span", { className: "col-span-2 text-slate-300 text-sm truncate", children: app.category }), (0, jsx_runtime_1.jsx)("span", { className: "col-span-1 text-slate-200 text-sm", children: app.focusTime }), (0, jsx_runtime_1.jsxs)("div", { className: "col-span-2 flex items-center gap-3", children: [(0, jsx_runtime_1.jsx)("div", { className: "flex-1 h-1.5 bg-white/10 rounded-full overflow-hidden", children: (0, jsx_runtime_1.jsx)("div", { className: "h-full rounded-full transition-all duration-500", style: { width: "".concat(app.usagePercent, "%"), background: "#06b6d4" } }) }), (0, jsx_runtime_1.jsxs)("span", { className: "text-slate-400 text-xs w-8 text-right font-medium", children: [app.usagePercent, "%"] })] }), (0, jsx_runtime_1.jsx)("div", { className: "col-span-1 flex justify-center items-center", children: (0, jsx_runtime_1.jsx)("div", { style: { display: "flex", alignItems: "center", justifyContent: "center", fontSize: "11px", fontWeight: 700, padding: "0 10px", minHeight: "22px", borderRadius: "5px", background: prodPillBg, color: prodPillColor, border: "1px solid ".concat(prodPillColor), letterSpacing: "0.05em", whiteSpace: "nowrap", minWidth: "45px" }, children: prodPillText }) }), (0, jsx_runtime_1.jsxs)("div", { className: "col-span-1 flex justify-end items-center gap-1.5 pr-2", children: [(0, jsx_runtime_1.jsx)("button", { className: "w-6 h-6 rounded flex items-center justify-center text-slate-400 hover:text-white border border-transparent hover:border-white/10 transition-colors bg-transparent", children: (0, jsx_runtime_1.jsx)(lucide_react_1.Shield, { size: 12 }) }), (0, jsx_runtime_1.jsx)("button", { className: "w-6 h-6 rounded flex items-center justify-center text-slate-400 hover:text-white border border-transparent hover:border-white/10 transition-colors bg-transparent", children: (0, jsx_runtime_1.jsx)("span", { className: "mb-2 leading-none", children: "..." }) })] })] }, app.id));
                                        }) }), (0, jsx_runtime_1.jsx)("div", { className: "px-5 mt-4 flex items-center justify-center", children: (0, jsx_runtime_1.jsxs)("button", { onClick: function () { return setActiveTab("Installed Apps"); }, className: "text-slate-300 hover:text-white text-xs font-semibold flex items-center gap-1 transition-colors", children: ["View All Applications ", (0, jsx_runtime_1.jsx)("span", { className: "text-[10px]", children: ">" })] }) })] }), (0, jsx_runtime_1.jsx)("div", { className: "col-span-4 flex flex-col gap-4", children: (0, jsx_runtime_1.jsxs)(framer_motion_1.motion.div, { variants: appCardVariants, initial: "hidden", animate: "show", className: "dashboard-card", style: __assign(__assign({}, glassCardStyle), { padding: 14 }), onMouseEnter: handleCardEnter, onMouseLeave: handleCardLeave, children: [(0, jsx_runtime_1.jsx)("div", { className: "flex items-center gap-2 mb-4", children: (0, jsx_runtime_1.jsx)("span", { style: { color: "var(--text-primary, #e2e8f0)", fontSize: 11, fontWeight: 700, letterSpacing: "0.05em", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }, children: "APPLICATION CATEGORIES" }) }), (0, jsx_runtime_1.jsxs)("div", { className: "flex items-start gap-4", children: [(0, jsx_runtime_1.jsx)(DonutChart, { segments: dynamicCategories, size: 90, stroke: 14, centerText: isDemoMode ? 142 : undefined }), (0, jsx_runtime_1.jsx)("div", { className: "flex flex-col gap-1.5 flex-1 min-w-0", children: dynamicCategories.map(function (seg) { return ((0, jsx_runtime_1.jsxs)("div", { className: "flex items-center justify-between", children: [(0, jsx_runtime_1.jsxs)("div", { className: "flex items-center gap-1.5", children: [(0, jsx_runtime_1.jsx)("span", { className: "w-2 h-2 rounded-full shrink-0", style: { background: seg.color } }), (0, jsx_runtime_1.jsx)("span", { className: "text-slate-400 text-[11px] truncate", children: seg.label })] }), (0, jsx_runtime_1.jsxs)("span", { className: "text-slate-500 text-[11px] font-semibold", children: [seg.value, "%"] })] }, seg.label)); }) })] })] }) }), (0, jsx_runtime_1.jsxs)(framer_motion_1.motion.div, { variants: appCardVariants, initial: "hidden", animate: "show", className: "dashboard-card", style: __assign(__assign({}, glassCardStyle), { padding: 14 }), onMouseEnter: handleCardEnter, onMouseLeave: handleCardLeave, children: [(0, jsx_runtime_1.jsxs)("div", { className: "flex justify-between items-center mb-4", children: [(0, jsx_runtime_1.jsx)("div", { className: "flex items-center gap-2", children: (0, jsx_runtime_1.jsx)("span", { style: { color: "var(--text-primary, #e2e8f0)", fontSize: 11, fontWeight: 700, letterSpacing: "0.05em", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }, children: "TOP PRODUCTIVE APPLICATIONS" }) }), (0, jsx_runtime_1.jsx)("button", { onClick: function () { return setActiveTab("Installed Apps"); }, className: "text-cyan-400 text-[10px] font-semibold tracking-wider hover:underline", children: "View All" })] }), (0, jsx_runtime_1.jsx)("div", { className: "flex flex-col gap-3", children: dynamicTopApps.map(function (app, idx) {
                                            var AppIcon = app.icon;
                                            return ((0, jsx_runtime_1.jsxs)("div", { className: "flex items-center gap-3", children: [app.iconUrl ? ((0, jsx_runtime_1.jsx)("img", { src: app.iconUrl, alt: app.name, className: "w-4 h-4 object-contain shrink-0" })) : ((0, jsx_runtime_1.jsx)("div", { className: "w-4 h-4 flex items-center justify-center shrink-0", children: (0, jsx_runtime_1.jsx)(AppIcon, { size: 14, className: "text-cyan-400" }) })), (0, jsx_runtime_1.jsx)("span", { className: "text-slate-200 text-xs font-semibold flex-1 min-w-0 truncate", children: app.name }), (0, jsx_runtime_1.jsx)("div", { className: "w-20 h-1.5 rounded-full bg-white/5 overflow-hidden shrink-0", children: (0, jsx_runtime_1.jsx)("div", { className: "h-full rounded-full", style: { width: "".concat(app.percent, "%"), background: "#06b6d4" } }) }), (0, jsx_runtime_1.jsx)("span", { className: "text-slate-200 text-xs w-12 text-right shrink-0", children: app.time })] }, idx));
                                        }) })] })] })) /* Application Control panel */, (0, jsx_runtime_1.jsxs)(framer_motion_1.motion.div, { variants: appCardVariants, initial: "hidden", animate: "show", className: "dashboard-card", style: __assign(__assign({}, glassCardStyle), { padding: 14 }), onMouseEnter: handleCardEnter, onMouseLeave: handleCardLeave, children: [(0, jsx_runtime_1.jsx)("div", { className: "flex items-center gap-2 mb-4", children: (0, jsx_runtime_1.jsx)("span", { style: { color: "var(--text-primary, #e2e8f0)", fontSize: 11, fontWeight: 700, letterSpacing: "0.05em", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }, children: "APPLICATION CONTROL" }) }), (0, jsx_runtime_1.jsxs)("div", { className: "grid grid-cols-4 gap-2 mb-3", children: [(0, jsx_runtime_1.jsxs)("button", { onClick: function () { setActiveTab("App Rules"); }, className: "flex flex-col items-center gap-1.5 group cursor-pointer bg-transparent border-none", children: [(0, jsx_runtime_1.jsx)("div", { className: "w-10 h-10 rounded-xl flex items-center justify-center transition-all bg-[#ef4444]/10 border border-[#ef4444]/20 group-hover:bg-[#ef4444]/20", children: (0, jsx_runtime_1.jsx)(lucide_react_1.ShieldOff, { size: 16, color: "#ef4444" }) }), (0, jsx_runtime_1.jsxs)("span", { className: "text-slate-400 text-[9px] font-semibold text-center leading-tight", children: ["Block", (0, jsx_runtime_1.jsx)("br", {}), "Application"] })] }), (0, jsx_runtime_1.jsxs)("button", { onClick: function () { setActiveTab("App Rules"); }, className: "flex flex-col items-center gap-1.5 group cursor-pointer bg-transparent border-none", children: [(0, jsx_runtime_1.jsx)("div", { className: "w-10 h-10 rounded-xl flex items-center justify-center transition-all bg-[#f59e0b]/10 border border-[#f59e0b]/20 group-hover:bg-[#f59e0b]/20", children: (0, jsx_runtime_1.jsx)(lucide_react_1.Clock, { size: 16, color: "#f59e0b" }) }), (0, jsx_runtime_1.jsxs)("span", { className: "text-slate-400 text-[9px] font-semibold text-center leading-tight", children: ["Set Time", (0, jsx_runtime_1.jsx)("br", {}), "Limit"] })] }), (0, jsx_runtime_1.jsxs)("button", { onClick: function () { setActiveTab("App Rules"); }, className: "flex flex-col items-center gap-1.5 group cursor-pointer bg-transparent border-none", children: [(0, jsx_runtime_1.jsx)("div", { className: "w-10 h-10 rounded-xl flex items-center justify-center transition-all bg-[#22c55e]/10 border border-[#22c55e]/20 group-hover:bg-[#22c55e]/20", children: (0, jsx_runtime_1.jsx)(lucide_react_1.ShieldCheck, { size: 16, color: "#22c55e" }) }), (0, jsx_runtime_1.jsxs)("span", { className: "text-slate-400 text-[9px] font-semibold text-center leading-tight", children: ["Allow", (0, jsx_runtime_1.jsx)("br", {}), "Always"] })] }), (0, jsx_runtime_1.jsxs)("button", { onClick: function () { setActiveTab("App Rules"); }, className: "flex flex-col items-center gap-1.5 group cursor-pointer bg-transparent border-none", children: [(0, jsx_runtime_1.jsx)("div", { className: "w-10 h-10 rounded-xl flex items-center justify-center transition-all bg-[#a855f7]/10 border border-[#a855f7]/20 group-hover:bg-[#a855f7]/20", children: (0, jsx_runtime_1.jsx)(lucide_react_1.Sliders, { size: 16, color: "#a855f7" }) }), (0, jsx_runtime_1.jsxs)("span", { className: "text-slate-400 text-[9px] font-semibold text-center leading-tight", children: ["Create", (0, jsx_runtime_1.jsx)("br", {}), "Rule"] })] })] }), (0, jsx_runtime_1.jsx)("p", { className: "text-[10px] text-slate-500", children: "Manage how applications behave during focus sessions." })] })] }))] }));
    div >
    ;
}
{ /* ──────────────── INSTALLED APPS TAB ──────────────── */ }
{
    activeTab === "Installed Apps" && ((0, jsx_runtime_1.jsxs)(framer_motion_1.motion.div, { variants: appCardVariants, initial: "hidden", animate: "show", className: "flex flex-col gap-4 dashboard-card", style: __assign(__assign({}, glassCardStyle), { padding: 14 }), children: [(0, jsx_runtime_1.jsxs)("div", { className: "flex flex-col md:flex-row justify-between items-center gap-4 border-b border-white/5 pb-4", children: [(0, jsx_runtime_1.jsxs)("div", { className: "flex items-center gap-3 w-full md:w-auto", children: [(0, jsx_runtime_1.jsxs)("div", { className: "relative w-full md:w-64", children: [(0, jsx_runtime_1.jsx)(lucide_react_1.Search, { size: 14, className: "absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" }), (0, jsx_runtime_1.jsx)("input", { value: search, onChange: function (e) { return setSearch(e.target.value); }, placeholder: "Search executable/name...", className: "sdes-input pl-9 py-1.5 text-sm" })] }), (0, jsx_runtime_1.jsxs)("select", { value: categoryFilter, onChange: function (e) { return setCategoryFilter(e.target.value); }, className: "bg-white/5 border border-white/10 rounded-lg px-3 py-1.5 text-slate-300 text-sm outline-none cursor-pointer", children: [(0, jsx_runtime_1.jsx)("option", { children: "All Categories" }), AVAILABLE_CATEGORIES.map(function (cat) { return ((0, jsx_runtime_1.jsx)("option", { children: cat }, cat)); })] })] }), (0, jsx_runtime_1.jsxs)("div", { className: "text-slate-400 text-xs font-semibold", children: ["Showing ", filteredApps.length, " of ", mappedApps.length, " applications"] })] }), (0, jsx_runtime_1.jsx)("div", { className: "overflow-x-auto max-h-[400px] overflow-y-auto scrollbar-thin", children: (0, jsx_runtime_1.jsxs)("table", { className: "w-full text-left border-collapse", children: [(0, jsx_runtime_1.jsx)("thead", { children: (0, jsx_runtime_1.jsxs)("tr", { className: "text-slate-500 text-[10px] font-bold tracking-[0.08em] border-b border-white/5 uppercase", children: [(0, jsx_runtime_1.jsx)("th", { style: { padding: "6px 12px" }, children: "Application / Executable" }), (0, jsx_runtime_1.jsx)("th", { style: { padding: "6px 12px" }, children: "Category (Editable)" }), (0, jsx_runtime_1.jsx)("th", { style: { padding: "6px 12px" }, children: "Status" }), (0, jsx_runtime_1.jsx)("th", { style: { padding: "6px 12px" }, children: "Focus Rule" }), (0, jsx_runtime_1.jsx)("th", { style: { padding: "6px 12px", textAlign: "center" }, children: "Toggle Action" })] }) }), (0, jsx_runtime_1.jsx)("tbody", { children: filteredApps.length === 0 ? ((0, jsx_runtime_1.jsx)("tr", { children: (0, jsx_runtime_1.jsx)("td", { colSpan: 5, className: "py-8 text-center text-slate-500 text-sm", children: "No applications match your filter query." }) })) : (filteredApps.map(function (app) {
                                var statusColor = app.isWhitelisted ? "#22c55e" : "#ef4444";
                                var AppIcon = app.icon;
                                return ((0, jsx_runtime_1.jsxs)("tr", { className: "border-b border-white/5 hover:bg-white/5 transition-colors", children: [(0, jsx_runtime_1.jsx)("td", { style: { padding: "8px 12px" }, children: (0, jsx_runtime_1.jsxs)("div", { className: "flex items-center gap-2.5 min-w-0", children: [(0, jsx_runtime_1.jsx)("div", { className: "w-8 h-8 rounded-md bg-white/5 border border-white/10 flex items-center justify-center shrink-0", children: (0, jsx_runtime_1.jsx)(AppIcon, { size: 14, className: "text-slate-400" }) }), (0, jsx_runtime_1.jsxs)("div", { className: "min-w-0", children: [(0, jsx_runtime_1.jsx)("div", { className: "text-slate-200 text-sm font-semibold truncate", children: app.name }), (0, jsx_runtime_1.jsx)("div", { className: "text-[10px] text-slate-500 truncate", children: app.exeName })] })] }) }), (0, jsx_runtime_1.jsx)("td", { style: { padding: "8px 12px" }, children: (0, jsx_runtime_1.jsxs)("select", { value: app.category, onChange: function (e) { return handleCategoryChange(app, e.target.value); }, className: "bg-white/5 border border-white/10 rounded-md px-2 py-1 text-slate-300 text-xs outline-none cursor-pointer focus:border-cyan-500/40", children: [AVAILABLE_CATEGORIES.map(function (cat) { return ((0, jsx_runtime_1.jsx)("option", { value: cat, children: cat }, cat)); }), (0, jsx_runtime_1.jsx)("option", { value: "Uncategorized", children: "Uncategorized" })] }) }), (0, jsx_runtime_1.jsx)("td", { style: { padding: "8px 12px" }, children: (0, jsx_runtime_1.jsxs)("div", { className: "flex items-center gap-1.5", children: [(0, jsx_runtime_1.jsx)(StatusDot, { color: statusColor }), (0, jsx_runtime_1.jsx)("span", { className: "text-slate-300 text-xs font-semibold", children: app.statusLabel })] }) }), (0, jsx_runtime_1.jsx)("td", { style: { padding: "8px 12px" }, children: (0, jsx_runtime_1.jsx)("span", { className: "text-[10px] font-bold px-2 py-0.5 rounded-full ".concat(app.isWhitelisted ? "bg-cyan-500/10 text-cyan-400" : "bg-red-500/10 text-red-400"), children: app.isWhitelisted ? "Permitted" : "Blocked" }) }), (0, jsx_runtime_1.jsx)("td", { style: { padding: "8px 12px", textAlign: "center" }, children: (0, jsx_runtime_1.jsx)("button", { onClick: function () { return handleToggleRestriction(app); }, className: "mx-auto w-8 h-8 rounded-md bg-white/5 border border-white/10 flex items-center justify-center text-slate-400 hover:text-cyan-400 hover:border-cyan-500/30 transition-all cursor-pointer", title: app.isWhitelisted ? "Restrict app" : "Allow app", children: app.isWhitelisted ? ((0, jsx_runtime_1.jsx)(lucide_react_1.ShieldCheck, { size: 14, color: "#22c55e" })) : ((0, jsx_runtime_1.jsx)(lucide_react_1.ShieldOff, { size: 14, color: "#ef4444" })) }) })] }, app.id));
                            })) })] }) })] }));
}
{ /* ──────────────── APP RULES TAB ──────────────── */ }
{
    activeTab === "App Rules" && ((0, jsx_runtime_1.jsx)("div", { className: "grid grid-cols-12 gap-4", children: (0, jsx_runtime_1.jsxs)(framer_motion_1.motion.div, { variants: appCardVariants, initial: "hidden", animate: "show", className: "col-span-5 flex flex-col dashboard-card", style: __assign(__assign({}, glassCardStyle), { padding: 0 }), onMouseEnter: handleCardEnter, onMouseLeave: handleCardLeave, children: [(0, jsx_runtime_1.jsx)("div", { className: "p-5 pb-4 border-b border-white/10 flex justify-between items-center bg-gradient-to-r from-cyan-500/5 to-transparent", children: (0, jsx_runtime_1.jsxs)("div", { children: [(0, jsx_runtime_1.jsx)("h2", { className: "text-white text-sm font-bold tracking-[0.12em] uppercase", style: { fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }, children: "Add Custom Rule" }), (0, jsx_runtime_1.jsx)("p", { className: "text-slate-400 text-xs mt-1", children: "Define execution policies for specific application paths or processes." })] }) }), (0, jsx_runtime_1.jsx)("div", { className: "p-5", children: (0, jsx_runtime_1.jsxs)("form", { onSubmit: handleAddCustomRule, className: "flex flex-col gap-4", children: [(0, jsx_runtime_1.jsxs)("div", { children: [(0, jsx_runtime_1.jsx)("label", { className: "block text-slate-400 text-xs font-bold mb-1.5", children: "Executable File Name:" }), (0, jsx_runtime_1.jsx)("input", { type: "text", value: newRuleExe, onChange: function (e) { return setNewRuleExe(e.target.value); }, placeholder: "e.g. discord.exe, steam.exe", className: "sdes-input" }), (0, jsx_runtime_1.jsx)("p", { className: "text-[10px] text-slate-500 mt-1", children: "Must match the system process name exactly, including extension." })] }), (0, jsx_runtime_1.jsxs)("div", { children: [(0, jsx_runtime_1.jsx)("label", { className: "block text-slate-400 text-xs font-bold mb-1.5", children: "Productivity Category:" }), (0, jsx_runtime_1.jsx)("select", { value: newRuleCategory, onChange: function (e) { return setNewRuleCategory(e.target.value); }, className: "sdes-input cursor-pointer", children: AVAILABLE_CATEGORIES.map(function (cat) { return ((0, jsx_runtime_1.jsx)("option", { value: cat, children: cat }, cat)); }) })] }), (0, jsx_runtime_1.jsxs)("div", { children: [(0, jsx_runtime_1.jsx)("label", { className: "block text-slate-400 text-xs font-bold mb-2", children: "Access Level Policy:" }), (0, jsx_runtime_1.jsxs)("div", { className: "flex gap-4", children: [(0, jsx_runtime_1.jsxs)("label", { className: "flex items-center gap-2 text-slate-300 text-xs cursor-pointer", children: [(0, jsx_runtime_1.jsx)("input", { type: "radio", checked: newRuleWhitelisted, onChange: function () { return setNewRuleWhitelisted(true); }, className: "accent-cyan-500" }), (0, jsx_runtime_1.jsx)(lucide_react_1.ShieldCheck, { size: 14, className: "text-green-400" }), "Allow Always (Whitelisted)"] }), (0, jsx_runtime_1.jsxs)("label", { className: "flex items-center gap-2 text-slate-300 text-xs cursor-pointer", children: [(0, jsx_runtime_1.jsx)("input", { type: "radio", checked: !newRuleWhitelisted, onChange: function () { return setNewRuleWhitelisted(false); }, className: "accent-red-500" }), (0, jsx_runtime_1.jsx)(lucide_react_1.ShieldOff, { size: 14, className: "text-red-400" }), "Block (Restricted)"] })] })] }), ruleError && ((0, jsx_runtime_1.jsx)("div", { className: "bg-red-500/10 border border-red-500/30 rounded-lg p-2.5 text-xs text-red-400", children: ruleError })), ruleSuccess && ((0, jsx_runtime_1.jsx)("div", { className: "bg-green-500/10 border border-green-500/30 rounded-lg p-2.5 text-xs text-green-400", children: ruleSuccess })), (0, jsx_runtime_1.jsxs)("button", { type: "submit", className: "sdes-btn-primary mt-2", children: [(0, jsx_runtime_1.jsx)(lucide_react_1.Plus, { size: 14 }), "Register Rule"] })] }) })] }) })) /* Active Rules List */;
    { /* Active Rules List */ }
    (0, jsx_runtime_1.jsxs)(framer_motion_1.motion.div, { variants: appCardVariants, initial: "hidden", animate: "show", className: "col-span-7 flex flex-col dashboard-card", style: __assign(__assign({}, glassCardStyle), { padding: 0 }), onMouseEnter: handleCardEnter, onMouseLeave: handleCardLeave, children: [(0, jsx_runtime_1.jsxs)("div", { className: "p-5 pb-4 border-b border-white/10 flex justify-between items-center", children: [(0, jsx_runtime_1.jsxs)("div", { children: [(0, jsx_runtime_1.jsx)("h2", { className: "text-white text-sm font-bold tracking-[0.12em] uppercase", style: { fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }, children: "Active Custom Rules" }), (0, jsx_runtime_1.jsx)("p", { className: "text-slate-400 text-xs mt-1", children: "Manage manually added execution policies." })] }), (0, jsx_runtime_1.jsxs)("span", { className: "text-slate-500 text-xs px-3 py-1 rounded-full bg-white/5 border border-white/10", children: [mappedApps.length, " Rules Registered"] })] }), (0, jsx_runtime_1.jsx)("div", { className: "flex flex-col gap-2 p-5 max-h-[360px] overflow-y-auto scrollbar-thin", children: mappedApps.slice(0, 15).map(function (app) { return ((0, jsx_runtime_1.jsxs)("div", { className: "bg-white/5 border border-white/5 rounded-xl p-3 flex justify-between items-center", children: [(0, jsx_runtime_1.jsxs)("div", { className: "flex items-center gap-3", children: [(0, jsx_runtime_1.jsx)(app.icon, { size: 14, className: "text-slate-400" }), (0, jsx_runtime_1.jsxs)("div", { children: [(0, jsx_runtime_1.jsx)("div", { className: "text-slate-200 text-xs font-semibold", children: app.name }), (0, jsx_runtime_1.jsx)("div", { className: "text-[10px] text-slate-500", children: app.exeName })] })] }), (0, jsx_runtime_1.jsxs)("div", { className: "flex items-center gap-3", children: [(0, jsx_runtime_1.jsx)("span", { className: "text-[10px] font-semibold text-slate-400 bg-white/5 px-2 py-0.5 rounded-md", children: app.category }), (0, jsx_runtime_1.jsx)("button", { onClick: function () { return handleToggleRestriction(app); }, className: "w-6 h-6 rounded-md hover:bg-white/5 flex items-center justify-center transition-all cursor-pointer", title: "Toggle Access", children: app.isWhitelisted ? ((0, jsx_runtime_1.jsx)(lucide_react_1.ShieldCheck, { size: 14, className: "text-green-400" })) : ((0, jsx_runtime_1.jsx)(lucide_react_1.ShieldOff, { size: 14, className: "text-red-400" })) })] })] }, app.id)); }) })] });
    div >
    ;
}
{ /* ──────────────── USAGE ANALYTICS TAB ──────────────── */ }
{
    activeTab === "Usage Analytics" && ((0, jsx_runtime_1.jsxs)(framer_motion_1.motion.div, { variants: appCardVariants, initial: "hidden", animate: "show", className: "flex flex-col dashboard-card", style: __assign(__assign({}, glassCardStyle), { padding: 0 }), children: [(0, jsx_runtime_1.jsx)("div", { className: "p-5 pb-4 border-b border-white/10", children: (0, jsx_runtime_1.jsxs)("div", { children: [(0, jsx_runtime_1.jsx)("h2", { className: "text-white text-sm font-bold tracking-[0.12em] uppercase", style: { fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }, children: "Applications System Analytics" }), (0, jsx_runtime_1.jsx)("p", { className: "text-slate-400 text-xs mt-1", children: "Real-time metrics and usage patterns for executable tracking." })] }) }), (0, jsx_runtime_1.jsxs)("div", { className: "grid grid-cols-2 gap-4 p-5", children: [(0, jsx_runtime_1.jsxs)("div", { className: "bg-white/5 border border-white/5 rounded-xl p-4 flex flex-col gap-4", children: [(0, jsx_runtime_1.jsx)("span", { className: "text-slate-300 text-xs font-bold tracking-wider", children: "Access Policy Distribution" }), (0, jsx_runtime_1.jsxs)("div", { className: "flex items-center gap-8 justify-center py-6", children: [(0, jsx_runtime_1.jsxs)("div", { className: "flex flex-col items-center", children: [(0, jsx_runtime_1.jsx)("span", { className: "text-cyan-400 text-2xl font-bold", style: { fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }, children: apps.filter(function (a) { return a.isWhitelisted; }).length }), (0, jsx_runtime_1.jsx)("span", { className: "text-slate-400 text-[10px] font-semibold mt-1", children: "Allowed Apps" })] }), (0, jsx_runtime_1.jsx)("div", { className: "w-px h-12 bg-white/5" }), (0, jsx_runtime_1.jsxs)("div", { className: "flex flex-col items-center", children: [(0, jsx_runtime_1.jsx)("span", { className: "text-red-400 text-2xl font-bold", style: { fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }, children: apps.filter(function (a) { return !a.isWhitelisted; }).length }), (0, jsx_runtime_1.jsx)("span", { className: "text-slate-400 text-[10px] font-semibold mt-1", children: "Restricted Apps" })] })] }), (0, jsx_runtime_1.jsxs)("div", { className: "w-full h-2 rounded-full bg-white/5 overflow-hidden flex", children: [(0, jsx_runtime_1.jsx)("div", { style: { width: "".concat((apps.filter(function (a) { return a.isWhitelisted; }).length / (apps.length || 1)) * 100, "%") }, className: "bg-cyan-500 h-full" }), (0, jsx_runtime_1.jsx)("div", { style: { width: "".concat((apps.filter(function (a) { return !a.isWhitelisted; }).length / (apps.length || 1)) * 100, "%") }, className: "bg-red-500 h-full" })] })] }), (0, jsx_runtime_1.jsxs)("div", { className: "bg-white/5 border border-white/5 rounded-xl p-4 flex flex-col gap-3", children: [(0, jsx_runtime_1.jsx)("span", { className: "text-slate-300 text-xs font-bold tracking-wider", children: "Rules per Category" }), (0, jsx_runtime_1.jsx)("div", { className: "flex flex-col gap-2 max-h-[160px] overflow-y-auto scrollbar-thin", children: dynamicCategories.map(function (seg) { return ((0, jsx_runtime_1.jsxs)("div", { className: "flex flex-col gap-1", children: [(0, jsx_runtime_1.jsxs)("div", { className: "flex justify-between text-[11px] text-slate-400", children: [(0, jsx_runtime_1.jsx)("span", { children: seg.label }), (0, jsx_runtime_1.jsxs)("span", { className: "font-semibold", children: [seg.value, "%"] })] }), (0, jsx_runtime_1.jsx)("div", { className: "w-full h-1 bg-white/5 rounded-full overflow-hidden", children: (0, jsx_runtime_1.jsx)("div", { style: { width: "".concat(seg.value, "%"), background: seg.color }, className: "h-full rounded-full" }) })] }, seg.label)); }) })] })] })] }));
}
div >
;
div >
;
;
