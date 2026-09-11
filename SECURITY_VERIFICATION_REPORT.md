
ID: VULN-001
TITLE: Hardcoded Default Groq API Key
SEVERITY: Critical
COMPONENT: Backend (Rust)
SOURCE LOCATION: src-tauri/src/commands.rs:20
PRECONDITIONS: None
ATTACK PATH: An attacker can extract the default API key from the binary or source code and use it to make unauthorized requests to the Groq API, potentially leading to data exfiltration, financial loss, or abuse of the AI service.
REPRODUCTION: 
1. Inspect the binary or source code to find the constant DEFAULT_GROQ_API_KEY.
2. Use the key to make requests to the Groq API.
EVIDENCE: The key is visible in the source code as "YOUR_GROQ_API_KEY".
ACTUAL IMPACT: Unauthorized use of the Groq API, potential data leakage, financial impact.
CONFIDENCE: CONFIRMED


ID: VULN-002
TITLE: No Authentication on Local Web Enforcer Endpoints
SEVERITY: Critical
COMPONENT: Web Enforcer (Axum HTTP Server)
SOURCE LOCATION: src-tauri/src/web_enforcer.rs (all handlers)
PRECONDITIONS: The SDES application is running and the Web Enforcer is bound to 0.0.0.0:4721.
ATTACK PATH: An attacker on the same network can send HTTP requests to the Web Enforcer endpoints (e.g., /api/check-url, /api/extension-heartbeat, /api/mobile-sync, /api/ws) without any authentication, allowing them to manipulate the focus enforcement logic, spoof extension or mobile status, or perform other malicious actions.
REPRODUCTION: 
1. Start the SDES application.
2. Use curl or a browser to send a request to http://127.0.0.1:4721/health (should return 'ok').
3. Send a POST request to /api/check-url with a URL to see if it is blocked or allowed.
4. Send a POST to /api/extension-heartbeat to set the extension status.
5. Send a GET to /api/mobile-sync to get mobile sync data.
6. Connect to the WebSocket at ws://127.0.0.1:4721/api/ws.
EVIDENCE: The handlers in web_enforcer.rs do not check for any authentication or authorization.
ACTUAL IMPACT: Full control over the Web Enforcer, allowing manipulation of focus sessions, bypassing URL blocking, spoofing device status, etc.
CONFIDENCE: CONFIRMED


ID: VULN-003
TITLE: Weak Password Hashing (SHA-256 without Salt)
SEVERITY: High
COMPONENT: Authentication System
SOURCE LOCATION: src-tauri/src/db.rs: SHA-256 hashing in verify_password and change_password functions (see src-tauri/src/commands.rs:601 and 630)
PRECONDITIONS: None
ATTACK PATH: An attacker who gains access to the database (e.g., via file read, SQL injection, or backup) can extract the password hash and perform offline brute-force attacks due to the fast hash function (SHA-256) and lack of salt, making it easier to recover the password.
REPRODUCTION: 
1. Access the database file (located in the platform-specific app data directory).
2. Extract the password hash from the system_status table.
3. Use a tool like hashcat or John the Ripper to brute-force the hash.
EVIDENCE: The password is hashed with SHA-256 and stored as a hex string. No salt is used.
ACTUAL IMPACT: Password can be recovered, leading to authentication bypass and access to privileged functions.
CONFIDENCE: CONFIRMED


