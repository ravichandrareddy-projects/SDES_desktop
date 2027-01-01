export interface TutorialInteractiveRule {
  hint: string;
  actionId?: string;
  advanceOnTargetClick?: boolean;
}

export interface TutorialStep {
  id: string;
  title: string;
  description: string;
  target?: string;
  view?:
    | "Dashboard"
    | "Schedule"
    | "Focus History"
    | "Reports"
    | "Applications"
    | "Files"
    | "Enforcement"
    | "Focus Music"
    | "Settings"
    | "Rules";
  subTabEvent?: { eventName: string; detail: string };
  preferredPlacement?: "top" | "bottom" | "left" | "right" | "auto";
  allowTargetInteraction?: boolean;
  interactive?: TutorialInteractiveRule;
  padding?: number;
}

export interface TutorialFlow {
  id: string;
  title: string;
  subtitle: string;
  category: "Getting Started" | "Core Workflows" | "Devices & Protection" | "Insights & Setup";
  estimatedMinutes: string;
  accentColor: string;
  steps: TutorialStep[];
}

export const DESKTOP_TUTORIAL_FLOWS: TutorialFlow[] = [
  {
    id: "welcome-tour",
    title: "Complete SDOES Walkthrough",
    subtitle: "Focus circle, scheduler, AI Coach, disk & PC performance, profile, app shield, and sync.",
    category: "Getting Started",
    estimatedMinutes: "1 min",
    accentColor: "#2563eb",
    steps: [
      {
        id: "welcome-timer",
        title: "Center Focus Timer",
        description: "Track your active task countdown and press Play to start focus enforcement once a schedule block is ready.",
        target: "dashboard-timer",
        view: "Dashboard",
        preferredPlacement: "right",
        padding: 10,
      },
      {
        id: "welcome-nav-schedule",
        title: "Plan your day",
        description: "Create your daily study and work schedule. Set focus sessions and control distractions throughout your day.",
        target: "nav-Schedule",
        view: "Dashboard",
        preferredPlacement: "right",
        allowTargetInteraction: true,
        interactive: {
          hint: "Click Schedule in the sidebar or press Next →",
          advanceOnTargetClick: true,
        },
        padding: 6,
      },
      {
        id: "welcome-schedule-ai",
        title: "AI & Manual Scheduler",
        description: "Build custom blocks manually or launch the 5-LLM AI Coach (ChatGPT, Gemini, Grok, Claude, Kimi) to generate a complete plan.",
        target: "schedule-ai-card",
        view: "Schedule",
        preferredPlacement: "left",
        allowTargetInteraction: true,
        interactive: {
          hint: "Try clicking Generate with AI or continue with Next →",
          actionId: "schedule-ai-opened",
        },
        padding: 8,
      },
      {
        id: "welcome-pc-health",
        title: "Disk & Computer Performance",
        description: "Monitor real-time CPU, RAM, Disk usage, and session uptime, or refresh and clear stale temp data anytime.",
        target: "dashboard-pc-health",
        view: "Dashboard",
        preferredPlacement: "left",
        padding: 8,
      },
      {
        id: "welcome-profile",
        title: "Top Profile & Preferences",
        description: "Access your profile, appearance themes, security password, and system settings right from the top bar.",
        target: "topbar-profile",
        view: "Dashboard",
        preferredPlacement: "bottom",
        padding: 6,
      },
      {
        id: "welcome-apps",
        title: "App Blocking & Whitelist",
        description: "Choose which installed desktop apps stay allowed during focus and which distractions get closed automatically.",
        target: "apps-tabs",
        view: "Applications",
        preferredPlacement: "bottom",
        allowTargetInteraction: true,
        padding: 8,
      },
      {
        id: "welcome-devices-tours",
        title: "Devices, Web Shield & Help",
        description: "Pair your Android phone optionally, check browser Web Shield status, or click TOURS in the top bar anytime.",
        target: "sidebar-pair-mobile",
        view: "Dashboard",
        preferredPlacement: "right",
        padding: 8,
      },
      {
        id: "welcome-ego-ai-launcher",
        title: "EGO AI (Local Assistant)",
        description: "Open the emerald EGO AI button anytime to run Muse's local model on your CPU, chat offline, or build a schedule without an API key.",
        target: "ego-ai-launcher",
        view: "Dashboard",
        preferredPlacement: "left",
        allowTargetInteraction: true,
        padding: 8,
      },
      {
        id: "welcome-integrations-local-ai",
        title: "Local GGUF Models & Voice",
        description: "In Settings → Integrations, switch to 'Run on this device', import or switch GGUF models, test chat/scheduling, and toggle EGO voice output.",
        target: "settings-tabs",
        view: "Settings",
        subTabEvent: { eventName: "sdes:settings-select-tab", detail: "Integrations" },
        preferredPlacement: "bottom",
        padding: 8,
      },
    ],
  },
  {
    id: "schedule-ai-flow",
    title: "Schedule & 5-LLM AI Coach",
    subtitle: "Create manual blocks or generate an app-matched routine using external AI with no API key.",
    category: "Core Workflows",
    estimatedMinutes: "1 min",
    accentColor: "#2563eb",
    steps: [
      {
        id: "sched-manual",
        title: "Manual Block Builder",
        description: "Add custom focus blocks with exact start/end times, allowed apps, and study links.",
        target: "schedule-manual-card",
        view: "Schedule",
        preferredPlacement: "right",
        allowTargetInteraction: true,
        interactive: {
          hint: "Click Create Manually to inspect it, or press Next →",
          actionId: "schedule-manual-opened",
        },
        padding: 8,
      },
      {
        id: "sched-ai",
        title: "Generate with 5-LLM AI",
        description: "Copies your installed app list to ChatGPT, Gemini, Grok, Claude, or Kimi, then imports the pasted JSON plans.",
        target: "schedule-ai-btn",
        view: "Schedule",
        preferredPlacement: "top",
        allowTargetInteraction: true,
        interactive: {
          hint: "Try clicking Generate with AI or press Next →",
          actionId: "schedule-ai-opened",
        },
        padding: 8,
      },
      {
        id: "sched-timeline",
        title: "Daily Timeline & Auto Arrange",
        description: "Edit blocks, prevent overlaps with Auto Arrange, launch block resources, and save your schedule.",
        target: "schedule-timeline",
        view: "Schedule",
        preferredPlacement: "top",
        allowTargetInteraction: true,
        padding: 8,
      },
    ],
  },
  {
    id: "apps-rules-flow",
    title: "Apps, Whitelist & Strict Rules",
    subtitle: "Scan installed software, allow focus tools, and understand Guardian enforcement rules.",
    category: "Core Workflows",
    estimatedMinutes: "1 min",
    accentColor: "#7c3aed",
    steps: [
      {
        id: "apps-rescan",
        title: "Scan Installed Apps",
        description: "Refresh your executable inventory whenever you install new coding, study, or productivity tools.",
        target: "apps-scan-btn",
        view: "Applications",
        preferredPlacement: "bottom",
        allowTargetInteraction: true,
        padding: 8,
      },
      {
        id: "apps-views",
        title: "Whitelist & App Rules",
        description: "Switch between Overview, Installed Apps, custom App Rules, and App Groups cleanly.",
        target: "apps-tabs",
        view: "Applications",
        preferredPlacement: "bottom",
        allowTargetInteraction: true,
        padding: 8,
      },
      {
        id: "rules-overview",
        title: "Focus Score & Guardian Rules",
        description: "Review how points are earned per block and how violations are penalized.",
        target: "nav-Rules",
        view: "Rules",
        preferredPlacement: "right",
        padding: 6,
      },
    ],
  },
  {
    id: "focus-enforcement-flow",
    title: "Timer, Performance & Shield",
    subtitle: "Use the center timer circle, restore workspaces, track disk health, and test enforcement safely.",
    category: "Devices & Protection",
    estimatedMinutes: "1 min",
    accentColor: "#0891b2",
    steps: [
      {
        id: "enf-timer",
        title: "Focus Timer Ring",
        description: "Start your scheduled focus session here; SDOES warns before terminating unapproved apps.",
        target: "dashboard-timer",
        view: "Dashboard",
        preferredPlacement: "right",
        padding: 10,
      },
      {
        id: "enf-health",
        title: "Disk & PC Performance",
        description: "Track CPU, RAM, Disk capacity, and uptime, or clear temporary clutter with Optimize Now.",
        target: "dashboard-pc-health",
        view: "Dashboard",
        preferredPlacement: "left",
        padding: 8,
      },
      {
        id: "enf-suite",
        title: "Safe Notepad Test Suite",
        description: "Verify the 15-second warning overlay and automatic termination safely on Notepad whenever you choose.",
        target: "enforcement-suite",
        view: "Enforcement",
        preferredPlacement: "left",
        padding: 8,
      },
    ],
  },
  {
    id: "mobile-sync-flow",
    title: "Phone Sync & Web Shield",
    subtitle: "Link Android via LAN QR or Cloud Auth and check browser extension incognito protection.",
    category: "Devices & Protection",
    estimatedMinutes: "1 min",
    accentColor: "#059669",
    steps: [
      {
        id: "sync-web-shield",
        title: "Browser Extension Status",
        description: "Shows Web Shield status and warns if Allow in Incognito needs enabling in your browser.",
        target: "topbar-web-shield",
        view: "Dashboard",
        preferredPlacement: "bottom",
        padding: 8,
      },
      {
        id: "sync-pair-btn",
        title: "Pair Mobile Companion",
        description: "Connect your Android phone over Wi-Fi LAN or Gmail Cloud to sync schedules and mobile locks.",
        target: "sidebar-pair-mobile",
        view: "Dashboard",
        preferredPlacement: "right",
        padding: 8,
      },
      {
        id: "sync-integrations",
        title: "Integrations & Phone Gate",
        description: "Manage browser extension setup and optional strict phone requirements safely here.",
        target: "settings-tabs",
        view: "Settings",
        subTabEvent: { eventName: "sdes:settings-select-tab", detail: "Integrations" },
        preferredPlacement: "bottom",
        padding: 8,
      },
    ],
  },
  {
    id: "reports-settings-flow",
    title: "Reports, Profile & Themes",
    subtitle: "Review focus charts, export CSV logs, and personalize SDOES themes and security.",
    category: "Insights & Setup",
    estimatedMinutes: "1 min",
    accentColor: "#d97706",
    steps: [
      {
        id: "rep-kpis",
        title: "Focus Analytics & Exports",
        description: "Track total focus time, focus score, completed blocks, and export CSV productivity reports.",
        target: "reports-kpis",
        view: "Reports",
        preferredPlacement: "bottom",
        padding: 8,
      },
      {
        id: "set-profile",
        title: "Top Profile Shortcut",
        description: "Jump straight to your profile, daily focus goals, and preferences anytime.",
        target: "topbar-profile",
        view: "Dashboard",
        preferredPlacement: "bottom",
        padding: 6,
      },
      {
        id: "set-tabs",
        title: "Themes & Security",
        description: "Customize dark/light wallpapers, glass opacity, notifications, and emergency pause passwords.",
        target: "settings-tabs",
        view: "Settings",
        subTabEvent: { eventName: "sdes:settings-select-tab", detail: "General" },
        preferredPlacement: "bottom",
        allowTargetInteraction: true,
        padding: 8,
      },
    ],
  },
];

export interface ContextualPromptConfig {
  view: string;
  flowId: string;
  title: string;
  summary: string;
}

export const DESKTOP_CONTEXTUAL_PROMPTS: Record<string, ContextualPromptConfig> = {
  Schedule: {
    view: "Schedule",
    flowId: "schedule-ai-flow",
    title: "Schedule & AI Coach Guide",
    summary: "Take a quick 3-step tour of Manual Builder and the 5-LLM AI Planner.",
  },
  Applications: {
    view: "Applications",
    flowId: "apps-rules-flow",
    title: "App Blocking & Rules Guide",
    summary: "Learn how scanned desktop apps are allowed or blocked during focus.",
  },
  Enforcement: {
    view: "Enforcement",
    flowId: "focus-enforcement-flow",
    title: "Timer & Shield Guide",
    summary: "See how timer enforcement, disk health, and safe testing work together.",
  },
  Reports: {
    view: "Reports",
    flowId: "reports-settings-flow",
    title: "Reports & Settings Guide",
    summary: "Quick tour of analytics charts, CSV exports, and themes.",
  },
};
