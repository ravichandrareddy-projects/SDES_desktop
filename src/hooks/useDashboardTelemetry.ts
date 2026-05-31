import {
  HEALTH_POLL_MS,
  TELEMETRY_POLL_MS,
  VIOLATIONS_POLL_MS,
} from "../lib/constants";
import { useAppTelemetry as useDashboardTelemetry } from "./useAppTelemetry";

export { TELEMETRY_POLL_MS, HEALTH_POLL_MS, VIOLATIONS_POLL_MS };
export type { AppTelemetryState as DashboardTelemetryState } from "./useAppTelemetry";
export { useDashboardTelemetry };
