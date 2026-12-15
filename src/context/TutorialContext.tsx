import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import {
  DESKTOP_CONTEXTUAL_PROMPTS,
  DESKTOP_TUTORIAL_FLOWS,
  type ContextualPromptConfig,
  type TutorialFlow,
  type TutorialStep,
} from "../tutorials/tutorialCatalog";
import { getSystemSettings, inTauriShell, updateSystemSetting } from "../lib/tauriApi";

const STORAGE_KEY = "sdes_tutorials_progress_v1";
const DB_SETTING_KEY = "tutorial_progress_json";

export interface TutorialProgressState {
  welcomeCompleted: boolean;
  completedFlows: string[];
  seenContextual: string[];
  pausedTour: { flowId: string; stepIndex: number } | null;
}

const DEFAULT_PROGRESS: TutorialProgressState = {
  welcomeCompleted: false,
  completedFlows: [],
  seenContextual: [],
  pausedTour: null,
};

function readLocalProgress(): TutorialProgressState {
  try {
    const raw = window.localStorage?.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PROGRESS };
    const parsed = JSON.parse(raw) as Partial<TutorialProgressState>;
    return {
      welcomeCompleted: Boolean(parsed.welcomeCompleted),
      completedFlows: Array.isArray(parsed.completedFlows) ? parsed.completedFlows : [],
      seenContextual: Array.isArray(parsed.seenContextual) ? parsed.seenContextual : [],
      pausedTour:
        parsed.pausedTour && typeof parsed.pausedTour.flowId === "string"
          ? {
              flowId: parsed.pausedTour.flowId,
              stepIndex: Number(parsed.pausedTour.stepIndex) || 0,
            }
          : null,
    };
  } catch {
    return { ...DEFAULT_PROGRESS };
  }
}

interface TutorialContextValue {
  progress: TutorialProgressState;
  activeFlow: TutorialFlow | null;
  activeStep: TutorialStep | null;
  stepIndex: number;
  hubOpen: boolean;
  contextualPrompt: ContextualPromptConfig | null;
  openHub: () => void;
  closeHub: () => void;
  startFlow: (flowId: string, startIndex?: number) => void;
  resumePausedTour: () => void;
  nextStep: () => void;
  prevStep: () => void;
  skipTour: () => void;
  finishTour: () => void;
  maybeStartWelcomeOnFirstLaunch: () => void;
  onViewChanged: (view: string) => void;
  dismissContextualPrompt: (startTour?: boolean) => void;
  notifyAction: (actionId: string) => void;
  resetAllProgress: () => void;
  attachNavigator: (navFn: ((view: string) => void) | null) => void;
}

const TutorialContext = createContext<TutorialContextValue | null>(null);

