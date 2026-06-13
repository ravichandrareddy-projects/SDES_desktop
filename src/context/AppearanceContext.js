"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.BG_OPTIONS = exports.FONT_OPTIONS = exports.THEME_OPTIONS = void 0;
exports.AppearanceProvider = AppearanceProvider;
exports.useAppearance = useAppearance;
var jsx_runtime_1 = require("react/jsx-runtime");
var react_1 = require("react");
var tauriApi_1 = require("../lib/tauriApi");
exports.THEME_OPTIONS = [
    { id: "aurora_night", label: "Aurora Night" },
    { id: "skinPlain", label: "Skin Plain" },
    { id: "galaxy", label: "Galaxy" },
    { id: "seabath", label: "Sea Bath" },
    { id: "greenForest", label: "Green Forest" },
    { id: "light", label: "Light" },
];
exports.FONT_OPTIONS = [
    { id: "alegreya", label: "Alegreya", family: "'Alegreya', serif", preview: "Aa Bb 01", category: "display" },
    { id: "baskerville", label: "Baskerville", family: "'Baskerville', serif", preview: "Aa Bb 01", category: "display" },
    { id: "courier", label: "Courier Prime", family: "'Courier Prime', monospace", preview: "Aa Bb 01", category: "mono" },
    { id: "dm", label: "DM Sans", family: "'DM Sans', sans-serif", preview: "Aa Bb 01", category: "sans" },
    { id: "exo", label: "Exo 2", family: "'Exo 2', sans-serif", preview: "Aa Bb 01", category: "sans" },
    { id: "fira", label: "Fira Code", family: "'Fira Code', monospace", preview: "Aa Bb 01", category: "mono" },
    { id: "georgia", label: "Georgia", family: "Georgia, serif", preview: "Aa Bb 01", category: "display" },
    { id: "helvetica", label: "Helvetica Neue", family: "'Helvetica Neue', sans-serif", preview: "Aa Bb 01", category: "sans" },
    { id: "inter", label: "Inter", family: "'Inter', sans-serif", preview: "Aa Bb 01", category: "sans" },
    { id: "jakarta", label: "Plus Jakarta Sans", family: "'Plus Jakarta Sans', sans-serif", preview: "Aa Bb 01", category: "sans" },
    { id: "kumbh", label: "Kumbh Sans", family: "'Kumbh Sans', sans-serif", preview: "Aa Bb 01", category: "sans" },
    { id: "lato", label: "Lato", family: "'Lato', sans-serif", preview: "Aa Bb 01", category: "sans" },
    { id: "montserrat", label: "Montserrat", family: "'Montserrat', sans-serif", preview: "Aa Bb 01", category: "sans" },
    { id: "nunito", label: "Nunito", family: "'Nunito', sans-serif", preview: "Aa Bb 01", category: "sans" },
    { id: "outfit", label: "Outfit", family: "'Outfit', sans-serif", preview: "Aa Bb 01", category: "sans" },
    { id: "poppins", label: "Poppins", family: "'Poppins', sans-serif", preview: "Aa Bb 01", category: "sans" },
    { id: "quicksand", label: "Quicksand", family: "'Quicksand', sans-serif", preview: "Aa Bb 01", category: "sans" },
    { id: "rajdhani", label: "Rajdhani", family: "'Rajdhani', sans-serif", preview: "Aa Bb 01", category: "display" },
    { id: "sora", label: "Sora", family: "'Sora', sans-serif", preview: "Aa Bb 01", category: "sans" },
    { id: "times", label: "Times New Roman", family: "'Times New Roman', serif", preview: "Aa Bb 01", category: "display" },
    { id: "ubuntu", label: "Ubuntu", family: "'Ubuntu', sans-serif", preview: "Aa Bb 01", category: "sans" },
    { id: "verdana", label: "Verdana", family: "Verdana, sans-serif", preview: "Aa Bb 01", category: "sans" },
    { id: "work", label: "Work Sans", family: "'Work Sans', sans-serif", preview: "Aa Bb 01", category: "sans" },
    { id: "xanh", label: "Xanh Mono", family: "'Xanh Mono', monospace", preview: "Aa Bb 01", category: "mono" },
    { id: "yrsa", label: "Yrsa", family: "'Yrsa', serif", preview: "Aa Bb 01", category: "display" },
    { id: "zilla", label: "Zilla Slab", family: "'Zilla Slab', serif", preview: "Aa Bb 01", category: "display" },
];
exports.BG_OPTIONS = [
    { id: "aurora", label: "Aurora", url: "/background.png" },
    { id: "home", label: "Home", url: "/allscreensImages/home screen.png" },
    { id: "schedule", label: "Schedule", url: "/allscreensImages/schadule screen.png" },
    { id: "focus", label: "Focus", url: "/allscreensImages/focus history.png" },
    { id: "reports", label: "Reports", url: "/allscreensImages/reports screen.png" },
    { id: "apps", label: "Applications", url: "/allscreensImages/applications screen.png" },
    { id: "settings", label: "Settings", url: "/allscreensImages/settings screen.png" },
];
var DEFAULT = {
    themeId: "aurora_night",
    fontId: "rajdhani",
    fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
    bgId: "aurora",
    bgUrl: "/background.png",
    borderRadius: 16,
    subtextColor: "#94a3b8",
    glassBlur: 16,
    glassOpacity: 30,
    glassTint: "#0a1e10",
    setTheme: function () { },
    setFont: function () { },
    setBg: function () { },
    setBorderRadius: function () { },
    setSubtextColor: function () { },
    saveSubtextColor: function () { },
    setGlassBlur: function () { },
    setGlassOpacity: function () { },
    setGlassTint: function () { },
    titleColor: "#ffffff",
    setTitleColor: function () { },
    headingColor: "#ffffff",
    setHeadingColor: function () { },
    saveAppearanceSettings: function () { },
};
var AppearanceContext = (0, react_1.createContext)(DEFAULT);
/* ─────────────────────────────────────────────
   Apply CSS variables to :root instantly
───────────────────────────────────────────── */
function applyCssVars(fontFamily, borderRadius, subtextColor, glassBlur, glassOpacity, glassTint, titleColor, headingColor) {
    var root = document.documentElement;
    root.style.setProperty("--app-font", fontFamily);
    root.style.setProperty("--card-radius", "".concat(borderRadius, "px"));
    root.style.setProperty("--text-muted", subtextColor);
    root.style.setProperty("--text-secondary", subtextColor);
    root.style.setProperty("--text-primary", titleColor);
    root.style.setProperty("--text-white", headingColor);
    root.style.setProperty("--glass-blur", "".concat(glassBlur, "px"));
    root.style.setProperty("--glass-opacity", String(glassOpacity / 100));
    root.style.setProperty("--glass-tint", glassTint);
    // Pre-compute rgba tint from hex for direct use in backgrounds
    var r = parseInt(glassTint.slice(1, 3), 16);
    var g = parseInt(glassTint.slice(3, 5), 16);
    var b = parseInt(glassTint.slice(5, 7), 16);
    root.style.setProperty("--glass-tint-rgb", "".concat(r, ", ").concat(g, ", ").concat(b));
}
/* ─────────────────────────────────────────────
   Provider
───────────────────────────────────────────── */
function AppearanceProvider(_a) {
    var _b, _c;
    var children = _a.children;
    var _d = (0, react_1.useState)("aurora_night"), themeId = _d[0], setThemeIdVal = _d[1];
    var _e = (0, react_1.useState)("rajdhani"), fontId = _e[0], setFontId = _e[1];
    var _f = (0, react_1.useState)("aurora"), bgId = _f[0], setBgId = _f[1];
    var _g = (0, react_1.useState)(16), borderRadius = _g[0], setRadiusVal = _g[1];
    var _h = (0, react_1.useState)("#94a3b8"), subtextColor = _h[0], setSubtextCol = _h[1];
    var _j = (0, react_1.useState)(16), glassBlur = _j[0], setGlassBlurVal = _j[1];
    var _k = (0, react_1.useState)(30), glassOpacity = _k[0], setGlassOpVal = _k[1];
    var _l = (0, react_1.useState)("#0a1e10"), glassTint = _l[0], setGlassTintVal = _l[1];
    var _m = (0, react_1.useState)("#ffffff"), titleColor = _m[0], setTitleColorVal = _m[1];
    var _o = (0, react_1.useState)("#ffffff"), headingColor = _o[0], setHeadingColorVal = _o[1];
    var currentFont = (_b = exports.FONT_OPTIONS.find(function (f) { return f.id === fontId; })) !== null && _b !== void 0 ? _b : exports.FONT_OPTIONS[0];
    var currentBg = (_c = exports.BG_OPTIONS.find(function (b) { return b.id === bgId; })) !== null && _c !== void 0 ? _c : exports.BG_OPTIONS[0];
    /* ── Load from backend on mount ── */
    (0, react_1.useEffect)(function () {
        if (!(0, tauriApi_1.inTauriShell)())
            return;
        void (0, tauriApi_1.getSystemSettings)().then(function (s) {
            if (s.app_theme_id)
                setThemeIdVal(s.app_theme_id);
            if (s.app_font_id)
                setFontId(s.app_font_id);
            if (s.app_bg_id)
                setBgId(s.app_bg_id);
            if (s.card_radius)
                setRadiusVal(Number(s.card_radius));
            if (s.subtext_color)
                setSubtextCol(s.subtext_color);
            if (s.glass_blur !== undefined)
                setGlassBlurVal(Number(s.glass_blur));
            if (s.glass_opacity !== undefined)
                setGlassOpVal(Number(s.glass_opacity));
            if (s.glass_tint)
                setGlassTintVal(s.glass_tint);
            if (s.title_color)
                setTitleColorVal(s.title_color);
            if (s.heading_color)
                setHeadingColorVal(s.heading_color);
        }).catch(function () { });
    }, []);
    /* ── Apply CSS vars whenever values change ── */
    (0, react_1.useEffect)(function () {
        applyCssVars(currentFont.family, borderRadius, subtextColor, glassBlur, glassOpacity, glassTint, titleColor, headingColor);
    }, [currentFont.family, borderRadius, subtextColor, glassBlur, glassOpacity, glassTint, titleColor, headingColor]);
    /* ── Apply theme body class whenever theme changes ── */
    (0, react_1.useEffect)(function () {
        // Remove any old theme-* classes
        document.body.className = document.body.className
            .replace(/\btheme-\S+/g, '')
            .trim();
        // Add new theme class (aurora_night is the default, no class needed)
        if (themeId && themeId !== 'aurora_night') {
            document.body.classList.add("theme-".concat(themeId));
        }
    }, [themeId]);
    /* ── Persist helpers with per-key debounce ── */
    var persistTimers = (0, react_1.useRef)({});
    var persist = (0, react_1.useCallback)(function (key, value) {
        if ((0, tauriApi_1.inTauriShell)()) {
            if (persistTimers.current[key]) {
                clearTimeout(persistTimers.current[key]);
            }
            persistTimers.current[key] = setTimeout(function () {
                (0, tauriApi_1.updateSystemSetting)(key, value).catch(function () { });
                delete persistTimers.current[key];
            }, 300);
        }
    }, []);
    var setTheme = (0, react_1.useCallback)(function (id) {
        setThemeIdVal(id);
        persist("app_theme_id", id);
    }, [persist]);
    var setFont = (0, react_1.useCallback)(function (id) {
        setFontId(id);
        persist("app_font_id", id);
    }, [persist]);
    var setBg = (0, react_1.useCallback)(function (id) {
        setBgId(id);
        persist("app_bg_id", id);
    }, [persist]);
    var setBorderRadius = (0, react_1.useCallback)(function (v) {
        setRadiusVal(v);
        persist("card_radius", String(v));
    }, [persist]);
    var setSubtextColor = (0, react_1.useCallback)(function (color) {
        setSubtextCol(color);
    }, []);
    var saveSubtextColor = (0, react_1.useCallback)(function () {
        persist("subtext_color", subtextColor);
    }, [persist, subtextColor]);
    var setGlassBlur = (0, react_1.useCallback)(function (v) {
        setGlassBlurVal(v);
        persist("glass_blur", String(v));
    }, [persist]);
    var setGlassOpacity = (0, react_1.useCallback)(function (v) {
        setGlassOpVal(v);
        persist("glass_opacity", String(v));
    }, [persist]);
    var setGlassTint = (0, react_1.useCallback)(function (color) {
        setGlassTintVal(color);
        persist("glass_tint", color);
    }, [persist]);
    var setTitleColor = (0, react_1.useCallback)(function (color) {
        setTitleColorVal(color);
        persist("title_color", color);
    }, [persist]);
    var setHeadingColor = (0, react_1.useCallback)(function (color) {
        setHeadingColorVal(color);
        persist("heading_color", color);
    }, [persist]);
    var saveAppearanceSettings = (0, react_1.useCallback)(function () {
        persist("app_theme_id", themeId);
        persist("app_font_id", fontId);
        persist("app_bg_id", bgId);
        persist("card_radius", String(borderRadius));
        persist("subtext_color", subtextColor);
        persist("glass_blur", String(glassBlur));
        persist("glass_opacity", String(glassOpacity));
        persist("glass_tint", glassTint);
        persist("title_color", titleColor);
        persist("heading_color", headingColor);
    }, [persist, themeId, fontId, bgId, borderRadius, subtextColor, glassBlur, glassOpacity, glassTint, titleColor, headingColor]);
    return ((0, jsx_runtime_1.jsx)(AppearanceContext.Provider, { value: {
            themeId: themeId,
            fontId: fontId,
            fontFamily: currentFont.family,
            bgId: bgId,
            bgUrl: currentBg.url,
            borderRadius: borderRadius,
            subtextColor: subtextColor,
            glassBlur: glassBlur,
            glassOpacity: glassOpacity,
            glassTint: glassTint,
            titleColor: titleColor,
            headingColor: headingColor,
            setTheme: setTheme,
            setFont: setFont,
            setBg: setBg,
            setBorderRadius: setBorderRadius,
            setSubtextColor: setSubtextColor,
            saveSubtextColor: saveSubtextColor,
            setGlassBlur: setGlassBlur,
            setGlassOpacity: setGlassOpacity,
            setGlassTint: setGlassTint,
            setTitleColor: setTitleColor,
            setHeadingColor: setHeadingColor,
            saveAppearanceSettings: saveAppearanceSettings,
        }, children: children }));
}
function useAppearance() {
    return (0, react_1.useContext)(AppearanceContext);
}
