# SDES Mobile Companion — Master Build Plan

> Location: `sdes/plan.md` (repo root, not `sdes/sdes/`)
> Stack: React Native + TypeScript + React Navigation + Zustand + TanStack Query + SQLite (offline-first) + Secure Storage + Native Kotlin/Swift
> Strategy: Android-first, iOS via capability-gated APIs. This plan is grounded in the existing SDES codebase audit (2026-08-28, read-only).

---

## 0) Grounding — Existing SDES Truth

**Repo:** `sdes/` is a Tauri 2 desktop app (`productName SDES V3`, `com.sdes.focus`, `0.2.0`, `src-tauri/tauri.conf.json:5`). No `sdes-mobile/`, no `android/`, no `ios/`, no shared `packages/` (`pnpm-workspace.yaml` empty).

**DB:** Single SQLite `sdes_v3.db` via `r2d2`/`rusqlite` (`src-tauri/src/db.rs:8,46-48`), 11 tables (`db.rs:91-212`): `installed_apps`, `system_status(1)`, `schedules(HH:MM text + YYYY-MM-DD Local)`, `assigned_resources`, `focus_logs`, `focus_sessions(1)`, `workspace_snapshots`, `system_settings(KV)`, `schedule_permitted_apps/urls`, `file_scan_reports`. **No** `createdAt/updatedAt/version/deviceId/deletedAt`. Recurrence: none (grep `RRULE` zero). Times are `TEXT HH:MM` + `date_stamp YYYY-MM-DD`; `schedule_tick_maintenance` ticks `focus_seconds +=5s` (`guardian.rs:429`).

**Backend:** 49 Tauri commands (`lib.rs:159-240`, `commands.rs:69-1386`), Axum `0.0.0.0:4721` (`web_enforcer.rs:90`, `local-ip-address`, `get_local_ip` + `QRCodeSVG` in `MobilePairingModal.tsx:38`), endpoints `GET /health`, `POST /api/check-url`, `POST /api/extension-heartbeat`, `GET /api/mobile-sync` (heartbeat `{is_active, task_name}`), `GET /api/ws`. `LAST_MOBILE_SYNC_MS` + `is_mobile_connected()<15s` (`web_enforcer.rs:26`). `start_focus_session` currently **blocks** if not connected (`commands.rs:176 STRICT_MOBILE_REQUIRED`), while `SetupGuidePage.tsx:52` says mobile is *optional* — decision needed.

**UI:** State router `App.tsx:112 activeNav` (9 items), `ScheduleView` manual/AI + timeline, `Dashboard` timer-orbit, glass `App.css:80 blur 24px saturate 180%`, tokens `App.css:8-26`, `themes.css` 5 themes, polling `TELEMETRY 5m/VIOLATIONS 1m/HEALTH 20m` (`constants.ts`). `sdes-browser-extension/background.js` URL allowlist `isAllowedNewUrl` is portable.

**Design tokens:** Spacing `4/8/12/16/20/24/32`, card padding `16-20`, radius `14px`, dark-first near-black, blue/violet accent, 1 toast `visibleToasts=1` (`App.tsx:515`).

---

## 1) First Principle — Reuse, Don't Break

- Extract `packages/core` shared types (`DayScheduleBlock`, `FocusTemplate`, `FileScanReport`, `DashboardSummary`) from `tauriApi.ts`/`dashboard.ts`.
- Keep desktop DB canonical; **additive migrations only** (`ADD COLUMN`/`CREATE IF NOT EXISTS` as `db.rs:215`).
- Desktop `schedules` remain single-day blocks; mobile expands recurrence via `schedule_occurrences` cache.

---

## 2) Technology

React Native CLI (not Expo-wrapper, not WebView), TypeScript, React Navigation, Zustand, TanStack Query, `react-native-quick-sqlite`/`expo-sqlite`, `react-native-mmkv` + `expo-secure-store`/`react-native-keychain`, native Kotlin (`android/alarms|focus|usage|notifications|permissions`) + Swift (`ios/AppBlock`), `react-native-permissions`, `SheetJS`/`papaparse`, `react-native-localize`, `NetInfo`.

---

## 3) Platform Strategy — Capability Matrix

> **Anti-Gravity correction:** Do **not** assume `Android = unrestricted app blocking`. OEM, permission UX, battery, and policy constraints apply.

**Focus Enforcement Capability (5 stages)** — every stage must be proven:

