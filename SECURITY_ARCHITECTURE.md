# SDES V3 Security Architecture

## System Overview
SDES (Strict Discipline Enforcement System) V3 is a focus and productivity enforcement system consisting of:
- Desktop application (Tauri + React + TypeScript)
- Browser extension (Chrome/Manifest V3)
- Mobile companion app (Android)
- Local storage/database (SQLite)
- IPC mechanisms between components

## Components

### 1. Desktop Application (Primary)
- **Framework**: Tauri 2.0 with React 19, TypeScript, Vite
- **Language**: Rust (backend), TypeScript/JavaScript (frontend)
- **Window**: Single main window with custom frameless design
- **IPC**: Tauri command system (bidirectional communication between frontend and Rust backend)
- **Backend Services**:
  - Web Enforcer (Axum HTTP server on port 4721)
  - Guardian (focus enforcement and monitoring)
  - Database (SQLite via connection pool)
  - File scanner
  - Scheduler
  - Workspace snapshotter
  - AI integration (Groq API)
  - System tray integration

### 2. Browser Extension
- **Type**: Chrome/Edge Manifest V3 Service Worker
- **Function**: URL filtering and redirection to blocked pages
- **Communication**:
  - HTTP POST to `http://127.0.0.1:4721/api/check-url` (URL validation)
  - HTTP POST to `http://127.0.0.1:4721/api/extension-heartbeat` (status reporting)
  - WebSocket connection to `ws://127.0.0.1:4721/api/ws` (bidirectional ping-pong)
- **Storage**: Chrome local storage for toggle state

### 3. Mobile Companion App
- **Platform**: Android (Java/Kotlin)
- **Function**: Connects to desktop to enforce mobile-focused discipline
- **Communication**:
  - HTTPS GET to `http://<PC_IP>:4721/api/mobile-sync?is_active=true&task_name=MobileCompanion`
  - JavaScript bridge (`SDESNative`) for IP configuration and status reporting
- **Asset Loading**: Loads local web assets (appears to be a wrapper for web view)

### 4. Database
- **Type**: SQLite
- **Location**: Platform-specific app data directory (`~/Library/Application Support/SDES_V3` on macOS, `%APPDATA%\SDES_V3` on Windows, `~/.local/share/SDES_V3` on Linux)
- **Tables**:
  - `installed_apps`: Whitelisted/blacklisted applications
  - `schedules`: Focus schedules
  - `focus_logs`: Enforcement violations and score adjustments
  - `focus_sessions`: Active session state
  - `workspace_snapshots`: Captured workspace states
  - `system_settings`: Configuration including encrypted password hash
  - `schedule_permitted_apps`/`schedule_permitted_urls`: Per-schedule allowlists
  - `file_scan_reports`: File scanning results

### 5. AI Integration
- **Provider**: Groq API (llama-3.1-8b-instant model)
- **Usage**:
  - Schedule generation (`generate_ai_schedule` command)
  - Workspace assessment (`assess_workspace_with_ai` command)
- **Authentication**: API key stored in `system_settings` table (`groq_api_key` key)
- **Default Key**: Hardcoded default `"YOUR_GROQ_API_KEY"` (visible in binary)

## Trust Boundaries

### 1. Process Boundaries
- **Tauri Sandbox**: Frontend (React) runs in isolated Chromium context
- **Command Layer**: Tauri command invoke is the bridge between frontend and backend
- **Rust Backend**: Runs with user privileges (no elevation by default)
- **Web Enforcer Server**: Runs as separate Tokio task within the Tauri process

### 2. Data Boundaries
- **Database**: SQLite file protected by filesystem permissions
- **Configuration**: System settings stored in database (including password hash)
- **Secrets**: Groq API key stored in database (not encrypted at rest)
- **Password**: SHA-256 hash stored in `system_status.password_hash`

### 3. Network Boundaries
- **Loopback Interface**: Web enforcer binds to `0.0.0.0:4721` (all interfaces)
- **Browser Extension**: Communicates only with localhost:4721
- **Mobile Companion**: Communicates with desktop IP on port 4721
- **External API**: Outbound HTTPS to `api.groq.com`

