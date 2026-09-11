# SDES V3 Security Test Environment Checklist

This document outlines the steps to prepare a separate Linux host/VM with Docker for running a Strix security assessment against the SDES V3 application. No modifications to the SDES source code are made; the checklist uses the existing build and runtime mechanisms.

---

## Prerequisites

### Host/VM Requirements
- A modern Linux distribution (e.g., RHEL 8/9, Ubuntu 20.04/22.04, Debian 11) with access to the internet for package installation.
- The host must be able to run the Docker daemon (root or via docker group).
- Recommended minimum: 2 CPU cores, 4GB RAM, 20GB disk space.

### Required Software
| Software            | Minimum Version | Installation Method                                      |
|---------------------|-----------------|----------------------------------------------------------|
| Docker Engine       | 20.10+          | Official Docker install scripts or distro packages       |
| Docker Compose (optional) | v2+        | Included with Docker Engine                              |
| Node.js             | >=18.x          | NodeSource distro or nvm                                 |
| pnpm                | >=8.x           | `npm install -g pnpm` or corepack                        |
| Rust toolchain      | stable          | `rustup` (official installer)                            |
| Git                 | any             | Distro package                                           |
| Chrome/Chromium     | latest          | For loading the browser extension                        |
| Android Emulator (if testing mobile companion) | any | Android Studio SDK tools                               |

> **Note**: The SDES build process uses Rust and Node.js/pnpm. Ensure the Rust toolchain is installed and the `rustc` and `cargo` commands are available.

### Required Ports
| Port | Protocol | Direction | Purpose                              |
|------|----------|-----------|--------------------------------------|
| 4721 | TCP      | Inbound   | Web Enforcer API (HTTP & WebSocket) – must be reachable by Strix and optionally by browser extension/mobile companion if on same host |
| 1420 | TCP      | Inbound   | Vite dev server (only needed when running `pnpm tauri dev`; binds to localhost only) |
| (Optional) | Any | Outbound | SDES may call external APIs (e.g., Groq) if AI features are used; not required for core functionality |

The Web Enforcer binds to `0.0.0.0:4721`, making it accessible on all network interfaces of the host.

### Environment Variables
The SDES application itself does not require any environment variables for basic operation.  
For security testing with Strix, you will set the following **on the host where Strix runs** (not inside the SDES container unless you run Strix in the same VM):

| Variable                  | Value (example)                                 | Purpose                                            |
|---------------------------|-------------------------------------------------|----------------------------------------------------|
| `STRIX_LLM`               | `openai/nemotron-3.5-lightning-free`           | LiteLLM model identifier for the OpenCode Zen provider |
| `OPENAI_API_BASE`         | `https://opencode.ai/zen/v1`                    | Base URL for the OpenAI‑compatible API endpoint    |
| `LLM_API_KEY`             | `<your secret key>` (set via secure method)     | API key for OpenCode Zen                           |

> **Do not** store the API key in any source file, Docker image, or commit. Provide it only at runtime (e.g., export in the shell before invoking Strix).

---

## Preparing the SDES Build Artifacts

All steps below are performed **on the host** where you have cloned the SDES repository.

### 1. Install Dependencies
```bash
# From the repository root
pnpm install
```
This installs both Node.js/web dependencies and Rust tooling (via Tauri).

### 2. Build the Desktop Application (Production Binary)
```bash
pnpm tauri build
```
- This runs `pnpm build` (Vite build) then invokes Tauri to bundle the application.
- Output binaries appear under:
  - `src-tauri/target/release/bundle/` (OS‑specific installers)
  - `src-tauri/target/release/` (the executable, e.g., `sdes` on Linux)

### 3. Alternative: Run in Development Mode (for iterated testing)

If you prefer to run the app directly without building each time:

```bash
pnpm tauri dev
```
- This starts the Vite dev server on `http://127.0.0.1:1420` and launches the Tauri window.
- The Web Enforcer and all backend services start automatically within the Tauri process.
- **Note**: In dev mode, the Vite dev server is bound to localhost only; external devices cannot reach port 1420 unless you change the devUrl in `tauri.conf.json` (not recommended for security testing).

