# SDES V3 – Security‑Test VM Setup Guide

This document provides step‑by‑step instructions for preparing a fresh Linux virtual machine (or bare‑metal host) with Docker so that the SDES application can be built, run, and then assessed with the Strix OSS CLI using a custom LLM provider (OpenCode Zen + Nemotron). No changes to the SDES source code are required.

---

## 1. VM Prerequisites

| Item | Requirement | Reason |
|------|-------------|--------|
| OS | Any modern Linux distribution (RHEL 8/9, Rocky Linux, AlmaLinux, Ubuntu 20.04/22.04, Debian 11+, etc.) | Provides a standard environment for Docker, Node, pnpm, Rust |
| CPU | ≥2 cores | Adequate for building Rust and running Tauri |
| RAM | ≥4 GB | Comfortable for Tauri, browser, and Strix agents |
| Disk | ≥20 GB | Space for repository, build artifacts, Docker images, and logs |
| Internet access | Required to download packages and container images | Needed for package managers and `docker pull` |
| User with sudo (or root) | Required to install Docker and system packages | Docker daemon needs root privileges |

> **Note**: The test VM must **not** be the same restricted container you are currently in. Use a fresh VM where you can obtain elevated privileges (via `sudo` or logging in as root) to install Docker.

---

## 2. Package Prerequisites (install via the host’s package manager)

### 2.1 Docker Engine
Follow Docker’s official installation guide for your distro. For RHEL‑based systems:

```bash
# Remove any old Docker packages (if present)
sudo dnf remove docker \
                  docker-client \
                  docker-client-latest \
                  docker-common \
                  docker-latest \
                  docker-latest-logrotate \
                  docker-logrotate \
                  docker-engine

# Install required utilities
sudo dnf install -y dnf-plugins-core

# Set up the Docker repo
sudo dnf config-manager \
    --add-repo \
    https://download.docker.com/linux/centos/docker-ce.repo

# Install Docker Engine, CLI, containerd, Docker Buildx, and Docker Compose
sudo dnf install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin

# Start and enable Docker
sudo systemctl start docker
sudo systemctl enable docker

# (Optional) Verify Docker runs without sudo by adding your user to the docker group
sudo usermod -aG docker $USER
# Log out and back in so the group membership is evaluated.
```

For Ubuntu/Debian, use the apt‑based instructions from https://docs.docker.com/engine/install/ubuntu/ (or Debian). Adjust package names accordingly.

### 2.2 Node.js and pnpm
Node.js ≥ 18.x is required. Use the official NodeSource distribution or nvm.

```bash
# Example using NodeSource for Node 20 LTS
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs   # Ubuntu/Debian
# On RHEL:
# sudo dnf module reset nodejs -y
# sudo dnf module enable nodejs:20 -y
# sudo dnf install -y nodejs

# Install pnpm globally (corepack is bundled with recent Node, but we install explicitly)
npm install -g pnpm
```

Verify:

```bash
node --version   # ≥ v18
pnpm --version   # ≥ v8
```

### 2.3 Rust Toolchain (stable)
Install via rustup (official).

```bash
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y
source "$HOME/.cargo/env"
```

Verify:

```bash
rustc --version
cargo --version
```

### 2.4 Chrome/Chromium (for loading the browser extension)
Install the stable channel of Chrome or the Chromium package provided by your distro.

```bash
# Ubuntu/Debian example
sudo apt-get install -y chromium-browser   # or google-chrome-stable if you have the repo
# RHEL example (via EPEL)
sudo dnf install -y epel-release
sudo dnf install -y chromium
```

You only need the browser to load the extension locally; it does **not** need to be headless for Strix.

---

## 3. Repository Setup

Assuming you have access to the SDES repository (via HTTPS or SSH). Replace `<REPO_URL>` with the actual URL.

```bash
git clone <REPO_URL> sdes
cd sdes
```

All further commands are executed from the repository root.

---

## 4. Install Project Dependencies

### 4.1 Node.js / frontend dependencies (managed by pnpm)

```bash
pnpm install
```

This installs all packages listed in the root `package.json` and also prepares the Rust tooling for Tauri.

