import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Compass, Hand, Sparkles, X } from "lucide-react";
import { useTutorial } from "../context/TutorialContext";
import { useAnimations } from "../context/AnimationContext";
import { useAppearance } from "../context/AppearanceContext";

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

type ArrowSide = "left" | "right" | "top" | "bottom" | "none";

const THEME_ACCENTS: Record<string, string> = {
  aurora_night: "#2563eb",
  skinPlain: "#c26d38",
  galaxy: "#7c3aed",
  seabath: "#0891b2",
  greenForest: "#16a34a",
  light: "#0284c7",
};

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

export default function TutorialOverlay() {
  const {
    activeFlow,
    activeStep,
    stepIndex,
    nextStep,
    prevStep,
    skipTour,
    finishTour,
    contextualPrompt,
    dismissContextualPrompt,
  } = useTutorial();
  const { prefs } = useAnimations();
  const { themeId } = useAppearance();

  const [targetRect, setTargetRect] = useState<SpotlightRect | null>(null);
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== "undefined" ? window.innerWidth : 1280,
    h: typeof window !== "undefined" ? window.innerHeight : 800,
  }));
  const cardRef = useRef<HTMLDivElement>(null);
  const [cardSize, setCardSize] = useState({ w: 356, h: 215 });

  const reducedMotion = useMemo(() => {
    const sysReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    return sysReduced || !prefs.globalMotion;
  }, [prefs.globalMotion]);

  const accent = useMemo(
    () => THEME_ACCENTS[themeId] ?? activeFlow?.accentColor ?? "#2563eb",
    [activeFlow?.accentColor, themeId],
  );

  const measureTarget = useCallback(() => {
    if (!activeStep?.target) {
      setTargetRect(null);
      return;
    }
    const el = document.querySelector<HTMLElement>(`[data-tour="${activeStep.target}"]`);
    if (!el) {
      setTargetRect(null);
      return;
    }
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      setTargetRect(null);
      return;
    }
    const pad = activeStep.padding ?? 8;
    const top = clamp(rect.top - pad, 6, window.innerHeight - 16);
    const left = clamp(rect.left - pad, 6, window.innerWidth - 16);
    const right = clamp(rect.right + pad, left + 16, window.innerWidth - 6);
    const bottom = clamp(rect.bottom + pad, top + 16, window.innerHeight - 6);
    setTargetRect({
      left,
      top,
      width: right - left,
      height: bottom - top,
    });
  }, [activeStep]);

  useEffect(() => {
    if (!activeStep) {
      setTargetRect(null);
      return;
    }
    let cancelled = false;
    let attempts = 0;

    const findAndScroll = () => {
      if (cancelled) return;
      if (activeStep.target) {
        const el = document.querySelector<HTMLElement>(`[data-tour="${activeStep.target}"]`);
        if (el) {
          el.scrollIntoView({
            behavior: reducedMotion ? "auto" : "smooth",
            block: "center",
            inline: "nearest",
          });
          window.requestAnimationFrame(() => {
            if (!cancelled) measureTarget();
          });
        } else if (attempts < 16) {
          attempts += 1;
          window.setTimeout(findAndScroll, 80);
          return;
        } else {
          setTargetRect(null);
        }
      } else {
        setTargetRect(null);
      }
    };

    const startTimer = window.setTimeout(findAndScroll, 90);
    const settleTimer = window.setTimeout(() => {
      if (!cancelled) measureTarget();
    }, 340);

    return () => {
      cancelled = true;
      window.clearTimeout(startTimer);
      window.clearTimeout(settleTimer);
    };
  }, [activeStep, measureTarget, reducedMotion]);

  useEffect(() => {
    if (!activeStep) return;
    const onResize = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight });
      measureTarget();
    };
    const onScroll = () => measureTarget();

    window.addEventListener("resize", onResize);
    window.addEventListener("scroll", onScroll, true);

    const observer = new MutationObserver(() => measureTarget());
    observer.observe(document.body, { childList: true, subtree: true, attributes: true });

    let ro: ResizeObserver | null = null;
    if (activeStep.target && typeof ResizeObserver !== "undefined") {
      const el = document.querySelector<HTMLElement>(`[data-tour="${activeStep.target}"]`);
      if (el) {
        ro = new ResizeObserver(() => measureTarget());
        ro.observe(el);
      }
    }

    return () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", onScroll, true);
      observer.disconnect();
      ro?.disconnect();
    };
  }, [activeStep, measureTarget]);

  useLayoutEffect(() => {
    if (!cardRef.current) return;
    const r = cardRef.current.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) {
      setCardSize({ w: r.width, h: r.height });
    }
  }, [activeStep?.id, targetRect]);

  useEffect(() => {
    if (!activeFlow || !activeStep) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        skipTour();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        nextStep();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        prevStep();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeFlow, activeStep, nextStep, prevStep, skipTour]);

  useEffect(() => {
    if (!activeStep?.target || !activeStep.interactive?.advanceOnTargetClick) return;
    const el = document.querySelector<HTMLElement>(`[data-tour="${activeStep.target}"]`);
    if (!el) return;
    const onClick = () => {
      window.setTimeout(() => nextStep(), 240);
    };
    el.addEventListener("click", onClick);
    return () => el.removeEventListener("click", onClick);
  }, [activeStep, nextStep]);

  const cardPos = useMemo<{
    left: number;
    top: number;
    width: number;
    arrowSide: ArrowSide;
    arrowOffset: number;
  }>(() => {
    const margin = 16;
    const gap = 16;
    const cw = Math.min(362, viewport.w - margin * 2);
    const ch = cardSize.h || 215;

    if (!targetRect) {
      return {
        left: Math.round((viewport.w - cw) / 2),
        top: Math.round((viewport.h - ch) / 2),
        width: cw,
        arrowSide: "none",
        arrowOffset: 0,
      };
    }

    const targetCx = targetRect.left + targetRect.width / 2;
    const targetCy = targetRect.top + targetRect.height / 2;
    const spaceAbove = targetRect.top - margin;
    const spaceBelow = viewport.h - (targetRect.top + targetRect.height) - margin;
    const spaceLeft = targetRect.left - margin;
    const spaceRight = viewport.w - (targetRect.left + targetRect.width) - margin;

    let pref = activeStep?.preferredPlacement ?? "auto";
    if (pref === "auto") {
      const candidates: Array<{ dir: "bottom" | "top" | "right" | "left"; score: number }> = [
        { dir: "bottom", score: spaceBelow },
        { dir: "top", score: spaceAbove },
        { dir: "right", score: spaceRight },
        { dir: "left", score: spaceLeft },
      ];
      candidates.sort((a, b) => b.score - a.score);
      pref = candidates[0].dir;
    }

    const tryPlace = (dir: "top" | "bottom" | "left" | "right") => {
      if (dir === "right" && spaceRight >= cw + gap) {
        const left = targetRect.left + targetRect.width + gap;
        const top = clamp(targetCy - ch / 2, margin, viewport.h - ch - margin);
        return {
          left,
          top,
          arrowSide: "left" as ArrowSide,
          arrowOffset: clamp(targetCy - top, 28, ch - 28),
        };
      }
      if (dir === "left" && spaceLeft >= cw + gap) {
        const left = targetRect.left - cw - gap;
        const top = clamp(targetCy - ch / 2, margin, viewport.h - ch - margin);
        return {
          left,
          top,
          arrowSide: "right" as ArrowSide,
          arrowOffset: clamp(targetCy - top, 28, ch - 28),
        };
      }
      if (dir === "bottom" && spaceBelow >= ch + gap) {
        const left = clamp(targetCx - cw / 2, margin, viewport.w - cw - margin);
        const top = targetRect.top + targetRect.height + gap;
        return {
          left,
          top,
          arrowSide: "top" as ArrowSide,
          arrowOffset: clamp(targetCx - left, 28, cw - 28),
        };
      }
      if (dir === "top" && spaceAbove >= ch + gap) {
        const left = clamp(targetCx - cw / 2, margin, viewport.w - cw - margin);
        const top = targetRect.top - ch - gap;
        return {
          left,
          top,
          arrowSide: "bottom" as ArrowSide,
          arrowOffset: clamp(targetCx - left, 28, cw - 28),
        };
      }
      return null;
    };

    const order: Array<"bottom" | "top" | "right" | "left"> = [
      pref as "bottom" | "top" | "right" | "left",
      "right",
      "left",
      "bottom",
      "top",
    ];
    for (const dir of order) {
      const placed = tryPlace(dir);
      if (placed) return { ...placed, width: cw };
    }

    return {
      left: Math.round((viewport.w - cw) / 2),
      top: clamp(viewport.h - ch - margin, margin, viewport.h - ch - margin),
      width: cw,
      arrowSide: "none",
      arrowOffset: 0,
    };
  }, [activeStep?.preferredPlacement, cardSize.h, targetRect, viewport]);

  const totalSteps = activeFlow?.steps.length ?? 0;
  const isLast = stepIndex + 1 >= totalSteps;
  const pct = totalSteps > 0 ? Math.round(((stepIndex + 1) / totalSteps) * 100) : 0;

  return (
    <>
      {/* ═══ CONTEXTUAL FIRST-VISIT MINI PROMPT (Non-blocking) ═══ */}
      <AnimatePresence>
        {!activeFlow && contextualPrompt && (
          <motion.div
            className="sdes-tour-card"
            initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: 16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.97 }}
            transition={{ duration: 0.2 }}
            role="status"
            aria-live="polite"
            style={{
              position: "fixed",
              bottom: 34,
              right: 22,
              zIndex: 99990,
              width: 332,
              borderRadius: 18,
              padding: "16px 18px",
              background: "#ffffff",
              color: "#0f172a",
              border: "1px solid rgba(15, 23, 42, 0.10)",
              boxShadow: "0 20px 48px rgba(2, 6, 23, 0.48)",
              fontFamily: "var(--app-font, 'Inter', sans-serif)",
            }}
          >
            <div style={{ display: "flex", alignItems: "flex-start", gap: 11 }}>
              <div
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 10,
                  background: `${accent}18`,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                <Compass size={17} color={accent} />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="sdes-tour-title" style={{ fontSize: 14.5, fontWeight: 800 }}>
                  {contextualPrompt.title}
                </div>
                <p className="sdes-tour-desc" style={{ fontSize: 12.5, lineHeight: 1.45, margin: "3px 0 0" }}>
                  {contextualPrompt.summary}
                </p>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 12 }}>
                  <button
                    type="button"
                    className="sdes-tour-btn-next"
                    onClick={() => dismissContextualPrompt(true)}
                    style={{
                      padding: "7px 14px",
                      borderRadius: 9,
                      border: "none",
                      background: accent,
                      color: "#ffffff",
                      fontSize: 12,
                      fontWeight: 700,
                      cursor: "pointer",
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 5,
                    }}
                  >
                    <Sparkles size={12} /> Start Tour
                  </button>
                  <button
                    type="button"
                    className="sdes-tour-btn-back"
                    onClick={() => dismissContextualPrompt(false)}
                    style={{
                      padding: "7px 12px",
                      borderRadius: 9,
                      border: "none",
                      background: "#e2e8f0",
                      color: "#1e293b",
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    Got it
                  </button>
                </div>
              </div>
              <button
                type="button"
                className="sdes-tour-skip"
                aria-label="Dismiss tip"
                onClick={() => dismissContextualPrompt(false)}
                style={{
                  background: "transparent",
                  border: "none",
                  cursor: "pointer",
                  padding: 2,
                }}
              >
                <X size={15} />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ═══ ACTIVE SPOTLIGHT PRODUCT TOUR OVERLAY ═══ */}
      <AnimatePresence>
        {activeFlow && activeStep && (
          <div
            style={{
              position: "fixed",
              inset: 0,
              zIndex: 100200,
              pointerEvents: "none",
              fontFamily: "var(--app-font, 'Inter', sans-serif)",
            }}
          >
            {/* 4-panel dark backdrop carved around targetRect so highlighted element remains crisp & clickable */}
            {targetRect ? (
              <>
                <div
                  style={{
                    position: "fixed",
                    top: 0,
                    left: 0,
                    right: 0,
                    height: targetRect.top,
                    background: "rgba(3, 6, 16, 0.72)",
                    backdropFilter: "blur(1.5px)",
                    pointerEvents: "auto",
                    transition: reducedMotion ? "none" : "all 0.22s cubic-bezier(0.22, 1, 0.36, 1)",
                  }}
                />
                <div
                  style={{
                    position: "fixed",
                    top: targetRect.top + targetRect.height,
                    left: 0,
                    right: 0,
                    bottom: 0,
                    background: "rgba(3, 6, 16, 0.72)",
                    backdropFilter: "blur(1.5px)",
                    pointerEvents: "auto",
                    transition: reducedMotion ? "none" : "all 0.22s cubic-bezier(0.22, 1, 0.36, 1)",
                  }}
                />
                <div
                  style={{
                    position: "fixed",
                    top: targetRect.top,
                    left: 0,
                    width: targetRect.left,
                    height: targetRect.height,
                    background: "rgba(3, 6, 16, 0.72)",
                    backdropFilter: "blur(1.5px)",
                    pointerEvents: "auto",
                    transition: reducedMotion ? "none" : "all 0.22s cubic-bezier(0.22, 1, 0.36, 1)",
                  }}
                />
                <div
                  style={{
                    position: "fixed",
                    top: targetRect.top,
                    left: targetRect.left + targetRect.width,
                    right: 0,
                    height: targetRect.height,
                    background: "rgba(3, 6, 16, 0.72)",
                    backdropFilter: "blur(1.5px)",
                    pointerEvents: "auto",
                    transition: reducedMotion ? "none" : "all 0.22s cubic-bezier(0.22, 1, 0.36, 1)",
                  }}
                />
                {/* Highlighted Target Ring */}
                <div
                  style={{
                    position: "fixed",
                    top: targetRect.top,
                    left: targetRect.left,
                    width: targetRect.width,
                    height: targetRect.height,
                    borderRadius: 12,
                    border: `2px solid ${accent}`,
                    boxShadow: `0 0 0 1px rgba(255,255,255,0.32) inset, 0 0 26px ${accent}77`,
                    pointerEvents: activeStep.allowTargetInteraction ? "none" : "auto",
                    transition: reducedMotion ? "none" : "all 0.22s cubic-bezier(0.22, 1, 0.36, 1)",
                  }}
                />
              </>
            ) : (
              <div
                style={{
                  position: "fixed",
                  inset: 0,
                  background: "rgba(3, 6, 16, 0.74)",
                  backdropFilter: "blur(2px)",
                  pointerEvents: "auto",
                }}
              />
            )}

            {/* Clean White Floating Popover Card with Directional Pointer */}
            <motion.div
              ref={cardRef}
              key={activeStep.id}
              className="sdes-tour-card"
              role="dialog"
              aria-modal="false"
              aria-labelledby="sdes-tour-step-title"
              initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: 8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.98 }}
              transition={{ duration: 0.18 }}
              style={{
                position: "fixed",
                top: cardPos.top,
                left: cardPos.left,
                width: cardPos.width,
                pointerEvents: "auto",
                borderRadius: 18,
                padding: "18px 20px",
                background: "#ffffff",
                color: "#0f172a",
                boxShadow: "0 24px 60px rgba(2, 6, 23, 0.55), 0 0 0 1px rgba(15, 23, 42, 0.08)",
                transition: reducedMotion
                  ? "none"
                  : "top 0.22s cubic-bezier(0.22, 1, 0.36, 1), left 0.22s cubic-bezier(0.22, 1, 0.36, 1)",
              }}
            >
              {/* Directional Arrow Caret */}
              {cardPos.arrowSide === "left" && (
                <div
                  style={{
                    position: "absolute",
                    left: -8,
                    top: cardPos.arrowOffset - 8,
                    width: 0,
                    height: 0,
                    borderTop: "8px solid transparent",
                    borderBottom: "8px solid transparent",
                    borderRight: "8px solid #ffffff",
                  }}
                />
              )}
              {cardPos.arrowSide === "right" && (
                <div
                  style={{
                    position: "absolute",
                    right: -8,
                    top: cardPos.arrowOffset - 8,
                    width: 0,
                    height: 0,
                    borderTop: "8px solid transparent",
                    borderBottom: "8px solid transparent",
                    borderLeft: "8px solid #ffffff",
                  }}
                />
              )}
              {cardPos.arrowSide === "top" && (
                <div
                  style={{
                    position: "absolute",
                    top: -8,
                    left: cardPos.arrowOffset - 8,
                    width: 0,
                    height: 0,
                    borderLeft: "8px solid transparent",
                    borderRight: "8px solid transparent",
                    borderBottom: "8px solid #ffffff",
                  }}
                />
              )}
              {cardPos.arrowSide === "bottom" && (
                <div
                  style={{
                    position: "absolute",
                    bottom: -8,
                    left: cardPos.arrowOffset - 8,
                    width: 0,
                    height: 0,
                    borderLeft: "8px solid transparent",
                    borderRight: "8px solid transparent",
                    borderTop: "8px solid #ffffff",
                  }}
                />
              )}

              {/* Step Counter & Skip */}
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
                <span className="sdes-tour-meta" style={{ fontSize: 13, fontWeight: 700 }}>
                  {stepIndex + 1} of {totalSteps}
                </span>
                <button
                  type="button"
                  className="sdes-tour-skip"
                  onClick={skipTour}
                  style={{
                    background: "transparent",
                    border: "none",
                    padding: "2px 4px",
                    fontSize: 13,
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                  title="Skip & save progress (Esc)"
                >
                  Skip
                </button>
              </div>

              {/* Clean Progress Bar */}
              <div
                style={{
                  width: "100%",
                  height: 5,
                  borderRadius: 999,
                  background: "#e2e8f0",
                  overflow: "hidden",
                  marginBottom: 16,
                }}
              >
                <div
                  style={{
                    height: "100%",
                    width: `${pct}%`,
                    borderRadius: 999,
                    background: accent,
                    transition: reducedMotion ? "none" : "width 0.26s ease",
                  }}
                />
              </div>

              {/* Title */}
              <h3
                id="sdes-tour-step-title"
                className="sdes-tour-title"
                style={{
                  fontSize: 20,
                  fontWeight: 800,
                  margin: 0,
                  lineHeight: 1.2,
                  letterSpacing: "-0.01em",
                }}
              >
                {activeStep.title}
              </h3>

              {/* Concise friendly explanation */}
              <p
                className="sdes-tour-desc"
                style={{
                  fontSize: 14,
                  lineHeight: 1.5,
                  margin: "8px 0 0",
                }}
              >
                {activeStep.description}
              </p>

              {/* Subtle Interactive Callout */}
              {activeStep.interactive && (
                <div
                  className="sdes-tour-hint"
                  style={{
                    marginTop: 12,
                    padding: "7px 10px",
                    borderRadius: 9,
                    fontSize: 12,
                    fontWeight: 700,
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  <Hand size={13} />
                  <span>{activeStep.interactive.hint}</span>
                </div>
              )}

              {/* Footer: Back & Next / Finish */}
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 12,
                  marginTop: 20,
                }}
              >
                <button
                  type="button"
                  className="sdes-tour-btn-back"
                  onClick={prevStep}
                  disabled={stepIndex === 0}
                  style={{
                    padding: "9px 18px",
                    borderRadius: 10,
                    border: "none",
                    fontSize: 13.5,
                    fontWeight: 700,
                    cursor: stepIndex === 0 ? "not-allowed" : "pointer",
                  }}
                >
                  Back
                </button>

                {isLast ? (
                  <button
                    type="button"
                    className="sdes-tour-btn-next"
                    onClick={finishTour}
                    style={{
                      padding: "9px 20px",
                      borderRadius: 10,
                      border: "none",
                      background: accent,
                      color: "#ffffff",
                      fontSize: 13.5,
                      fontWeight: 700,
                      cursor: "pointer",
                      boxShadow: `0 6px 16px ${accent}44`,
                    }}
                  >
                    Finish ✓
                  </button>
                ) : (
                  <button
                    type="button"
                    className="sdes-tour-btn-next"
                    onClick={nextStep}
                    style={{
                      padding: "9px 20px",
                      borderRadius: 10,
                      border: "none",
                      background: accent,
                      color: "#ffffff",
                      fontSize: 13.5,
                      fontWeight: 700,
                      cursor: "pointer",
                      boxShadow: `0 6px 16px ${accent}44`,
                    }}
                  >
                    Next →
                  </button>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
