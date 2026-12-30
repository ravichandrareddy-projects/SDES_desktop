// SDOES Focus Guardian Background Enforcer (MV3 Chrome / Edge / Brave + Firefox)

const ENFORCER_HTTP = "http://127.0.0.1:4721";
const ENFORCER_WS = "ws://127.0.0.1:4721/api/ws";
const KEEPALIVE_ALARM = "sdes-keepalive";
const CHECK_DEDUP_MS = 450;

const recentUrlChecks = new Map();
let socket = null;
let reconnectTimer = null;

const ALLOWED_GOOGLE_HOSTS = new Set([
  "google.com",
  "google.co.in",
  "google.co.uk",
  "google.ca",
  "google.de",
  "google.fr",
  "google.co.jp",
  "google.com.au",
]);

function isSearchHostname(hostname) {
  return (
    ALLOWED_GOOGLE_HOSTS.has(hostname) ||
    hostname === "bing.com" ||
    hostname === "ntp.msn.com" ||
    hostname === "duckduckgo.com" ||
    hostname === "search.brave.com"
  );
}

function isAllowedNewUrl(url) {
  if (!url) return true;
  const lower = url.trim().toLowerCase();

  if (
    lower === "about:blank" ||
    lower === "about:newtab" ||
    lower === "about:home" ||
    lower.startsWith("chrome://") ||
    lower.startsWith("chrome-search://") ||
    lower.startsWith("chrome-extension://") ||
    lower.startsWith("edge://") ||
    lower.startsWith("brave://") ||
    lower.startsWith("moz-extension://") ||
    lower.startsWith("about:")
  ) {
    return true;
  }

  let u;
  try {
    u = new URL(url);
  } catch (_) {
    return false;
  }

  const hostname = u.hostname.replace(/^www\./, "").toLowerCase();

  // Never block loopback dev servers owned by the user
  if (
    hostname === "127.0.0.1" ||
    hostname === "::1" ||
    hostname === "[::1]" ||
    hostname === "localhost" ||
    hostname.endsWith(".localhost")
  ) {
    return true;
  }

  // Allow plain search-engine home/search pages (still check image/video search tabs)
  const mediaTab =
    /[?&](tbm=(vid|isch)|udm=(2|7)|ia=(videos|images))\b/.test(lower) ||
    u.pathname.startsWith("/images") ||
    u.pathname.startsWith("/videos");
  if (isSearchHostname(hostname) && !mediaTab) {
    if (
      u.pathname === "/" ||
      u.pathname === "" ||
      u.pathname.includes("newtab") ||
      u.pathname.includes("spartan/ntp") ||
      u.pathname.startsWith("/search") ||
      u.pathname.startsWith("/webhp") ||
      u.pathname.startsWith("/hp/")
    ) {
      return true;
    }
  }

  return false;
}

// Cap excessive empty tabs (> 3) only during an active focus block
async function enforceEmptyTabsLimit() {
  try {
    const state = await chrome.storage.local.get({ active: true, focusUntilMs: 0 });
    if (!state.active || !state.focusUntilMs || Date.now() >= state.focusUntilMs) {
      return;
    }
    const tabs = await chrome.tabs.query({});
    const emptyTabs = tabs.filter((tab) => {
      const url = tab.url ? tab.url.toLowerCase() : "";
      return (
        !url ||
        url === "about:blank" ||
        url === "about:newtab" ||
        url.startsWith("chrome://newtab") ||
        url.startsWith("chrome://new-tab-page") ||
        url.startsWith("edge://newtab") ||
        url.startsWith("chrome-search://")
      );
    });

    if (emptyTabs.length > 3) {
      emptyTabs.sort((a, b) => b.id - a.id);
      const toClose = emptyTabs.slice(3);
      for (const tab of toClose) {
        await chrome.tabs.remove(tab.id).catch(() => {});
      }
    }
  } catch (err) {
    console.error("Error enforcing empty tabs limit:", err);
  }
}

async function checkAllExistingTabs() {
  try {
    const tabs = await chrome.tabs.query({});
    for (const tab of tabs) {
      if (tab.url && tab.id) {
        await checkAndEnforceUrl(tab.url, tab.id, tab.title);
      }
    }
  } catch (err) {
    console.error("Error checking existing tabs:", err);
  }
}