1. **Detection** — `UsageStatsManager.queryUsageStats` + `AccessibilityService TYPE_WINDOW_STATE_CHANGED` within 2s.
2. **Restriction** — `PACKAGE_USAGE_STATS` + `QUERY_ALL_PACKAGES` + `SYSTEM_ALERT_WINDOW`, gated by `PlatformCapabilities.appBlocking`.
3. **Interruption** — overlay `BACK TO TASK / TAKE 10-MIN BREAK / OVERRIDE (confirm)` shown ≤500ms.
4. **Usage Monitoring** — per-app minutes `DISTRACTIONS TODAY` (§58), `blockedAttempts` count.
5. **Recovery** — re-register on `BOOT_COMPLETED`, `TIMEZONE_CHANGED`, `PACKAGE_REPLACED`; Doze/OEM handling.

**OEM / policy / battery notes:** Xiaomi Autostart, Samsung battery, OnePlus aggressive kill; `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` deep link + `POST_NOTIFICATIONS` + `SCHEDULE_EXACT_ALARM` (Android 14+ revocable) + `FOREGROUND_SERVICE` type; Play Store `QUERY_ALL_PACKAGES` + `AccessibilityService isAccessibilityTool` declaration required. Never claim to override emergency calls.

| Capability | Android | iOS |
|---|---|---|
| exactAlarms | YES `SCHEDULE_EXACT_ALARM` (revocable) | limited `UNCalendar` |
| customNotificationSounds | YES `NotificationChannel` | YES `UNNotificationSound` |
| appBlocking | YES gated (see 5 stages above) | ScreenTime FamilyControls (user picks) |
| usageMonitoring | YES gated | NO → UI shows "Not available on iOS" |
| focusControl | YES gated | gated |
| backgroundScheduling | YES `WorkManager`/`AlarmManager` | `BGTaskScheduler` limited |
| callHandling | allow always + post-call prompt | allow always |

UI reads `PlatformCapabilities` and hides/disables unavailable controls. `android/poc-focus-enforcement` is required before full Focus (§6.1).

---

## 4) Design Philosophy

“What should I be doing right now?” — Today-first, `NOW` hero, `NEXT`, `TODAY'S PLAN` timeline. Dark near-black, white primary, gray secondary, blue/violet accent, soft translucent surfaces, thin borders, modest blur, `16-20px` padding, `12-20px` gaps, no overlapping cards.

---

## 5) Navigation — Today / Schedule / Focus / Tasks / More

Bottom tabs: Today (primary), Schedule, Focus, Tasks, More (Agency, Reviews, Settings, Debug).

---

## 6) TODAY Screen

Good morning/afternoon/evening + date/time → `NOW 10:00-10:30 Take tablet [Done]` → `NEXT` → `TODAY'S PLAN` vertical timeline (`Wake 08:00`, `Job apps 09:00`, etc.). Single tap Complete/Skip/Snooze/Edit.

---

## 7) ScheduleEngine — Single Source of Truth

`packages/core/engine/ScheduleEngine.ts` resolves `current/next/active`, triggers `FocusEngine`, `ReminderEngine`, `BreakEngine`, handles `skip/overlap/reschedule/recurrence`. Zero duplicated scheduling logic.

---

## 8) Schedule Creation & Categories

Fields: title, description, date, start/end, Repeat (none/daily/weekdays/weekends/custom/weekly/monthly), Category (Health/Study/Work/Agency/Personal/Calls/Finance/Other), Priority (Low/Medium/High/Critical), Reminder (at start/5/10/15/custom), Sound (default/SDES/custom), Focus (Off/Light/Normal/Strict), Blocked apps, allow calls/messages, Break (5/10/custom). Validation via `zod`.

---

## 9) Editing Rule — Instance vs Series

For recurring schedules, bottom sheet offers `EDIT THIS INSTANCE` (writes `schedule_occurrences.edited_instance=1`) vs `EDIT FUTURE INSTANCES` (splits RRULE: `UNTIL` before date + new rule). Never mutate entire series on single-day edit.

---

## 10) Schedule Card — Minimal, Status-Clear

`11:00-12:00 Learn Python` + `STUDY` badge + duration + `Focus ON` + `🔔 Reminder` dot. Active card has accent border + glow. No giant cards.

---

## 11-13) Reminder Engine & Sound & Escalation

`ReminderEngine` schedules `AlarmManager.setExactAndAllowWhileIdle` / `UNCalendar`. Notification shows `START/SNOOZE/SKIP/+5 MIN`, `DONE/SNOOZE/SKIP` for meds, `OPEN OUTREACH`. Per-category sound prefs (Health strong, Study soft). Escalation `0/2/5 min` → `MISSED`, `KEEP REMINDING` for Critical. `BOOT_COMPLETED` + `TIMEZONE_CHANGED` re-registration, Doze warning + battery-opt deep link.

---

## 14) Laptop + Mobile Sync — Critical Path

