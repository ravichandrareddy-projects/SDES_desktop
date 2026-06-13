"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEMO_VIOLATIONS = exports.DEMO_HEALTH = exports.DEMO_SUMMARY = void 0;
exports.DemoModeProvider = DemoModeProvider;
exports.useDemoMode = useDemoMode;
var jsx_runtime_1 = require("react/jsx-runtime");
var react_1 = require("react");
var DemoModeContext = (0, react_1.createContext)(null);
function DemoModeProvider(_a) {
    var children = _a.children;
    var _b = (0, react_1.useState)(false), isDemoMode = _b[0], setDemoMode = _b[1];
    return ((0, jsx_runtime_1.jsx)(DemoModeContext.Provider, { value: { isDemoMode: isDemoMode, setDemoMode: setDemoMode }, children: children }));
}
function useDemoMode() {
    var ctx = (0, react_1.useContext)(DemoModeContext);
    if (!ctx)
        throw new Error("useDemoMode must be used within DemoModeProvider");
    return ctx;
}
exports.DEMO_SUMMARY = {
    focusScore: 100,
    focusLabel: "Optimal Focus",
    focusMessage: "Keep going! You are doing awesome.",
    currentTask: {
        title: "Python Programming",
        timeRange: "10:00 AM - 11:30 AM",
        status: "active",
        mode: "deep_focus",
        modeLabel: "DEEP WORK MODE",
        isActive: true,
        remainingSeconds: 6141,
        totalSeconds: 7200,
        progressPercent: 15,
        scheduleId: 1,
    },
    nextTask: {
        title: "Data Structures & Algorithms",
        startTime: "02:00 PM",
        timeRange: "02:00 PM - 03:00 PM",
        status: "next",
    },
    todayMissionStatus: 75,
    todayMission: {
        percentComplete: 75,
        plannedFocusMinutes: 480,
        completedFocusMinutes: 360,
        missions: [
            { label: "Complete Python assignment", done: true },
            { label: "Review DSA concepts", done: true },
            { label: "Submit weekly report", done: false, scheduleId: 5 },
        ],
    },
    missionEncouragement: "You're crushing it! Just one more task to complete.",
    productivityStats: {
        avgFocusScore: 96,
        totalFocusTime: "42h",
        tasksCompleted: 18,
        violationsToday: 3,
        trend: { scores: [85, 90, 88, 94, 92, 97, 100], labels: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] },
    },
    sessionItems: [
        { resourceType: "code_ide", resourceValue: "C:\\Projects\\python\\main.py", label: "VS Code", sub: "main.py — Python Project" },
        { resourceType: "browser", resourceValue: "https://google.com", label: "Google Chrome", sub: "Developer Documentation" },
        { resourceType: "video", resourceValue: "https://youtube.com", label: "YouTube", sub: "Python Tutorial Series" },
        { resourceType: "folder", resourceValue: "C:\\Projects", label: "File Explorer", sub: "Project Root Directory" },
    ],
    recommendedResources: [
        { resourceType: "code_ide", resourceValue: "code", label: "VS Code", sub: "Code Editor" },
        { resourceType: "browser", resourceValue: "chrome", label: "Chrome", sub: "Web Browser" },
        { resourceType: "website", resourceValue: "jupyter", label: "Jupyter", sub: "Notebook Environment" },
        { resourceType: "video", resourceValue: "yt", label: "YouTube", sub: "Learning Platform" },
        { resourceType: "website", resourceValue: "stackoverflow", label: "Stack Overflow", sub: "Q&A Community" },
        { resourceType: "video", resourceValue: "yt-tutorial", label: "FreeCodeCamp", sub: "Full Tutorials" },
        { resourceType: "website", resourceValue: "github", label: "GitHub", sub: "Repository Hosting" },
        { resourceType: "video", resourceValue: "yt-course", label: "Coursera", sub: "Online Courses" },
    ],
    upcomingSchedule: [
        { task: "Python Programming", time: "10:00 AM - 11:30 AM", status: "current", remaining: "01:42:21", scheduleId: 1 },
        { task: "Data Structures & Algorithms", time: "02:00 PM - 03:00 PM", status: "next", remaining: null, scheduleId: 2 },
        { task: "System Design Review", time: "03:30 PM - 04:30 PM", status: "pending", remaining: null, scheduleId: 3 },
        { task: "Break & Meditation", time: "04:30 PM - 05:00 PM", status: "pending", remaining: null, scheduleId: 4 },
    ],
};
exports.DEMO_HEALTH = {
    cpuUsagePercent: 32,
    memoryUsedPercent: 78,
    memoryTotalBytes: 17179869184,
    memoryUsedBytes: 13400297656,
    diskUsagePercent: 55,
    uptimeSeconds: 9252,
    uptimeLabel: "02:34:12",
    lastCheckedAt: new Date().toISOString(),
};
exports.DEMO_VIOLATIONS = [
    { type: "blocked", label: "Blocked", site: "youtube.com", time: "2 min ago" },
    { type: "terminated", label: "Terminated", site: "steam.exe", time: "15 min ago" },
    { type: "warning", label: "Warning", site: "reddit.com", time: "32 min ago" },
    { type: "blocked", label: "Blocked", site: "twitter.com", time: "1h ago" },
];