function redirectToBlockedPage(tabId, blockedUrl, reason) {
  const target =
    chrome.runtime.getURL("blocked.html") +
    "?url=" +
    encodeURIComponent(blockedUrl) +
    "&reason=" +
    encodeURIComponent(reason || "Focus Schedule Restriction");
  chrome.tabs.update(tabId, { url: target }).catch(() => {});
}

async function checkAndEnforceUrl(url, tabId, tabTitle) {
  if (!url || !tabId) return;

  const state = await chrome.storage.local.get({ active: true });
  if (!state.active) {
    return;
  }

  const trimmedUrl = url.trim();
  if (isAllowedNewUrl(trimmedUrl)) {
    return;
  }

  if (!trimmedUrl.startsWith("http://") && !trimmedUrl.startsWith("https://")) {
    return;
  }

  const dedupKey = `${tabId}:${trimmedUrl}`;
  const now = Date.now();
  const prevCheck = recentUrlChecks.get(dedupKey);
  if (prevCheck && now - prevCheck < CHECK_DEDUP_MS) {
    return;
  }
  recentUrlChecks.set(dedupKey, now);
  if (recentUrlChecks.size > 200) {
    for (const [k, ts] of recentUrlChecks.entries()) {
      if (now - ts > CHECK_DEDUP_MS * 4) recentUrlChecks.delete(k);
    }
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 1200);

  try {
    const payload = { url: trimmedUrl };
    if (tabTitle && typeof tabTitle === "string") {
      payload.title = tabTitle;
    }

    const response = await fetch(`${ENFORCER_HTTP}/api/check-url`, {
      method: "POST",
      mode: "cors",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (response.ok) {
      const data = await response.json();
      await chrome.storage.local.set({
        focusUntilMs: typeof data.focusUntilMs === "number" ? data.focusUntilMs : 0,
      });
      if (data.allowed === false) {
        redirectToBlockedPage(tabId, trimmedUrl, data.reason);
      }
      return;
    }
  } catch (err) {
    clearTimeout(timeoutId);
    const { focusUntilMs } = await chrome.storage.local.get({ focusUntilMs: 0 });
    if (focusUntilMs && Date.now() < focusUntilMs) {
      const until = new Date(focusUntilMs).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      });
      redirectToBlockedPage(
        tabId,
        trimmedUrl,
        `SDOES desktop app is not running. Your focus block continues until ${until}. Reopen SDOES to continue.`,
      );
      return;
    }
    console.warn("SDOES V3 engine unreachable outside active focus block:", err);
  }
}

async function incognitoAllowed() {
  try {
    const result = chrome.extension?.isAllowedIncognitoAccess?.();
    if (result && typeof result.then === "function") {
      return Boolean(await result);
    }
    return await new Promise((resolve) => {
      chrome.extension.isAllowedIncognitoAccess((allowed) => resolve(Boolean(allowed)));
    });
  } catch (_) {
    return false;
  }
}

async function collectOpenTabUrls() {
  try {
    const tabs = await chrome.tabs.query({});
    const seen = new Set();
    const urls = [];
    for (const tab of tabs) {
      const raw = (tab && tab.url ? String(tab.url) : "").trim();
      if (!raw || (!raw.startsWith("http://") && !raw.startsWith("https://"))) continue;
      if (raw.includes("127.0.0.1:4721") || raw.includes("localhost:4721")) continue;
      if (!seen.has(raw)) {
        seen.add(raw);
        urls.push(raw);
      }
      if (urls.length >= 50) break;
    }
    return urls;
  } catch (_) {
    return [];
  }
}

async function sendExtensionHeartbeat() {
  try {
    const result = await chrome.storage.local.get({ active: true });
    const isActive = Boolean(result.active);
    const incognito = await incognitoAllowed();
    const openTabs = await collectOpenTabUrls();
    await chrome.storage.local.set({ incognitoAllowed: incognito });
    await fetch(`${ENFORCER_HTTP}/api/extension-heartbeat`, {
      method: "POST",
      mode: "cors",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ active: isActive, incognitoAllowed: incognito, openTabs }),
    });
  } catch (_) {
    // Desktop app may be closed; fail quietly
  }
}

function scheduleReconnect() {
  if (reconnectTimer) return;
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    connectWebSocket();
  }, 5000);
}

