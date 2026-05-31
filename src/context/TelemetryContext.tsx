import { createContext, useContext, type ReactNode } from "react";
import { useAppTelemetry, type AppTelemetryState } from "../hooks/useAppTelemetry";

const TelemetryContext = createContext<AppTelemetryState | null>(null);

export function TelemetryProvider({ children }: { children: ReactNode }) {
  const telemetry = useAppTelemetry();
  return (
    <TelemetryContext.Provider value={telemetry}>{children}</TelemetryContext.Provider>
  );
}

export function useTelemetry(): AppTelemetryState {
  const ctx = useContext(TelemetryContext);
  if (!ctx) {
    throw new Error("useTelemetry must be used within TelemetryProvider");
  }
  return ctx;
}
