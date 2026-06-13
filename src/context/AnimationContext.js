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
Object.defineProperty(exports, "__esModule", { value: true });
exports.AnimationProvider = AnimationProvider;
exports.useAnimations = useAnimations;
var jsx_runtime_1 = require("react/jsx-runtime");
var react_1 = require("react");
var tauriApi_1 = require("../lib/tauriApi");
var DEFAULTS = {
    globalMotion: true,
    dashboardMotion: true,
    scheduleMotion: true,
    reportsMotion: true,
    appsMotion: true,
    settingsMotion: true,
    historyMotion: true,
};
var AnimationContext = (0, react_1.createContext)({
    prefs: DEFAULTS,
    updatePref: function () { },
});
function AnimationProvider(_a) {
    var children = _a.children;
    var _b = (0, react_1.useState)(DEFAULTS), prefs = _b[0], setPrefs = _b[1];
    (0, react_1.useEffect)(function () {
        if (!(0, tauriApi_1.inTauriShell)())
            return;
        (0, tauriApi_1.getSystemSettings)()
            .then(function (s) {
            var raw = s["animation_prefs"];
            if (raw) {
                try {
                    var parsed_1 = JSON.parse(raw);
                    setPrefs(function (prev) { return (__assign(__assign({}, prev), parsed_1)); });
                }
                catch (_a) {
                    /* ignore parse error */
                }
            }
        })
            .catch(function () { });
    }, []);
    var persist = (0, react_1.useCallback)(function (next) {
        if ((0, tauriApi_1.inTauriShell)()) {
            (0, tauriApi_1.updateSystemSetting)("animation_prefs", JSON.stringify(next)).catch(function () { });
        }
    }, []);
    var updatePref = (0, react_1.useCallback)(function (key, value) {
        setPrefs(function (prev) {
            var _a;
            var next = __assign(__assign({}, prev), (_a = {}, _a[key] = value, _a));
            persist(next);
            return next;
        });
    }, [persist]);
    return ((0, jsx_runtime_1.jsx)(AnimationContext.Provider, { value: { prefs: prefs, updatePref: updatePref }, children: children }));
}
function useAnimations() {
    var ctx = (0, react_1.useContext)(AnimationContext);
    if (!ctx)
        throw new Error("useAnimations must be used within AnimationProvider");
    return ctx;
}