### 4. Starting the Built Binary (Production)
After a successful build, run the executable directly:

```bash
# From the repository root
./src-tauri/target/release/sdes
```
- On first launch, the application will create its SQLite database and run migrations.
- The Web Enforcer will start and listen on `0.0.0.0:4721`.
- The Tauri window will appear (unless you run with `--no-sandbox` or similar; default shows UI).

---

## Test Data & State Management

### Database Location
- **Linux**: `$HOME/.local/share/SDES_V3/sdes_v3.db`
- **macOS**: `$HOME/Library/Application Support/SDES_V3/sdes_v3.db`
- **Windows**: `%APPDATA%\SDES_V3\sdes_v3.db`

### Resetting to a Clean State
1. Stop any running SDES instance (close the Tauri window or kill the process).
2. Delete the SQLite file:
   ```bash
   rm -rf ~/.local/share/SDES_V3/sdes_v3.db   # Linux example
   ```
3. Restart the application; it will recreate the database with default schema and data.

> This provides a clean test baseline without needing to load external test data.

---

## Connecting the Browser Extension

### Loading the Extension
1. Open Chrome or Edge.
2. Navigate to `chrome://extensions` (or `edge://extensions`).
3. Enable **Developer mode** (toggle in top‑right).
4. Click **Load unpacked** and select the folder:
   ```
   /path/to/sdes/sdes-browser-extension
   ```
   (the folder containing `manifest.json`, `background.js`, etc.)

### Connection Expectations
- The extension is hardcoded to communicate with:
  - `http://127.0.0.1:4721/api/check-js` (URL validation)
  - `http://127.0.0.1:4721/api/extension-heartbeat` (status polling)
  - `ws://127.0.0.1:4721/api/ws` (WebSocket ping‑pong)
- Therefore, **the browser running the extension must be on the same machine as the Tauri desktop app**, or you must forward the port from the host where the browser runs to the host where Tauri runs (e.g., using SSH reverse tunneling or a similar tool). The extension does not provide a configuration option to change the host or port.

### Testing Tip
For a simple validation, keep the browser and Tauri app on the same VM/host.

---

## Connecting the Mobile Companion (Android)

### Overview
The mobile companion is an Android Java/Kotlin application that:
- Loads local web assets (a copy of the SDES web app) inside a WebView.
- Uses a JavaScript bridge (`SDESNative`) to potentially update the server IP.
- Polls `http://<server_ip>:4721/api/mobile-sync?is_active=true&task_name=MobileCompanion` every 5 seconds via `NetworkPoller`.
- The default IP in `NetworkPoller` is hardcoded to `127.0.0.1`.

### Running on an Emulator (Recommended for Testing)
1. Start an Android Virtual Device (AVD) from Android Studio on the **same host** where the Tauri app is running.
2. Ensure the emulator can reach the host’s localhost:
   ```bash
   adb reverse tcp:4721 tcp:4721   # from host terminal, while emulator is running
   ```
   This maps the emulator’s `127.0.0.1:4721` to the host’s `127.0.0.1:4721`.
3. Install the companion APK (found under `sdes-mobile-app/app/build/outputs/apk/` after building with `./gradlew assembleDebug` or similar) via:
   ```bash
   adb install -r app-debug.apk
   ```
4. Launch the companion app from the emulator’s launcher.

### Important Notes
- The companion’s index.html does **not** currently call `SDESNative.setServerIp(ip)`. Therefore, unless you modify the APK (which we do not do), the IP remains `127.0.0.1`.
- Using `adb reverse` as above allows the emulator to reach the Tauri host’s Web Enforcer without changing the companion binary.
- If you run the companion on a physical device, you must connect the device to the same Wi‑Fi as the host and use a tool like `adb reverse` or set up a port‑forward via `socat`/`iptools`; otherwise, the companion will attempt to contact `127.0.0.1:4721` on the device itself, which will fail.

> **Bottom line**: For a hassle‑free test, run the mobile companion on an Android emulator **on the same host** as the Tauri desktop app, and optionally use `adb reverse` to ensure port 4721 is reachable.

---

## Isolation & Clean‑Start Procedure for Strix Testing

Before launching Strix against the SDES target:

