import { useEffect, useMemo, useRef, useState } from "react";
import { Clock, ChevronDown } from "lucide-react";

interface TimePickerInputProps {
  value: string; // 24-hour "HH:MM"
  onChange: (hhmm: string) => void;
  placeholder?: string;
  /** When set (e.g. startTime on an End Time picker), quick-select pills compute durations from this HH:MM. */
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

function addMinutesToHHMM(hhmm: string, deltaMins: number): string {
  const [hStr, mStr] = hhmm.split(":");
  const h = parseInt(hStr, 10);
  const m = parseInt(mStr, 10);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  const total = ((h * 60 + m + deltaMins) % 1440 + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

function nowPlusMinutesHHMM(deltaMins: number): string {
  const d = new Date(Date.now() + deltaMins * 60_000);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

const HOURS_12 = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const MINUTES_5 = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];

export default function TimePickerInput({
  value,
  onChange,
  placeholder = "09:00 AM",
  relativeTo,
  compact = false,
  ariaLabel,
}: TimePickerInputProps) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(() => (value ? format24To12(value) : ""));
  const [editingText, setEditingText] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!editingText) {
      setDraft(value ? format24To12(value) : "");
    }
  }, [value, editingText]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const parsedParts = useMemo(() => {
    const fallback = value || "09:00";
    const [hStr, mStr] = fallback.split(":");
    const h24 = Math.min(23, Math.max(0, parseInt(hStr, 10) || 9));
    const min = Math.min(59, Math.max(0, parseInt(mStr, 10) || 0));
    const isPm = h24 >= 12;
    const h12 = h24 % 12 || 12;
    return { h24, h12, min, isPm };
  }, [value]);

  const commitPart = (nextH12: number, nextMin: number, nextPm: boolean) => {
    let h24 = nextH12 % 12;
    if (nextPm) h24 += 12;
    const formatted = `${String(h24).padStart(2, "0")}:${String(nextMin).padStart(2, "0")}`;
    onChange(formatted);
    setDraft(format24To12(formatted));
  };

  const commitDraft = () => {
    setEditingText(false);
    const parsed = parseFlexibleTime(draft);
    if (parsed) {
      onChange(parsed);
      setDraft(format24To12(parsed));
    } else {
      setDraft(value ? format24To12(value) : "");
    }
  };

  const quickPresets = useMemo(() => {
    if (relativeTo && /^\d{2}:\d{2}$/.test(relativeTo)) {
      return [
        { label: "+25m", hhmm: addMinutesToHHMM(relativeTo, 25) },
        { label: "+45m", hhmm: addMinutesToHHMM(relativeTo, 45) },
        { label: "+1h", hhmm: addMinutesToHHMM(relativeTo, 60) },
        { label: "+1.5h", hhmm: addMinutesToHHMM(relativeTo, 90) },
        { label: "+2h", hhmm: addMinutesToHHMM(relativeTo, 120) },
      ];
    }
    return [
      { label: "Now", hhmm: nowPlusMinutesHHMM(0) },
      { label: "+15m", hhmm: nowPlusMinutesHHMM(15) },
      { label: "+30m", hhmm: nowPlusMinutesHHMM(30) },
      { label: "+1h", hhmm: nowPlusMinutesHHMM(60) },
    ];
  }, [relativeTo, open]);

