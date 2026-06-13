"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ThemeProvider = ThemeProvider;
exports.useTheme = useTheme;
var jsx_runtime_1 = require("react/jsx-runtime");
var react_1 = require("react");
var tauriApi_1 = require("../lib/tauriApi");
var ThemeContext = (0, react_1.createContext)({ theme: "minimalistObsidian", setTheme: function () { } });
function ThemeProvider(_a) {
    var children = _a.children;
    var _b = (0, react_1.useState)("minimalistObsidian"), theme = _b[0], setThemeState = _b[1];
    (0, react_1.useEffect)(function () {
        if (!(0, tauriApi_1.inTauriShell)())
            return;
        void (0, tauriApi_1.getSystemSettings)().then(function (s) {
            if (s.app_theme)
                setThemeState(s.app_theme);
        }).catch(function () { });
    }, []);
    (0, react_1.useEffect)(function () {
        document.body.className = "theme-".concat(theme);
    }, [theme]);
    var setTheme = (0, react_1.useCallback)(function (t) {
        setThemeState(t);
        if ((0, tauriApi_1.inTauriShell)()) {
            (0, tauriApi_1.updateSystemSetting)("app_theme", t).catch(function () { });
        }
    }, []);
    return ((0, jsx_runtime_1.jsx)(ThemeContext.Provider, { value: { theme: theme, setTheme: setTheme }, children: children }));
}
function useTheme() {
    return (0, react_1.useContext)(ThemeContext);
}