### 4.2 Rust / Tauri dependencies
The `pnpm install` step will also invoke Tauri’s bootstrap, which downloads the necessary Rust crates as defined in `src-tauri/Cargo.toml`. No separate `cargo fetch` is required; the first Tauri build will fetch them.

---

## 5. Building the Desktop Application

### 5.1 Production binary (recommended for testing)

```bash
pnpm tauri build
```

What happens:
- `pnpm run build` (Vite) compiles the React/TypeScript app to `../dist`.
- Tauri bundles the frontend with the Rust binary.
- Output binaries appear in:
  - `src-tauri/target/release/bundle/` (OS‑specific installers: .deb, .rpm, .msi, .dmg, etc.)
  - `src-tauri/target/release/` (the raw executable, named `sdes` on Linux, `sdes.exe` on Windows, `sdes` on macOS)

The production binary is self‑contained and includes the Web Enforcer, backend services, and all Tauri plugins.

### 5.2 Development mode (optional, for faster iteration)

If you prefer to avoid rebuilding on every change, you can run the app in development mode:

```bash
pnpm tauri dev
```

This starts:
- Vite dev server at `http://127.0.0.1:1420` (only accessible from localhost).
- Tauri window that loads the dev server.
- All backend services (including Web Enforcer) start inside the Tauri process.

> **Note**: For security testing with Strix it is simpler to use the production binary because it binds the Web Enforcer to `0.0.0.0:4721` and is ready to run like a regular service.

---

## 6. Running the Desktop Application

### 6.1 Starting the built binary

```bash
# From the repository root
./src-tauri/target/release/sdes &
```
- The Tauri window will appear (unless you run in headless mode – not needed for testing).
- The Web Enforcer starts automatically and binds to `0.0.0.0:4721`.
- On first run, the application creates its SQLite database at:
  - Linux: `$HOME/.local/share/SDES_V3/sdes_v3.db`
  - macOS: `$HOME/Library/Application Support/SDES_V3/sdes_v3.db`
  - Windows: `%APPDATA%\SDES_V3\sdes_v3.db`

### 6.2 Verifying the Web Enforcer is listening

```bash
# After launching the app, wait a second then check:
ss -tlnp | grep 4721
# Expected output (example):
# LISTEN 0      128          0.0.0.0:4721        0.0.0.0:*    users:(("sdes",pid=12345,fd=23))
```
or using `netstat`:

```bash
netstat -tlnp | grep 4721
```

You should see a `LISTEN` on `0.0.0.0:4721` (all interfaces) or `[::]:4721` (IPv6) with the process name `sdes`.

### 6.3 Stopping the application

If launched in background (`&`):

```bash
fg   # bring to foreground, then Ctrl+C
# or
kill %1   # if it's job number 1
pkill -f sdes   # force kill all instances
```

If running in a foreground terminal, simply press `Ctrl+C` inside the window or close the Tauri window.

---

## 7. Test Database Management

The SDES app uses a single SQLite file for all state.

### 7.1 Locating the database

```bash
echo $HOME/.local/share/SDES_V3/sdes_v3.db   # Linux example
```

### 7.2 Resetting to a clean test state

1. Ensure no SDES instance is running (close the Tauri window or kill the process).
2. Delete the database file:

```bash
rm -rf $HOME/.local/share/SDES_V3/sdes_v3.db
```

3. Restart the application (`./src-tauri/target/release/sdes &`). On start, it will:
   - Create a fresh database.
   - Run migrations (create tables if missing).
   - Because `system_status.init_complete` will be `0`, the Boot Gate will show the onboarding wizard (first‑run setup). You can either:
     - Complete the wizard once (it will set `init_complete = 1` and, if you set a password via the UI, store its hash). For an unauthenticated test you may leave the password empty – the login gate will then accept any password (since the hash comparison will match an empty string).
     - Or, if you want to skip the wizard entirely, you can manually set `init_complete = 1` via SQLite after the first run, but that requires touching the database – which is acceptable in a test environment as long as you do it **before** Strix starts and you do not modify source code. The simplest is to let the wizard run once; it only takes a few seconds.

> **Result**: A predictable, empty‑slate database each time you delete the file and relaunch.

### 7.3 Isolating the test database (optional)

If you want to run multiple independent test instances on the same VM, you can copy the database file to a different location and start the app with a custom `APPDATA`‑equivalent by setting the environment variable `XDG_DATA_HOME` (Linux) before launching:

