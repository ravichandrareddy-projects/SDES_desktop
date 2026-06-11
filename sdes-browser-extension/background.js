// SDES Focus Guardian Service Worker

chrome.webNavigation.onBeforeNavigate.addListener(async (details) => {
  // Only intercept main frame navigation
  if (details.frameId !== 0) return;

  const url = details.url ? details.url.trim() : "";

  // Do not do anything if the URL is empty or is a blank / new tab page
  if (!url || url === "about:blank" || url.startsWith("chrome://") || url.startsWith("edge://")) {
    return;
  }

  // Only check http and https protocols to avoid checking internal pages
  if (!url.startsWith("http://") && !url.startsWith("https://")) {
    return;
  }

  // Skip checking the local Axum server itself to prevent recursive loops
  if (url.includes("127.0.0.1:4721") || url.includes("localhost:4721")) {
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
      body: JSON.stringify({ url: url }),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (response.ok) {
      const data = await response.json();
      if (data.allowed === false) {
        const blockedUrl = chrome.runtime.getURL(
          `blocked.html?url=${encodeURIComponent(url)}&reason=${encodeURIComponent(
            data.reason || "Blocked Website"
          )}`
        );
        chrome.tabs.update(details.tabId, { url: blockedUrl });
      }
    }
  } catch (err) {
    // If local server is unreachable or offline, default to allow (do nothing)
    console.warn("SDES V3 engine is unreachable, allowing traffic:", err);
  }
});
