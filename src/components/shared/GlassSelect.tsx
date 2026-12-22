import { useEffect, useRef, useState } from "react";
import { ChevronDown, Check } from "lucide-react";

export interface GlassSelectOption {
  value: string;
  label: string;
}

interface GlassSelectProps {
  value: string;
  options: Array<string | GlassSelectOption>;
  onChange: (value: string) => void;
  ariaLabel?: string;
  minWidth?: number;
}

export default function GlassSelect({
  value,
  options,
  onChange,
  ariaLabel,
  minWidth = 96,
}: GlassSelectProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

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

  const normalized: GlassSelectOption[] = options.map((opt) =>
    typeof opt === "string" ? { value: opt, label: opt } : opt,
  );
  const current = normalized.find((o) => o.value === value)?.label ?? value;

  return (
    <div ref={rootRef} style={{ position: "relative", minWidth }}>
      <button
        type="button"
        aria-label={ariaLabel}
        onClick={() => setOpen((o) => !o)}
        style={{
          width: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          background: "rgba(10, 16, 34, 0.72)",
          border: `1px solid ${open ? "rgba(6,182,212,0.55)" : "rgba(6,182,212,0.24)"}`,
          borderRadius: 8,
          padding: "4px 10px",
          color: "var(--custom-text-primary, #e2e8f0)",
          fontSize: 10.5,
          fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
          fontWeight: 700,
          letterSpacing: "0.04em",
          cursor: "pointer",
          outline: "none",
          backdropFilter: "blur(10px)",
          transition: "all 0.18s ease",
        }}
      >
        <span style={{ whiteSpace: "nowrap" }}>{current}</span>
        <ChevronDown
          size={12}
          color="#22d3ee"
          style={{
            transform: open ? "rotate(180deg)" : "none",
            transition: "transform 0.15s ease",
            flexShrink: 0,
          }}
        />
      </button>

      {open && (
        <div
          style={{
            position: "absolute",
            top: "calc(100% + 5px)",
            right: 0,
            minWidth: "100%",
            zIndex: 10020,
            padding: 4,
            borderRadius: 10,
            background: "rgba(9, 14, 28, 0.97)",
            border: "1px solid rgba(6, 182, 212, 0.32)",
            boxShadow: "0 14px 36px rgba(0, 0, 0, 0.6)",
            backdropFilter: "blur(16px)",
            display: "flex",
            flexDirection: "column",
            gap: 2,
          }}
        >
          {normalized.map((opt) => {
            const active = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                  width: "100%",
                  padding: "6px 9px",
                  borderRadius: 7,
                  border: "none",
                  cursor: "pointer",
                  textAlign: "left",
                  fontSize: 11,
                  fontWeight: active ? 800 : 600,
                  fontFamily: "var(--app-font, 'Rajdhani', sans-serif)",
                  background: active ? "rgba(6, 182, 212, 0.2)" : "transparent",
                  color: active ? "#22d3ee" : "#cbd5e1",
                  whiteSpace: "nowrap",
                }}
              >
                <span>{opt.label}</span>
                {active && <Check size={11} color="#22d3ee" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
