"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TelemetryProvider = TelemetryProvider;
exports.useTelemetry = useTelemetry;
var jsx_runtime_1 = require("react/jsx-runtime");
var react_1 = require("react");
var useAppTelemetry_1 = require("../hooks/useAppTelemetry");
var TelemetryContext = (0, react_1.createContext)(null);
function TelemetryProvider(_a) {
    var children = _a.children;
    var telemetry = (0, useAppTelemetry_1.useAppTelemetry)();
    return ((0, jsx_runtime_1.jsx)(TelemetryContext.Provider, { value: telemetry, children: children }));
}
function useTelemetry() {
    var ctx = (0, react_1.useContext)(TelemetryContext);
    if (!ctx) {
        throw new Error("useTelemetry must be used within TelemetryProvider");
    }
    return ctx;
}
