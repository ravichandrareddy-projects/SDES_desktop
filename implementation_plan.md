# Strict Mobile Connectivity Enforcement and Pairing UI

The goal is to fix the current mobile compilation error and introduce a strict heartbeat-based enforcement system. The desktop app will actively track if the Android app is connected, prevent focus sessions if it is not, and provide an easy QR-code-based pairing UI in the sidebar.

## User Review Required

> [!WARNING]
> This change introduces a strict requirement: **You will not be able to start a Focus Session on the PC unless the Mobile App is currently connected and actively communicating with the PC.** 
> Are you okay with this strict blocking behavior?

> [!TIP]  
> We will add a QR Code generator to the sidebar. To connect the mobile app, you simply click the "Mobile Status" indicator on the PC, scan the QR code with your phone (or enter the IP manually), and the system will instantly link.

## Proposed Changes

---

### Mobile App (Android)

#### [MODIFY] `NetworkPoller.kt`
- **Fix Syntax Error**: Update the `pollServer` and `handleOffline` methods to correctly use `suspend` Coroutine functions, fixing the current Gradle build failure.

---

### Backend (Rust / Tauri)

#### [MODIFY] `src-tauri/src/web_enforcer.rs`
- Add a global atomic variable `LAST_MOBILE_SYNC_MS` to track the heartbeat timestamp.
- Update `mobile_sync` endpoint to refresh this timestamp every time the mobile app pings the PC.

#### [MODIFY] `src-tauri/src/commands.rs`
- Add a command `is_mobile_connected` that returns true if the mobile app has pinged within the last 15 seconds.
- Modify `start_focus_session` to strictly deny starting a session if `is_mobile_connected` returns false.
- Add a command `get_local_ip` utilizing the `local-ip-address` crate to fetch the PC's local network IP.

#### [MODIFY] `src-tauri/src/lib.rs`
- Register the new `is_mobile_connected` and `get_local_ip` Tauri commands so the frontend can call them.

---

### Frontend (React)

#### [NEW] `npm install qrcode.react`
- Install a lightweight React library to generate QR codes on the fly.

#### [MODIFY] `src/lib/tauriApi.ts`
- Expose the new Tauri commands `checkMobileConnection` and `getLocalIp` to the frontend.

#### [MODIFY] `src/layouts/MainLayout.tsx`
- Add a new "Mobile Link" status indicator in the Guardian Shell sidebar section. It will display a live green pulsing dot if connected, and a red dot if disconnected.
- Make the status indicator clickable to open a pairing Modal.

#### [NEW] `src/components/MobilePairingModal.tsx`
- Create a new floating modal that calls `getLocalIp` and displays a large QR code containing the PC's IP address. This makes pairing seamless.

#### [MODIFY] `src/views/PlannerView.tsx` & `src/components/AssessmentModal.tsx`
- Intercept the "Start Session" button click. 
- If the mobile app is not connected, flash a strict warning (e.g. "Strict Mode Active: Mobile app must be connected to start a session.") and block the action.

## Verification Plan

### Automated Tests
- N/A

### Manual Verification
- Compile the Android application successfully via Gradle.
- Verify the sidebar shows "Disconnected" initially.
- Open the QR code modal and ensure it renders the correct local IP.
- Attempt to start a focus session and verify it is strictly blocked.
- (Once the mobile app runs on the phone) Verify the sidebar turns "Connected" and starting a session is allowed.