```bash
export XDG_DATA_HOME=/tmp/sdes-test-data
mkdir -p "$XDG_DATA_HOME"
./src-tauri/target/release/sdes &
```

The database will then be stored under `$XDG_DATA_HOME/SDES_V3/sdes_v3.db`. Remember to unset or change the variable for a different test.

---

## 8. Browser Extension Setup (Chrome/Edge)

The extension is located at `sdes-browser-extension/`.

### 8.1 Loading the extension

1. Open Chrome or Edge.
2. Navigate to `chrome://extensions` (or `edge://extensions`).
3. Enable **Developer mode** (toggle in the top‑right corner).
4. Click **Load unpacked**.
5. Select the folder: `<path/to/sdes>/sdes-browser-extension`.
   - The extension should appear as “SDES Focus Guardian Service Worker” (or similar).
6. Ensure the extension is **enabled**.

### 8.2 Connection expectations

The extension’s `background.js` is hardcoded to communicate with:

- `http://127.0.0.1:4721/api/check-url`
- `http://127.0.0.1:4721/api/extension-heartbeat`
- `ws://127.0.0.1:4721/api/ws`

Therefore, **the browser running the extension must be on the same machine as the Tauri desktop app** unless you set up port forwarding or tunneling (e.g., SSH reverse tunnel, socat, etc.). The extension does not expose a configuration option to change the host or port.

### 8.3 Verifying bidirectional communication

- After loading the extension, open its popup (`chrome://extensions → Details → Extension options` or click the extension icon). The popup will show status if coded.
- Open Chrome DevTools for the background page (`chrome://extensions → Click “Service worker: background.js” → Inspect`) and watch the console for messages like “SDES Extension WebSocket connected.”
- In the Tauri app’s terminal (where you launched `./src-tauri/target/release/sdes`), you should see log lines such as:
  ```
  [SDES Web Enforcer] Browser extension WebSocket connected.
  [SDES Web Enforcer] Browser extension WebSocket disconnected.
  ```
  when the extension connects/disconnects (e.g., when you toggle the extension off/on or reload the page).

If you see these logs, the link is working.

---

## 9. Mobile Companion (Android) – Optional for Security Tests

The mobile companion is an Android Java/Kotlin app located under `sdes-mobile-app/`.

### 9.1 Building the APK (if needed)

```bash
cd sdes-mobile-app
./gradlew assembleDebug   # produces app-debug.apk in app/build/outputs/apk/
cd ..
```
You need the Android SDK and JDK installed. If you do **not** intend to test the mobile companion, you may skip this step entirely.

### 9.2 Running on an emulator (recommended for testing)

1. Start an Android Virtual Device (AVD) from Android Studio on the **same host** where the Tauri app runs.
2. Ensure the emulator can reach the host’s localhost on port 4721:

```bash
# Find the emulator’s adb device name, e.g., emulator-5554
adb -s emulator-5554 reverse tcp:4721 tcp:4721
```

   This maps the emulator’s `127.0.0.1:4721` to the host’s `127.0.0.1:4721`.

3. Install the APK (if you built it):

```bash
adb -s emulator-5554 install -r app-debug.apk
```

4. Launch the companion app from the emulator’s launcher.

### 9.3 Connection expectations

- The companion’s `NetworkPoller.kt` is hardcoded to call:
  ```
  http://127.0.0.1:4721/api/mobile-sync?is_active=true&task_name=MobileCompanion
  ```
  (unless you modify the APK – we do not).
- Therefore, with the `adb reverse` in place, the companion will reach the Tauri host’s Web Enforcer correctly.
- No configuration option exists in the companion to change the IP/port.

### 9.4 Is the mobile companion required for Strix testing?

**No.** Strix assesses the attack surface exposed by the Web Enforcer (HTTP & WebSocket). The mobile companion does **not** expose any additional network services that Strix needs to probe. The companion merely polls the same endpoint that Strix can already reach. Consequently, you can **omit** the mobile companion entirely for the security assessment; the Web Enforcer will still be fully reachable and testable.

If you *do* wish to test the companion’s behavior (e.g., whether it correctly reports connectivity), you would need it running on the same host (or via the reverse tunnel as above).