  return (
    <div ref={rootRef} style={{ position: "relative", width: compact ? 138 : "100%" }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 6,
          background: "rgba(10, 16, 34, 0.9)",
          border: `1px solid ${open ? "rgba(6,182,212,0.55)" : "rgba(255,255,255,0.14)"}`,
          borderRadius: compact ? 8 : 9,
          padding: compact ? "5px 8px" : "8px 10px",
          transition: "border-color 0.18s ease, box-shadow 0.18s ease",
          boxShadow: open ? "0 0 0 2px rgba(6,182,212,0.14)" : "none",
        }}
      >
        <Clock size={compact ? 12 : 14} color="#22d3ee" style={{ flexShrink: 0 }} />
        <input
          type="text"
          aria-label={ariaLabel}
          value={draft}
          placeholder={placeholder}
          onFocus={() => setEditingText(true)}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commitDraft}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commitDraft();
              setOpen(false);
            }
          }}
          style={{
            flex: 1,
            minWidth: 0,
            background: "transparent",
            border: "none",
            outline: "none",
            color: "#f8fafc",
            fontSize: compact ? 11.5 : 13,
            fontWeight: 700,
            fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
            letterSpacing: "0.04em",
          }}
        />
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-label="Toggle time picker"
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            width: compact ? 20 : 24,
            height: compact ? 20 : 24,
            borderRadius: 6,
            border: "1px solid rgba(255,255,255,0.08)",
            background: open ? "rgba(6,182,212,0.2)" : "rgba(255,255,255,0.05)",
            color: open ? "#22d3ee" : "#94a3b8",
            cursor: "pointer",
            flexShrink: 0,
          }}
        >
          <ChevronDown
            size={12}
            style={{ transform: open ? "rotate(180deg)" : "none", transition: "transform 0.15s" }}
          />
        </button>
      </div>

      {open && (
        <div
          style={{
            position: "absolute",
            top: "calc(100% + 6px)",
            left: 0,
            zIndex: 10020,
            width: 248,
            padding: 10,
            borderRadius: 12,
            background: "rgba(9, 14, 28, 0.98)",
            border: "1px solid rgba(6, 182, 212, 0.35)",
            boxShadow: "0 18px 48px rgba(0, 0, 0, 0.65)",
            backdropFilter: "blur(18px)",
          }}
        >
          {/* Quick Presets */}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 5, marginBottom: 10 }}>
            {quickPresets.map((p) => {
              const active = value === p.hhmm;
              return (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => {
                    onChange(p.hhmm);
                    setDraft(format24To12(p.hhmm));
                    setOpen(false);
                  }}
                  style={{
                    padding: "4px 8px",
                    borderRadius: 7,
                    border: `1px solid ${active ? "rgba(6,182,212,0.65)" : "rgba(255,255,255,0.1)"}`,
                    background: active ? "rgba(6,182,212,0.24)" : "rgba(255,255,255,0.05)",
                    color: active ? "#22d3ee" : "#cbd5e1",
                    fontSize: 10.5,
                    fontWeight: 700,
                    fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                    cursor: "pointer",
                  }}
                >
                  {p.label}
                </button>
              );
            })}
          </div>

          {/* 3-Column Selector: Hour | Min | AM/PM */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 56px", gap: 6 }}>
            <div>
              <div style={{ fontSize: 9, color: "#64748b", fontWeight: 700, letterSpacing: "0.08em", textAlign: "center", marginBottom: 4 }}>
                HR
              </div>
              <div className="scrollbar-thin" style={{ maxHeight: 148, overflowY: "auto", display: "flex", flexDirection: "column", gap: 3 }}>
                {HOURS_12.map((hr) => {
                  const active = parsedParts.h12 === hr;
                  return (
                    <button
                      key={hr}
                      type="button"
                      onClick={() => commitPart(hr, parsedParts.min, parsedParts.isPm)}
                      style={{
                        padding: "5px 0",
                        borderRadius: 6,
                        border: "none",
                        cursor: "pointer",
                        fontSize: 12,
                        fontWeight: 700,
                        fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                        background: active ? "rgba(6,182,212,0.25)" : "rgba(255,255,255,0.03)",
                        color: active ? "#22d3ee" : "#cbd5e1",
                      }}
                    >
                      {String(hr).padStart(2, "0")}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div style={{ fontSize: 9, color: "#64748b", fontWeight: 700, letterSpacing: "0.08em", textAlign: "center", marginBottom: 4 }}>
                MIN
              </div>
              <div className="scrollbar-thin" style={{ maxHeight: 148, overflowY: "auto", display: "flex", flexDirection: "column", gap: 3 }}>
                {MINUTES_5.map((m) => {
                  const active = parsedParts.min === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => commitPart(parsedParts.h12, m, parsedParts.isPm)}
                      style={{
                        padding: "5px 0",
                        borderRadius: 6,
                        border: "none",
                        cursor: "pointer",
                        fontSize: 12,
                        fontWeight: 700,
                        fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                        background: active ? "rgba(6,182,212,0.25)" : "rgba(255,255,255,0.03)",
                        color: active ? "#22d3ee" : "#cbd5e1",
                      }}
                    >
                      {String(m).padStart(2, "0")}
                    </button>
                  );
                })}
              </div>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <div style={{ fontSize: 9, color: "#64748b", fontWeight: 700, letterSpacing: "0.08em", textAlign: "center", marginBottom: 0 }}>
                AM/PM
              </div>
              {[
                { label: "AM", pm: false },
                { label: "PM", pm: true },
              ].map((opt) => {
                const active = parsedParts.isPm === opt.pm;
                return (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => commitPart(parsedParts.h12, parsedParts.min, opt.pm)}
                    style={{
                      padding: "8px 0",
                      borderRadius: 6,
                      border: `1px solid ${active ? "rgba(6,182,212,0.55)" : "rgba(255,255,255,0.08)"}`,
                      cursor: "pointer",
                      fontSize: 11.5,
                      fontWeight: 800,
                      fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                      background: active ? "rgba(6,182,212,0.25)" : "rgba(255,255,255,0.04)",
                      color: active ? "#22d3ee" : "#94a3b8",
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setOpen(false)}
                style={{
                  marginTop: "auto",
                  padding: "6px 0",
                  borderRadius: 6,
                  border: "none",
                  cursor: "pointer",
                  fontSize: 10.5,
                  fontWeight: 700,
                  background: "linear-gradient(135deg, #06b6d4, #3b82f6)",
                  color: "#fff",
                }}
              >
                Done
              </button>
            </div>
          </div>
          <div style={{ marginTop: 8, fontSize: 10, color: "#64748b", textAlign: "center" }}>
            Type e.g. <span style={{ color: "#94a3b8" }}>4:30 pm</span> or <span style={{ color: "#94a3b8" }}>16:30</span>, or click to pick
          </div>
        </div>
      )}
    </div>
  );
}