1. **Ensure the SDES desktop app ( Tauri binary ) is running** and the Web Enforcer is listening on `0.0.0.0:4721` (check with `ss -tlnp | grep 4721` or `docker`‑like `netstat`).
2. **(Optional) Reset the database** to a known clean state by deleting the SQLite file as described above.
3. **Do not modify any SDES source files** – run the exact binaries produced by `pnpm tauri build` or `pnpm tauri dev`.
4. **Strix will be executed from the same host or a different host**; it will contact the SDES Web Enforcer via the IP/hostname of the machine running Tauri.

---

## What Strix Can Reach in This Setup

| Target                              | Reachable by Strix? | Notes                                                                 |
|-------------------------------------|---------------------|-----------------------------------------------------------------------|
| Web Enforcer HTTP API (`/api/check-url`, `/api/extension-heartbeat`, `/api/mobile-sync`) | ✅ Yes | Listens on `0.0.0.0:4721`; Strix can send HTTP requests. |
| Web Enforcer WebSocket (`/api/ws`) | ✅ Yes | Strix can upgrade to WebSocket if needed (LiteLLM/agents may not need it). |
| Browser extension UI or logic       | ❌ No (not a network service) | The extension runs inside the browser; Strix does not interact with it directly. |
| Mobile companion UI or logic        | ❌ No (not a network service) | Same as above. |
| Tauri IPC (window ↔ Rust backend)   | ❌ No | IPC is internal to the Tauri process; not exposed over TCP/UDP. |
| Desktop application main window     | ❌ No | The GUI is not a network‑accessible API. |

Thus Strix can effectively test the **attack surface exposed by the Web Enforcer** (the primary enforcement and communication layer) without needing to modify the extension or companion.

---

## Additional Considerations

- **First‑Run Wizard**: On a completely fresh database, the application will show the `OnboardingView` (BootGate) prompting for initial setup (e.g., creating a user, setting a password). For an unattended test you may either:
  - Allow the wizard to complete once (it will set `init_complete = 1` and store a default password hash if you set one via the UI), **or**
  - Delete the database and let the app create a fresh one each time; the default state has **no password**, so the authentication gate is open (any password attempt will succeed). This is acceptable for a security test where you want to exercise the API without authentication barriers.
- **AI Features**: If you wish to disable the Groq AI integration to avoid external network calls, you can leave the `groq_api_key` system setting empty (default). The app will fall back to a deterministic response or skip AI‑dependent features. This does not affect the core enforcement logic.
- **Logs**: The Tauri app writes logs to stderr/stdout when run from a terminal; you can capture them if needed.

---

## READY FOR SECURITY HOST Checklist

When you have provisioned a Linux VM with Docker, run the following **once** to prepare the SDES artifact:

```bash
# 1. Clone the repository (if not already)
git clone <repository_url> sdes
cd sdes
# 2. Install Node.js/Rust dependencies
pnpm install
# 3. Build the production binary
pnpm tauri build
# 4. (Optional) Verify the binary runs and Web Enforcer starts
./src-tauri/target/release/sdes &
#    Wait a moment, then check:
ss -tlnp | grep 4721   # should show a LISTEN on 0.0.0.0:4721
#    Stop the app when ready to reset state
kill %1
# 5. Reset database for a clean test state
rm -rf ~/.local/share/SDES_V3/sdes_v3.db
```

After the above steps, the host is ready. To run the actual assessment:

```bash
# On the host where Strix will run (may be the same or different VM)
export STRIX_LLM="openai/nemotron-3.5-lightning-free"
export OPENAI_API_BASE="https://opencode.ai/zen/v1"
export LLM_API_KEY="<your secret key provided securely>"
# Point Strix at the SDES Web Enforcer (replace <sdes_host> with the IP or hostname of the VM running Tauri)
strix -n -t http://<sdes_host>:4721 --max-budget 10 --scan-mode standard
```

> **Important**: Do not modify the SDES source code, do not run Strix yet in this environment, and do not expose the API key in any file or output.

When you have completed the above preparation on a suitable Linux VM with Docker, you will have a **READY FOR SECURITY HOST** state and can proceed with the Strix security assessment as described.