---

## 10. Required Environment Variables (non‑secret)

The SDES application itself does **not** require any environment variables for basic operation. All configuration is stored in the SQLite database (system settings, etc.).

For running **Strix** with the OpenCode Zen LLM provider, you must set the following variables **in the shell where you invoke Strix** (they are **not** read by the SDES app):

| Variable Name | Example Value | Purpose |
|---------------|---------------|---------|
| `STRIX_LLM`   | `openai/nemotron-3.5-lightning-free` | LiteLLM model identifier (provider/model format). |
| `OPENAI_API_BASE` | `https://opencode.ai/zen/v1` | Base URL for the OpenAI‑compatible API endpoint (used by LiteLLM). |
| `LLM_API_KEY` | `<your secret key>` | API key for OpenCode Zen. **Must be supplied via environment only; never written to a file or printed.** |

> No other environment variables are needed to run SDES or Strix.

---

## 11. Pre‑flight Checks (before invoking Strix)

On the VM where you have built and started the SDES binary:

1. **Confirm the Tauri process is running**:
   ```bash
   pgrep -fl sdes   # should show the binary path
   ```
2. **Confirm Web Enforcer listening**:
   ```bash
   ss -tlnp | grep 4721   # should show LISTEN on 0.0.0.0:4721 (or [::]:4721)
   ```
3. **Confirm database exists** (optional):
   ```bash
   ls -l $HOME/.local/share/SDES_V3/sdes_v3.db
   ```
4. **(Optional) Check extension connectivity** – load the extension in Chrome/Edge and verify the WebSocket logs in the Tauri terminal as described in §8.3.
5. **(Optional) Check mobile companion** – if using, verify reverse tunnel is active and the app shows “Connected”.

On the host where you will run Strix (may be the same or a different VM):

1. **Set the three Strix environment variables** (do NOT echo the key):
   ```bash
   export STRIX_LLM="openai/nemotron-3.5-lightning-free"
   export OPENAI_API_BASE="https://opencode.ai/zen/v1"
   export LLM_API_KEY="<your secret key>"   # supplied securely, e.g., via a password manager or secret‑sharing tool
   ```
2. **Verify Strix can see the SDES host** (replace `<sdes_host>` with the IP or hostname of the VM running Tauri):
   ```bash
   ping -c 3 <sdes_host>
   # Ensure port 4721 is reachable:
   nc -zv <sdes_host> 4721   # should succeed (Connection to <sdes_host> 4721 port [tcp/*] succeeded!)
   ```
3. **You are now ready to run Strix** (see next section).

---

## 12. Strix Readiness Checklist (run on the host where Strix will be executed)

Strix will target the **Web Enforcer HTTP/WebSocket API** exposed on port 4721 of the machine running the Tauri binary.

### 12.1 Example Strix command (non‑interactive, with budget cap)

```bash
strix -n \
      -t http://<sdes_host>:4721 \
      --max-budget 10 \          # USD; adjust as needed
      --scan-mode standard \     # quick|standard|deep
      --workspace-file ./some-wordlist.txt:wordlist.txt  \  # optional, if you want to provide a wordlist
```

- `-n` (non‑interactive/headless) is required for the agent‑based scan.
- `-t` specifies the target; you may add multiple `-t` flags if you also want to include the source code (`-t .`) or other assets.
- `--max-budget` stops the scan cleanly once the estimated LLM cost reaches the limit.
- `--scan-mode` determines depth and duration.
- The `--workspace-file` flag copies a file from the host running Strix into the container’s `/workspace` directory (read‑only) – useful for supplying a custom wordlist, nuclei templates, etc., without modifying the source.

### 12.2 What Strix will test

- **HTTP endpoints** under `http://<sdes_host>:4721/` (e.g., `/api/check-url`, `/api/extension-heartbeat`, `/api/mobile-sync`, `/health`, `/api/ws`).
- **WebSocket** connectivity at `ws://<sdes_host>:4721/api/ws` (if the agents attempt to upgrade).
- **Input validation**, **authentication bypass attempts** (though the Web Enforcer currently has no authentication; Strix will note missing auth as a finding).
- **Rate‑limiting**, **SSRF**, **Injection**, etc., as per the OWASP API Security Top 10 (2023) classes that the `api-security-testing` skill covers.

