document.addEventListener("DOMContentLoaded", () => {
  const toggle = document.getElementById("active-toggle");
  const badge = document.getElementById("status-badge");
  const incogEl = document.getElementById("incognito-status");
  const linkEl = document.getElementById("desktop-status");

  function updateUI(isActive) {
    if (!badge) return;
    if (isActive) {
      badge.textContent = "Active";
      badge.className = "status-badge active";
    } else {
      badge.textContent = "Paused";
      badge.className = "status-badge inactive";
    }
  }

  chrome.storage.local.get({ active: true }, (result) => {
    const active = Boolean(result.active);
    if (toggle) toggle.checked = active;
    updateUI(active);
  });

  if (toggle) {
    toggle.addEventListener("change", () => {
      const isActive = Boolean(toggle.checked);
      chrome.storage.local.set({ active: isActive }, () => {
        updateUI(isActive);
        try {
          chrome.runtime.sendMessage({ action: "toggleActive", active: isActive }, () => {
            void chrome.runtime.lastError;
          });
        } catch (_) {}
      });
    });
  }

  function checkIncognito() {
    if (!incogEl) return;
    const setStatus = (allowed) => {
      incogEl.textContent = allowed
        ? "Incognito / Private windows: protected"
        : 'Turn on "Allow in Incognito" (Extensions → SDOES → Details) so private windows are guarded.';
      incogEl.className = allowed ? "note ok" : "note warn";
    };
    try {
      const maybePromise = chrome.extension?.isAllowedIncognitoAccess?.();
      if (maybePromise && typeof maybePromise.then === "function") {
        maybePromise.then(setStatus).catch(() => setStatus(false));
      } else {
        chrome.extension.isAllowedIncognitoAccess((allowed) => setStatus(Boolean(allowed)));
      }
    } catch (_) {
      setStatus(false);
    }
  }

  async function checkDesktopHealth() {
    if (!linkEl) return;
    try {
      const controller = new AbortController();
      const t = setTimeout(() => controller.abort(), 1200);
      const r = await fetch("http://127.0.0.1:4721/health", {
        signal: controller.signal,
      });
      clearTimeout(t);
      linkEl.textContent = r.ok ? "Desktop app: connected (port 4721)" : "Desktop app: unexpected response";
      linkEl.className = r.ok ? "note ok" : "note warn";
    } catch (_) {
      linkEl.textContent = "Desktop app: offline (open SDOES V3 to sync focus rules)";
      linkEl.className = "note warn";
    }
  }

  checkIncognito();
  checkDesktopHealth();
});