### 4. Privilege Boundaries
- **Operating System**: Runs with user-level privileges
- **File Access**: Can read/write user-accessible files
- **Process Launch**: Can launch applications and open files/URLs
- **Autostart**: Can register for Windows startup (HKCU Run)
- **System Tray**: Can create system tray icon
- **Notifications**: Can display system notifications

## Attack Surfaces

### 1. Desktop Application Attack Surface
#### a. Tauri Command Interface
- **Exposed Commands**: ~40+ commands exposed via `invoke_handler`
- **Risk**: Malicious frontend could invoke dangerous commands if XSS achieved
- **High-Risk Commands**:
  - `launch_resource`: Can launch arbitrary executables/files
  - `cmd_capture_workspace`/`cmd_resume_workspace`: Workspace snapshot/restore
  - `start_file_scan`: Initiates filesystem scanning
  - `update_system_setting`: Modify system configuration
  - `change_password`/`verify_password`: Authentication bypass
  - `factory_reset`: Wipe all data

#### b. Web Enforcer Server (Port 4721)
- **Endpoints**:
  - `GET /health` (no auth)
  - `POST /api/check-url` (URL validation)
  - `POST /api/extension-heartbeat` (status reporting)
  - `GET /api/mobile-sync` (mobile companion sync)
  - `GET /api/ws` (WebSocket)
  - `POST /api/check-url` (primary enforcement)
- **Risk**: 
  - No authentication on any endpoints
  - Rate limiting not implemented
  - Input validation may be bypassable
  - Bind to all interfaces (`0.0.0.0`) exposes to LAN if firewall not configured

#### c. Database
- **Location**: User-writable directory
- **Risk**:
  - SQL injection possible if queries not properly parameterized (appears to use rusqlite parameters)
  - Direct file access could allow database theft/tampering
  - No encryption at rest

#### d. AI Integration
- **Risk**:
  - Hardcoded default API key (`YOUR_GROQ_API_KEY`)
  - API key stored in database (plaintext relative to access)
  - Potential for key extraction from binary or database
  - Prompt injection possible in AI prompts (though structured)

#### e. File System Operations
- **Risk**:
  - Workspace snapshot captures and restores arbitrary file paths
  - File scanner can read arbitrary directories
  - Launching applications via stored paths could be hijacked

### 2. Browser Extension Attack Surface
#### a. Content Scripts/Service Worker
- **Risk**:
  - Manifest V3 reduces risk but service worker still present
  - Message passing from web pages (`chrome.runtime.onMessage`)
  - External connections limited to localhost:4721

#### b. Blocked Page
- **Risk**:
  - `blocked.html` receives URL and reason via query parameters
  - Uses `textContent` to set values (XSS-safe if implemented correctly)
  - No apparent injection points in blocked.js

#### c. Permissions
- **Manifest Permissions**:
  - `tabs`, `webNavigation`, `webRequest`, `storage`, `<all_urls>`
  - Host permission for `<all_urls>` enables URL interception

### 3. Mobile Companion Attack Surface
#### a. Network Communication
- **Risk**:
  - Plain HTTP (not HTTPS) to desktop
  - No authentication or encryption
  - IP address configured via QR code or manual entry
  - Susceptible to MITM on local network

#### b. JavaScript Bridge
- **Risk**:
  - `SDESNative` interface exposed to web view
  - Web view loads local assets (reduced risk if assets not tampered)

#### d. Web View
- **Risk**:
  - Loads local `index.html` from assets
  - If assets controllable, could lead to XSS
  - JavaScript enabled, but no apparent external resource loading

### 4. Communication Channels
#### a. Desktop ↔ Extension
- **Channels**:
  - HTTP: Extension → Desktop (check-url, heartbeat)
  - WebSocket: Bidirectional ping-pong
- **Risk**:
  - No authentication or message integrity
  - Replay attacks possible
  - Extension trust based solely on network location

#### b. Desktop ↔ Mobile
- **Channel**:
  - HTTP: Mobile → Desktop (sync endpoint)
- **Risk**:
  - No authentication
  - No encryption
  - IP spoofing possible on LAN

#### c. Extension ↔ Backend (Indirect)
- **Risk**:
  - Extension trusts any service responding on localhost:4721
  - Malicious local software could impersonate SDES

## Data Flows

