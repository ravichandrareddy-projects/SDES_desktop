import { useState } from "react";
import { Clock } from "lucide-react";

interface TimePickerInputProps {
  value: string; // 24-hour "HH:MM"
  onChange: (hhmm: string) => void;
  placeholder?: string;
  /** Kept for API compatibility with existing callers. */
  relativeTo?: string;
  compact?: boolean;
  ariaLabel?: string;
}

/** Parses flexible user-typed times ("16:30", "4:30pm", "430p", "9 am", "0900") into "HH:MM". */
export function parseFlexibleTime(raw: string): string | null {
  const cleaned = raw.trim().toLowerCase();
  if (!cleaned) return null;

  const ampmMatch = cleaned.match(/\b(am|pm|a|p)$/);
  const meridiem = ampmMatch ? ampmMatch[1] : null;
  const numericPart = ampmMatch
    ? cleaned.slice(0, ampmMatch.index).trim()
    : cleaned;

  let hours: number;
  let minutes: number;

  if (numericPart.includes(":")) {
    const [hStr, mStr] = numericPart.split(":");
    hours = parseInt(hStr, 10);
    minutes = parseInt(mStr || "0", 10);
  } else if (/^\d{3,4}$/.test(numericPart)) {
    const padded = numericPart.padStart(4, "0");
    hours = parseInt(padded.slice(0, 2), 10);
    minutes = parseInt(padded.slice(2, 4), 10);
  } else if (/^\d{1,2}$/.test(numericPart)) {
    hours = parseInt(numericPart, 10);
    minutes = 0;
  } else {
    return null;
  }

  if (Number.isNaN(hours) || Number.isNaN(minutes) || minutes < 0 || minutes > 59) {
    return null;
  }

  if (meridiem) {
    if (hours < 1 || hours > 12) return null;
    const isPm = meridiem.startsWith("p");
    if (isPm && hours < 12) hours += 12;
    if (!isPm && hours === 12) hours = 0;
  } else if (hours < 0 || hours > 23) {
    return null;
  }

  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

export function format24To12(hhmm: string): string {
  const [hStr, mStr] = (hhmm || "").split(":");
  const h = parseInt(hStr, 10);
  const m = parseInt(mStr, 10);
  if (Number.isNaN(h) || Number.isNaN(m)) return "";
  const ampm = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 || 12;
  return `${String(h12).padStart(2, "0")}:${String(m).padStart(2, "0")} ${ampm}`;
}

function normalizeTo24(raw: string): string {
  if (/^\d{2}:\d{2}$/.test(raw)) return raw;
  return parseFlexibleTime(raw) ?? "";
}

export default function TimePickerInput({
  value,
  onChange,
  compact = false,
  ariaLabel,
}: TimePickerInputProps) {
  const [focused, setFocused] = useState(false);
  const normalized = normalizeTo24(value);

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: compact ? 6 : 8,
        width: compact ? 132 : "100%",
        background: "rgba(var(--glass-tint-rgb, 10, 16, 30), 0.72)",
        border: focused
          ? "1px solid rgba(var(--tab-active-color-rgb, 74, 222, 128), 0.65)"
          : "1px solid rgba(var(--tab-active-color-rgb, 148, 163, 184), 0.22)",
        borderRadius: compact ? 8 : 10,
        padding: compact ? "5px 8px" : "8px 11px",
        boxShadow: focused
          ? "0 0 0 2px rgba(var(--tab-active-color-rgb, 74, 222, 128), 0.16)"
          : "none",
        transition: "border-color 0.18s ease, box-shadow 0.18s ease",
      }}
    >
      <Clock
        size={compact ? 12 : 14}
        style={{ color: "var(--tab-active-color, #4ade80)", flexShrink: 0 }}
      />
      <input
        type="time"
        aria-label={ariaLabel}
        value={normalized}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChange={(e) => {
          if (e.target.value) onChange(e.target.value);
        }}
        className="sdes-time-input"
        style={{
          flex: 1,
          minWidth: 0,
          background: "transparent",
          border: "none",
          outline: "none",
          color: "var(--custom-text-primary, #f8fafc)",
          fontSize: compact ? 11.5 : 13.5,
          fontWeight: 700,
          fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
          letterSpacing: "0.04em",
          colorScheme: "dark",
        }}
      />
    </div>
  );
}
