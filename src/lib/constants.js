"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.VIOLATIONS_POLL_MS = exports.HEALTH_POLL_MAX_MS = exports.HEALTH_POLL_MIN_MS = exports.HEALTH_POLL_MS = exports.TELEMETRY_POLL_MS = void 0;
/** SDES V3 frontend polling intervals — keep in sync with `.cursorrules`. */
exports.TELEMETRY_POLL_MS = 5 * 60 * 1000; // 5 minutes — dashboard summary
exports.HEALTH_POLL_MS = 20 * 60 * 1000; // default PC health interval (user-configurable on card)
exports.HEALTH_POLL_MIN_MS = 5 * 60 * 1000; // 5 minutes
exports.HEALTH_POLL_MAX_MS = 90 * 60 * 1000; // 1 hour 30 minutes
exports.VIOLATIONS_POLL_MS = 60 * 1000; // 1 minute — enforcement log