Strix does **not** need to interact with the browser extension, mobile companion, or Tauri IPC directly; those are out‑of‑scope for the API‑focused assessment.

---

## 13. Network Topology & Port Requirements

| Component | Listens on | Accessible by | Notes |
|-----------|------------|----------------|-------|
| **Web Enforcer** (Axum server inside Tauri) | `TCP 0.0.0.0:4721` (HTTP) <br> `TCP 0.0.0.0:4721` (WebSocket upgrade) | - Strix (from any host that can reach the VM’s IP) <br> - Browser extension (if on same machine or via port forward) <br> - Mobile companion (if on same machine or via reverse tunnel) | No authentication; intended to be reachable only from trusted clients (extension/companion) in a production scenario, but for testing we open it to Strix. |
| **Tauri UI (main window)** | No network port (GUI) | Local user only | Not relevant for Strix. |
| **Vite dev server** (if using `pnpm tauri dev`) | `TCP 127.0.0.1:1420` | Localhost only (by default) | Not used when running the production binary; ignore for security testing. |
| **External LLM API (OpenCode Zen)** | Outbound HTTPS to `api.opencode.ai` | Outbound from the Strix host | Used only by Strix agents; not part of SDES. |
| **Optional: Groq API** (if AI features enabled) | Outbound HTTPS to `api.groq.com` | Outbound from the SDES host (if you enable AI) | Not required for core enforcement; can be left unset. |

### Ports that must be open / reachable for Strix testing

- **TCP 4721** inbound to the VM running Tauri (from the Strix host).  
  Ensure any host‑based firewalls (e.g., `firewalld` on RHEL, `ufw` on Ubuntu) allow this port from the Strix host’s IP, or disable the firewall for testing.

No other inbound ports are strictly required for the core assessment. If you wish to also test the extension or companion directly (e.g., via manual interaction), you would need to allow the browser or emulator to reach port 4721 as described.

---

## 14. Readiness Declaration

When you have completed the steps above on a fresh Linux VM with Docker, you will see the following output indicating that the environment is ready:

```
READY FOR SECURITY VM
```

Followed by the exact command sequence you should run (see next section).

---

## 15. Exact Commands to Run on a Fresh VM

> **Assumptions**: You have a vanilla Linux VM (RHEL‑based example shown) with sudo access. Adjust package manager commands for Ubuntu/Debian as needed.