### 1. Focus Enforcement Flow
1. User activates focus session via desktop UI
2. Desktop sets `focus_sessions.is_active = 1` in database
3. Browser extension periodically sends heartbeat to desktop
4. When user navigates to URL:
   - Extension checks if URL is allowed (search engines, new tabs)
   - If not, extension POSTs to `/api/check-url` with URL
   - Desktop validates against current schedule's permitted URLs
   - If not permitted, returns `{allowed: false}`
   - Extension redirects to `blocked.html` with reason
5. Violation logged to `focus_logs` and focus score decremented

### 2. Authentication Flow
1. User sets password via Settings UI
2. Desktop hashes password with SHA-256 and stores in `system_status.password_hash`
3. On verify:
   - Desktop reads hash from database
   - Compares SHA-256 of input with stored hash
   - If no hash set, authentication is bypassed (lock open)

### 3. Workspace Snapshot Flow
1. User triggers workspace capture (manual or on close)
2. Desktop enumerates:
   - Visible window titles (extract URLs, folders, apps)
   - Running processes (executables, command args)
3. Snapshot saved as JSON in `workspace_snapshots` table
4. On restore:
   - Desktop loads snapshot JSON
   - Launches applications, opens folders, opens URLs via OS handlers

### 4. Mobile Companion Flow
1. Mobile app configured with desktop IP (via QR/manual)
2. Mobile periodically polls `/api/mobile-sync` with device status
3. Desktop tracks last ping time (<15s = connected)
4. Focus sessions require mobile connection to start
5. Mobile app displays focus status from desktop response

### 5. AI Integration Flow
1. User requests AI schedule generation or workspace assessment
2. Desktop reads Groq API key from database (uses default if unset)
3. Desktop constructs prompt with user data
4. Desktop makes HTTPS POST to `api.groq.com/openai/v1/chat/completions`
5. Receives JSON response, returns to frontend
6. Frontend displays AI-generated schedule/assessment

## Authentication Boundaries

### 1. Primary Authentication
- **Mechanism**: Password hash (SHA-256) in database
- **Scope**: Protects sensitive operations and settings
- **Weaknesses**:
  - SHA-256 is fast (no work factor) - vulnerable to brute force
  - No salt used (same password always yields same hash)
  - Default state: No password = authentication disabled
  - Password can be changed without knowing current password (if UI accessible)

### 2. Component Authentication
- **Desktop ↔ Extension**: None (trusts localhost)
- **Desktop ↔ Mobile**: None (trusts IP:port)
- **Extension ↔ Desktop**: None (trusts any HTTP responder)
- **Mobile ↔ Desktop**: None (trusts any HTTP responder)

### 3. Service Authentication
- **Groq API**: API key stored in database
- **No other external services authenticated**

## Privileged Operations

### 1. High-Privilege Commands (via Tauri)
- `launch_resource`: Launch arbitrary executables/files
- `cmd_capture_workspace`: Capture and persist workspace state
- `cmd_resume_workspace`: Restore workspace (launch apps/files)
- `start_file_scan`: Initiate recursive filesystem scan
- `update_system_setting`: Modify any system setting
- `change_password`: Modify authentication secret
- `verify_password`: Authentication gate
- `factory_reset`: Delete all application data
- `set_block_allowlist`: Modify per-schedule allowlists
- `export_productivity_report`: Generate and save reports to disk

### 2. System-Level Privileges
- **Autostart Registration**: Add to Windows HKCU Run
- **System Tray**: Create persistent background icon
- **Notifications**: Display toast notifications
- **File System**: Read/write user-accessible directories
- **Process Enumeration**: List running processes
- **Window Management**: Query window titles and properties
- **Network**: Bind to TCP ports (4721) and make external HTTPS requests

## Proposed Security-Testing Plan

### Phase 1: Information Gathering
- [ ] Map all exposed Tauri commands and their parameters
- [ ] Document all database tables and sensitive columns
- [ ] Identify all network listeners (TCP/UDP) and their interfaces
- [ ] List all file system access paths (read/write)
- [ ] Catalog all external API endpoints contacted
- [ ] Review all plugin capabilities and permissions

### Phase 2: Vulnerability Assessment
#### A. Authentication & Authorization
- [ ] Test password bypass techniques (empty hash, timing attacks)
- [ ] Test password hash extraction from memory/database
- [ ] Test privilege escalation via command invocation
- [ ] Test authentication bypass for sensitive operations

