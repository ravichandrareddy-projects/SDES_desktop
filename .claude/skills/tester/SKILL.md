---
name: tester
description: Test the SDES V3 desktop application and browser extension - validate functionality, verify extension integration, and ensure the real app works end-to-end
license: Apache-2.0
metadata:
  author: usestrix
  homepage: https://github.com/usestrix/strix
---

# Test SDES V3 Desktop and Browser Extension

This skill validates the SDES V3 desktop application and browser extension work correctly end-to-end.

## Quick Test Commands

### Test Desktop App Launch
```bash
# Launch the SDES desktop app
cd /home/valtooy/sdes && pnpm tauri dev
```

### Test Browser Extension
```bash
# Load the extension in a browser
cd /home/valtooy/sdes/main_website && pnpm install && pnpm run dev
```

### Run Integration Tests
```bash
# Check if Tauri is set up
cd /home/valtooy/sdes && pnpm tauri info

# Build the extension
cd /home/valtooy/sdes/sdes-browser-extension && ls -la
```

## What This Tests

### Desktop Application
- [ ] App launches without errors
- [ ] System tray integration works
- [ ] Window controls (minimize, maximize, close)
- [ ] Focus session start/stop
- [ ] System discovery (application scanning)
- [ ] Database initialization
- [ ] Health monitoring
- [ ] Mobile companion pairing
- [ ] Extension status detection

### Browser Extension
- [ ] Extension loads in browser
- [ ] Extension connects to desktop app
- [ ] URL allowlist/blocking works
- [ ] Extension status indicator shows correctly
- [ ] Communication between extension and desktop

## Test Scenarios

### 1. Basic Functionality Test
```bash
cd /home/valtooy/sdes
# Start the app
pnpm tauri dev &
# Wait for app to load
# Verify dashboard shows all systems operational
# Check extension status
# Test focus session start
```

### 2. Extension Integration Test
```bash
# In the main_website directory
pnpm install
# Build and load extension
# Verify extension connects to desktop
# Test URL blocking/enforcement
```

### 3. Mobile Companion Test
```bash
# Verify mobile companion can pair
# Check QR code generation
# Test mobile sync endpoints
```

### 4. Edge Cases
- [ ] App with no database
- [ ] Extension with no desktop connection
- [ ] Settings changes persist
- [ ] Auto-update check works
- [ ] Password lock overlay works
- [ ] Window resize handles work

## Commands

### `st test:desktop`
Launches the SDES desktop app in development mode and validates basic functionality.

### `st test:extension`
Builds and validates the browser extension integration.

### `st test:full`
Runs the complete test suite for both desktop and extension.

## Verification

After running tests, check:
- No JavaScript errors in console
- All navigation items work
- Telemetry data flows correctly
- Database operations complete without errors
- Extension connects to desktop app
- Focus sessions can start and stop
- System discovery finds applications