```bash
# -------------------------------------------------
# 0. Preliminary: update system (recommended but optional)
# -------------------------------------------------
sudo dnf update -y   # Ubuntu: sudo apt update && sudo apt upgrade -y

# -------------------------------------------------
# 1. Install Docker Engine (official procedure)
# -------------------------------------------------
# Remove old Docker packages
sudo dnf remove -y docker docker-client docker-client-latest docker-common \
                   docker-latest docker-latest-logrotate docker-logrotate docker-engine

# Install dependencies for the repo
sudo dnf install -y dnf-plugins-core

# Add Docker repository
sudo dnf config-manager \
    --add-repo \
    https://download.docker.com/linux/centos/docker-ce.repo

# Install Docker CE, CLI, containerd, Buildx, and Compose plugin
sudo dnf install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin

# Start and enable Docker daemon
sudo systemctl start docker
sudo systemctl enable docker

# Add your user to the docker group (so you can run docker without sudo)
sudo usermod -aG docker $USER
# IMPORTANT: Log out and back in so the group membership takes effect,
# or start a new shell session with:  newgrp docker

# -------------------------------------------------
# 2. Install Node.js (>=18) and pnpm
# -------------------------------------------------
# Using NodeSource for Node 20 LTS (adjust version if desired)
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo dnf install -y nodejs   # On RHEL this installs Node.js via the module; on Ubuntu/Debian use apt

# Verify
node --version   # should be v20.x
# Install pnpm globally
npm install -g pnpm
pnpm --version   # should be ≥ v8

# -------------------------------------------------
# 3. Install Rust toolchain (stable)
# -------------------------------------------------
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y
source "$HOME/.cargo/env"
rustc --version
cargo --version

# -------------------------------------------------
# 4. Install Chromium (for loading the browser extension)
# -------------------------------------------------
sudo dnf install -y epel-release   # if not already present
sudo dnf install -y chromium

# -------------------------------------------------
# 5. Clone the SDES repository
# -------------------------------------------------
git clone <REPO_URL> sdes
cd sdes

# -------------------------------------------------
# 6. Install project dependencies (Node & Rust)
# -------------------------------------------------
pnpm install   # installs frontend packages and primes Rust crates

# -------------------------------------------------
# 7. Build the production Tauri binary
# -------------------------------------------------
pnpm tauri build

# -------------------------------------------------
# 8. (Optional) Quick verification that the binary starts and Web Enforcer binds
# -------------------------------------------------
./src-tauri/target/release/sdes &
# Give it a couple seconds to start
sleep 3
ss -tlnp | grep 4721
# You should see a line like:
# LISTEN 0      128          0.0.0.0:4721        0.0.0.0:*    users:(("sdes",pid=12345,fd=23))
# Stop the verification instance
kill %1

# -------------------------------------------------
# 9. Reset the database to a clean test state
# -------------------------------------------------
rm -rf $HOME/.local/share/SDES_V3/sdes_v3.db

# -------------------------------------------------
# 10. Start the SDES application (keep it running in background or a separate tmux/screen)
# -------------------------------------------------
./src-tauri/target/release/sdes &
# Optionally background it with & and keep note of the job number.
# Confirm it is still listening:
ss -tlnp | grep 4721
# You should see the same LISTEN line as above.

# -------------------------------------------------
# 11. On the same host (or a different host that has network reachability),
#     set the Strix environment variables (do NOT echo the key)
# -------------------------------------------------
export STRIX_LLM="openai/nemotron-3.5-lightning-free"
export OPENAI_API_BASE="https://opencode.ai/zen/v1"
export LLM_API_KEY="<your secret key supplied securely>"   # e.g., from a password manager

# -------------------------------------------------
# 12. (From the Strix host) Verify reachability to the SDES VM on port 4721
# -------------------------------------------------
# Replace <sdes_vm_ip> with the actual IP or hostname of the VM where Tauri is running.
ping -c 3 <sdes_vm_ip>
nc -zv <sdes_vm_ip> 4721   # should report success

# -------------------------------------------------
# 13. Run the Strix security assessment
# -------------------------------------------------
strix -n \
      -t http://<sdes_vm_ip>:4721 \
      --max-budget 10 \
      --scan-mode standard

# -------------------------------------------------
# 14. After the scan finishes, stop the SDES app and clean the database if you wish to reuse the VM
# -------------------------------------------------
fg   # bring the Tauri job to foreground, then Ctrl+C
# or
pkill -f sdes
rm -rf $HOME/.local/share/SDES_V3/sdes_v3.db
```

> **Replace** `<REPO_URL>` with the actual repository URL (HTTPS or SSH).  
> **Replace** `<sdes_vm_ip>` with the IP address or hostname of the VM where the Tauri binary runs.  
> **Replace** `<your secret key supplied securely>` with the API key you obtain from OpenCode Zen; **never** echo or store this value in any file or command output.

---

## 16. Final Output

After you have successfully executed the steps above on a fresh Linux VM with Docker, and before you run the Strix command, you should see the following line printed by this document (or you can simply consider it a mental checkpoint):

```
READY FOR SECURITY VM
```

Then proceed with the command sequence in section 15 to launch SDES, set the Strix environment, verify connectivity, and execute the assessment.

**Important reminders**:

- Do **not** modify any file inside the `sdes/` directory. All steps use the existing build system and binaries as‑is.
- Do **not** run Strix in this current container; wait until you are on a VM with Docker as described.
- Do **not** expose, print, echo, or commit the `LLM_API_KEY` value. Keep it confined to the environment of the shell that runs Strix.
- The browser extension and mobile companion are **optional** for the Strix‑only assessment; they require being on the same machine (or via port forwarding) only if you wish to manually validate their connection. The core attack surface probed by Strix is the Web Enforcer on port 4721, which is accessible independently of those clients. 

You now have a complete, source‑code‑free preparation workflow to move from the restricted container to a proper Linux VM with Docker and run the Strix security assessment against SDES V3. Let me know if you need any further clarification or adjustments. 