#### B. Input Validation & Injection
- [ ] Test SQL injection in all database queries
- [ ] Test command injection in `launch_resource` and similar
- [ ] Test path traversal in file operations
- [ ] Test XSS in frontend (particularly in chart component)
- [ ] Test XXE/XML injection in any XML parsing
- [ ] Test JSON injection in API requests/responses

#### C. Network Security
- [ ] Test Web enforcer server for:
  - [ ] Authentication bypass
  - [ ] Rate limiting absence
  - [ ] Input validation flaws (URL, JSON, etc.)
  - [ ] Buffer overflows (if using unsafe Rust)
  - [ ] Replay attacks on heartbeat/WebSocket
  - [ ] Man-in-the-middle on LAN (if applicable)
- [ ] Test mobile companion protocol for:
  - [ ] Authentication absence
  - [ ] Traffic interception/modification
  - [ ] IP spoofing susceptibility
- [ ] Test browser extension for:
  - [ ] Content security policy bypass
  - [ ] Message passing abuse
  - [ ] Overly broad host permissions

#### D. Cryptographic Weaknesses
- [ ] Test password hashing (SHA-256 without salt)
- [ ] Test API key storage (plaintext in database)
- [ ] Test default API key exposure
- [ ] Test any random number generation for predictability

#### E. Logic Flaws
- [ ] Test focus session state manipulation
- [ ] Test schedule permit/block logic bypass
- [ ] Test workspace snapshot tampering leading to arbitrary code execution
- [ ] Test file scanner bypass or misuse
- [ ] Test AI prompt injection possibilities
- [ ] Test race conditions in concurrent operations

#### F. Supply Chain & Binary Safety
- [ ] Check for hardcoded secrets in binary
- [ ] Review dependencies for known vulnerabilities
- [ ] Check build process for security issues
- [ ] Verify code signing (if applicable)

### Phase 3: Exploit Development
- [ ] Develop proof-of-concept exploits for:
  - [ ] Remote code execution via command injection
  - [ ] Authentication bypass to access privileged functions
  - [ ] Data exfiltration via database access
  - [ ] Privilege escalation via workflow manipulation
  - [ ] Denial of service via resource exhaustion
  - [ ] Manipulation of focus enforcement logic
- [ ] Create attack chains demonstrating real-world impact

### Phase 4: Reporting & Remediation
- [ ] Document all findings with severity ratings
- [ ] Provide proof-of-concept code for each exploit
- [ ] Recommend fixes prioritized by risk
- [ ] Verify fixes with regression testing
- [ ] Provide security hardening recommendations

## Immediate Security Concerns (Based on Code Review)

### 1. Critical
- **Hardcoded Default API Key**: `YOUR_GROQ_API_KEY` visible in binary and source
- **No Authentication on Local Services**: Web enforcer listens on all interfaces without auth
- **Weak Password Hashing**: SHA-256 without salt or work factor

### 2. High
- **Command Injection Potential**: `launch_resource` executes user-controlled strings
- **Plaintext Secrets**: API keys and potentially other secrets stored plaintext in DB
- **Missing Input Validation**: Several endpoints lack comprehensive validation
- **No Transport Encryption**: HTTP used for mobile companion and extension communications (though localhost)

### 3. Medium
- **Database Encryption**: No encryption at rest for sensitive data
- **Memory Safety**: Potential issues in unsafe Rust blocks (need audit)
- **Logging Sensitive Data**: Potential logging of passwords or secrets
- **Default Permissive Posture**: No password = system unlocked

### 4. Low
- **Frontend XSS**: Limited attack surface but needs review
- **Extension Permissions**: Manifest V3 is restrictive but still broad host permissions
- **Information Leakage**: Error messages may reveal internal details

## Conclusion
SDES V3 implements a sophisticated focus enforcement system with multiple components and trust boundaries. However, several critical security issues exist that could allow an attacker to:
1. Execute arbitrary code on the user's system
2. Bypass authentication and access privileged functions
3. Exfiltrate sensitive data from the database
4. Manipulate the focus enforcement logic
5. Use the system as a pivot for lateral movement on local networks

The most critical issues are the lack of authentication on locally exposed services, weak password storage, and potential command injection vectors. These should be addressed immediately in any security-hardened release.