function connectWebSocket() {
  if (
    socket &&
    (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)
  ) {
    return;
  }

  let ws;
  try {
    ws = new WebSocket(ENFORCER_WS);
  } catch (_) {
    scheduleReconnect();
    return;
  }

  socket = ws;

  ws.onopen = () => {
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    sendExtensionHeartbeat();
    checkAllExistingTabs();
  };

  ws.onmessage = async (event) => {
    try {
      const data = JSON.parse(event.data);
      if (data.type === "ping") {
        const result = await chrome.storage.local.get({ active: true });
        const openTabs = await collectOpenTabUrls();
        const incog = await incognitoAllowed();
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(
            JSON.stringify({
              type: "pong",
              active: Boolean(result.active),
              incognitoAllowed: incog,
              openTabs,
            }),
          );
        }
      }
    } catch (err) {
      console.error("Error handling WebSocket message:", err);
    }
  };

  ws.onclose = () => {
    if (socket === ws) socket = null;
    scheduleReconnect();
  };

  ws.onerror = () => {
    try {
      ws.close();
    } catch (_) {}
  };
}

function ensureKeepaliveAlarm() {
  try {
    chrome.alarms?.create?.(KEEPALIVE_ALARM, { periodInMinutes: 0.5 });
  } catch (_) {}
}

chrome.alarms?.onAlarm?.addListener((alarm) => {
  if (alarm.name === KEEPALIVE_ALARM) {
    sendExtensionHeartbeat();
    connectWebSocket();
    checkAllExistingTabs();
  }
});

chrome.runtime.onInstalled?.addListener(() => {
  ensureKeepaliveAlarm();
  sendExtensionHeartbeat();
  connectWebSocket();
  checkAllExistingTabs();
});

chrome.runtime.onStartup?.addListener(() => {
  ensureKeepaliveAlarm();
  sendExtensionHeartbeat();
  connectWebSocket();
  checkAllExistingTabs();
});

// Initialize immediately on worker load
ensureKeepaliveAlarm();
sendExtensionHeartbeat();
connectWebSocket();
checkAllExistingTabs();

// Periodic heartbeat while worker stays warm
setInterval(sendExtensionHeartbeat, 5000);

chrome.webNavigation.onBeforeNavigate.addListener(async (details) => {
  if (details.frameId !== 0) return;
  await checkAndEnforceUrl(details.url, details.tabId);
});

chrome.tabs.onActivated.addListener(async (activeInfo) => {
  sendExtensionHeartbeat();
  enforceEmptyTabsLimit();
  try {
    const tab = await chrome.tabs.get(activeInfo.tabId);
    if (tab && tab.url) {
      await checkAndEnforceUrl(tab.url, activeInfo.tabId, tab.title);
    }
  } catch (_) {}
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === "complete" || changeInfo.url) {
    sendExtensionHeartbeat();
    enforceEmptyTabsLimit();
    if (tab && tab.url) {
      checkAndEnforceUrl(tab.url, tabId, tab.title);
    }
  }
});

chrome.tabs.onCreated.addListener(async (tab) => {
  sendExtensionHeartbeat();
  enforceEmptyTabsLimit();
  if (tab && tab.url) {
    await checkAndEnforceUrl(tab.url, tab.id, tab.title);
  }
});

chrome.tabs.onRemoved.addListener(() => {
  sendExtensionHeartbeat();
});

chrome.runtime.onMessage.addListener((message, sender) => {
  if (!message) return;
  if (message.action === "toggleActive") {
    sendExtensionHeartbeat();
    if (socket && socket.readyState === WebSocket.OPEN) {
      Promise.all([incognitoAllowed(), collectOpenTabUrls()]).then(([incog, openTabs]) => {
        if (socket && socket.readyState === WebSocket.OPEN) {
          socket.send(
            JSON.stringify({
              type: "pong",
              active: Boolean(message.active),
              incognitoAllowed: incog,
              openTabs,
            }),
          );
        }
      });
    }
    if (message.active) {
      checkAllExistingTabs();
    }
  } else if (message.action === "check_url") {
    const tabId = sender.tab ? sender.tab.id : null;
    if (tabId && message.url) {
      checkAndEnforceUrl(message.url, tabId, sender.tab?.title);
    }
  }
});
