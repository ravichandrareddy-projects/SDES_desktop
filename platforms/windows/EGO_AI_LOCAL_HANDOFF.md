# SDOES Local EGO AI — Native Windows Handoff

> **Status:** Ready for review **before committing or pushing**. No changes have been pushed to GitHub (`SDES_desktop` or `SDES_website`). No `.gguf`, `.dll`, `.exe`, `.msi`, or certificate files are tracked by git.

---

## 1. Native Windows Production Build

| Field | Value |
|---|---|
| **Installer Path** | `C:\Users\Santosh\Downloads\SDES\src-tauri\target\release\bundle\nsis\SDOES_0.2.0_x64-setup.exe` |
| **Build Command** | `$env:VITE_APP_CHANNEL = "production"; pnpm.cmd tauri build --bundles nsis` |
| **Installer Size** | `38,795,099` bytes (`37.00 MB`) |
| **Size Delta** | `+12,281,422` bytes (`+11.71 MB`) vs previous `SDOES_Setup.exe` (`26,513,677` B / `25.29 MB`) |
| **SHA-256** | `0162027a2b9484613396d9782b8280886fa0898bdefcef9aa8d13a453543bd25` |
| **Model Bundled?** | **No** — Muse Q4 GGUF (`396.7 MB`) stays a separate download/import so the installer stays compact. |
| **Bundled Runtime** | `llama.cpp b13885` (`win-cpu-x64`, `53.96 MB` uncompressed) + `ego-ai` schemas/grammars/license verified in `target\release\nsis\x64\installer.nsi` → `$INSTDIR\binaries\llama-cpu\llama-server.exe` & `$INSTDIR\resources\ego-ai\*`. |

### Pinned Runtime & Model Checksums

- **Runtime zip:** `llama-b13885-bin-win-cpu-x64.zip` (`27,843,962` B, SHA-256 `091f14f536c09b9280e18d5016552398a2a7c46ff41aa3722dd2ab0b29fc84ad` — verified; metadata in `src-tauri/binaries/llama-cpu/RUNTIME_PIN.json`).
- **Model file:** `Ai_local integration!\sdoes-ego-q4-speed-variant.gguf` (`396,708,000` B, SHA-256 `23d807f398255d1fb7afbce13e020930b4da2b0c2a48a15299f299bf26f3fab4`, `Qwen3ForCausalLM` 0.6B dense, `Q4_K_M`, Apache-2.0 — untouched original folder preserved).

---

## 2. Live CPU Benchmark (Muse Q4 via `llama-server.exe`)

- **Machine:** `Intel(R) Core(TM) i5-10310U CPU @ 1.70GHz` (4 cores / 8 logical), `15.8 GB RAM`
- **Flags:** `-t 4 -c 2048 --reasoning off --jinja --no-webui -np 1`

| Metric | Value |
|---|---|
| **Cold start** | `2,395 ms` (`2.4 s`) |
| **Median generation** | `3,583 ms` (`3.6 s`) |
| **P95 generation** | `3,905 ms` (`3.9 s`) |
| **Peak RAM** | `972.9 MB` |

### 5-Run Schedule Draft Accuracy Observation

| Run | Latency | Model Declared Total | Actual Sum of Sessions | Drift |
|---|---:|---:|---:|---|
| 1 | `3,401 ms` | `120 min` | `115 + 10 + 35 = 160 min` | **+40 min** |
| 2 | `3,905 ms` | `180 min` | `110 + 10 + 20 + 10 + 20 = 170 min` | **-10 min** |
| 3 | `3,884 ms` | `90 min` | `25 + 10 + 55 = 90 min` | Exact |
| 4 | `3,583 ms` | `150 min` | `100 + 10 + 20 + 10 + 15 = 155 min` | **+5 min** |
| 5 | `2,577 ms` | `60 min` | `25 + 5 + 30 = 60 min` | Exact |

> **Key takeaway:** 3 out of 5 raw model outputs had arithmetic drift, confirming why `local_ego.rs`'s deterministic Rust validator/repair/time allocator (`validate_and_allocate_schedule`) and mandatory user approval gate are essential. No raw LLM schedule is ever auto-saved.

---

## 3. Automated Checks Completed