export function TutorialProvider({ children }: { children: React.ReactNode }) {
  const [progress, setProgress] = useState<TutorialProgressState>(() => readLocalProgress());
  const [activeFlowId, setActiveFlowId] = useState<string | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [hubOpen, setHubOpen] = useState(false);
  const [contextualPrompt, setContextualPrompt] = useState<ContextualPromptConfig | null>(null);

  const navigatorRef = useRef<((view: string) => void) | null>(null);
  const loadedDbRef = useRef(false);

  const persistProgress = useCallback((next: TutorialProgressState) => {
    setProgress(next);
    const serialized = JSON.stringify(next);
    try {
      window.localStorage?.setItem(STORAGE_KEY, serialized);
    } catch {}
    if (inTauriShell()) {
      void updateSystemSetting(DB_SETTING_KEY, serialized).catch(() => {});
    }
  }, []);

  // Hydrate from Tauri SQLite settings on startup (merges with localStorage without losing completion).
  useEffect(() => {
    if (!inTauriShell() || loadedDbRef.current) return;
    loadedDbRef.current = true;
    void getSystemSettings()
      .then((settings) => {
        const raw = settings?.[DB_SETTING_KEY];
        if (!raw) return;
        const dbParsed = JSON.parse(raw) as Partial<TutorialProgressState>;
        setProgress((prev) => {
          const merged: TutorialProgressState = {
            welcomeCompleted: prev.welcomeCompleted || Boolean(dbParsed.welcomeCompleted),
            completedFlows: Array.from(
              new Set([...prev.completedFlows, ...(dbParsed.completedFlows ?? [])]),
            ),
            seenContextual: Array.from(
              new Set([...prev.seenContextual, ...(dbParsed.seenContextual ?? [])]),
            ),
            pausedTour: prev.pausedTour ?? dbParsed.pausedTour ?? null,
          };
          try {
            window.localStorage?.setItem(STORAGE_KEY, JSON.stringify(merged));
          } catch {}
          return merged;
        });
      })
      .catch(() => {});
  }, []);

  const activeFlow = useMemo(
    () => DESKTOP_TUTORIAL_FLOWS.find((f) => f.id === activeFlowId) ?? null,
    [activeFlowId],
  );
  const activeStep = useMemo(
    () => (activeFlow ? activeFlow.steps[stepIndex] ?? null : null),
    [activeFlow, stepIndex],
  );

  // Sync navigation & sub-tabs when activeStep changes
  useEffect(() => {
    if (!activeStep) return;
    if (activeStep.view && navigatorRef.current) {
      navigatorRef.current(activeStep.view);
    }
    if (activeStep.subTabEvent) {
      const { eventName, detail } = activeStep.subTabEvent;
      const t = window.setTimeout(() => {
        window.dispatchEvent(new CustomEvent(eventName, { detail }));
      }, 120);
      return () => window.clearTimeout(t);
    }
  }, [activeStep]);

  const attachNavigator = useCallback((navFn: ((view: string) => void) | null) => {
    navigatorRef.current = navFn;
  }, []);

  const startFlow = useCallback((flowId: string, startIdx = 0) => {
    const flow = DESKTOP_TUTORIAL_FLOWS.find((f) => f.id === flowId);
    if (!flow || flow.steps.length === 0) return;
    const clamped = Math.max(0, Math.min(startIdx, flow.steps.length - 1));
    setContextualPrompt(null);
    setHubOpen(false);
    setActiveFlowId(flow.id);
    setStepIndex(clamped);
  }, []);

  const resumePausedTour = useCallback(() => {
    if (!progress.pausedTour) return;
    startFlow(progress.pausedTour.flowId, progress.pausedTour.stepIndex);
  }, [progress.pausedTour, startFlow]);

  const markFlowDone = useCallback(
    (flowId: string) => {
      const next: TutorialProgressState = {
        ...progress,
        welcomeCompleted: progress.welcomeCompleted || flowId === "welcome-tour",
        completedFlows: Array.from(new Set([...progress.completedFlows, flowId])),
        pausedTour:
          progress.pausedTour?.flowId === flowId ? null : progress.pausedTour,
      };
      persistProgress(next);
    },
    [persistProgress, progress],
  );

  const finishTour = useCallback(() => {
    if (activeFlowId) {
      markFlowDone(activeFlowId);
    }
    setActiveFlowId(null);
    setStepIndex(0);
  }, [activeFlowId, markFlowDone]);

  const skipTour = useCallback(() => {
    if (activeFlowId) {
      const next: TutorialProgressState = {
        ...progress,
        welcomeCompleted: progress.welcomeCompleted || activeFlowId === "welcome-tour",
        pausedTour: { flowId: activeFlowId, stepIndex },
      };
      persistProgress(next);
    }
    setActiveFlowId(null);
    setStepIndex(0);
  }, [activeFlowId, persistProgress, progress, stepIndex]);

  const nextStep = useCallback(() => {
    if (!activeFlow) return;
    if (stepIndex + 1 >= activeFlow.steps.length) {
      finishTour();
    } else {
      setStepIndex((i) => i + 1);
    }
  }, [activeFlow, finishTour, stepIndex]);

  const prevStep = useCallback(() => {
    if (!activeFlow) return;
    setStepIndex((i) => Math.max(0, i - 1));
  }, [activeFlow]);

  const maybeStartWelcomeOnFirstLaunch = useCallback(() => {
    if (progress.welcomeCompleted || activeFlowId) return;
    // Slight delay so initial Dashboard motion settles smoothly before spotlight mounts.
    window.setTimeout(() => {
      startFlow("welcome-tour", 0);
    }, 450);
  }, [activeFlowId, progress.welcomeCompleted, startFlow]);

  const onViewChanged = useCallback(
    (view: string) => {
      if (activeFlowId) return;
      const cfg = DESKTOP_CONTEXTUAL_PROMPTS[view];
      if (!cfg) {
        setContextualPrompt(null);
        return;
      }
      if (
        progress.seenContextual.includes(view) ||
        progress.completedFlows.includes(cfg.flowId)
      ) {
        setContextualPrompt(null);
        return;
      }
      setContextualPrompt(cfg);
    },
    [activeFlowId, progress.completedFlows, progress.seenContextual],
  );

  const dismissContextualPrompt = useCallback(
    (startTour = false) => {
      if (!contextualPrompt) return;
      const targetView = contextualPrompt.view;
      const targetFlow = contextualPrompt.flowId;
      const next: TutorialProgressState = {
        ...progress,
        seenContextual: Array.from(new Set([...progress.seenContextual, targetView])),
      };
      persistProgress(next);
      setContextualPrompt(null);
      if (startTour) {
        startFlow(targetFlow, 0);
      }
    },
    [contextualPrompt, persistProgress, progress, startFlow],
  );

  const notifyAction = useCallback(
    (actionId: string) => {
      if (!activeFlow || !activeStep) return;
      if (activeStep.interactive?.actionId === actionId) {
        window.setTimeout(() => {
          setStepIndex((curr) => {
            if (curr + 1 >= activeFlow.steps.length) {
              markFlowDone(activeFlow.id);
              setActiveFlowId(null);
              return 0;
            }
            return curr + 1;
          });
        }, 320);
      }
    },
    [activeFlow, activeStep, markFlowDone],
  );

  const resetAllProgress = useCallback(() => {
    setActiveFlowId(null);
    setStepIndex(0);
    setContextualPrompt(null);
    persistProgress({ ...DEFAULT_PROGRESS });
  }, [persistProgress]);

  const value = useMemo<TutorialContextValue>(
    () => ({
      progress,
      activeFlow,
      activeStep,
      stepIndex,
      hubOpen,
      contextualPrompt,
      openHub: () => setHubOpen(true),
      closeHub: () => setHubOpen(false),
      startFlow,
      resumePausedTour,
      nextStep,
      prevStep,
      skipTour,
      finishTour,
      maybeStartWelcomeOnFirstLaunch,
      onViewChanged,
      dismissContextualPrompt,
      notifyAction,
      resetAllProgress,
      attachNavigator,
    }),
    [
      progress,
      activeFlow,
      activeStep,
      stepIndex,
      hubOpen,
      contextualPrompt,
      startFlow,
      resumePausedTour,
      nextStep,
      prevStep,
      skipTour,
      finishTour,
      maybeStartWelcomeOnFirstLaunch,
      onViewChanged,
      dismissContextualPrompt,
      notifyAction,
      resetAllProgress,
      attachNavigator,
    ],
  );

  return <TutorialContext.Provider value={value}>{children}</TutorialContext.Provider>;
}

export function useTutorial(): TutorialContextValue {
  const ctx = useContext(TutorialContext);
  if (!ctx) {
    throw new Error("useTutorial must be used inside TutorialProvider");
  }
  return ctx;
}