* LAN transport: `POST /api/sync/push` + `GET /api/sync/pull?since=VERSION` alongside existing `GET /api/mobile-sync` heartbeat.
* Offline-first `sync_outbox` flushed on `NetInfo` online.
* `version++` + `last-write-wins` + `deviceId` tie-break; soft deletes `deleted_at`.
* If laptop OFF → mobile still fires local alarms (offline SQLite). On reconnect → pull/push + re-register alarms.
* Laptop ONLINE/OFFLINE dot (`Last seen 2m ago`) informational only (§39).

---

## 15) Offline-First

`expo-sqlite` holds today/upcoming/reminders/focus state/tasks/history. UI works offline with `Offline — Last synced 2:31 PM` banner. Sync when online; never block productivity on internet.

---

## 6.1) Focus PoC Gate — Riskiest Part First (NEW, blocks §16-19)

**Requirement:** Before building the rest of the Focus system, ship standalone `android/poc-focus-enforcement` APK on the **target device**.

**Prove:** Can SDES reliably detect + interrupt Instagram/YouTube while allowing Phone/Messages?

**Exit criteria:**
- Foreground detection ≤2s, interruption overlay ≤500ms.
- Phone (`com.android.dialer`) + Messages (`com.google.android.apps.messaging` / `com.samsung.android.messaging`) + Settings always allowed.
- Break `09:59→00:00` survives minimize + reboot (`BOOT_COMPLETED` re-register).
- `blockedAttempts` + `breakSeconds` logged locally, shown in POC debug screen.
- Fails on Doze/OEM kill? Must surface `Battery optimization` warning + fix deep link.

No further Focus work until POC passes.

## 16-19) Focus, Blocking, Break

Focus auto-starts at schedule time per `FocusSession`. `BlockLevel` Normal (blocked not openable) / Strict (unavailable except break). Never block Phone/Emergency/Messages/settings. **10-min Break** ForegroundService countdown `09:59→00:00` → `Break finished. Back to Python.` with sound, survives background. `once per schedule / every 60m / custom`, abuse limit toggleable (§19). All built **only after §6.1 PoC** and reusing its `Detection→Recovery` pipeline.

---

## 20-22) Calls, Messages, Blocked Screen

Calls always allow; post-call `YES Important / NO Resume Focus`, `Call lasted 8m`. Messages: Critical allowed, normal muted, SMS/WhatsApp/Telegram not blocked at device level (§21). Blocked-app overlay: `SDES — You're scheduled to Learn Python 11:00-12:00 — 37:21 remaining — [BACK TO TASK] [TAKE 10-MIN BREAK] [OVERRIDE (confirm)]` — calm, not aggressive.

---

## 23) Analytics, 24) Tasks, 25-29) Agency & Outreach

* Analytics: sessions completed/missed, break usage, override count, blocked attempts, streak, daily/weekly (`TODAY 5 planned 4 done 3 sessions 27m break 6 attempts`).
* Tasks: one-time/recurring, linked to schedule/project/doc, fields `title/description/deadline/priority/category/status/durations/notes/attachments`.
* Agency: `TODAY'S OUTREACH 10 (8 remaining)` + prospect rows `Business/Contact/Email/WhatsApp/Website/Status` + `EMAIL/WHATSAPP/CALL/MARK CONTACTED/FOLLOW UP/SKIP`; **Excel/CSV import** with column-name mapping preview (`Business→businessName`, `WhatsApp→phone`), `IMPORT PREVIEW 247`, daily batching `10/day → Mon 10 Tue 10…`, follow-up `2/5/7/14/custom → auto reminder` (`FOLLOW-UP DUE — Dubai Jewellery — 5d ago`).

---

## 30-35) Personal Reminders, Quick Add, NLP (Deferred), Conflicts

* Personal reminders + Quick `*` button remain, but **NLP is deferred**.
* Manual create → perfect, Recurrence → perfect, Notifications → perfect, Focus (after PoC §6.1) → perfect, **then** add NLP as convenience.
* NLP parser (`Every weekday at 3 PM outreach 1h → Mon-Fri 3PM 1h`) is just an adapter: `QuickAddSheet input → ScheduleEngine.create()` with `I understood this as…` confirmation. Not a scheduler dependency (§32).
* Conflict sheet with overlap timeline `Keep both / Move Python / Move Interview / Cancel`.

---

## 36-37) Daily/Weekly Review

Daily `Planned 8 Completed 6 Missed 2 Focus 4h15m Outreach 10/10 + What stopped you?` Weekly `planned/completed, focus hours, most productive/distracted day, top apps, missed routines, outreach/follow-ups`.

---

## 38-42) Laptop Handoff, Widget, Lock Screen

* `9:00 Work on SDES Laptop → OPEN YOUR LAPTOP — Finish Files screen [START][SNOOZE][DONE]` works offline.
* Android widget `NOW 11:00 Python | Next 3PM Outreach | 4/8 completed` (simple).
* Lock screen shows task + Focus start; `Private task` redaction.