| Check | Result |
|---|---|
| `tsc --noEmit` | **PASS** (`TSC_OK`, 0 errors) |
| `cargo test --lib local_ego::tests` | **PASS** (`5 passed; 0 failed` — incl. `test_inspect_real_muse_q4_if_present`) |
| `cargo test --lib` (full suite) | **PASS** (`42 passed; 0 failed`) |
| Native `tauri build --bundles nsis` | **PASS** (release compile `3m 15s`, `0` errors; only 2 pre-existing `updater.rs` dead-code warnings for Linux/macOS fields) |
| Bundled resources in `installer.nsi` | **PASS** (`binaries/llama-cpu/llama-server.exe` + DLLs + `resources/ego-ai/*` verified) |
| Gitignore check (`src-tauri/binaries/`) | **PASS** (all `.exe`/`.dll` ignored; only `RUNTIME_PIN.json` untracked) |
| `SDES_website/public/ego-model.json` | **PASS** (valid JSON matching Rust `RemoteModelManifest` fields exactly) |

---

## 4. What Was Changed (Uncommitted for Review)

### Desktop Repo (`C:\Users\Santosh\Downloads\SDES`)
- **Backend (Rust):**
  - `src-tauri/src/local_ego.rs` — Loopback `llama-server.exe` sidecar (`127.0.0.1:<ephemeral>`, random `--api-key`, `-c 2048`, `-t min(physical,4)`, `--reasoning off`, 30s deadline, 5-min idle unload, crash recovery, cancel via `ACTIVE_REQ_GEN`, clean shutdown), bounds-checked GGUF reader (preserves original file), `.part` download + SHA-256 verification, deterministic Rust schedule validator/repair/allocator, advisory `ego_classify_ambiguous_page`, 16 Tauri commands.
  - `src-tauri/src/ego_speech.rs` — Optional Windows SAPI `System.Speech.Synthesis.SpeechSynthesizer` non-blocking output (voice listing, toggle, picker, preview, stop stale speech, 6s block debounce, zero mic permission).
  - `src-tauri/src/ai_client.rs` — Leaves all existing providers (`auto`, `groq`, `openai`, `gemini`, `anthropic`, `openrouter`, `custom`) untouched; returns a clear guidance message if `ai_provider == "local_device"`.
  - `src-tauri/src/lib.rs`, `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock`, `src-tauri/tauri.conf.json`, `.gitignore`.
  - `src-tauri/binaries/llama-cpu/RUNTIME_PIN.json` (+ gitignored runtime binaries), `src-tauri/resources/ego-ai/*`.
- **Frontend (React / TypeScript):**
  - `src/lib/egoLocal.ts` — Typed Tauri wrapper (uses `ScheduleBlockPayload` from `tauriApi.ts`).
  - `src/components/EgoAiPanel.tsx` — Bottom-right emerald **EGO AI** launcher & panel (setup, import, download, cancel, chat, read aloud, Schedule Builder shortcut).
  - `src/components/EgoScheduleModal.tsx` — EGO questionnaire → Rust-validated editable preview with repair badges & clarification prompt → explicit **Approve & Save Schedule**.
  - `src/components/EgoLocalSettingsCard.tsx` — Import GGUF, download Muse Q4, active model selector, separate **Test Chat** & **Test Scheduling** buttons, unload RAM, remove app-managed copy, Windows SAPI voice settings.
  - `src/App.tsx` — Mounts `{inTauriShell() && <EgoAiPanel />}` before `<TutorialOverlay />`.
  - `src/views/ScheduleView.tsx` — Adds **EGO AI (Local)** button opening `<EgoScheduleModal />` (also listens for `sdes:open-ego-schedule`), preserving **External AI**, **API**, and **Manual Mode**.
  - `src/views/SettingsView.tsx` — Renders `<EgoLocalSettingsCard />` in **Integrations**, adds `"Run on this device (EGO Local)"` option while preserving `"Custom / Local Ollama"` and all existing providers.
  - `src/components/Ego.tsx` — Fire-and-forget `egoSpeak(...)` on live `block` / `complete` notices (skipped in demo mode, never delays Guardian blocking).
  - `src/tutorials/tutorialCatalog.ts` — Skippable guided tour stops for the launcher & Integrations local AI card.
