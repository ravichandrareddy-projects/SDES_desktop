import { createElement, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useAnimations } from "../context/AnimationContext";
import type { WarningOverlayState } from "../hooks/useAppTelemetry";
import { inTauriShell, toAppIconSrc } from "../lib/tauriApi";
import { egoSpeak } from "../lib/egoLocal";
import "../../sdes-browser-extension/ego.js";
import "../../sdes-browser-extension/ego.css";
import "./Ego.css";

export function Ego({ name = "SDOES", icon, rest, action }: { name?: string; icon?: string; rest?: boolean; action?: string }) {
  const { prefs } = useAnimations();
  return createElement("sdes-ego", {
    "target-name": name,
    wide: action ? "" : undefined,
    action,
    rest: rest ? "" : undefined,
    icon: toAppIconSrc(icon),
    still: prefs.globalMotion ? undefined : "",
  });
}

function FocusDetails({ task, until }: { task?: string; until?: number }) {
  return <div className="ego-details">
    <span>Back to <b>{task || "your focus task"}</b></span>
    {until && <span>{createElement("sdes-clock", { until })} left</span>}
  </div>;
}

type Notice = { name?: string; icon?: string; task?: string; until?: number;
  done?: boolean; demo?: boolean; nextTask?: string; nextMs?: number };

const DEMO_SIZES = [
  { id: "full", label: "Full" },
  { id: "large", label: "Large" },
  { id: "medium", label: "Med" },
  { id: "small", label: "Small" },
  { id: "short", label: "Short" },
  { id: "tiny", label: "Tiny" },
] as const;

export function EgoWindow() {
  const [notice, setNotice] = useState<Notice>();
  const [error, setError] = useState(false);
  const [demoDone, setDemoDone] = useState(false);
  const [demoSize, setDemoSize] = useState<string>("large");
  const back = () => {
    const cmd = notice?.demo ? "demo_stop" : "ego_return";
    return invoke(cmd).catch(() => setError(true));
  };
  const resizeDemo = (preset: string) => {
    setDemoSize(preset);
    setDemoDone(false);
    void invoke("demo_resize_notepad", { preset }).catch(() => {});
  };
  useEffect(() => {
    invoke<Notice>("ego_notice").then((n) => {
      setNotice(n);
      if (n && !n.demo) {
        if (n.done) {
          void egoSpeak("Good job. Focus session complete.", "complete").catch(() => {});
        } else {
          const target = (n.name || "").trim();
          const line = target
            ? `${target} is paused until your focus session ends.`
            : "Stay focused. That distraction is paused until your session ends.";
          void egoSpeak(line, "block").catch(() => {});
        }
      }
    }).catch(() => setError(true));
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") void back(); };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const isDone = Boolean(notice?.done || demoDone);
  const demoTask = notice?.task || "Demo Focus Session";
  const nextDemoMs = Date.now() + 13 * 60 * 1000;
  return <main className={"ego-window" + (isDone ? " ego-complete" : "") + (notice?.demo ? " ego-demo-mode" : "")}>
    {notice?.demo && (
      <div className="ego-demo-bar" role="toolbar" aria-label="Demo size presets">
        <span className="ego-demo-badge">DEMO</span>
        {DEMO_SIZES.map(s => (
          <button
            key={s.id}
            type="button"
            className={demoSize === s.id && !demoDone ? "active" : ""}
            onClick={() => resizeDemo(s.id)}
          >{s.label}</button>
        ))}
        <button
          type="button"
          className={demoDone ? "active" : ""}
          onClick={() => setDemoDone(v => !v)}
        >{demoDone ? "Block View" : "Complete"}</button>
        <button type="button" className="ego-demo-exit" onClick={() => void back()}>Exit</button>
      </div>
    )}
    <div className="ego-content">
      <strong>SDOES &nbsp; / &nbsp; {isDone ? "FOCUS COMPLETE" : "FOCUS TIME"}</strong>
      {notice && <Ego name={notice.name || "SDOES"} icon={notice.icon} rest={isDone} action="block" />}
      {isDone ? <>
        <h2>Good job!</h2>
        <p>{demoTask} is complete. {notice?.nextTask
          ? <>Up next now — <b>{notice.nextTask}</b>.</>
          : notice?.name ? <>You can use {notice.name} again.</> : "Enjoy your break."}</p>
        {!notice?.nextTask && <div className="ego-next">{(notice?.nextMs || notice?.demo)
          ? <>Next session in {createElement("sdes-clock", { until: notice?.nextMs || nextDemoMs })}</>
          : "No more sessions scheduled."}</div>}
      </> : notice && <>
        <h2>{notice.name} is blocked.</h2>
        <p>Your app is still open. Switch to a scheduled app to continue.</p>
        <FocusDetails task={notice.task} until={notice.until} />
      </>}
      {error && <p>Switch to SDOES with Alt+Tab.</p>}
      <button type="button" className="ego-dismiss" onClick={back}>{isDone ? "Got it" : "Return to SDOES"}</button>
    </div>
  </main>;
}

// Serialize window changes so a rapid clear/reopen restores the original state.
let changes = Promise.resolve();
function queueWindowChange(change: () => Promise<void>) {
  changes = changes.then(change).catch(error => console.warn("Ego window", error));
}

export function EgoWarning({ warning, dismiss }: {
  warning: WarningOverlayState;
  dismiss: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const first = warning.violatingApps[0];

  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    let cancelled = false;
    let restoreSize = false;
    let restoreMinimized = false;
    if (inTauriShell()) {
      queueWindowChange(async () => {
        if (cancelled) return;
        const win = getCurrentWindow();
        const [minimized, fullscreen] = await Promise.all([win.isMinimized(), win.isFullscreen()]);
        if (cancelled) return;
        if (minimized) {
          await win.unminimize();
          restoreMinimized = true;
        }
        if (!fullscreen && !cancelled) {
          await win.setFullscreen(true);
          restoreSize = true;
        }
        if (!cancelled) await win.setFocus();
      });
    }
    return () => {
      cancelled = true;
      element.close();
      if (inTauriShell()) {
        queueWindowChange(async () => {
          const win = getCurrentWindow();
          try {
            if (restoreSize) await win.setFullscreen(false);
          } finally {
            if (restoreMinimized) await win.minimize();
          }
        });
      }
    };
  }, []);

  return (
    <dialog className="ego-warning" ref={dialog} aria-labelledby="ego-title"
      onCancel={event => { event.preventDefault(); dismiss(); }}
      onKeyDown={event => { if (event.key === "Escape") event.stopPropagation(); }}>
      <div className="ego-content">
        <strong>SDOES &nbsp; / &nbsp; FOCUS TIME</strong>
        <Ego name={first.name} icon={first.icon_base64} action={warning.warnOnly ? "warn" : "close"} />
        <h2 id="ego-title">{first.name} can wait.</h2>
        <p>{warning.warnOnly
          ? "This is a reminder. Switch back to your scheduled app."
          : "Save your work before SDOES closes these apps."}</p>
        <FocusDetails task={warning.focusTask} until={warning.focusUntilMs} />
        <ul>
          {warning.violatingApps.map(app => (
            <li key={app.exe_name || app.name}>
              <span>{app.name}</span>
              <b>{warning.warnOnly ? "Reminder" : "Closes in " + Math.max(0, app.seconds_remaining) + "s"}</b>
            </li>
          ))}
        </ul>
        <button type="button" className="ego-dismiss" onClick={dismiss}>{warning.warnOnly ? "Dismiss reminder" : "Back to save work"}</button>
      </div>
    </dialog>
  );
}
