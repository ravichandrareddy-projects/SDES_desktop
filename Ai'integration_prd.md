# PR: Run EGO AI locally in SDOES

Build an experimental Windows desktop release of EGO AI. Users should be able to open EGO, create a schedule with the supplied model, review the draft, and save it. SDOES should manage the CPU inference runtime itself. The app runs inference on the laptop without requiring a hosted API, API key, or separate Ollama setup.

## 1. Reuse the existing app

Start in the SDES desktop repo. Inspect `src-tauri/src/ai_client.rs`, `src/views/SettingsView.tsx`, `src/tutorials/tutorialCatalog.ts`, and the existing schedule creation, Guardian, and blocking overlay code. Settings → Integrations currently labels its endpoint option “Custom / Local Ollama.” Keep that option and existing provider configurations working. Add a distinct “Run on this device” option that starts the app-managed runtime and loads a GGUF.

Preserve existing workspace edits, including Windows installer work and the model delivery folder. Keep manual schedule creation available in its current location. Reuse the app’s current schedule validation and save path.

## 2. Package and manage local inference

Use a pinned, Windows CPU-compatible llama.cpp runtime managed by Rust. Package the runtime through the existing Tauri release workflow. Test it on a Windows machine with no developer tools or external inference server installed.

Start inference on demand in a background worker. If using a server sidecar, bind only to loopback, use an app-managed port and per-launch authentication, and supervise startup, health, crashes, and shutdown. The React UI should use Tauri commands. Cap model context, output, CPU threads, and concurrent requests. Support cancellation, a 30-second scheduling deadline, idle unload, and clean shutdown. Offer manual scheduling on timeout or failure. Keep the UI responsive.

Use the standalone model in “Ai_local integration!” as the first candidate.

- Filename: `sdoes-ego-q4-speed-variant.gguf`
- Size: 396708000 bytes
- SHA-256: `23d807f398255d1fb7afbce13e020930b4da2b0c2a48a15299f299bf26f3fab4`

The ZIP’s `model.gguf` is a different variant, Q8_0 at about 639 MB. Use the ZIP for its schemas, grammars, license, and evaluation material. Benchmark the standalone Q4_K_M build first. For Muse’s Qwen model, disable reasoning and start with a 2,048-token context. Validate the runtime and parsing against the actual file. The reported 2.74-second median came from a warmed CPU VM. Q4 got only 4 of 12 duration sums exactly right, so Rust must own time allocation.

In Integrations, allow importing another compatible GGUF through a file picker, selecting the active model, running a test, and removing app-managed model files. Validate architecture and runtime compatibility. Respect the imported model’s chat template. Show a clear error for unsupported or oversized models. For imported models, check structured scheduling separately from basic chat before enabling schedule generation. Leave the original imported file intact.

## 3. Connect the website and first-run setup

Keep the desktop installer separate from the model download. In the existing SDOES website project, prepare a versioned manifest for Muse’s model with the download URL, bytes, SHA-256, model version, and runtime compatibility. Use a versioned release or static download asset for the large binary. The website is a download source only. Model inference stays on the laptop.

On first EGO use, show “Set up EGO on this device” and the download size. After the user chooses Download, show progress and allow cancel or retry. Download to a temporary file in app data, verify size and checksum, then move it into place. Keep “Use a local file” available for development, offline setup, and download failures. After setup, EGO should work offline. Keep the website copy simple. “EGO runs on your device” is enough.

Prepare the website changes and document any release asset or URL still needed. Use the existing local model to test the desktop flow immediately. Keep the changes ready for review before public release.

## 4. Build the EGO and scheduling experience

Add a bottom-right EGO AI button with an emerald app-style icon. Open a keyboard-accessible glass panel with text input and clear setup, loading, ready, and error states. Check smaller laptop screens for overlap with navigation or existing dialogs. Extend the existing guided tour with skippable stops for the launcher, schedule creation, and Integrations settings.

In Schedule, add “Create with AI” with two choices.

- **EGO AI** opens a short glass-style questionnaire for subjects or tasks, available study time, deadlines, fixed commitments, and break preferences. Ask only for details still needed and show an editable schedule preview.
- **External AI** opens the existing provider flow if configured, or offers a copyable prompt for ChatGPT or another AI. The user chooses what to share. Route returned drafts through the same validation and approval flow.

Use task-specific structured output. Treat model responses as drafts. Rust allocates valid times and checks overlaps, availability, breaks, and totals. Show any repairs in the editable preview. Ask for clarification on impossible constraints. Save only after explicit confirmation. Reject malformed output without altering existing schedules.

## 5. Add spoken EGO feedback

Start with lightweight playback using an available Windows installed voice. Provide an EGO voice toggle, voice selection and preview where supported, and respect mute. Read short chat replies on demand and allow brief lines for blocked distractions and completed focus sessions. Use event-based, built-in lines on blocking screens so the Guardian never waits for model generation. Debounce repeated blocks and stop stale speech. Keep useful text visible when speech is disabled or unavailable. Reserve custom EGO voice and speech recognition for later. This release requires no microphone permission.

Keep Guardian and extension rules authoritative and immediate. AI classification can advise on ambiguous titles after the existing rule decision. Treat page metadata as untrusted input. Return uncertain on missing context or timeout, and discard stale results after tab or session changes.

## 6. Verify and hand off

Test a native Windows build with Muse’s Q4 and a second compatible imported GGUF if available. Exercise first-run setup, cancel/retry, bad checksums, offline restart, model switching, manual scheduling, schedule validation, approval, voice on/off, and blocking while the model is busy. Verify that a slow or crashed model never interrupts blocking or stops the app.

Measure cold start, median and p95 latency for a complete validated draft, peak RAM, and installer size. Report the hardware and actual measurements. Check that EGO is usable on the target CPU within 30 seconds. Mark untested items explicitly and include a short test script for tomorrow morning.

Prioritize the testable end-to-end path from local model to EGO questionnaire, validated draft, user approval, and saved schedule. Return a PR-ready summary, desktop build path, website changes, evidence, and remaining blockers.
