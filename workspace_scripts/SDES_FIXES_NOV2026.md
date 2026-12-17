# SDES fixes — 28 Nov 2026

Apply: unzip `SDES_changed_files.zip` into the repo root (it keeps the folder layout and overwrites only changed files), then:
```
pnpm install
pnpm tauri dev
```
No new npm packages. One new Rust dependency (`url = "2"`, already in Cargo.lock via reqwest).

## Security / escape routes (Windows first)
| Before | Now |
|---|---|
| Any program or website could fake "extension active" | Only the extension, on the same computer (loopback + `chrome-extension://` origin) |
| `instagram.com/?python.org` was allowed | Matches the real domain only (`python.org` also covers `docs.python.org`; `youtube.com/@channel` = just that channel; `re:` prefix = advanced regex) |
| Incognito windows had no URL checks | Extension reports "Allow in Incognito"; if off, browser is treated as unsupervised (closed during blocks). App shows **NEEDS INCOGNITO** |
| Closing SDES unlocked the browser | Extension remembers when the block ends and keeps blocking until then |
| Google image/video tabs always allowed | Only plain search pages are always allowed |
| Pause stopped enforcement instantly | Needs the emergency password (Settings → Security). Auto-resumes within 1 min while the block is scheduled |
| Settings could turn blocking OFF mid-block | Settings can only get stricter during a block (lower level, longer grace, startup off, etc. are refused with a message) |
| Change password ignored the current password | Current password required once one is set |
| Task Manager always allowed (kill SDES) | **Testing mode (current):** each OS's built-in task manager (Windows Task Manager, Linux System Monitor, macOS Activity Monitor) stays allowed so you can close SDES while testing. Third-party killers (Process Explorer, Process Hacker, xkill, htop…) close instantly during blocks. **Before production:** set `ALLOW_TASK_MANAGER_FOR_TESTING = false` in `src-tauri/src/process_policy.rs` |
| Delete All Data during a block | Refused during a block |
| Starting a session required the phone | Phone optional; "Require phone to start" toggle in Settings → Integrations |

## Linux / macOS
- Linux: the guardian used to close the desktop shell, display server, audio and terminals. Now it only acts on apps the scanner found (+ browsers + process tools), never on SDES's own windows. Tested in a sandbox.
- macOS: removed calls to undefined Objective-C helpers that stopped it compiling (guardian + workspace capture). Not compiled on a Mac yet — please run `pnpm tauri build` on one.
- Real executable names (no fake `.exe` on Linux/Mac); autostart path quoted.

## Buttons & screens that now work
- Dashboard: Websites / Videos resource tabs; password dialog on Pause.
- Reports: all 9 tabs have real content (Focus Analysis, Sessions by date range, Productivity, Distractions, Applications, Websites, System, AI Insights); date range is real; Export shows where the file went.
- Focus History: Sessions, Analytics, Trends, Achievements tabs; real achievements; row ▶ jumps to that day; "View all" links fixed; day filter respects month/year.
- Applications: Filter, "…" menu (rescan, export CSV, rules), per-app shield toggle, per-app menu (allow/restrict, move category, copy name); App Groups built from your real categories; Create App Group dialog; Manage Group opens the filtered list. No more made-up usage hours.
- Schedule: Auto Arrange sorts blocks and fixes overlaps.
- Settings: Integrations (Groq API key, extension status + download, phone pairing), Advanced (data folder, CSV export, rescan, version + update check), real version/platform, Edit Profile, About links (data folder, website, feedback, GitHub); honest wording for encryption preview & language.
- Top bar: "WEB SHIELD" chip and sidebar badge show extension + incognito state; "Break in" counts down to the next break.

## New: Focus Music
Sidebar → **Focus Music**. 11 sounds generated live (no files, works offline): Plain (White/Pink/Brown noise), Cool (Night Drive, Ice Cave), Relax (Ocean Waves, Soft Rain, Calm Pad), Focus (Deep Focus α-binaural, Study Drone, Clear Mind β-binaural). Volume, sleep timer, "start with focus blocks", live visualiser, mini player in the status bar. Keeps playing while you switch pages.

### Rain set (added later the same day)
New **Rain** category (first tab): **Rain & Piano** (slow improvised piano over steady rain), **Pure Rain** (close drops, distant hiss, roof drips), **Rain & Smooth Pad** (plain, smooth chords + window rain), **Rain & Soft Keys** (warm electric piano + rain on glass). Rain is built from thousands of individual synthesized drops (ticks, surface pings, water "plops", window/roof taps) over a soft hiss, with two loop lengths so the pattern doesn't audibly repeat, and slow gusts. **Add rain** switch (with its own volume) layers rain over any other track. Relax → Soft Rain now uses the same rain engine.

## Browser extension v1.1.0
Rebuilt zips (root, extension folder, website `public/`). Firefox build: `manifest.firefox.json` (see extension README).

## Security testing
See `security/strix/README.md` (Strix runbook + focused instructions) and `.github/workflows/strix.yml`.
Leak scan result: only the Groq key inside `sdes_v3_full_project.zip` (13 commits). Revoke it.

## Still to do
- **Production:** flip `ALLOW_TASK_MANAGER_FOR_TESTING` to `false` (one line, `process_policy.rs`).
- Mobile app: `/api/mobile-sync` is still open on Wi-Fi (needed by the current phone app) — add a pairing token when we update the mobile app.
- Emergency password uses unsalted SHA-256 — switch to Argon2 later.
- A renamed .exe (e.g. game renamed to code.exe) still passes name-based checks — later: verify file path/signature.
- In-app auto-update needs an updater signing key + release endpoint.
