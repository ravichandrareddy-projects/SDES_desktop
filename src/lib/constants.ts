/** SDOES V3 frontend polling intervals — keep in sync with `.cursorrules`. */
export const TELEMETRY_POLL_MS = 5 * 60 * 1000; // 5 minutes — dashboard summary
export const HEALTH_POLL_MS = 20 * 60 * 1000; // default PC health interval (user-configurable on card)
export const HEALTH_POLL_MIN_MS = 5 * 60 * 1000; // 5 minutes
export const HEALTH_POLL_MAX_MS = 90 * 60 * 1000; // 1 hour 30 minutes
export const VIOLATIONS_POLL_MS = 60 * 1000; // 1 minute — enforcement log