---

## 43-45) Onboarding, Permissions, Battery

Explain WHY per permission (Notifications, Exact Alarms, Usage Access, Focus, Battery opt, Files, Contacts). `SETTINGS → SDES PERMISSIONS` shows `✓/⚠ + Fix` deep links. Detect Doze; show `SDES may not remind…` warning + re-register on `BOOT_COMPLETED`.

---

## 46) Timezone

Store UTC `start_at` + `timezone` (IANA), display local. `react-native-localize` listener re-expands RRULE on `timezone`/`DST`/`manual clock` change. No bare `11:00 AM` strings.

---

## 47-48) Data & Sync Model

```
User(id, email, timezone) — Device(id, userId, platform, lastSeen)
Schedule(id, userId, title, description, category, priority, rrule, dtstart, startTime, endTime, focusLevel, reminderOffset, sound, allowCalls/messages, version, deviceId, deletedAt, createdAt, updatedAt)
ScheduleOccurrence(id, scheduleId, date, startAt, endAt, status, tickStatus, editedInstance)
Task, Project, Reminder, FocusSession(id, scheduleId, startAt, endAt, breakSeconds, overrideCount, blockedAttempts), BreakSession, BlockedApp(appPackage, category), AppCategory, OutreachCampaign, Prospect, OutreachAttempt, FollowUp, ImportedFile, NotificationPreference, DailyReview, WeeklyReview, SyncOutbox
```
Every synced entity: `id, createdAt, updatedAt, deviceId, version, deletedAt, syncStatus`.

---

## 49-53) Security, Privacy, Notifications, Search, Calendar

Encrypted storage `MMKV + Keychain` for tokens (currently `password_hash` is unsalted SHA256 in `system_status` `db.rs:232` — replace with `Argon2` + per-device salt). Minimize uploads (local-first for usage/notes). Notification actions `DONE/SNOOZE/SKIP/START/BREAK/OPEN`, grouping `SDES 3 tasks upcoming`, snooze `5/10/15/30/custom` as explicit occurrence. Global search across tasks/schedules/prospects, calendar `Agenda/Day/Week/Month` (Agenda default, not primary).

---

## 54-86) Implementation Requirements

* **Components:** `SDESCard, SDESButton, SDESChip, ScheduleCard, ScheduleTimeline, TaskCard, FocusCard, ReminderCard, OutreachCard, ProgressRing, CountdownTimer, BottomSheet, QuickAddSheet, PermissionCard, EmptyState, SyncIndicator` + tokens `colors/spacing/typography/radii/shadows/animations`.
* **Native:** `android/alarms|focus|usage|notifications|permissions` Kotlin bridges, `ios/AppBlock` Swift, typed RN interfaces.
* **Performance:** `FlatList` virtualization, indexed `date_stamp` queries, event-driven sync.
* **Testing:** schedule CRUD/recurrence/instance edit, timezone, notifications/snooze/skip/completion, focus/break/app block, reboot recovery, offline/sync, Excel import, batching, follow-ups. **MUST pass** with `npm run` checks.
* **Build verb:** Android `gradlew assembleDebug`, TypeScript `tsc --noEmit`, lint, unit tests, verify navigation/DB/sync/alarms/reboot/focus/break/block/calls/import.

---

## 87) Build Output & Priority Order (§80-81)

**Output:** RN project + Android (Kotlin) + iOS (Swift) + DB/schema + sync layer + env + README + build/test/permission docs + debug tools.

**Phase Order (revised per core-feature review):**
1 Architecture + desktop integration
2 Auth + sync
3 Schedule engine (manual → recurrence)
4 Today UI
5 Notifications (exact alarms + escalation)
6 Android native PoC — Focus Enforcement (§6.1) — **gate**
7 Focus (Normal/Strict) + App selection
8 Break (10-min ForegroundService)
9 Tasks
10 Agency + import + Quick Add/NLP (deferred convenience)
11 Analytics
12 Polishing + testing

---

## Decision Gates — Answer Before Build

1. **Mobile strict gate optional vs required?** (`commands.rs:176` blocks desktop without phone vs `SetupGuidePage.tsx:52` optional) — recommend **optional for MVP**.
2. **LAN-only vs cloud now?** Recommend LAN-only MVP, cloud-ready schema.
3. **Reuse desktop 4 templates (`templates.rs:31`)?** Recommend yes.
4. **Outreach batch default 10/day?** Confirm.

> Build will start Phase 1 upon approval. No placeholders for core features (§68, §82). Dark-first, spacing `4/8/12/16/20/24/32`, cards `16-20px` padding, `12-20px` gaps, selective glassmorphism.
