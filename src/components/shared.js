"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Ring = Ring;
exports.HealthRing = HealthRing;
exports.MiniLineChart = MiniLineChart;
exports.ArcGauge = ArcGauge;
exports.ProductivityChart = ProductivityChart;
exports.Glass = Glass;
exports.FadeIn = FadeIn;
exports.PulseDot = PulseDot;
exports.useLiveTimer = useLiveTimer;
exports.useCountdownTimer = useCountdownTimer;
exports.ToggleSwitch = ToggleSwitch;
exports.MiniSparkline = MiniSparkline;
var jsx_runtime_1 = require("react/jsx-runtime");
var react_1 = require("react");
function Ring(_a) {
    var pct = _a.pct, size = _a.size, stroke = _a.stroke, color = _a.color, glow = _a.glow, _b = _a.bg, bg = _b === void 0 ? "#0f172a55" : _b, children = _a.children, _c = _a.animate, animate = _c === void 0 ? true : _c;
    var r = (size - stroke) / 2;
    var circ = 2 * Math.PI * r;
    var dash = (pct / 100) * circ;
    var _d = (0, react_1.useState)(0), animDash = _d[0], setAnimDash = _d[1];
    (0, react_1.useEffect)(function () {
        if (!animate) {
            setAnimDash(dash);
            return;
        }
        var t = setTimeout(function () { return setAnimDash(dash); }, 120);
        return function () { return clearTimeout(t); };
    }, [dash, animate]);
    return ((0, jsx_runtime_1.jsxs)("svg", { width: size, height: size, className: "block", style: { filter: glow ? "drop-shadow(0 0 8px ".concat(glow, ")") : undefined }, children: [(0, jsx_runtime_1.jsx)("defs", { children: (0, jsx_runtime_1.jsxs)("linearGradient", { id: "grad-".concat(color.replace("#", "")), x1: "0%", y1: "0%", x2: "100%", y2: "100%", children: [(0, jsx_runtime_1.jsx)("stop", { offset: "0%", stopColor: color, stopOpacity: "1" }), (0, jsx_runtime_1.jsx)("stop", { offset: "100%", stopColor: color === "#06b6d4" ? "#a855f7" : color, stopOpacity: "1" })] }) }), (0, jsx_runtime_1.jsx)("circle", { cx: size / 2, cy: size / 2, r: r, fill: "none", stroke: bg, strokeWidth: stroke }), (0, jsx_runtime_1.jsx)("circle", { cx: size / 2, cy: size / 2, r: r, fill: "none", stroke: "url(#grad-".concat(color.replace("#", ""), ")"), strokeWidth: stroke, strokeLinecap: "round", strokeDasharray: "".concat(animDash, " ").concat(circ), strokeDashoffset: 0, transform: "rotate(-90 ".concat(size / 2, " ").concat(size / 2, ")"), style: { transition: "stroke-dasharray 1.2s cubic-bezier(.4,0,.2,1)" } }), children && ((0, jsx_runtime_1.jsx)("foreignObject", { x: stroke, y: stroke, width: size - stroke * 2, height: size - stroke * 2, children: (0, jsx_runtime_1.jsx)("div", { style: { width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }, children: children }) }))] }));
}
/* ─────────────────────────────────────────
   MINI HEALTH RING
───────────────────────────────────────── */
function HealthRing(_a) {
    var pct = _a.pct, label = _a.label, color = _a.color;
    return ((0, jsx_runtime_1.jsxs)("div", { className: "flex flex-col items-center gap-1", children: [(0, jsx_runtime_1.jsx)(Ring, { pct: pct, size: 72, stroke: 6, color: color, glow: color, bg: "#1e293b", children: (0, jsx_runtime_1.jsxs)("span", { style: { color: color, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", fontSize: 13, fontWeight: 700 }, children: [pct, "%"] }) }), (0, jsx_runtime_1.jsx)("span", { style: { color: "#94a3b8", fontSize: 11, letterSpacing: "0.08em", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }, children: label })] }));
}
/* ─────────────────────────────────────────
   ANIMATED LINE CHART (SVG)
───────────────────────────────────────── */
function MiniLineChart(_a) {
    var _b = _a.color, color = _b === void 0 ? "#06b6d4" : _b, data = _a.data;
    var points = data || [62, 70, 55, 80, 75, 90, 85, 78, 88, 95];
    var w = 260, h = 80;
    var minV = Math.min.apply(Math, points), maxV = Math.max.apply(Math, points);
    var toX = function (i) { return (i / (points.length - 1)) * w; };
    var toY = function (v) { return h - ((v - minV) / (maxV - minV)) * (h - 10) - 5; };
    var path = "M".concat(toX(0).toFixed(1), ",").concat(toY(points[0]).toFixed(1));
    for (var i = 0; i < points.length - 1; i++) {
        var x0 = toX(i), y0 = toY(points[i]);
        var x1 = toX(i + 1), y1 = toY(points[i + 1]);
        var cx = x0 + (x1 - x0) / 2;
        path += " C".concat(cx.toFixed(1), ",").concat(y0.toFixed(1), " ").concat(cx.toFixed(1), ",").concat(y1.toFixed(1), " ").concat(x1.toFixed(1), ",").concat(y1.toFixed(1));
    }
    var area = path + " L".concat(w, ",").concat(h, " L0,").concat(h, " Z");
    return ((0, jsx_runtime_1.jsxs)("svg", { width: "100%", viewBox: "0 0 ".concat(w, " ").concat(h), className: "overflow-visible", children: [(0, jsx_runtime_1.jsxs)("defs", { children: [(0, jsx_runtime_1.jsxs)("linearGradient", { id: "chartGrad-".concat(color.replace("#", "")), x1: "0", y1: "0", x2: "0", y2: "1", children: [(0, jsx_runtime_1.jsx)("stop", { offset: "0%", stopColor: color, stopOpacity: "0.35" }), (0, jsx_runtime_1.jsx)("stop", { offset: "100%", stopColor: color, stopOpacity: "0.02" })] }), (0, jsx_runtime_1.jsxs)("linearGradient", { id: "lineGrad-".concat(color.replace("#", "")), x1: "0%", y1: "0%", x2: "100%", y2: "0%", children: [(0, jsx_runtime_1.jsx)("stop", { offset: "0%", stopColor: "#a855f7" }), (0, jsx_runtime_1.jsx)("stop", { offset: "100%", stopColor: color })] })] }), (0, jsx_runtime_1.jsx)("path", { d: area, fill: "url(#chartGrad-".concat(color.replace("#", ""), ")") }), (0, jsx_runtime_1.jsx)("path", { d: path, fill: "none", stroke: "url(#lineGrad-".concat(color.replace("#", ""), ")"), strokeWidth: "2", strokeLinecap: "round", strokeLinejoin: "round" }), points.map(function (v, i) {
                if (i !== points.length - 1)
                    return null;
                return ((0, jsx_runtime_1.jsx)("circle", { cx: toX(i), cy: toY(v), r: 4, fill: color, style: { filter: "drop-shadow(0 0 4px ".concat(color, ")") } }, i));
            })] }));
}
/* ─────────────────────────────────────────
   ARC GAUGE (Half-Circle)
───────────────────────────────────────── */
function ArcGauge(_a) {
    var pct = _a.pct, _b = _a.size, size = _b === void 0 ? 160 : _b, _c = _a.stroke, stroke = _c === void 0 ? 12 : _c, children = _a.children;
    var r = (size - stroke) / 2;
    var circ = 2 * Math.PI * r;
    var dash = (pct / 100) * (circ / 2);
    var _d = (0, react_1.useState)(0), animDash = _d[0], setAnimDash = _d[1];
    (0, react_1.useEffect)(function () {
        var t = setTimeout(function () { return setAnimDash(dash); }, 120);
        return function () { return clearTimeout(t); };
    }, [dash]);
    return ((0, jsx_runtime_1.jsxs)("div", { style: { position: "relative", width: size, height: size / 2 + stroke }, children: [(0, jsx_runtime_1.jsxs)("svg", { width: size, height: size / 2 + stroke, style: { filter: "drop-shadow(0 0 10px rgba(6,182,212,0.3))" }, children: [(0, jsx_runtime_1.jsx)("defs", { children: (0, jsx_runtime_1.jsxs)("linearGradient", { id: "arcGrad", x1: "0%", y1: "0%", x2: "100%", y2: "0%", children: [(0, jsx_runtime_1.jsx)("stop", { offset: "0%", stopColor: "#22c55e" }), (0, jsx_runtime_1.jsx)("stop", { offset: "50%", stopColor: "#06b6d4" }), (0, jsx_runtime_1.jsx)("stop", { offset: "100%", stopColor: "#8b5cf6" })] }) }), (0, jsx_runtime_1.jsx)("circle", { cx: size / 2, cy: size / 2, r: r, fill: "none", stroke: "rgba(255,255,255,0.05)", strokeWidth: stroke, strokeLinecap: "butt", strokeDasharray: "".concat(circ / 2, " ").concat(circ), strokeDashoffset: 0, transform: "rotate(-180 ".concat(size / 2, " ").concat(size / 2, ")") }), (0, jsx_runtime_1.jsx)("circle", { cx: size / 2, cy: size / 2, r: r, fill: "none", stroke: "url(#arcGrad)", strokeWidth: stroke, strokeLinecap: "butt", strokeDasharray: "".concat(animDash, " ").concat(circ), strokeDashoffset: 0, transform: "rotate(-180 ".concat(size / 2, " ").concat(size / 2, ")"), style: { transition: "stroke-dasharray 1.2s cubic-bezier(.4,0,.2,1)" } })] }), (0, jsx_runtime_1.jsx)("div", { style: {
                    position: "absolute", bottom: stroke, left: 0, right: 0,
                    display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-end"
                }, children: children })] }));
}
/* ─────────────────────────────────────────
   PRODUCTIVITY CHART (With Axes & Gradient)
───────────────────────────────────────── */
function ProductivityChart(_a) {
    var data = _a.data;
    var points = data || [50, 65, 52, 90, 60, 75, 52, 86];
    var w = 500, h = 135;
    var padding = { top: 20, right: 20, bottom: 25, left: 40 };
    var chartW = w - padding.left - padding.right;
    var chartH = h - padding.top - padding.bottom;
    var minV = 0, maxV = 100;
    var toX = function (i) { return padding.left + (i / (points.length - 1)) * chartW; };
    var toY = function (v) { return padding.top + chartH - ((v - minV) / (maxV - minV)) * chartH; };
    var path = "M".concat(toX(0).toFixed(1), ",").concat(toY(points[0]).toFixed(1));
    for (var i = 0; i < points.length - 1; i++) {
        var x0 = toX(i), y0 = toY(points[i]);
        var x1 = toX(i + 1), y1 = toY(points[i + 1]);
        var cx = x0 + (x1 - x0) / 2;
        path += " C".concat(cx.toFixed(1), ",").concat(y0.toFixed(1), " ").concat(cx.toFixed(1), ",").concat(y1.toFixed(1), " ").concat(x1.toFixed(1), ",").concat(y1.toFixed(1));
    }
    var area = path + " L".concat(toX(points.length - 1), ",").concat(padding.top + chartH, " L").concat(toX(0), ",").concat(padding.top + chartH, " Z");
    var yLabels = [100, 75, 50, 25, 0];
    var dates = [];
    var today = new Date();
    for (var i = points.length - 1; i >= 0; i--) {
        var d = new Date(today);
        d.setDate(today.getDate() - i);
        dates.push("".concat(d.getDate(), " ").concat(d.toLocaleString('default', { month: 'short' })));
    }
    return ((0, jsx_runtime_1.jsxs)("svg", { width: "100%", viewBox: "0 0 ".concat(w, " ").concat(h), className: "overflow-visible", style: { fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }, children: [(0, jsx_runtime_1.jsxs)("defs", { children: [(0, jsx_runtime_1.jsxs)("linearGradient", { id: "prodChartArea", x1: "0", y1: "0", x2: "0", y2: "1", children: [(0, jsx_runtime_1.jsx)("stop", { offset: "0%", stopColor: "#8b5cf6", stopOpacity: "0.5" }), (0, jsx_runtime_1.jsx)("stop", { offset: "100%", stopColor: "#06b6d4", stopOpacity: "0.0" })] }), (0, jsx_runtime_1.jsxs)("linearGradient", { id: "prodChartLine", x1: "0%", y1: "0%", x2: "100%", y2: "0%", children: [(0, jsx_runtime_1.jsx)("stop", { offset: "0%", stopColor: "#8b5cf6" }), (0, jsx_runtime_1.jsx)("stop", { offset: "100%", stopColor: "#06b6d4" })] })] }), yLabels.map(function (val) { return ((0, jsx_runtime_1.jsxs)("g", { children: [(0, jsx_runtime_1.jsx)("text", { x: padding.left - 15, y: toY(val), fill: "#64748b", fontSize: 11, textAnchor: "end", alignmentBaseline: "middle", children: val }), (0, jsx_runtime_1.jsx)("line", { x1: padding.left, y1: toY(val), x2: w - padding.right, y2: toY(val), stroke: "rgba(255,255,255,0.04)", strokeWidth: 1 })] }, "y-".concat(val))); }), points.map(function (_, i) { return ((0, jsx_runtime_1.jsx)("text", { x: toX(i), y: h - 5, fill: "#94a3b8", fontSize: 11, textAnchor: "middle", children: dates[i] }, "x-".concat(i))); }), (0, jsx_runtime_1.jsx)("path", { d: area, fill: "url(#prodChartArea)" }), (0, jsx_runtime_1.jsx)("path", { d: path, fill: "none", stroke: "url(#prodChartLine)", strokeWidth: "3", strokeLinecap: "round", strokeLinejoin: "round" }), points.map(function (v, i) {
                var pct = i / (points.length - 1);
                var color = pct > 0.5 ? "#06b6d4" : "#8b5cf6";
                return ((0, jsx_runtime_1.jsx)("circle", { cx: toX(i), cy: toY(v), r: 4, fill: color, stroke: "#fff", strokeWidth: 1.5, style: { filter: "drop-shadow(0 0 6px ".concat(color, ")") } }, "p-".concat(i)));
            })] }));
}
/* ─────────────────────────────────────────
   GLASS PANEL
───────────────────────────────────────── */
function Glass(_a) {
    var children = _a.children, _b = _a.className, className = _b === void 0 ? "" : _b, _c = _a.style, style = _c === void 0 ? {} : _c;
    return ((0, jsx_runtime_1.jsx)("div", { className: "sdes-glass ".concat(className), style: style, children: children }));
}
/* ─────────────────────────────────────────
   ANIMATED FADE-IN
───────────────────────────────────────── */
function FadeIn(_a) {
    var children = _a.children, _b = _a.delay, delay = _b === void 0 ? 0 : _b, _c = _a.className, className = _c === void 0 ? "" : _c;
    var _d = (0, react_1.useState)(false), vis = _d[0], setVis = _d[1];
    (0, react_1.useEffect)(function () {
        var t = setTimeout(function () { return setVis(true); }, delay);
        return function () { return clearTimeout(t); };
    }, [delay]);
    return ((0, jsx_runtime_1.jsx)("div", { className: className, style: {
            opacity: vis ? 1 : 0,
            transform: vis ? "translateY(0)" : "translateY(18px)",
            transition: "opacity 0.6s ease, transform 0.6s ease",
        }, children: children }));
}
/* ─────────────────────────────────────────
   PULSING DOT
───────────────────────────────────────── */
function PulseDot(_a) {
    var _b = _a.color, color = _b === void 0 ? "#22c55e" : _b;
    return ((0, jsx_runtime_1.jsxs)("span", { style: { display: "inline-block", position: "relative", width: 10, height: 10 }, children: [(0, jsx_runtime_1.jsx)("span", { style: { display: "block", width: 10, height: 10, borderRadius: "50%", background: color, boxShadow: "0 0 6px ".concat(color) } }), (0, jsx_runtime_1.jsx)("span", { style: {
                    position: "absolute", inset: 0, borderRadius: "50%", background: color, opacity: 0.4,
                    animation: "ping 1.4s cubic-bezier(0,0,0.2,1) infinite",
                } })] }));
}
/* ─────────────────────────────────────────
   LIVE TIMER HOOK
───────────────────────────────────────── */
function useLiveTimer(init) {
    if (init === void 0) { init = 6141; }
    var _a = (0, react_1.useState)(init), secs = _a[0], setSecs = _a[1];
    (0, react_1.useEffect)(function () {
        var id = setInterval(function () { return setSecs(function (s) { return Math.max(0, s - 1); }); }, 1000);
        return function () { return clearInterval(id); };
    }, []);
    var h = Math.floor(secs / 3600).toString().padStart(2, "0");
    var m = Math.floor((secs % 3600) / 60).toString().padStart(2, "0");
    var s = (secs % 60).toString().padStart(2, "0");
    return "".concat(h, ":").concat(m, ":").concat(s);
}
/** Countdown driven by backend `remainingSeconds`; pauses when `paused` is true. */
function useCountdownTimer(initialSeconds, paused) {
    if (paused === void 0) { paused = false; }
    var _a = (0, react_1.useState)(Math.max(0, initialSeconds)), secs = _a[0], setSecs = _a[1];
    (0, react_1.useEffect)(function () {
        setSecs(Math.max(0, initialSeconds));
    }, [initialSeconds]);
    (0, react_1.useEffect)(function () {
        if (paused)
            return;
        var id = setInterval(function () { return setSecs(function (s) { return Math.max(0, s - 1); }); }, 1000);
        return function () { return clearInterval(id); };
    }, [paused]);
    var h = Math.floor(secs / 3600).toString().padStart(2, "0");
    var m = Math.floor((secs % 3600) / 60).toString().padStart(2, "0");
    var s = (secs % 60).toString().padStart(2, "0");
    return { display: "".concat(h, ":").concat(m, ":").concat(s), seconds: secs };
}
/* ─────────────────────────────────────────
   TOGGLE SWITCH COMPONENT
───────────────────────────────────────── */
function ToggleSwitch(_a) {
    var enabled = _a.enabled, onChange = _a.onChange;
    return ((0, jsx_runtime_1.jsx)("button", { onClick: function () { return onChange === null || onChange === void 0 ? void 0 : onChange(!enabled); }, style: {
            width: 44, height: 24, borderRadius: 12,
            background: enabled ? "#06b6d4" : "#334155",
            border: "none", cursor: "pointer", position: "relative",
            transition: "background 0.2s ease",
        }, children: (0, jsx_runtime_1.jsx)("div", { style: {
                width: 18, height: 18, borderRadius: "50%", background: "#fff",
                position: "absolute", top: 3,
                left: enabled ? 23 : 3,
                transition: "left 0.2s ease",
                boxShadow: "0 1px 3px rgba(0,0,0,0.3)",
            } }) }));
}
/* ─────────────────────────────────────────
   MINI SPARKLINE (for stat cards)
───────────────────────────────────────── */
function MiniSparkline(_a) {
    var data = _a.data, _b = _a.color, color = _b === void 0 ? "#06b6d4" : _b;
    var w = 100, h = 30;
    var min = Math.min.apply(Math, data), max = Math.max.apply(Math, data);
    var points = data.map(function (v, i) {
        var x = (i / (data.length - 1)) * w;
        var y = h - ((v - min) / (max - min || 1)) * (h - 4) - 2;
        return "".concat(i === 0 ? "M" : "L").concat(x.toFixed(1), ",").concat(y.toFixed(1));
    }).join(" ");
    return ((0, jsx_runtime_1.jsx)("svg", { width: "100%", viewBox: "0 0 ".concat(w, " ").concat(h), className: "overflow-visible", style: { opacity: 0.6 }, children: (0, jsx_runtime_1.jsx)("path", { d: points, fill: "none", stroke: color, strokeWidth: "1.5", strokeLinecap: "round", strokeLinejoin: "round" }) }));
}
