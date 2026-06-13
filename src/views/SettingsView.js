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
exports.default = SettingsView;
var jsx_runtime_1 = require("react/jsx-runtime");
var react_1 = require("react");
var lucide_react_1 = require("lucide-react");
var sonner_1 = require("sonner");
var shared_1 = require("../components/shared");
var TelemetryContext_1 = require("../context/TelemetryContext");
var AnimationContext_1 = require("../context/AnimationContext");
var AppearanceContext_1 = require("../context/AppearanceContext");
var ThemeContext_1 = require("../context/ThemeContext");
var tauriApi_1 = require("../lib/tauriApi");
/* ─── Constants ─── */
var TABS = ["General", "Focus Engine", "Schedule & Breaks", "Appearance", "Notifications", "Security", "Integrations", "Advanced"];
var ACCENT_COLORS = [
    { hex: "#06b6d4", label: "Cyan" },
    { hex: "#a855f7", label: "Purple" },
    { hex: "#22c55e", label: "Green" },
    { hex: "#f59e0b", label: "Amber" },
    { hex: "#ef4444", label: "Red" },
    { hex: "#ec4899", label: "Pink" },
];
var LANGUAGES = ["English", "Spanish", "French", "German", "Japanese"];
var FOCUS_MODES = ["Deep Focus", "Light Focus", "Learning", "Creative"];
var BLOCK_LEVELS = ["Strict", "Moderate", "Light", "Off"];
var GRACE_PERIODS = ["5 seconds", "10 seconds", "15 seconds", "30 seconds", "1 minute"];
var DAILY_GOALS = ["4 hours", "6 hours", "8 hours", "10 hours", "12 hours"];
var BREAK_INTERVALS = ["25 minutes", "45 minutes", "60 minutes", "90 minutes"];
var BREAK_DURATIONS = ["5 minutes", "10 minutes", "15 minutes", "20 minutes"];
var SESSION_DURATIONS = ["25 minutes", "45 minutes", "60 minutes", "90 minutes", "120 minutes"];
var LONG_BREAK_AFTER = ["2 sessions", "3 sessions", "4 sessions", "5 sessions"];
var AUTO_LOCK_TIMES = ["Never", "5 minutes", "10 minutes", "15 minutes", "30 minutes"];
/* ─── Glass Card shared styles matching Reports screen exactly ─── */
var GLASS_STYLE = {
    background: "rgba(255,255,255,0.05)",
    backdropFilter: "blur(0.5px)",
    WebkitBackdropFilter: "blur(0.5px)",
    borderRadius: "var(--card-radius, 18px)",
    border: "1px solid rgba(6,182,212,0.18)",
    boxShadow: "inset 0 1px 0 rgba(255,255,255,0.04)",
};
var SECTION_LABEL_STYLE = {
    color: "var(--text-secondary, #94a3b8)",
    fontSize: 10,
    fontWeight: 700,
    letterSpacing: "0.12em",
    textTransform: "uppercase",
    fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
};
/* ─── Inline Dropdown Component ─── */
function SelectDropdown(_a) {
    var value = _a.value, options = _a.options, onChange = _a.onChange, _label = _a.label;
    var _b = (0, react_1.useState)(false), open = _b[0], setOpen = _b[1];
    var ref = (0, react_1.useRef)(null);
    (0, react_1.useEffect)(function () {
        function handleClick(e) {
            if (ref.current && !ref.current.contains(e.target))
                setOpen(false);
        }
        document.addEventListener("mousedown", handleClick);
        return function () { return document.removeEventListener("mousedown", handleClick); };
    }, []);
    return ((0, jsx_runtime_1.jsxs)("div", { ref: ref, style: { position: "relative", minWidth: 120, zIndex: open ? 50 : 1 }, children: [(0, jsx_runtime_1.jsxs)("button", { onClick: function () { return setOpen(function (o) { return !o; }); }, style: {
                    display: "flex", alignItems: "center", gap: 8,
                    padding: "7px 12px", borderRadius: 8,
                    background: "rgba(255,255,255,0.05)",
                    border: open ? "1px solid rgba(6,182,212,0.4)" : "1px solid rgba(255,255,255,0.1)",
                    color: "var(--text-primary, #e2e8f0)", fontSize: 12, fontWeight: 600,
                    fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.04em",
                    cursor: "pointer", transition: "all 0.2s ease",
                    whiteSpace: "nowrap",
                    boxShadow: open ? "0 0 12px rgba(6,182,212,0.15)" : "none",
                }, children: [value, (0, jsx_runtime_1.jsx)(lucide_react_1.ChevronDown, { size: 12, style: { color: "var(--text-muted, #64748b)", transform: open ? "rotate(180deg)" : "rotate(0)", transition: "transform 0.2s" } })] }), open && ((0, jsx_runtime_1.jsx)("div", { style: {
                    position: "absolute", right: 0, top: "calc(100% + 6px)", zIndex: 200,
                    background: "rgba(8,13,28,0.97)", backdropFilter: "blur(24px)",
                    border: "1px solid rgba(6,182,212,0.2)", borderRadius: 10,
                    padding: "4px", minWidth: "100%",
                    maxHeight: "300px", overflowY: "auto",
                    boxShadow: "0 16px 48px rgba(0,0,0,0.6), 0 0 20px rgba(6,182,212,0.08)",
                }, children: options.map(function (opt) { return ((0, jsx_runtime_1.jsxs)("div", { onClick: function () { onChange(opt); setOpen(false); }, style: {
                        display: "flex", alignItems: "center", justifyContent: "space-between",
                        padding: "8px 12px", borderRadius: 7, cursor: "pointer",
                        color: opt === value ? "#06b6d4" : "#94a3b8",
                        fontSize: 12, fontWeight: 600, letterSpacing: "0.04em",
                        background: opt === value ? "rgba(6,182,212,0.08)" : "transparent",
                        transition: "all 0.15s ease",
                    }, onMouseEnter: function (e) { e.currentTarget.style.background = "rgba(6,182,212,0.1)"; e.currentTarget.style.color = "#e2e8f0"; }, onMouseLeave: function (e) { e.currentTarget.style.background = opt === value ? "rgba(6,182,212,0.08)" : "transparent"; e.currentTarget.style.color = opt === value ? "#06b6d4" : "#94a3b8"; }, children: [opt, opt === value && (0, jsx_runtime_1.jsx)(lucide_react_1.Check, { size: 12, style: { color: "#06b6d4" } })] }, opt)); }) }))] }));
}
/* ─── Inline Input Component ─── */
function SettingInput(_a) {
    var value = _a.value, placeholder = _a.placeholder, onChange = _a.onChange, onBlur = _a.onBlur;
    return ((0, jsx_runtime_1.jsx)("input", { value: value, placeholder: placeholder, onChange: function (e) { return onChange(e.target.value); }, onBlur: function (e) {
            e.currentTarget.style.borderColor = "rgba(255,255,255,0.1)";
            onBlur === null || onBlur === void 0 ? void 0 : onBlur();
        }, style: {
            background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)",
            borderRadius: 8, padding: "7px 12px", color: "var(--text-primary, #e2e8f0)", fontSize: 12,
            fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", width: 130,
            outline: "none", transition: "all 0.2s"
        }, onFocus: function (e) { return e.currentTarget.style.borderColor = "rgba(6,182,212,0.4)"; } }));
}
/* ─── Setting Row ─── */
function SettingRow(_a) {
    var Icon = _a.icon, label = _a.label, sub = _a.sub, right = _a.right, _b = _a.accent, accent = _b === void 0 ? "#06b6d4" : _b;
    return ((0, jsx_runtime_1.jsxs)("div", { style: {
            display: "flex", alignItems: "center", justifyContent: "space-between",
            gap: 16, padding: "10px 0",
            borderBottom: "1px solid rgba(255,255,255,0.04)",
        }, children: [(0, jsx_runtime_1.jsxs)("div", { style: { display: "flex", alignItems: "center", gap: 14, flex: 1, minWidth: 0 }, children: [(0, jsx_runtime_1.jsx)("div", { style: {
                            width: 30, height: 30, borderRadius: 8, flexShrink: 0,
                            background: "".concat(accent, "14"),
                            border: "1px solid ".concat(accent, "25"),
                            display: "flex", alignItems: "center", justifyContent: "center",
                        }, children: (0, jsx_runtime_1.jsx)(Icon, { size: 15, style: { color: accent } }) }), (0, jsx_runtime_1.jsxs)("div", { style: { minWidth: 0 }, children: [(0, jsx_runtime_1.jsx)("div", { style: { color: "var(--text-primary, #e2e8f0)", fontSize: 12, fontWeight: 600, letterSpacing: "0.03em", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }, children: label }), (0, jsx_runtime_1.jsx)("div", { style: { color: "var(--text-muted, #475569)", fontSize: 11, marginTop: 2, letterSpacing: "0.02em", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }, children: sub })] })] }), (0, jsx_runtime_1.jsx)("div", { style: { flexShrink: 0, display: "flex", alignItems: "center" }, children: right })] }));
}
/* ─── Section Card ─── */
function SectionCard(_a) {
    var title = _a.title, children = _a.children, _b = _a.accentColor, accentColor = _b === void 0 ? "#06b6d4" : _b, style = _a.style;
    return ((0, jsx_runtime_1.jsxs)("div", { className: "dashboard-card", style: __assign(__assign(__assign({}, GLASS_STYLE), { padding: "14px 18px 4px 18px" }), style), children: [(0, jsx_runtime_1.jsxs)("div", { style: { display: "flex", alignItems: "center", gap: 10, marginBottom: 4 }, children: [(0, jsx_runtime_1.jsx)("div", { style: { width: 10, height: 10, borderRadius: 3, background: "linear-gradient(135deg, ".concat(accentColor, ", #a855f7)") } }), (0, jsx_runtime_1.jsx)("span", { style: SECTION_LABEL_STYLE, children: title })] }), children] }));
}
/* ─── Password Modal ─── */
function PasswordModal(_a) {
    var _this = this;
    var onClose = _a.onClose;
    var _b = (0, react_1.useState)(""), current = _b[0], setCurrent = _b[1];
    var _c = (0, react_1.useState)(""), next = _c[0], setNext = _c[1];
    var _d = (0, react_1.useState)(""), confirm = _d[0], setConfirm = _d[1];
    var _e = (0, react_1.useState)(false), saving = _e[0], setSaving = _e[1];
    var handleSave = function () { return __awaiter(_this, void 0, void 0, function () {
        var _a;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    if (!next || next !== confirm) {
                        sonner_1.toast.error("Passwords do not match");
                        return [2 /*return*/];
                    }
                    setSaving(true);
                    _b.label = 1;
                case 1:
                    _b.trys.push([1, 3, 4, 5]);
                    return [4 /*yield*/, (0, tauriApi_1.changePassword)(next)];
                case 2:
                    _b.sent();
                    sonner_1.toast.success("Password changed successfully");
                    onClose();
                    return [3 /*break*/, 5];
                case 3:
                    _a = _b.sent();
                    sonner_1.toast.error("Failed to change password");
                    return [3 /*break*/, 5];
                case 4:
                    setSaving(false);
                    return [7 /*endfinally*/];
                case 5: return [2 /*return*/];
            }
        });
    }); };
    var inputStyle = {
        width: "100%", padding: "10px 14px", borderRadius: 9,
        background: "rgba(8,12,24,0.15)", border: "1px solid rgba(255,255,255,0.1)",
        color: "var(--text-primary, #e2e8f0)", fontSize: 13, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
        outline: "none", letterSpacing: "0.04em",
    };
    return ((0, jsx_runtime_1.jsx)("div", { style: { position: "fixed", inset: 0, zIndex: 500, background: "rgba(0,0,0,0.7)", backdropFilter: "blur(8px)", display: "flex", alignItems: "center", justifyContent: "center" }, children: (0, jsx_runtime_1.jsxs)("div", { className: "dashboard-card", style: __assign(__assign({}, GLASS_STYLE), { padding: 22, width: 360 }), children: [(0, jsx_runtime_1.jsxs)("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }, children: [(0, jsx_runtime_1.jsx)("span", { style: { color: "var(--text-white, #fff)", fontSize: 15, fontWeight: 700, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.06em" }, children: "Change Password" }), (0, jsx_runtime_1.jsx)("button", { onClick: onClose, style: { background: "none", border: "none", color: "var(--text-muted, #64748b)", cursor: "pointer" }, children: (0, jsx_runtime_1.jsx)(lucide_react_1.X, { size: 18 }) })] }), (0, jsx_runtime_1.jsxs)("div", { style: { display: "flex", flexDirection: "column", gap: 12 }, children: [(0, jsx_runtime_1.jsx)("input", { style: inputStyle, type: "password", placeholder: "Current Password", value: current, onChange: function (e) { return setCurrent(e.target.value); } }), (0, jsx_runtime_1.jsx)("input", { style: inputStyle, type: "password", placeholder: "New Password", value: next, onChange: function (e) { return setNext(e.target.value); } }), (0, jsx_runtime_1.jsx)("input", { style: inputStyle, type: "password", placeholder: "Confirm New Password", value: confirm, onChange: function (e) { return setConfirm(e.target.value); } }), (0, jsx_runtime_1.jsx)("button", { onClick: function () { return void handleSave(); }, disabled: saving, style: {
                                marginTop: 4, padding: "11px 0", borderRadius: 9, cursor: "pointer",
                                background: "linear-gradient(135deg, rgba(6,182,212,0.25), rgba(139,92,246,0.2))",
                                border: "1px solid rgba(6,182,212,0.4)", color: "#06b6d4",
                                fontSize: 13, fontWeight: 700, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.08em",
                            }, children: saving ? "Saving…" : "Update Password" })] })] }) }));
}
/* ─── Delete All Data Modal ─── */
function DeleteModal(_a) {
    var _this = this;
    var onClose = _a.onClose;
    var _b = (0, react_1.useState)(""), confirm = _b[0], setConfirm = _b[1];
    var _c = (0, react_1.useState)(false), deleting = _c[0], setDeleting = _c[1];
    var handleDelete = function () { return __awaiter(_this, void 0, void 0, function () {
        var _a;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    if (confirm !== "DELETE") {
                        sonner_1.toast.error('Type "DELETE" to confirm');
                        return [2 /*return*/];
                    }
                    setDeleting(true);
                    _b.label = 1;
                case 1:
                    _b.trys.push([1, 3, 4, 5]);
                    return [4 /*yield*/, (0, tauriApi_1.factoryReset)()];
                case 2:
                    _b.sent();
                    sonner_1.toast.success("All data deleted. SDES will restart.");
                    onClose();
                    return [3 /*break*/, 5];
                case 3:
                    _a = _b.sent();
                    sonner_1.toast.error("Failed to delete data");
                    return [3 /*break*/, 5];
                case 4:
                    setDeleting(false);
                    return [7 /*endfinally*/];
                case 5: return [2 /*return*/];
            }
        });
    }); };
    return ((0, jsx_runtime_1.jsx)("div", { style: { position: "fixed", inset: 0, zIndex: 500, background: "rgba(0,0,0,0.8)", backdropFilter: "blur(8px)", display: "flex", alignItems: "center", justifyContent: "center" }, children: (0, jsx_runtime_1.jsxs)("div", { className: "dashboard-card", style: __assign(__assign({}, GLASS_STYLE), { padding: 22, width: 380, border: "1px solid rgba(239,68,68,0.3)" }), children: [(0, jsx_runtime_1.jsxs)("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }, children: [(0, jsx_runtime_1.jsx)("span", { style: { color: "#ef4444", fontSize: 15, fontWeight: 700, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.06em" }, children: "Delete All Data" }), (0, jsx_runtime_1.jsx)("button", { onClick: onClose, style: { background: "none", border: "none", color: "var(--text-muted, #64748b)", cursor: "pointer" }, children: (0, jsx_runtime_1.jsx)(lucide_react_1.X, { size: 18 }) })] }), (0, jsx_runtime_1.jsxs)("p", { style: { color: "var(--text-secondary, #94a3b8)", fontSize: 12, lineHeight: 1.6, marginBottom: 16, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }, children: ["This will permanently erase all your focus sessions, settings, schedule, and enforcement data. Type ", (0, jsx_runtime_1.jsx)("strong", { style: { color: "#ef4444" }, children: "DELETE" }), " to confirm."] }), (0, jsx_runtime_1.jsx)("input", { style: { width: "100%", padding: "10px 14px", borderRadius: 9, background: "rgba(239,68,68,0.05)", border: "1px solid rgba(239,68,68,0.3)", color: "var(--text-primary, #e2e8f0)", fontSize: 13, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", outline: "none", marginBottom: 12 }, placeholder: "Type DELETE", value: confirm, onChange: function (e) { return setConfirm(e.target.value); } }), (0, jsx_runtime_1.jsx)("button", { onClick: function () { return void handleDelete(); }, disabled: deleting, style: {
                        width: "100%", padding: "11px 0", borderRadius: 9, cursor: "pointer",
                        background: "rgba(239,68,68,0.15)", border: "1px solid rgba(239,68,68,0.5)",
                        color: "#ef4444", fontSize: 13, fontWeight: 700, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.08em",
                    }, children: deleting ? "Deleting…" : "Delete All Data" })] }) }));
}
/* ─── Slider ─── */
function GlassSlider(_a) {
    var value = _a.value, _b = _a.min, min = _b === void 0 ? 0 : _b, _c = _a.max, max = _c === void 0 ? 100 : _c, onChange = _a.onChange;
    var pct = ((value - min) / (max - min)) * 100;
    return ((0, jsx_runtime_1.jsxs)("div", { style: { display: "flex", alignItems: "center", gap: 12, width: 140 }, children: [(0, jsx_runtime_1.jsxs)("div", { style: { flex: 1, position: "relative", height: 6, borderRadius: 3, background: "rgba(255,255,255,0.08)" }, children: [(0, jsx_runtime_1.jsx)("div", { style: { position: "absolute", left: 0, top: 0, height: "100%", width: "".concat(pct, "%"), borderRadius: 3, background: "linear-gradient(90deg, #06b6d4, #a855f7)" } }), (0, jsx_runtime_1.jsx)("input", { type: "range", min: min, max: max, value: value, onChange: function (e) { return onChange(Number(e.target.value)); }, style: { position: "absolute", inset: 0, width: "100%", opacity: 0, cursor: "pointer", height: "100%" } })] }), (0, jsx_runtime_1.jsxs)("span", { style: { color: "#06b6d4", fontSize: 12, fontWeight: 700, fontFamily: "monospace", minWidth: 36, textAlign: "right" }, children: [value, "%"] })] }));
}
/* ══════════════════════════════════════════════════
   MAIN COMPONENT
══════════════════════════════════════════════════ */
function SettingsView(_a) {
    var _this = this;
    var onRescan = _a.onRescan;
    var isTauri = (0, TelemetryContext_1.useTelemetry)().isTauri;
    var _b = (0, AnimationContext_1.useAnimations)(), animPrefs = _b.prefs, updateAnimPref = _b.updatePref;
    var appearance = (0, AppearanceContext_1.useAppearance)();
    var _c = (0, ThemeContext_1.useTheme)(), theme = _c.theme, setTheme = _c.setTheme;
    var _d = (0, react_1.useState)("General"), activeTab = _d[0], setActiveTab = _d[1];
    var _e = (0, react_1.useState)(false), showPasswordModal = _e[0], setShowPasswordModal = _e[1];
    var _f = (0, react_1.useState)(false), showDeleteModal = _f[0], setShowDeleteModal = _f[1];
    /* ── All Settings State ── */
    var _g = (0, react_1.useState)("English"), language = _g[0], setLanguage = _g[1];
    var _h = (0, react_1.useState)("#06b6d4"), accentColor = _h[0], setAccentColor = _h[1];
    var _j = (0, react_1.useState)("Deep Focus"), focusMode = _j[0], setFocusMode = _j[1];
    var _k = (0, react_1.useState)("Strict"), blockLevel = _k[0], setBlockLevel = _k[1];
    var _l = (0, react_1.useState)("15 seconds"), gracePeriod = _l[0], setGracePeriod = _l[1];
    var _m = (0, react_1.useState)("8 hours"), dailyGoal = _m[0], setDailyGoal = _m[1];
    var _o = (0, react_1.useState)("60 minutes"), breakInterval = _o[0], setBreakInterval = _o[1];
    var _p = (0, react_1.useState)("10 minutes"), breakDuration = _p[0], setBreakDuration = _p[1];
    var _q = (0, react_1.useState)("90 minutes"), sessionDuration = _q[0], setSessionDuration = _q[1];
    var _r = (0, react_1.useState)("4 sessions"), longBreakAfter = _r[0], setLongBreakAfter = _r[1];
    var _s = (0, react_1.useState)("10 minutes"), autoLock = _s[0], setAutoLock = _s[1];
    var _t = (0, react_1.useState)("10:00 PM"), quietStart = _t[0], setQuietStart = _t[1];
    var _u = (0, react_1.useState)("07:00 AM"), quietEnd = _u[0], setQuietEnd = _u[1];
    var _v = (0, react_1.useState)("4"), healthRestartLimit = _v[0], setHealthRestartLimit = _v[1];
    /* ── Profile State ── */
    var _w = (0, react_1.useState)(""), username = _w[0], setUsername = _w[1];
    var _x = (0, react_1.useState)(null), profilePic = _x[0], setProfilePic = _x[1];
    var _y = (0, react_1.useState)(""), role = _y[0], setRole = _y[1];
    var _z = (0, react_1.useState)(""), focusTarget = _z[0], setFocusTarget = _z[1];
    var _0 = (0, react_1.useState)({
        startup: true, tray: true, updates: true, sound: true, tips: true, data: false,
        reminder: true, breakRem: true, distraction: true, quiet: false,
        password: true, encryption: true, weekendSchedule: false, smartBreaks: true,
        animations: true, compactMode: false,
    }), toggles = _0[0], setToggles = _0[1];
    /* ── Load settings from backend on mount ── */
    (0, react_1.useEffect)(function () {
        if (!isTauri) {
            if (localStorage.getItem("profile_username"))
                setUsername(localStorage.getItem("profile_username"));
            if (localStorage.getItem("profile_pic"))
                setProfilePic(localStorage.getItem("profile_pic"));
            if (localStorage.getItem("profile_role"))
                setRole(localStorage.getItem("profile_role"));
            if (localStorage.getItem("profile_focus_target"))
                setFocusTarget(localStorage.getItem("profile_focus_target"));
            return;
        }
        void (0, tauriApi_1.getSystemSettings)().then(function (s) {
            if (s.startup_enabled !== undefined)
                setToggles(function (p) { return (__assign(__assign({}, p), { startup: s.startup_enabled !== "0" })); });
            if (s.tray_enabled !== undefined)
                setToggles(function (p) { return (__assign(__assign({}, p), { tray: s.tray_enabled !== "0" })); });
            if (s.auto_updates !== undefined)
                setToggles(function (p) { return (__assign(__assign({}, p), { updates: s.auto_updates !== "0" })); });
            if (s.sound_enabled !== undefined)
                setToggles(function (p) { return (__assign(__assign({}, p), { sound: s.sound_enabled !== "0" })); });
            if (s.quiet_hours !== undefined)
                setToggles(function (p) { return (__assign(__assign({}, p), { quiet: s.quiet_hours === "1" })); });
            if (s.enforcement_password !== undefined)
                setToggles(function (p) { return (__assign(__assign({}, p), { password: s.enforcement_password === "1" })); });
            if (s.encryption_enabled !== undefined)
                setToggles(function (p) { return (__assign(__assign({}, p), { encryption: s.encryption_enabled !== "0" })); });
            if (s.stealth_mode !== undefined)
                setToggles(function (p) { return (__assign(__assign({}, p), { data: s.stealth_mode === "1" })); });
            if (s.language)
                setLanguage(s.language);
            if (s.accent_color)
                setAccentColor(s.accent_color);
            if (s.focus_mode)
                setFocusMode(s.focus_mode);
            if (s.block_level)
                setBlockLevel(s.block_level);
            if (s.grace_period)
                setGracePeriod(s.grace_period);
            if (s.daily_goal)
                setDailyGoal(s.daily_goal);
            if (s.break_interval)
                setBreakInterval(s.break_interval);
            if (s.break_duration)
                setBreakDuration(s.break_duration);
            if (s.session_duration)
                setSessionDuration(s.session_duration);
            if (s.auto_lock)
                setAutoLock(s.auto_lock);
            if (s.health_restart_limit_hours !== undefined)
                setHealthRestartLimit(s.health_restart_limit_hours);
            if (s.profile_username !== undefined)
                setUsername(s.profile_username);
            if (s.profile_pic !== undefined)
                setProfilePic(s.profile_pic);
            if (s.profile_role !== undefined)
                setRole(s.profile_role);
            if (s.profile_focus_target !== undefined)
                setFocusTarget(s.profile_focus_target);
        });
    }, [isTauri]);
    /* ── Persist to backend + toast ── */
    var saveSetting = (0, react_1.useCallback)(function (key, value, label) { return __awaiter(_this, void 0, void 0, function () {
        var _a;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    if (!isTauri) return [3 /*break*/, 5];
                    _b.label = 1;
                case 1:
                    _b.trys.push([1, 3, , 4]);
                    return [4 /*yield*/, (0, tauriApi_1.updateSystemSetting)(key, value)];
                case 2:
                    _b.sent();
                    if (label)
                        sonner_1.toast.success(label, { duration: 2000 });
                    return [3 /*break*/, 4];
                case 3:
                    _a = _b.sent();
                    return [3 /*break*/, 4];
                case 4: return [3 /*break*/, 6];
                case 5:
                    localStorage.setItem(key, value);
                    if (label)
                        sonner_1.toast.success(label, { duration: 2000 });
                    _b.label = 6;
                case 6:
                    if (key.startsWith("profile_")) {
                        window.dispatchEvent(new CustomEvent("profile_updated"));
                    }
                    return [2 /*return*/];
            }
        });
    }); }, [isTauri]);
    var setToggle = (0, react_1.useCallback)(function (key, enabled, dbKey, successMsg) {
        setToggles(function (p) {
            var _a;
            return (__assign(__assign({}, p), (_a = {}, _a[key] = enabled, _a)));
        });
        var val = enabled ? "1" : "0";
        if (dbKey)
            void saveSetting(dbKey, val, successMsg);
        else if (successMsg)
            sonner_1.toast.success(successMsg, { duration: 2000 });
    }, [saveSetting]);
    var handleSelectChange = (0, react_1.useCallback)(function (setter, dbKey, value, label) {
        setter(value);
        void saveSetting(dbKey, value, "".concat(label, ": ").concat(value));
    }, [saveSetting]);
    /* ─── Export ─── */
    var handleExport = function () { return __awaiter(_this, void 0, void 0, function () {
        var data, blob, url, a, _a;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    if (!isTauri) {
                        sonner_1.toast.info("Export not available in browser mode");
                        return [2 /*return*/];
                    }
                    _b.label = 1;
                case 1:
                    _b.trys.push([1, 3, , 4]);
                    return [4 /*yield*/, (0, tauriApi_1.fetchAnalyticsSummary)()];
                case 2:
                    data = _b.sent();
                    blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
                    url = URL.createObjectURL(blob);
                    a = document.createElement("a");
                    a.href = url;
                    a.download = "sdes-export-".concat(new Date().toISOString().slice(0, 10), ".json");
                    a.click();
                    URL.revokeObjectURL(url);
                    sonner_1.toast.success("Data exported successfully");
                    return [3 /*break*/, 4];
                case 3:
                    _a = _b.sent();
                    sonner_1.toast.error("Export failed");
                    return [3 /*break*/, 4];
                case 4: return [2 /*return*/];
            }
        });
    }); };
    /* ─── Tab Content Renderer ─── */
    var renderContent = function () {
        var _a, _b;
        switch (activeTab) {
            /* ══ GENERAL ══ */
            case "General":
                return ((0, jsx_runtime_1.jsxs)(jsx_runtime_1.Fragment, { children: [(0, jsx_runtime_1.jsxs)(SectionCard, { title: "User Profile", accentColor: "#a855f7", style: { marginBottom: 16 }, children: [(0, jsx_runtime_1.jsx)(SettingRow, { icon: lucide_react_1.User, label: "Name / Username", sub: "How SDES should address you", accent: "#06b6d4", right: (0, jsx_runtime_1.jsxs)("div", { style: { display: 'flex', gap: 8, alignItems: 'center' }, children: [(0, jsx_runtime_1.jsx)(SettingInput, { value: username, placeholder: "No name set", onChange: setUsername }), (0, jsx_runtime_1.jsx)("button", { onClick: function () { return void saveSetting("profile_username", username, "Username updated"); }, className: "glass-btn", style: { padding: "6px 12px", borderRadius: 8, background: "rgba(6,182,212,0.15)", border: "1px solid rgba(6,182,212,0.4)", color: "#06b6d4", fontSize: 11, fontWeight: 700, cursor: "pointer", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }, children: "Save" })] }) }), (0, jsx_runtime_1.jsx)(SettingRow, { icon: lucide_react_1.User, label: "Profile Picture", sub: "Upload a custom avatar (max 1MB recommended)", accent: "#8b5cf6", right: (0, jsx_runtime_1.jsxs)("div", { style: { display: 'flex', gap: 8, alignItems: 'center' }, children: [profilePic && ((0, jsx_runtime_1.jsx)("div", { style: { width: 28, height: 28, borderRadius: "50%", overflow: "hidden", border: "1px solid rgba(139,92,246,0.4)" }, children: (0, jsx_runtime_1.jsx)("img", { src: profilePic, alt: "Profile", style: { width: "100%", height: "100%", objectFit: "cover" } }) })), (0, jsx_runtime_1.jsxs)("label", { className: "glass-btn", style: { padding: "6px 12px", borderRadius: 8, background: "rgba(139,92,246,0.15)", border: "1px solid rgba(139,92,246,0.4)", color: "#a855f7", fontSize: 11, fontWeight: 700, cursor: "pointer", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }, children: ["Upload", (0, jsx_runtime_1.jsx)("input", { type: "file", accept: "image/*", style: { display: "none" }, onChange: function (e) {
                                                            var _a;
                                                            var file = (_a = e.target.files) === null || _a === void 0 ? void 0 : _a[0];
                                                            if (file) {
                                                                var reader_1 = new FileReader();
                                                                reader_1.onloadend = function () {
                                                                    var base64String = reader_1.result;
                                                                    setProfilePic(base64String);
                                                                    void saveSetting("profile_pic", base64String, "Profile picture updated");
                                                                };
                                                                reader_1.readAsDataURL(file);
                                                            }
                                                        } })] })] }) }), (0, jsx_runtime_1.jsx)(SettingRow, { icon: lucide_react_1.Briefcase, label: "Your Role", sub: "What you do (e.g., Developer, Student)", accent: "#a855f7", right: (0, jsx_runtime_1.jsxs)("div", { style: { display: 'flex', gap: 8, alignItems: 'center' }, children: [(0, jsx_runtime_1.jsx)(SettingInput, { value: role, placeholder: "e.g., Developer", onChange: setRole }), (0, jsx_runtime_1.jsx)("button", { onClick: function () { return void saveSetting("profile_role", role, "Role updated"); }, className: "glass-btn", style: { padding: "6px 12px", borderRadius: 8, background: "rgba(168,85,247,0.15)", border: "1px solid rgba(168,85,247,0.4)", color: "#a855f7", fontSize: 11, fontWeight: 700, cursor: "pointer", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }, children: "Save" })] }) }), (0, jsx_runtime_1.jsx)(SettingRow, { icon: lucide_react_1.Target, label: "Focus Target", sub: "How much time you want to focus daily", accent: "#22c55e", right: (0, jsx_runtime_1.jsxs)("div", { style: { display: 'flex', gap: 8, alignItems: 'center' }, children: [(0, jsx_runtime_1.jsx)(SettingInput, { value: focusTarget, placeholder: "e.g., 6 hours", onChange: setFocusTarget }), (0, jsx_runtime_1.jsx)("button", { onClick: function () { return void saveSetting("profile_focus_target", focusTarget, "Focus target updated"); }, className: "glass-btn", style: { padding: "6px 12px", borderRadius: 8, background: "rgba(34,197,94,0.15)", border: "1px solid rgba(34,197,94,0.4)", color: "#22c55e", fontSize: 11, fontWeight: 700, cursor: "pointer", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }, children: "Save" })] }) }), (0, jsx_runtime_1.jsx)("div", { style: { height: 6 } })] }), (0, jsx_runtime_1.jsxs)(SectionCard, { title: "General Preferences", children: [(0, jsx_runtime_1.jsx)(SettingRow, { icon: lucide_react_1.Globe, label: "Language", sub: "App display language", accent: "#06b6d4", right: (0, jsx_runtime_1.jsx)(SelectDropdown, { value: language, options: LANGUAGES, label: "Language", onChange: function (v) { return handleSelectChange(setLanguage, "language", v, "Language"); } }) }), (0, jsx_runtime_1.jsx)(SettingRow, { icon: lucide_react_1.Power, label: "Health Restart Limit (Hours)", sub: "Notify for a restart after uptime exceeds this limit", accent: "#ef4444", right: (0, jsx_runtime_1.jsx)(SettingInput, { value: healthRestartLimit, onChange: setHealthRestartLimit, onBlur: function () { return saveSetting("health_restart_limit_hours", healthRestartLimit, "Health restart limit saved"); } }) }), (0, jsx_runtime_1.jsx)(SettingRow, { icon: lucide_react_1.Power, label: "Start on System Startup", sub: "Launch SDES automatically when Windows starts", accent: "#22c55e", right: (0, jsx_runtime_1.jsx)(shared_1.ToggleSwitch, { enabled: toggles.startup, onChange: function (v) { return setToggle("startup", v, "startup_enabled", v ? "SDES will start on boot ✓" : "Startup disabled"); } }) }), (0, jsx_runtime_1.jsx)(SettingRow, { icon: lucide_react_1.Minimize, label: "Minimize to System Tray", sub: "Keep SDES running in the background", accent: "#06b6d4", right: (0, jsx_runtime_1.jsx)(shared_1.ToggleSwitch, { enabled: toggles.tray, onChange: function (v) { return setToggle("tray", v, "tray_enabled", v ? "Tray icon enabled" : "Tray icon disabled"); } }) }), (0, jsx_runtime_1.jsx)(SettingRow, { icon: lucide_react_1.RefreshCw, label: "Auto Check for Updates", sub: "Keep SDES up to date automatically", accent: "#a855f7", right: (0, jsx_runtime_1.jsx)(shared_1.ToggleSwitch, { enabled: toggles.updates, onChange: function (v) { return setToggle("updates", v, "auto_updates", v ? "Auto-updates enabled" : "Auto-updates disabled"); } }) }), (0, jsx_runtime_1.jsx)(SettingRow, { icon: lucide_react_1.Volume2, label: "Sound Effects", sub: "Enable system sounds and notification audio", accent: "#f59e0b", right: (0, jsx_runtime_1.jsx)(shared_1.ToggleSwitch, { enabled: toggles.sound, onChange: function (v) { return setToggle("sound", v, "sound_enabled", v ? "Sound effects enabled" : "Sound effects disabled"); } }) }), (0, jsx_runtime_1.jsx)(SettingRow, { icon: lucide_react_1.Lightbulb, label: "Show Tips & Suggestions", sub: "Display helpful productivity tips", accent: "#06b6d4", right: (0, jsx_runtime_1.jsx)(shared_1.ToggleSwitch, { enabled: toggles.tips, onChange: function (v) { return setToggle("tips", v, "notification_profile", v ? "Tips enabled" : "Tips disabled"); } }) }), (0, jsx_runtime_1.jsx)(SettingRow, { icon: lucide_react_1.Database, label: "Anonymous Data Collection", sub: "Help improve SDES by sharing usage data", accent: "#ef4444", right: (0, jsx_runtime_1.jsx)(shared_1.ToggleSwitch, { enabled: toggles.data, onChange: function (v) { return setToggle("data", v, "stealth_mode", v ? "Data collection enabled" : "Data collection disabled"); } }) }), (0, jsx_runtime_1.jsx)("div", { style: { height: 6 } })] })] }));
            /* ══ FOCUS ENGINE ══ */
            case "Focus Engine":
                return ((0, jsx_runtime_1.jsxs)(SectionCard, { title: "Focus Engine Settings", accentColor: "#a855f7", children: [(0, jsx_runtime_1.jsx)(SettingRow, { icon: lucide_react_1.Target, label: "Default Focus Mode", sub: "What mode activates when you start a session", accent: "#06b6d4", right: (0, jsx_runtime_1.jsx)(SelectDropdown, { value: focusMode, options: FOCUS_MODES, label: "Focus Mode", onChange: function (v) { return handleSelectChange(setFocusMode, "focus_mode", v, "Focus Mode"); } }) }), (0, jsx_runtime_1.jsx)(SettingRow, { icon: lucide_react_1.ShieldCheck, label: "Distraction Block Level", sub: "How strictly distractions are blocked", accent: "#ef4444", right: (0, jsx_runtime_1.jsx)(SelectDropdown, { value: blockLevel, options: BLOCK_LEVELS, label: "Block Level", onChange: function (v) { return handleSelectChange(setBlockLevel, "block_level", v, "Block Level"); } }) }), (0, jsx_runtime_1.jsx)(SettingRow, { icon: lucide_react_1.Timer, label: "Grace Period", sub: "Time before blocking new distracting sites", accent: "#f59e0b", right: (0, jsx_runtime_1.jsx)(SelectDropdown, { value: gracePeriod, options: GRACE_PERIODS, label: "Grace Period", onChange: function (v) { return handleSelectChange(setGracePeriod, "grace_period", v, "Grace Period"); } }) }), (0, jsx_runtime_1.jsx)(SettingRow, { icon: lucide_react_1.Star, label: "Daily Focus Goal", sub: "Target focus time per day", accent: "#22c55e", right: (0, jsx_runtime_1.jsx)(SelectDropdown, { value: dailyGoal, options: DAILY_GOALS, label: "Daily Goal", onChange: function (v) { return handleSelectChange(setDailyGoal, "daily_goal", v, "Daily Goal"); } }) }), (0, jsx_runtime_1.jsx)(SettingRow, { icon: lucide_react_1.Bell, label: "Break Reminders", sub: "Get notified when it's time to take a break", accent: "#a855f7", right: (0, jsx_runtime_1.jsx)(shared_1.ToggleSwitch, { enabled: toggles.reminder, onChange: function (v) { return setToggle("reminder", v, "notification_profile", v ? "Break reminders on" : "Break reminders off"); } }) }), (0, jsx_runtime_1.jsx)(SettingRow, { icon: lucide_react_1.Clock, label: "Break Interval", sub: "Time between breaks during a session", accent: "#06b6d4", right: (0, jsx_runtime_1.jsx)(SelectDropdown, { value: breakInterval, options: BREAK_INTERVALS, label: "Break Interval", onChange: function (v) { return handleSelectChange(setBreakInterval, "break_interval", v, "Break Interval"); } }) }), (0, jsx_runtime_1.jsx)(SettingRow, { icon: lucide_react_1.Timer, label: "Break Duration", sub: "How long each break should last", accent: "#06b6d4", right: (0, jsx_runtime_1.jsx)(SelectDropdown, { value: breakDuration, options: BREAK_DURATIONS, label: "Break Duration", onChange: function (v) { return handleSelectChange(setBreakDuration, "break_duration", v, "Break Duration"); } }) }), (0, jsx_runtime_1.jsx)("div", { style: { height: 6 } })] }));
            /* ══ SCHEDULE & BREAKS ══ */
            case "Schedule & Breaks":
                return ((0, jsx_runtime_1.jsxs)(SectionCard, { title: "Schedule & Breaks", accentColor: "#22c55e", children: [(0, jsx_runtime_1.jsx)(SettingRow, { icon: lucide_react_1.Clock, label: "Default Session Duration", sub: "Length of a standard focus session", accent: "#06b6d4", right: (0, jsx_runtime_1.jsx)(SelectDropdown, { value: sessionDuration, options: SESSION_DURATIONS, label: "Session Duration", onChange: function (v) { return handleSelectChange(setSessionDuration, "session_duration", v, "Session Duration"); } }) }), (0, jsx_runtime_1.jsx)(SettingRow, { icon: lucide_react_1.Timer, label: "Short Break Duration", sub: "Duration of short breaks between sessions", accent: "#22c55e", right: (0, jsx_runtime_1.jsx)(SelectDropdown, { value: breakDuration, options: BREAK_DURATIONS, label: "Short Break", onChange: function (v) { return handleSelectChange(setBreakDuration, "break_duration", v, "Short Break Duration"); } }) }), (0, jsx_runtime_1.jsx)(SettingRow, { icon: lucide_react_1.Star, label: "Long Break After", sub: "Take a long break after this many sessions", accent: "#f59e0b", right: (0, jsx_runtime_1.jsx)(SelectDropdown, { value: longBreakAfter, options: LONG_BREAK_AFTER, label: "Long Break After", onChange: function (v) { return handleSelectChange(setLongBreakAfter, "long_break_after", v, "Long Break Trigger"); } }) }), (0, jsx_runtime_1.jsx)(SettingRow, { icon: lucide_react_1.Moon, label: "Weekend Schedule", sub: "Use a reduced schedule on weekends", accent: "#a855f7", right: (0, jsx_runtime_1.jsx)(shared_1.ToggleSwitch, { enabled: toggles.weekendSchedule, onChange: function (v) { return setToggle("weekendSchedule", v, "weekend_schedule", v ? "Weekend schedule enabled" : "Weekend schedule disabled"); } }) }), (0, jsx_runtime_1.jsx)(SettingRow, { icon: lucide_react_1.Sparkles, label: "Smart Breaks", sub: "AI suggests breaks based on your focus patterns", accent: "#06b6d4", right: (0, jsx_runtime_1.jsx)(shared_1.ToggleSwitch, { enabled: toggles.smartBreaks, onChange: function (v) { return setToggle("smartBreaks", v, "smart_breaks", v ? "Smart Breaks enabled" : "Smart Breaks disabled"); } }) }), (0, jsx_runtime_1.jsx)("div", { style: { height: 6 } })] }));
            /* ══ APPEARANCE ══ */
            case "Appearance":
                return ((0, jsx_runtime_1.jsxs)("div", { style: { display: 'flex', flexDirection: 'column', gap: 16 }, children: [(0, jsx_runtime_1.jsxs)(SectionCard, { title: "App Theme", accentColor: "#3b82f6", style: { zIndex: 11, position: 'relative' }, children: [(0, jsx_runtime_1.jsx)(SettingRow, { icon: lucide_react_1.Palette, label: "Active Theme", sub: "Select the overall appearance theme for the application", accent: "#3b82f6", right: (0, jsx_runtime_1.jsx)(SelectDropdown, { value: ((_a = AppearanceContext_1.THEME_OPTIONS.find(function (t) { return t.id === appearance.themeId; })) === null || _a === void 0 ? void 0 : _a.label) || "Aurora Night", options: AppearanceContext_1.THEME_OPTIONS.map(function (t) { return t.label; }), label: "Theme", onChange: function (v) {
                                            var theme = AppearanceContext_1.THEME_OPTIONS.find(function (t) { return t.label === v; });
                                            if (theme) {
                                                appearance.setTheme(theme.id);
                                                sonner_1.toast.success("Theme set to: ".concat(theme.label), { duration: 2000 });
                                            }
                                        } }) }), (0, jsx_runtime_1.jsx)("div", { style: { height: 6 } })] }), (0, jsx_runtime_1.jsxs)(SectionCard, { title: "Typography", accentColor: "#06b6d4", style: { zIndex: 10, position: 'relative' }, children: [(0, jsx_runtime_1.jsx)(SettingRow, { icon: lucide_react_1.Type, label: "Font Family", sub: "Changes font across all screens", accent: "#06b6d4", right: (0, jsx_runtime_1.jsx)(SelectDropdown, { value: ((_b = AppearanceContext_1.FONT_OPTIONS.find(function (f) { return f.id === appearance.fontId; })) === null || _b === void 0 ? void 0 : _b.label) || "Rajdhani", options: AppearanceContext_1.FONT_OPTIONS.map(function (f) { return f.label; }), label: "Font Family", onChange: function (v) {
                                            var font = AppearanceContext_1.FONT_OPTIONS.find(function (f) { return f.label === v; });
                                            if (font) {
                                                appearance.setFont(font.id);
                                                sonner_1.toast.success("Font: ".concat(font.label), { duration: 2000 });
                                            }
                                        } }) }), (0, jsx_runtime_1.jsx)(SettingRow, { icon: lucide_react_1.Type, label: "Subtext Color", sub: "Colour for secondary descriptions and minor text globally", accent: "#8b5cf6", right: (0, jsx_runtime_1.jsxs)("div", { style: { display: "flex", alignItems: "center", gap: 12 }, children: [(0, jsx_runtime_1.jsx)("input", { type: "color", value: appearance.subtextColor, onChange: function (e) { return appearance.setSubtextColor(e.target.value); }, style: {
                                                    width: 32, height: 32, padding: 0, border: "none",
                                                    borderRadius: "50%", cursor: "pointer", outline: "none",
                                                    background: "transparent",
                                                }, title: "Choose custom subtext color" }), (0, jsx_runtime_1.jsxs)("button", { onClick: function () {
                                                    appearance.saveSubtextColor();
                                                    sonner_1.toast.success("Subtext color saved permanently!", { duration: 2000 });
                                                }, style: {
                                                    background: "rgba(139, 92, 246, 0.15)",
                                                    color: "#c4b5fd",
                                                    border: "1px solid rgba(139, 92, 246, 0.3)",
                                                    borderRadius: 6,
                                                    padding: "6px 10px",
                                                    fontSize: 12,
                                                    fontWeight: 600,
                                                    cursor: "pointer",
                                                    display: "flex",
                                                    alignItems: "center",
                                                    gap: 6,
                                                    fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                                                    transition: "all 0.2s ease"
                                                }, onMouseOver: function (e) {
                                                    e.currentTarget.style.background = "rgba(139, 92, 246, 0.25)";
                                                }, onMouseOut: function (e) {
                                                    e.currentTarget.style.background = "rgba(139, 92, 246, 0.15)";
                                                }, children: [(0, jsx_runtime_1.jsx)(lucide_react_1.Check, { size: 14 }), " Save"] })] }) }), (0, jsx_runtime_1.jsx)("div", { style: { height: 6 } })] }), (0, jsx_runtime_1.jsxs)(SectionCard, { title: "Glass & Interface", accentColor: "#a855f7", children: [(0, jsx_runtime_1.jsxs)("div", { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 0', borderBottom: '1px solid rgba(255,255,255,0.04)' }, children: [(0, jsx_runtime_1.jsxs)("div", { style: { display: 'flex', alignItems: 'center', gap: 14 }, children: [(0, jsx_runtime_1.jsx)("div", { style: { width: 34, height: 34, borderRadius: 9, flexShrink: 0, background: 'rgba(6,182,212,0.12)', border: '1px solid rgba(6,182,212,0.25)', display: 'flex', alignItems: 'center', justifyContent: 'center' }, children: (0, jsx_runtime_1.jsx)(lucide_react_1.Monitor, { size: 15, style: { color: '#06b6d4' } }) }), (0, jsx_runtime_1.jsxs)("div", { children: [(0, jsx_runtime_1.jsx)("div", { style: { color: "var(--text-primary, #e2e8f0)", fontSize: 13, fontWeight: 600, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }, children: "Card Corner Radius" }), (0, jsx_runtime_1.jsx)("div", { style: { color: "var(--text-muted, #475569)", fontSize: 11, marginTop: 2, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }, children: "Sharpness of card corners \u2014 0 = square, 28 = very rounded" })] })] }), (0, jsx_runtime_1.jsx)(GlassSlider, { value: appearance.borderRadius, min: 0, max: 28, onChange: function (v) { appearance.setBorderRadius(v); } })] }), (0, jsx_runtime_1.jsxs)("div", { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 0', borderBottom: '1px solid rgba(255,255,255,0.04)' }, children: [(0, jsx_runtime_1.jsxs)("div", { style: { display: 'flex', alignItems: 'center', gap: 14 }, children: [(0, jsx_runtime_1.jsx)("div", { style: { width: 34, height: 34, borderRadius: 9, flexShrink: 0, background: 'rgba(168,85,247,0.12)', border: '1px solid rgba(168,85,247,0.25)', display: 'flex', alignItems: 'center', justifyContent: 'center' }, children: (0, jsx_runtime_1.jsx)(Image, { size: 15, style: { color: '#a855f7' } }) }), (0, jsx_runtime_1.jsxs)("div", { children: [(0, jsx_runtime_1.jsx)("div", { style: { color: "var(--text-primary, #e2e8f0)", fontSize: 13, fontWeight: 600, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }, children: "Background Blur" }), (0, jsx_runtime_1.jsx)("div", { style: { color: "var(--text-muted, #475569)", fontSize: 11, marginTop: 2, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }, children: "Intensity of the frosted glass effect \u2014 0 = clear, 50 = max blur" })] })] }), (0, jsx_runtime_1.jsx)(GlassSlider, { value: appearance.glassBlur, min: 0, max: 50, onChange: function (v) { appearance.setGlassBlur(v); } })] }), (0, jsx_runtime_1.jsxs)("div", { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 0', borderBottom: '1px solid rgba(255,255,255,0.04)' }, children: [(0, jsx_runtime_1.jsxs)("div", { style: { display: 'flex', alignItems: 'center', gap: 14 }, children: [(0, jsx_runtime_1.jsx)("div", { style: { width: 34, height: 34, borderRadius: 9, flexShrink: 0, background: 'rgba(236,72,153,0.12)', border: '1px solid rgba(236,72,153,0.25)', display: 'flex', alignItems: 'center', justifyContent: 'center' }, children: (0, jsx_runtime_1.jsx)(Eye, { size: 15, style: { color: '#ec4899' } }) }), (0, jsx_runtime_1.jsxs)("div", { children: [(0, jsx_runtime_1.jsx)("div", { style: { color: "var(--text-primary, #e2e8f0)", fontSize: 13, fontWeight: 600, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }, children: "Card Opacity" }), (0, jsx_runtime_1.jsx)("div", { style: { color: "var(--text-muted, #475569)", fontSize: 11, marginTop: 2, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }, children: "Transparency of cards \u2014 0 = invisible, 100 = solid" })] })] }), (0, jsx_runtime_1.jsx)(GlassSlider, { value: appearance.glassOpacity, min: 0, max: 100, onChange: function (v) { appearance.setGlassOpacity(v); } })] }), (0, jsx_runtime_1.jsxs)("div", { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 0', borderBottom: '1px solid rgba(255,255,255,0.04)' }, children: [(0, jsx_runtime_1.jsxs)("div", { style: { display: 'flex', alignItems: 'center', gap: 14 }, children: [(0, jsx_runtime_1.jsx)("div", { style: { width: 34, height: 34, borderRadius: 9, flexShrink: 0, background: 'rgba(16,185,129,0.12)', border: '1px solid rgba(16,185,129,0.25)', display: 'flex', alignItems: 'center', justifyContent: 'center' }, children: (0, jsx_runtime_1.jsx)(lucide_react_1.Palette, { size: 15, style: { color: '#10b981' } }) }), (0, jsx_runtime_1.jsxs)("div", { children: [(0, jsx_runtime_1.jsx)("div", { style: { color: "var(--text-primary, #e2e8f0)", fontSize: 13, fontWeight: 600, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }, children: "Glass Tint Colour" }), (0, jsx_runtime_1.jsx)("div", { style: { color: "var(--text-muted, #475569)", fontSize: 11, marginTop: 2, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }, children: "Drag the colour swatch to tint the card background" })] })] }), (0, jsx_runtime_1.jsxs)("div", { style: { display: 'flex', alignItems: 'center', gap: 10 }, children: [(0, jsx_runtime_1.jsx)("div", { style: {
                                                        width: 32, height: 32, borderRadius: "50%",
                                                        background: appearance.glassTint,
                                                        border: '2px solid rgba(255,255,255,0.2)',
                                                        boxShadow: '0 0 10px rgba(0,0,0,0.3)',
                                                        position: 'relative', overflow: 'hidden'
                                                    }, children: (0, jsx_runtime_1.jsx)("input", { type: "color", value: appearance.glassTint, onChange: function (e) { return appearance.setGlassTint(e.target.value); }, style: {
                                                            position: 'absolute', top: -10, left: -10, width: 60, height: 60,
                                                            opacity: 0, cursor: 'pointer'
                                                        } }) }), (0, jsx_runtime_1.jsx)("span", { style: { color: "#94a3b8", fontSize: 12, fontWeight: 700, fontFamily: "monospace", minWidth: 60, textTransform: "uppercase" }, children: appearance.glassTint })] })] }), (0, jsx_runtime_1.jsxs)("div", { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 0', borderBottom: '1px solid rgba(255,255,255,0.04)' }, children: [(0, jsx_runtime_1.jsxs)("div", { style: { display: 'flex', alignItems: 'center', gap: 14 }, children: [(0, jsx_runtime_1.jsx)("div", { style: { width: 34, height: 34, borderRadius: 9, flexShrink: 0, background: 'rgba(59,130,246,0.12)', border: '1px solid rgba(59,130,246,0.25)', display: 'flex', alignItems: 'center', justifyContent: 'center' }, children: (0, jsx_runtime_1.jsx)(lucide_react_1.Type, { size: 15, style: { color: '#3b82f6' } }) }), (0, jsx_runtime_1.jsxs)("div", { children: [(0, jsx_runtime_1.jsx)("div", { style: { color: "var(--text-primary, #e2e8f0)", fontSize: 13, fontWeight: 600, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }, children: "Main Text Colour" }), (0, jsx_runtime_1.jsx)("div", { style: { color: "var(--text-muted, #475569)", fontSize: 11, marginTop: 2, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }, children: "Drag the colour swatch to change the primary text colour" })] })] }), (0, jsx_runtime_1.jsxs)("div", { style: { display: 'flex', alignItems: 'center', gap: 10 }, children: [(0, jsx_runtime_1.jsx)("div", { style: {
                                                        width: 32, height: 32, borderRadius: "50%",
                                                        background: appearance.titleColor,
                                                        border: '2px solid rgba(255,255,255,0.2)',
                                                        boxShadow: '0 0 10px rgba(0,0,0,0.3)',
                                                        position: 'relative', overflow: 'hidden'
                                                    }, children: (0, jsx_runtime_1.jsx)("input", { type: "color", value: appearance.titleColor, onChange: function (e) { return appearance.setTitleColor(e.target.value); }, style: {
                                                            position: 'absolute', top: -10, left: -10, width: 60, height: 60,
                                                            opacity: 0, cursor: 'pointer'
                                                        } }) }), (0, jsx_runtime_1.jsx)("span", { style: { color: "#94a3b8", fontSize: 12, fontWeight: 700, fontFamily: "monospace", minWidth: 60, textTransform: "uppercase" }, children: appearance.titleColor })] })] }), (0, jsx_runtime_1.jsxs)("div", { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 0', borderBottom: '1px solid rgba(255,255,255,0.04)' }, children: [(0, jsx_runtime_1.jsxs)("div", { style: { display: 'flex', alignItems: 'center', gap: 14 }, children: [(0, jsx_runtime_1.jsx)("div", { style: { width: 34, height: 34, borderRadius: 9, flexShrink: 0, background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.25)', display: 'flex', alignItems: 'center', justifyContent: 'center' }, children: (0, jsx_runtime_1.jsx)(lucide_react_1.Type, { size: 15, style: { color: '#ef4444' } }) }), (0, jsx_runtime_1.jsxs)("div", { children: [(0, jsx_runtime_1.jsx)("div", { style: { color: "var(--text-primary, #e2e8f0)", fontSize: 13, fontWeight: 600, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }, children: "Heading Colour" }), (0, jsx_runtime_1.jsx)("div", { style: { color: "var(--text-muted, #475569)", fontSize: 11, marginTop: 2, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }, children: "Drag the colour swatch to change the colour of large page headings" })] })] }), (0, jsx_runtime_1.jsxs)("div", { style: { display: 'flex', alignItems: 'center', gap: 10 }, children: [(0, jsx_runtime_1.jsx)("div", { style: {
                                                        width: 32, height: 32, borderRadius: "50%",
                                                        background: appearance.headingColor,
                                                        border: '2px solid rgba(255,255,255,0.2)',
                                                        boxShadow: '0 0 10px rgba(0,0,0,0.3)',
                                                        position: 'relative', overflow: 'hidden'
                                                    }, children: (0, jsx_runtime_1.jsx)("input", { type: "color", value: appearance.headingColor, onChange: function (e) { return appearance.setHeadingColor(e.target.value); }, style: {
                                                            position: 'absolute', top: -10, left: -10, width: 60, height: 60,
                                                            opacity: 0, cursor: 'pointer'
                                                        } }) }), (0, jsx_runtime_1.jsx)("span", { style: { color: "#94a3b8", fontSize: 12, fontWeight: 700, fontFamily: "monospace", minWidth: 60, textTransform: "uppercase" }, children: appearance.headingColor })] })] }), (0, jsx_runtime_1.jsx)(SettingRow, { icon: lucide_react_1.Palette, label: "Accent Colour", sub: "Primary highlight colour used across the app", accent: "#06b6d4", right: (0, jsx_runtime_1.jsx)("div", { style: { display: "flex", gap: 8, alignItems: "center" }, children: ACCENT_COLORS.map(function (c) { return ((0, jsx_runtime_1.jsx)("button", { title: c.label, onClick: function () { setAccentColor(c.hex); void saveSetting("accent_color", c.hex, "Accent: ".concat(c.label)); }, style: { width: 22, height: 22, borderRadius: '50%', background: c.hex, border: accentColor === c.hex ? '2px solid #fff' : '2px solid transparent', boxShadow: accentColor === c.hex ? "0 0 10px ".concat(c.hex) : 'none', cursor: 'pointer', transition: 'all 0.2s ease', outline: 'none' } }, c.hex)); }) }) }), (0, jsx_runtime_1.jsx)(SettingRow, { icon: lucide_react_1.Sparkles, label: "Animations", sub: "Enable smooth page and component transitions", accent: "#06b6d4", right: (0, jsx_runtime_1.jsx)(shared_1.ToggleSwitch, { enabled: animPrefs.globalMotion, onChange: function (v) { updateAnimPref("globalMotion", v); sonner_1.toast.success(v ? "Animations enabled" : "Animations disabled", { duration: 2000 }); } }) }), (0, jsx_runtime_1.jsx)(SettingRow, { icon: lucide_react_1.Monitor, label: "Compact Mode", sub: "Tighter spacing to show more content", accent: "#64748b", right: (0, jsx_runtime_1.jsx)(shared_1.ToggleSwitch, { enabled: toggles.compactMode, onChange: function (v) { return setToggle("compactMode", v, "compact_mode", v ? "Compact mode on" : "Compact mode off"); } }) }), (0, jsx_runtime_1.jsx)("div", { style: { height: 6 } }), (0, jsx_runtime_1.jsx)("button", { className: "glass-btn", onClick: function () {
                                        appearance.saveAppearanceSettings();
                                        sonner_1.toast.success("Appearance settings saved successfully!", { duration: 2000 });
                                    }, style: {
                                        width: "100%", padding: "14px", marginTop: "10px",
                                        background: "linear-gradient(135deg, rgba(6,182,212,0.15), rgba(139,92,246,0.15))",
                                        border: "1px solid rgba(6,182,212,0.3)", borderRadius: 12,
                                        color: "#06b6d4", fontSize: 14, fontWeight: 800, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                                        letterSpacing: "0.08em", cursor: "pointer", transition: "all 0.2s ease"
                                    }, children: "SAVE APPEARANCE SETTINGS" })] })] }));
            /* ══ NOTIFICATIONS ══ */
            case "Notifications":
                return ((0, jsx_runtime_1.jsxs)(SectionCard, { title: "Notification Settings", accentColor: "#f59e0b", children: [(0, jsx_runtime_1.jsx)(SettingRow, { icon: lucide_react_1.Bell, label: "Break Reminders", sub: "Notify you when it's time for a break", accent: "#f59e0b", right: (0, jsx_runtime_1.jsx)(shared_1.ToggleSwitch, { enabled: toggles.breakRem, onChange: function (v) { return setToggle("breakRem", v, "break_reminders", v ? "Break reminders on" : "Break reminders off"); } }) }), (0, jsx_runtime_1.jsx)(SettingRow, { icon: lucide_react_1.AlertTriangle, label: "Distraction Alerts", sub: "Alert when a distraction is blocked", accent: "#ef4444", right: (0, jsx_runtime_1.jsx)(shared_1.ToggleSwitch, { enabled: toggles.distraction, onChange: function (v) { return setToggle("distraction", v, "distraction_alerts", v ? "Distraction alerts on" : "Distraction alerts off"); } }) }), (0, jsx_runtime_1.jsx)(SettingRow, { icon: lucide_react_1.Moon, label: "Quiet Hours", sub: "Silence all notifications during these hours", accent: "#a855f7", right: (0, jsx_runtime_1.jsxs)("div", { style: { display: "flex", alignItems: "center", gap: 10 }, children: [(0, jsx_runtime_1.jsxs)("div", { style: { display: "flex", alignItems: "center", gap: 6 }, children: [(0, jsx_runtime_1.jsx)("input", { type: "time", value: quietStart === "10:00 PM" ? "22:00" : quietStart, onChange: function (e) { setQuietStart(e.target.value); void saveSetting("quiet_start", e.target.value); }, style: { padding: "5px 8px", borderRadius: 7, background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", color: "var(--text-primary, #e2e8f0)", fontSize: 11, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", outline: "none" } }), (0, jsx_runtime_1.jsx)("span", { style: { color: "var(--text-muted, #475569)", fontSize: 11 }, children: "to" }), (0, jsx_runtime_1.jsx)("input", { type: "time", value: quietEnd === "07:00 AM" ? "07:00" : quietEnd, onChange: function (e) { setQuietEnd(e.target.value); void saveSetting("quiet_end", e.target.value); }, style: { padding: "5px 8px", borderRadius: 7, background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", color: "var(--text-primary, #e2e8f0)", fontSize: 11, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", outline: "none" } })] }), (0, jsx_runtime_1.jsx)(shared_1.ToggleSwitch, { enabled: toggles.quiet, onChange: function (v) { return setToggle("quiet", v, "quiet_hours", v ? "Quiet hours enabled" : "Quiet hours disabled"); } })] }) }), (0, jsx_runtime_1.jsx)("div", { style: { height: 6 } })] }));
            /* ══ SECURITY ══ */
            case "Security":
                return ((0, jsx_runtime_1.jsxs)(SectionCard, { title: "Security & Privacy", accentColor: "#ef4444", children: [(0, jsx_runtime_1.jsx)(SettingRow, { icon: lucide_react_1.Lock, label: "Password Protection", sub: "Require a password to change SDES settings", accent: "#ef4444", right: (0, jsx_runtime_1.jsx)(shared_1.ToggleSwitch, { enabled: toggles.password, onChange: function (v) { return setToggle("password", v, "enforcement_password", v ? "Password protection enabled" : "Password protection disabled"); } }) }), (0, jsx_runtime_1.jsx)(SettingRow, { icon: lucide_react_1.Key, label: "Change Password", sub: "Update your SDES enforcement password", accent: "#f59e0b", right: (0, jsx_runtime_1.jsx)("button", { onClick: function () { return setShowPasswordModal(true); }, style: { padding: "7px 14px", borderRadius: 8, cursor: "pointer", background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", color: "var(--text-primary, #e2e8f0)", fontSize: 12, fontWeight: 600, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.04em", transition: "all 0.2s ease" }, onMouseEnter: function (e) { return (e.currentTarget.style.background = "rgba(255,255,255,0.1)"); }, onMouseLeave: function (e) { return (e.currentTarget.style.background = "rgba(255,255,255,0.05)"); }, children: "Change" }) }), (0, jsx_runtime_1.jsx)(SettingRow, { icon: lucide_react_1.Timer, label: "Auto Lock", sub: "Lock SDES after a period of inactivity", accent: "#a855f7", right: (0, jsx_runtime_1.jsx)(SelectDropdown, { value: autoLock, options: AUTO_LOCK_TIMES, label: "Auto Lock", onChange: function (v) { return handleSelectChange(setAutoLock, "auto_lock", v, "Auto Lock"); } }) }), (0, jsx_runtime_1.jsx)(SettingRow, { icon: lucide_react_1.ShieldCheck, label: "Data Encryption", sub: "Encrypt all stored focus data and settings", accent: "#22c55e", right: (0, jsx_runtime_1.jsx)(shared_1.ToggleSwitch, { enabled: toggles.encryption, onChange: function (v) { return setToggle("encryption", v, "encryption_enabled", v ? "Encryption enabled" : "Encryption disabled"); } }) }), (0, jsx_runtime_1.jsx)(SettingRow, { icon: lucide_react_1.Download, label: "Export Data", sub: "Download all your data as a JSON file", accent: "#06b6d4", right: (0, jsx_runtime_1.jsx)("button", { onClick: function () { return void handleExport(); }, style: { padding: "7px 14px", borderRadius: 8, cursor: "pointer", background: "rgba(6,182,212,0.08)", border: "1px solid rgba(6,182,212,0.3)", color: "#06b6d4", fontSize: 12, fontWeight: 600, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.04em", transition: "all 0.2s ease" }, onMouseEnter: function (e) { return (e.currentTarget.style.background = "rgba(6,182,212,0.15)"); }, onMouseLeave: function (e) { return (e.currentTarget.style.background = "rgba(6,182,212,0.08)"); }, children: "Export" }) }), (0, jsx_runtime_1.jsx)(SettingRow, { icon: lucide_react_1.Trash2, label: "Delete All Data", sub: "Permanently erase all SDES data and reset to factory", accent: "#ef4444", right: (0, jsx_runtime_1.jsx)("button", { onClick: function () { return setShowDeleteModal(true); }, style: { padding: "7px 14px", borderRadius: 8, cursor: "pointer", background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.3)", color: "#ef4444", fontSize: 12, fontWeight: 600, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.04em", transition: "all 0.2s ease" }, onMouseEnter: function (e) { return (e.currentTarget.style.background = "rgba(239,68,68,0.15)"); }, onMouseLeave: function (e) { return (e.currentTarget.style.background = "rgba(239,68,68,0.08)"); }, children: "Delete" }) }), (0, jsx_runtime_1.jsx)("div", { style: { height: 6 } })] }));
            /* ══ INTEGRATIONS ══ */
            case "Integrations":
                return ((0, jsx_runtime_1.jsxs)("div", { className: "dashboard-card", style: __assign(__assign({}, GLASS_STYLE), { padding: "60px 24px", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center" }), children: [(0, jsx_runtime_1.jsx)("div", { style: { width: 60, height: 60, borderRadius: "50%", background: "rgba(6,182,212,0.06)", border: "1px solid rgba(6,182,212,0.15)", display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 16 }, children: (0, jsx_runtime_1.jsx)(lucide_react_1.Globe2, { size: 28, style: { color: "#06b6d4" } }) }), (0, jsx_runtime_1.jsx)("div", { style: { color: "var(--text-white, #fff)", fontSize: 15, fontWeight: 700, letterSpacing: "0.06em", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", marginBottom: 8 }, children: "Integrations \u2014 Coming Soon" }), (0, jsx_runtime_1.jsx)("p", { style: { color: "var(--text-muted, #475569)", fontSize: 12, maxWidth: 340, lineHeight: 1.7, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }, children: "Connect SDES with your favourite tools, productivity apps, and development environments to streamline your workflow." })] }));
            /* ══ ADVANCED ══ */
            case "Advanced":
                return ((0, jsx_runtime_1.jsxs)("div", { className: "dashboard-card", style: __assign(__assign({}, GLASS_STYLE), { padding: "60px 24px", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center" }), children: [(0, jsx_runtime_1.jsx)("div", { style: { width: 60, height: 60, borderRadius: "50%", background: "rgba(168,85,247,0.06)", border: "1px solid rgba(168,85,247,0.15)", display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 16 }, children: (0, jsx_runtime_1.jsx)(lucide_react_1.Sparkles, { size: 28, style: { color: "#a855f7" } }) }), (0, jsx_runtime_1.jsx)("div", { style: { color: "var(--text-white, #fff)", fontSize: 15, fontWeight: 700, letterSpacing: "0.06em", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", marginBottom: 8 }, children: "Advanced Config \u2014 Coming Soon" }), (0, jsx_runtime_1.jsx)("p", { style: { color: "var(--text-muted, #475569)", fontSize: 12, maxWidth: 340, lineHeight: 1.7, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }, children: "Tune deep engine parameters, process scheduling priority, and low-level enforcement mechanisms." })] }));
            default: return null;
        }
    };
    /* ═══════ RENDER ═══════ */
    return ((0, jsx_runtime_1.jsxs)("div", { style: { display: "flex", flexDirection: "column", gap: 0 }, children: [(0, jsx_runtime_1.jsx)(sonner_1.Toaster, { position: "top-right", toastOptions: {
                    style: {
                        background: "rgba(8,13,28,0.95)", border: "1px solid rgba(6,182,212,0.25)",
                        color: "var(--text-primary, #e2e8f0)", borderRadius: 10, fontSize: 13, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                        backdropFilter: "blur(20px)",
                    },
                } }), showPasswordModal && (0, jsx_runtime_1.jsx)(PasswordModal, { onClose: function () { return setShowPasswordModal(false); } }), showDeleteModal && (0, jsx_runtime_1.jsx)(DeleteModal, { onClose: function () { return setShowDeleteModal(false); } }), (0, jsx_runtime_1.jsxs)("div", { style: { marginBottom: 14 }, children: [(0, jsx_runtime_1.jsx)("h1", { style: { color: "var(--text-white, #fff)", fontSize: 18, fontWeight: 900, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.08em", lineHeight: 1 }, children: "SETTINGS" }), (0, jsx_runtime_1.jsx)("p", { style: { color: "var(--text-muted, #475569)", fontSize: 11, marginTop: 4, letterSpacing: "0.04em", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }, children: "Customise your experience and system preferences" })] }), (0, jsx_runtime_1.jsx)("div", { style: { display: "flex", alignItems: "center", gap: 0, borderBottom: "1px solid rgba(255,255,255,0.06)", marginBottom: 14, overflowX: "auto" }, children: TABS.map(function (tab) { return ((0, jsx_runtime_1.jsx)("button", { onClick: function () { return setActiveTab(tab); }, style: {
                        padding: "8px 16px", background: "none", border: "none", cursor: "pointer",
                        borderBottom: activeTab === tab ? "2px solid #06b6d4" : "2px solid transparent",
                        color: activeTab === tab ? "#06b6d4" : "#64748b",
                        fontSize: 12, fontWeight: 600, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                        letterSpacing: "0.06em", whiteSpace: "nowrap",
                        transition: "all 0.2s ease",
                        marginBottom: -1,
                    }, onMouseEnter: function (e) { if (activeTab !== tab)
                        e.currentTarget.style.color = "#94a3b8"; }, onMouseLeave: function (e) { if (activeTab !== tab)
                        e.currentTarget.style.color = "#64748b"; }, children: tab }, tab)); }) }), (0, jsx_runtime_1.jsxs)("div", { style: { display: "grid", gridTemplateColumns: "1fr 280px", gap: 14, alignItems: "start" }, children: [(0, jsx_runtime_1.jsx)("div", { children: renderContent() }), (0, jsx_runtime_1.jsxs)("div", { style: { display: "flex", flexDirection: "column", gap: 16 }, children: [(0, jsx_runtime_1.jsxs)("div", { className: "dashboard-card", style: __assign(__assign({}, GLASS_STYLE), { padding: "14px 16px 12px 16px" }), children: [(0, jsx_runtime_1.jsxs)("div", { style: { display: "flex", alignItems: "center", gap: 8, marginBottom: 16 }, children: [(0, jsx_runtime_1.jsx)("div", { style: { width: 10, height: 10, borderRadius: 3, background: "linear-gradient(135deg, #06b6d4, #a855f7)" } }), (0, jsx_runtime_1.jsx)("span", { style: SECTION_LABEL_STYLE, children: "Account" })] }), (0, jsx_runtime_1.jsxs)("div", { style: { display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center" }, children: [(0, jsx_runtime_1.jsx)("div", { style: {
                                                    width: 48, height: 48, borderRadius: "50%",
                                                    background: profilePic ? "transparent" : "linear-gradient(135deg, #06b6d4, #8b5cf6)",
                                                    display: "flex", alignItems: "center", justifyContent: "center",
                                                    fontSize: 22, fontWeight: 900, color: "var(--text-white, #fff)", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                                                    marginBottom: 10,
                                                    boxShadow: "0 0 20px rgba(6,182,212,0.3)",
                                                    overflow: "hidden",
                                                }, children: profilePic ? ((0, jsx_runtime_1.jsx)("img", { src: profilePic, alt: "Profile", style: { width: "100%", height: "100%", objectFit: "cover" } })) : (username ? username.charAt(0).toUpperCase() : "?") }), (0, jsx_runtime_1.jsx)("div", { style: { color: "var(--text-white, #fff)", fontSize: 14, fontWeight: 700, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.06em" }, children: username ? username.toUpperCase() : "NO NAME" }), (0, jsx_runtime_1.jsx)("div", { style: { color: "var(--text-muted, #475569)", fontSize: 11, marginTop: 2, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }, children: "valtooy@example.com" }), (0, jsx_runtime_1.jsx)("div", { style: { margin: "10px 0", padding: "3px 12px", borderRadius: 20, background: "rgba(168,85,247,0.1)", border: "1px solid rgba(168,85,247,0.3)", color: "#a855f7", fontSize: 10, fontWeight: 700, letterSpacing: "0.1em", textTransform: "uppercase" }, children: "Premium User" }), (0, jsx_runtime_1.jsxs)("button", { style: {
                                                    width: "100%", padding: "9px 0", borderRadius: 9, cursor: "pointer",
                                                    background: "rgba(6,182,212,0.08)", border: "1px solid rgba(6,182,212,0.25)",
                                                    color: "#06b6d4", fontSize: 12, fontWeight: 700, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                                                    display: "flex", alignItems: "center", justifyContent: "center", gap: 6, letterSpacing: "0.06em",
                                                    transition: "all 0.2s ease",
                                                }, onMouseEnter: function (e) { return (e.currentTarget.style.background = "rgba(6,182,212,0.15)"); }, onMouseLeave: function (e) { return (e.currentTarget.style.background = "rgba(6,182,212,0.08)"); }, children: ["Manage Account ", (0, jsx_runtime_1.jsx)(lucide_react_1.ChevronRight, { size: 13 })] })] })] }), (0, jsx_runtime_1.jsxs)("div", { className: "dashboard-card", style: __assign(__assign({}, GLASS_STYLE), { padding: "14px 16px 12px 16px" }), children: [(0, jsx_runtime_1.jsxs)("div", { style: { display: "flex", alignItems: "center", gap: 8, marginBottom: 16 }, children: [(0, jsx_runtime_1.jsx)("div", { style: { width: 10, height: 10, borderRadius: 3, background: "linear-gradient(135deg, #22c55e, #06b6d4)" } }), (0, jsx_runtime_1.jsx)("span", { style: SECTION_LABEL_STYLE, children: "System Information" })] }), (0, jsx_runtime_1.jsx)("div", { style: { display: "flex", flexDirection: "column", gap: 12 }, children: [
                                            { icon: lucide_react_1.Info, label: "Version", value: "3.0.0", color: "#06b6d4" },
                                            { icon: lucide_react_1.CheckCircle, label: "Build", value: "2026.05.26.1", color: "#22c55e" },
                                            { icon: lucide_react_1.ShieldCheck, label: "License", value: "Premium", color: "#a855f7" },
                                            { icon: lucide_react_1.RefreshCw, label: "Last Updated", value: "26 May 2026", color: "#f59e0b" },
                                        ].map(function (_a) {
                                            var Icon = _a.icon, label = _a.label, value = _a.value, color = _a.color;
                                            return ((0, jsx_runtime_1.jsxs)("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center" }, children: [(0, jsx_runtime_1.jsxs)("div", { style: { display: "flex", alignItems: "center", gap: 8, color: "var(--text-muted, #64748b)", fontSize: 12, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }, children: [(0, jsx_runtime_1.jsx)(Icon, { size: 13, style: { color: color } }), label] }), (0, jsx_runtime_1.jsx)("span", { style: { color: "var(--text-primary, #e2e8f0)", fontSize: 12, fontWeight: 700, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }, children: value })] }, label));
                                        }) }), (0, jsx_runtime_1.jsxs)("button", { onClick: function () { return void (onRescan === null || onRescan === void 0 ? void 0 : onRescan()); }, style: {
                                            width: "100%", marginTop: 14, padding: "9px 0", borderRadius: 9, cursor: "pointer",
                                            background: "rgba(8,12,24,0.15)", border: "1px solid rgba(6,182,212,0.18)",
                                            color: "var(--text-secondary, #94a3b8)", fontSize: 12, fontWeight: 600, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                                            display: "flex", alignItems: "center", justifyContent: "center", gap: 6, letterSpacing: "0.04em",
                                            transition: "all 0.2s ease",
                                        }, onMouseEnter: function (e) { return (e.currentTarget.style.background = "rgba(255,255,255,0.08)"); }, onMouseLeave: function (e) { return (e.currentTarget.style.background = "rgba(255,255,255,0.04)"); }, children: [(0, jsx_runtime_1.jsx)(lucide_react_1.RefreshCw, { size: 12 }), " Rescan Applications"] })] }), (0, jsx_runtime_1.jsxs)("div", { className: "dashboard-card", style: __assign(__assign({}, GLASS_STYLE), { padding: "14px 16px 12px 16px" }), children: [(0, jsx_runtime_1.jsxs)("div", { style: { display: "flex", alignItems: "center", gap: 8, marginBottom: 16 }, children: [(0, jsx_runtime_1.jsx)("div", { style: { width: 10, height: 10, borderRadius: 3, background: "linear-gradient(135deg, #06b6d4, #a855f7)" } }), (0, jsx_runtime_1.jsx)("span", { style: SECTION_LABEL_STYLE, children: "About SDES" })] }), (0, jsx_runtime_1.jsxs)("div", { style: { display: "flex", alignItems: "center", gap: 12, marginBottom: 12 }, children: [(0, jsx_runtime_1.jsx)("div", { style: {
                                                    width: 40, height: 40, borderRadius: 10,
                                                    border: "1px solid rgba(6,182,212,0.25)",
                                                    display: "flex", alignItems: "center", justifyContent: "center",
                                                }, children: (0, jsx_runtime_1.jsx)(lucide_react_1.ShieldCheck, { size: 20, style: { color: "#06b6d4" } }) }), (0, jsx_runtime_1.jsxs)("div", { children: [(0, jsx_runtime_1.jsx)("div", { style: { color: "var(--text-white, #fff)", fontSize: 13, fontWeight: 700, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.05em" }, children: "SDES V3" }), (0, jsx_runtime_1.jsx)("div", { style: { color: "#06b6d4", fontSize: 10, fontWeight: 600, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.1em", textTransform: "uppercase" }, children: "Focus Engine" })] })] }), (0, jsx_runtime_1.jsx)("p", { style: { color: "var(--text-muted, #475569)", fontSize: 11, lineHeight: 1.7, marginBottom: 10, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }, children: "Strict Discipline Enforcement System. Built to protect your focus, enforce discipline, and help you achieve extraordinary results." }), (0, jsx_runtime_1.jsx)("div", { style: { color: "#334155", fontSize: 10, marginBottom: 12, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }, children: "\u00A9 2026 SDES. All rights reserved." }), (0, jsx_runtime_1.jsx)("div", { style: { display: "flex", gap: 8 }, children: [lucide_react_1.Database, lucide_react_1.Globe2, lucide_react_1.MessageCircle, lucide_react_1.Globe2].map(function (Icon, i) { return ((0, jsx_runtime_1.jsx)("button", { style: {
                                                width: 26, height: 26, borderRadius: 8,
                                                background: "rgba(8,12,24,0.15)", border: "1px solid rgba(6,182,212,0.18)",
                                                display: "flex", alignItems: "center", justifyContent: "center",
                                                color: "var(--text-muted, #64748b)", cursor: "pointer", transition: "all 0.2s ease",
                                            }, onMouseEnter: function (e) { e.currentTarget.style.background = "rgba(6,182,212,0.1)"; e.currentTarget.style.color = "#06b6d4"; }, onMouseLeave: function (e) { e.currentTarget.style.background = "rgba(255,255,255,0.04)"; e.currentTarget.style.color = "#64748b"; }, children: (0, jsx_runtime_1.jsx)(Icon, { size: 13 }) }, i)); }) })] })] })] })] }));
}