- **Unrelated pre-existing uncommitted files preserved:** `src-tauri/scripts/sign-windows.ps1`, `platforms/windows/MICROSOFT_STORE_CHECKLIST.md`, `Ai'integration_prd.md`, `Ai_local integration!/`.

### Website Repo (`C:\Users\Santosh\Downloads\SDES_website`)
- **Added:** `public/ego-model.json` — Versioned manifest (`v1.0.0`, `396708000` B, SHA-256 `23d807f398255d1fb7afbce13e020930b4da2b0c2a48a15299f299bf26f3fab4`, `llama.cpp b13885 win-cpu-x64`).
- **Untouched pre-existing change:** `vite.config.ts` (already modified before this task).

---

## 5. Untested Interactive Items & Blockers

### Untested (needs your live GUI check tomorrow morning)
- Installing `SDOES_0.2.0_x64-setup.exe` side-by-side over existing Production install and confirming `$INSTDIR\binaries\llama-cpu\llama-server.exe` launches cleanly from the installed app.
- Live GUI flow: clicking **EGO AI** bottom-right launcher → **Use local file** → selecting `sdoes-ego-q4-speed-variant.gguf` → chatting → opening **EGO AI (Local)** questionnaire → reviewing Rust repairs → editing blocks → clicking **Approve & Save Schedule**.
- Separate **Test Chat** & **Test Scheduling** buttons and **Unload RAM** / **Remove Copy** inside **Settings → Integrations**.
- Live audio playback with **Microsoft David Desktop** / **Microsoft Zira Desktop** on block & completion notices, plus rapid-block debounce and speech cancellation.
- Guided tour spotlight positions on small laptop viewports (`1280×720` / `960×540`).
- Negative checksum download test (requires a hosted test URL or local mock server returning a mismatched file).
- Regression check: verifying **External AI**, `"Custom / Local Ollama"`, **Manual Mode**, and immediate Guardian blocking still behave identically.

### Blockers Before Publishing
1. **Model download URL not hosted yet:** `SDES_website/public/ego-model.json` has `"download_url": ""`. Upload `sdoes-ego-q4-speed-variant.gguf` to GitHub Releases or Cloudflare R2 and fill in the HTTPS URL before deploying the website / enabling one-click in-app download.
2. **Code signing / Microsoft Store:** Installer is currently unsigned (`SmartScreen` warning on direct download until signed or shipped via free Microsoft Store MSIX — see `msix_store_plan.md`).
3. **macOS & Linux runtimes not staged:** Only Windows `llama.cpp b13885 win-cpu-x64` is bundled right now.

---

## 6. Morning Test Script (5 Minutes)

1. **Install & launch:** Run `C:\Users\Santosh\Downloads\SDES\src-tauri\target\release\bundle\nsis\SDOES_0.2.0_x64-setup.exe` and open **SDOES**.
2. **Import model (no copy loss):** Click the bottom-right emerald **EGO AI** launcher → **Use local file** → select `C:\Users\Santosh\Downloads\SDES\Ai_local integration!\sdoes-ego-q4-speed-variant.gguf`. Confirm original file stays in place and status turns **Ready** in ~2.5s.
3. **Chat + Voice:** Send `"I feel distracted, give me a 1-line push"` → verify reply arrives in ~2–4s. Go to **Settings → Integrations**, enable **EGO Voice**, pick `Microsoft David Desktop` or `Microsoft Zira Desktop`, and click **Preview**.
4. **Settings tests:** In **Settings → Integrations**, click **Test Chat** and **Test Scheduling** separately; verify both pass and show timing. Confirm **Custom / Local Ollama** and existing API key fields are still intact.
5. **Schedule questionnaire:** Go to **Schedule** → click **EGO AI (Local)** → enter `Python, Maths`, `120` min, start `09:00`, add a fixed commitment `10:00–10:30` → **Generate Draft**. Confirm Rust repair badges appear if the model drifts, edit a block, and click **Approve & Save Schedule**. Confirm blocks appear on the timeline (and did **not** save before clicking approve).
6. **Manual & blocking sanity check:** Create 1 manual block, trigger a quick blocked-app check, confirm instant blocking with zero delay (and optional spoken line fires after the overlay appears).
