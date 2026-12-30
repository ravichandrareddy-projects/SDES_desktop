# SDOES Focus Guardian Extension Deployment & Testing Guide

This guide details how to load, configure, test, and distribute the **SDOES Focus Guardian (Manifest V3)** companion browser extension.

---

## 1. Prerequisites
- **Google Chrome** (or any Chromium-based browser like Microsoft Edge, Brave, or Opera).
- The **SDOES V3 Desktop App** running locally. The app hosts a local enforcement server at `http://127.0.0.1:4721`.

---

## 2. Developer Mode Deployment (Testing & Development)

To load the extension locally for testing and development:

1. Open Google Chrome.
2. In the URL address bar, enter:
   ```text
   chrome://extensions/
   ```
3. Toggle the **Developer mode** switch in the top-right corner to **ON**.
4. Click the **Load unpacked** button in the top-left menu.
5. In the **SDOES V3 Desktop App**, click **Open Extension Folder** (in Onboarding Step 4) or select your extracted `sdes-browser-extension` folder directly:
   ```text
   <repo-or-install-dir>/sdes-browser-extension
   ```
6. The extension is now active and running!

---

## 3. Testing Integration with the SDOES V3 Desktop App

### Test 1: Empty and Internal Pages (Pass-Through)
- **Action**: Open a new blank tab, go to `about:blank`, or open `chrome://settings`.
- **Expected Outcome**: The extension does nothing. No background network requests are fired, and the page loads instantly.

### Test 2: Unrestricted Browsing (No Focus Session Active)
- **Action**: Keep the SDOES Desktop App open, but ensure no focus session is active. Visit any website (e.g., `youtube.com`).
- **Expected Outcome**: The local server evaluates the request, allows it, and you can browse freely.

### Test 3: Enforcement Block (Active Focus Session)
- **Action**: Start a focus session in the desktop app. Navigate to a blocked website (e.g., `facebook.com` or `youtube.com`).
- **Expected Outcome**: The extension intercepts the navigation, queries the local server, receives `allowed: false`, and redirects the tab to the high-end Cyberpunk warning page (`blocked.html`).

### Test 4: Offline Resilience (Graceful Degradation)
- **Action**: Close the SDOES Desktop App completely (terminating the local port `4721` server). Attempt to browse any site.
- **Expected Outcome**: The extension background fetch times out in 1 second, defaults to allowing traffic, and the site loads normally.

---

## 4. Production Packaging & Distribution

When you are ready to share or deploy the extension to production environments:

### Option A: Manual Loading (Developer Mode ZIP)
1. Compress the contents of the `sdes-browser-extension` folder into a single ZIP file.
2. Users can download this zip, extract it, and use **Load unpacked** in Developer mode to install it.

### Option B: Publish to the Chrome Web Store
1. Compress the directory into a `.zip` file.
2. Register for a developer account at the [Chrome Web Store Developer Console](https://chrome.google.com/webstore/devconsole).
3. Click **New Item**, upload the ZIP file, and fill out the metadata.
4. Submit the extension for review. Once approved, users can install it directly from the Chrome Web Store.

---

## 5. Free Hosting & Distribution via GitHub

Hosting your extension on GitHub is a free, popular method for sharing it with your team or users without paying developer fees. Here are the three best ways to set this up:

### Method A: GitHub Releases (Recommended for simplicity)
This approach allows users to download a pre-packaged version of the extension directly from your repository's release page.

1. **Prepare the Package**: Select `manifest.json`, `background.js`, `blocked.html`, and `blocked.css` inside the `sdes-browser-extension` folder, and compress them into a `.zip` file (e.g., `sdes-focus-guardian.zip`).
2. **Upload to GitHub**:
   - Go to your GitHub repository page.
   - Click on **Releases** (on the right-hand sidebar) -> **Draft a new release**.
   - Set a version tag (e.g., `v1.0.0`).
   - Drag and drop your `sdes-focus-guardian.zip` file into the **Attach binaries...** box at the bottom.
   - Click **Publish release**.
3. **User Installation**:
   - Direct your users to the repository's **Releases** page.
   - Instruct them to download the ZIP file, extract it to a permanent folder on their computer, and load it into Chrome via the **Load unpacked** button under `chrome://extensions/`.

### Method B: Git Clone & Live Reload (Best for active developers)
This method allows users to keep the extension updated simply by pulling updates from the repository.

1. **Push to GitHub**: Push the entire `sdes-browser-extension` folder to a public or private GitHub repository.
2. **User Installation**:
   - Instruct users to clone the repository to their local machine:
     ```bash
     git clone https://github.com/your-username/your-repo-name.git
     ```
   - In Chrome (`chrome://extensions/`), click **Load unpacked** and select the folder they cloned.
3. **Updating the Extension**:
   - When you publish an update, the user runs:
     ```bash
     git pull
     ```
   - They click the **Reload icon** (circular arrow) on the extension card in Chrome. The updates take effect instantly without needing to reinstall.

### Method C: Auto-Updates with GitHub Pages (Advanced)
You can configure Chrome to auto-update the extension by hosting a release manifest file on GitHub Pages.

1. **Add Update URL to Manifest**: Add an `update_url` field to your `manifest.json` pointing to your hosted XML file:
   ```json
   {
     "manifest_version": 3,
     "name": "SDOES Focus Guardian",
     "version": "1.0.0",
     "update_url": "https://your-username.github.io/your-repo-name/update.xml",
     ...
   }
   ```
2. **Create the update.xml File**: Add an XML file in your repository:
   ```xml
   <?xml version='1.0' encoding='UTF-8'?>
   <gupdate xmlns='http://www.google.com/update2/response' protocol='2.0'>
     <app appid="YOUR_EXTENSION_ID_FROM_CHROME">
       <updatecheck codebase="https://your-username.github.io/your-repo-name/sdes-focus-guardian.crx" version="1.0.0" />
     </app>
   </gupdate>
   ```
3. **Enable GitHub Pages**:
   - Go to your GitHub repository **Settings** -> **Pages**.
   - Under **Build and deployment**, select your branch (e.g., `main`) and folder (`/root`), then click **Save**.
4. **Deploy Updates**:
   - To release an update, package your extension as a `.crx` file, rename it, and upload it along with the updated version number in `update.xml` to your repository.
   - Chrome will periodically check the hosted `update.xml` and automatically download and install new versions.


## Required setting: Allow in Incognito (v1.1.0+)

SDOES only trusts a browser when the extension can also see incognito windows.

- **Chrome / Edge / Brave:** Extensions → SDOES Focus Guardian → Details → turn on **Allow in Incognito** (Edge: "Allow in InPrivate").
- If it's off, SDOES closes the browser during focus blocks (the popup shows a yellow warning).

## Firefox build

Firefox uses a different background setup. To load it:
1. Copy this folder, rename `manifest.firefox.json` to `manifest.json` (replacing the Chrome one).
2. Firefox → `about:debugging` → This Firefox → Load Temporary Add-on → pick `manifest.json`.
3. Extensions → SDOES → **Run in Private Windows: Allow**.

## If the desktop app is closed during a focus block

The extension remembers when the current block ends and keeps blocking non-allowed sites until then.
