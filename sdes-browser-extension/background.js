// SDES Focus Guardian Service Worker

function isAllowedNewUrl(url) {
  if (!url) return true;
  const lower = url.trim().toLowerCase();

  if (lower === "about:blank") return true;

  if (
    lower.startsWith("chrome://") ||
    lower.startsWith("chrome-search://") ||
    lower.startsWith("chrome-extension://") ||
    lower.startsWith("edge://") ||
    lower.startsWith("moz-extension://")
  ) {
    return true;
  }

  // Use URL API for reliable hostname + path parsing
  let u;
  try {
    u = new URL(url);
  } catch (_) {
    return false;
  }

  const hostname = u.hostname.replace(/^www\./, "");

  // Allow search engine homepages, new tabs, and search result pages
  // including those with tracking query params (e.g. Bing ?pc=U518)
  const searchEngines = ["google.com", "bing.com", "msn.com", "ntp.msn.com", "duckduckgo.com"];
  if (searchEngines.includes(hostname)) {
    // Allow: root path, search paths, NTP paths, or path containing "newtab"
    if (
      u.pathname === "/" ||
      u.pathname === "" ||
      u.pathname.includes("newtab") ||
      u.pathname.includes("spartan/ntp") ||
      u.pathname.startsWith("/search") ||
      u.pathname.startsWith("/hp/")
    ) {
      return true;
    }
  }

  return false;
}


// Manage the limit of at most 3 empty tabs
async function enforceEmptyTabsLimit() {
  try {
    const tabs = await chrome.tabs.query({});
    const emptyTabs = tabs.filter(tab => {
      const url = tab.url ? tab.url.toLowerCase() : "";
      return !url || url === "about:blank" || url.startsWith("chrome://newtab") || url.startsWith("edge://newtab") || url.startsWith("chrome-search://");
    });
    
    if (emptyTabs.length > 3) {
      // Sort by ID descending (newer tabs have higher IDs)
      emptyTabs.sort((a, b) => b.id - a.id);
      const toClose = emptyTabs.slice(3);
      for (const tab of toClose) {
        await chrome.tabs.remove(tab.id);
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
        await checkAndEnforceUrl(tab.url, tab.id);
      }
    }
  } catch (err) {
    console.error("Error checking existing tabs:", err);
  }
}

async function checkAndEnforceUrl(url, tabId) {
  if (!url || !tabId) return;

  // Check toggle state from local storage
  const state = await chrome.storage.local.get({ active: true });
  if (!state.active) {
    return;
  }

  const trimmedUrl = url.trim();

  // Bypasses standard empty pages or search engine homepages
  if (isAllowedNewUrl(trimmedUrl)) {
    return;
  }

  // Only check http and https protocols
  if (!trimmedUrl.startsWith("http://") && !trimmedUrl.startsWith("https://")) {
    return;
  }

  // Skip checking the local Axum server itself to prevent recursive loops
  if (trimmedUrl.includes("127.0.0.1:4721") || trimmedUrl.includes("localhost:4721")) {
    return;
  }

  // NEVER block the SDES desktop app or anything local — loopback & *.localhost hosts
  try {
    const u = new URL(trimmedUrl);
    const h = u.hostname.toLowerCase();
    if (
      h === "127.0.0.1" ||
      h === "::1" ||
      h === "localhost" ||
      h.endsWith(".localhost") ||
      h.endsWith(".local") ||
      h.startsWith("192.168.") ||
      h.startsWith("10.") ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(h)
    ) {
      return;
    }
  } catch (_) {
    return;
  }

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 1000); // 1-second timeout

    const response = await fetch("http://127.0.0.1:4721/api/check-url", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ url: trimmedUrl }),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (response.ok) {
      const data = await response.json();
      if (data.allowed === false) {
        // Redirect to blocked.html instead of removing the tab
        chrome.tabs.update(tabId, {
          url: chrome.runtime.getURL("blocked.html") + 
               "?url=" + encodeURIComponent(trimmedUrl) + 
               "&reason=" + encodeURIComponent(data.reason || "Focus Schedule Restriction")
        });
      }
    }
  } catch (err) {
    // If local server is unreachable or offline, default to allow (do nothing)
    console.warn("SDES V3 engine is unreachable, allowing traffic:", err);
  }
}

chrome.webNavigation.onBeforeNavigate.addListener(async (details) => {
  // Only intercept main frame navigation
  if (details.frameId !== 0) return;
  await checkAndEnforceUrl(details.url, details.tabId);
});

// Periodic heartbeat to indicate extension status to the desktop app (HTTP fallback)
async function sendExtensionHeartbeat() {
  try {
    const result = await chrome.storage.local.get({ active: true });
    const isActive = result.active;
    await fetch("http://127.0.0.1:4721/api/extension-heartbeat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ active: isActive }),
    });
  } catch (err) {
    // Fail silently when server is down
  }
}

// Ping every 5 seconds
setInterval(sendExtensionHeartbeat, 5000);
// Initial ping
sendExtensionHeartbeat();

// WebSocket client connection for bidirectional ping-pong
let socket = null;

function connectWebSocket() {
  if (socket) {
    try {
      socket.close();
    } catch (e) {}
  }

  socket = new WebSocket("ws://127.0.0.1:4721/api/ws");

  socket.onopen = () => {
    console.log("SDES Extension WebSocket connected.");
    sendExtensionHeartbeat();
    checkAllExistingTabs();
  };

  socket.onmessage = async (event) => {
    try {
      const data = JSON.parse(event.data);
      if (data.type === "ping") {
        // Replay/pong the signal back with active toggle state
        const result = await chrome.storage.local.get({ active: true });
        const isActive = result.active;
        socket.send(JSON.stringify({ type: "pong", active: isActive }));
        sendExtensionHeartbeat();
      }
    } catch (err) {
      console.error("Error handling WebSocket message:", err);
    }
  };

  socket.onclose = () => {
    console.log("SDES Extension WebSocket disconnected. Reconnecting in 5s...");
    socket = null;
    setTimeout(connectWebSocket, 5000);
  };

  socket.onerror = (err) => {
    console.warn("SDES Extension WebSocket error:", err);
  };
}

// Start WebSocket connection
connectWebSocket();
checkAllExistingTabs();

// Listen to tab events to wake up service worker, check empty tab limits, and enforce URL restrictions
chrome.tabs.onActivated.addListener(async (activeInfo) => {
  sendExtensionHeartbeat();
  enforceEmptyTabsLimit();
  try {
    const tab = await chrome.tabs.get(activeInfo.tabId);
    if (tab && tab.url) {
      await checkAndEnforceUrl(tab.url, activeInfo.tabId);
    }
  } catch (err) {
    // Ignore error if tab is closed rapidly
  }
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete' || changeInfo.url) {
    sendExtensionHeartbeat();
    enforceEmptyTabsLimit();
    if (tab.url) {
      checkAndEnforceUrl(tab.url, tabId);
    }
  }
});

chrome.tabs.onCreated.addListener(async (tab) => {
  sendExtensionHeartbeat();
  enforceEmptyTabsLimit();
  if (tab.url) {
    await checkAndEnforceUrl(tab.url, tab.id);
  }
});

chrome.runtime.onMessage.addListener((message, sender) => {
  if (message.action === 'toggleActive') {
    sendExtensionHeartbeat();
    if (socket && socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ type: "pong", active: message.active }));
    }
    if (message.active) {
      checkAllExistingTabs();
    }
  } else if (message.action === 'check_url') {
    const tabId = sender.tab ? sender.tab.id : null;
    if (tabId) {
      checkAndEnforceUrl(message.url, tabId);
    }
  }
});