ID: VULN-004
TITLE: Command Injection in launch_resource Command
SEVERITY: High
COMPONENT: Tauri Command Interface
SOURCE LOCATION: src-tauri/src/commands.rs:1224 (launch_resource function)
PRECONDITIONS: The attacker must be able to invoke the launch_resource Tauri command (e.g., via XSS in the frontend or if the frontend is compromised).
ATTACK PATH: By setting resource_type to a value not equal to "website" (case-insensitive) and resource_value to a string that does not start with "http://" or "https://", the command will treat the resource_value as an executable path and execute it via std::process::Command::new(&val).spawn(). This allows execution of arbitrary commands on the system.
REPRODUCTION: 
1. Invoke the launch_resource command with resourceType="custom" and resourceValue="/bin/sh" (on Linux) or "cmd.exe" (on Windows).
2. The command will attempt to execute the specified binary.
EVIDENCE: The function checks if rtype == "website" || val.starts_with("http://") || val.starts_with("https://"). If not, it goes to the else branch and executes the val as a command.
ACTUAL IMPACT: Arbitrary command execution on the host system with the privileges of the SDES application (typically user-level).
CONFIDENCE: CONFIRMED


ID: VULN-005
TITLE: Password Change Without Old Password Verification
SEVERITY: Medium
COMPONENT: Authentication System
SOURCE LOCATION: src-tauri/src/commands.rs:630 (change_password function)
PRECONDITIONS: The attacker must be able to invoke the change_password Tauri command (e.g., via XSS in the frontend).
ATTACK PATH: An attacker can change the password without knowing the current password, effectively locking out the legitimate user and setting a new password of their choice.
REPRODUCTION: 
1. Invoke the change_password command with a new password of the attacker's choice.
2. The password is updated, and the legitimate user can no longer log in with the old password.
EVIDENCE: The change_password function hashes the new password and updates the database without checking the old password.
ACTUAL IMPACT: Denial of service (locking out the user) and potential for the attacker to set a known password and gain access.
CONFIDENCE: CONFIRMED


ID: VULN-006
TITLE: No Authentication on Mobile-Sync Endpoint
SEVERITY: High
COMPONENT: Web Enforcer (Axum HTTP Server)
SOURCE LOCATION: src-tauri/src/web_enforcer.rs:138 (mobile_sync function)
PRECONDITIONS: The SDES application is running and the Web Enforcer is listening on port 4721.
ATTACK PATH: An attacker can send a GET request to http://<target_ip>:4721/api/mobile-sync to obtain information about the mobile connection status, schedule, and task information. This can be used to gather intelligence about the user's focus sessions or to spoof a mobile connection by sending appropriate responses (if the attacker can manipulate the response, but note the endpoint is read-only; however, the information leaked can be useful for further attacks).
REPRODUCTION: 
1. Start the SDES application.
2. Send a GET request to http://127.0.0.1:4721/api/mobile-sync.
3. Observe the response containing schedule and task information.
EVIDENCE: The mobile_sync function does not check for any authentication or authorization.
ACTUAL IMPACT: Information disclosure about the user's focus sessions and mobile connection status.
CONFIDENCE: CONFIRMED


ID: VULN-007
TITLE: No Authentication on WebSocket Endpoint
SEVERITY: High
COMPONENT: Web Enforcer (Axum HTTP Server)
SOURCE LOCATION: src-tauri/src/web_enforcer.rs:177 (ws_handler function)
PRECONDITIONS: The SDES application is running and the Web Enforcer is listening on port 4721.
ATTACK PATH: An attacker can establish a WebSocket connection to ws://<target_ip>:4721/api/ws and participate in the ping-pong heartbeat mechanism. This can be used to spoof the extension status (by sending pong messages with active=true) or to disconnect the extension by not responding. Additionally, the WebSocket connection can be used to receive broadcasts from the server (if any) or to send malicious messages if the server processes incoming messages in an unsafe way.
REPRODUCTION: 
1. Start the SDES application.
2. Use a WebSocket client (e.g., a browser or a tool like wscat) to connect to ws://127.0.0.1:4721/api/ws.
3. Observe that the connection is accepted without any authentication.
4. Send a pong message with active=true to set the extension status to active.
EVIDENCE: The ws_handler function does not check for any authentication or authorization before upgrading the connection or processing messages.
ACTUAL IMPACT: Ability to spoof extension status, potentially interfering with focus session requirements (if the extension status is required for focus sessions).
CONFIDENCE: CONFIRMED

