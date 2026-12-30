// SDOES Focus Guardian Content Script
// 1. Detects initial page load and client-side SPA route transitions for enforcement.
// 2. On the 5 supported External AI Planner sites (ChatGPT, Gemini, Grok, Claude, Kimi),
//    detects SDES_SCHEDULE_V1 JSON blocks and injects a 1-click "Copy SDOES Plan" button.

(function () {
  let lastUrl = "";

  function checkCurrentUrl() {
    const href = window.location.href;
    if (!href || (!href.startsWith("http://") && !href.startsWith("https://"))) {
      return;
    }
    if (
      window.location.hostname === "127.0.0.1" &&
      window.location.port === "4721"
    ) {
      return;
    }
    if (href === lastUrl) return;
    lastUrl = href;

    try {
      chrome.runtime.sendMessage(
        { action: "check_url", url: href },
        () => {
          void chrome.runtime.lastError;
        },
      );
    } catch (_) {
      // Ignore extension context invalidation across reloads
    }
  }

  const AI_PLANNER_HOSTS = [
    "chatgpt.com",
    "chat.openai.com",
    "gemini.google.com",
    "grok.com",
    "claude.ai",
    "kimi.com",
    "kimi.moonshot.cn",
  ];

  function isAiPlannerHost() {
    const h = (window.location.hostname || "").toLowerCase();
    return AI_PLANNER_HOSTS.some((d) => h === d || h.endsWith("." + d));
  }

  function scanForSdesScheduleBlocks() {
    if (!isAiPlannerHost() || !document.body) return;
    const blocks = document.querySelectorAll("pre");
    for (const pre of blocks) {
      if (pre.dataset.sdesBridgeAttached === "1") continue;
      const text = (pre.innerText || pre.textContent || "").trim();
      if (!text.includes("SDES_SCHEDULE_V1")) continue;
      pre.dataset.sdesBridgeAttached = "1";

      const bar = document.createElement("div");
      bar.style.cssText = [
        "display:flex",
        "align-items:center",
        "justify-content:space-between",
        "gap:10px",
        "padding:8px 12px",
        "margin-bottom:8px",
        "border-radius:14px",
        "background:linear-gradient(135deg,rgba(6,182,212,0.18),rgba(139,92,246,0.18))",
        "border:1px solid rgba(34,211,238,0.45)",
        "backdrop-filter:blur(12px)",
        "color:#f8fafc",
        "font-family:system-ui,-apple-system,sans-serif",
        "font-size:12px",
      ].join(";");

      const label = document.createElement("span");
      label.textContent = "SDOES Schedule Plan detected";
      label.style.fontWeight = "700";

      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = "Copy Plan for SDOES";
      btn.style.cssText = [
        "padding:6px 12px",
        "border-radius:999px",
        "border:1px solid rgba(255,255,255,0.28)",
        "background:linear-gradient(135deg,#06b6d4,#8b5cf6)",
        "color:#ffffff",
        "font-weight:700",
        "font-size:11px",
        "cursor:pointer",
      ].join(";");

      btn.addEventListener("click", async () => {
        const latest = (pre.innerText || pre.textContent || "").trim();
        const jsonStart = latest.indexOf("{");
        const jsonEnd = latest.lastIndexOf("}");
        const payload =
          jsonStart !== -1 && jsonEnd > jsonStart
            ? latest.slice(jsonStart, jsonEnd + 1)
            : latest;
        try {
          await navigator.clipboard.writeText(payload);
          btn.textContent = "Copied! Paste into SDOES";
          setTimeout(() => {
            btn.textContent = "Copy Plan for SDOES";
          }, 2500);
        } catch (_) {
          btn.textContent = "Select & Copy Manually";
        }
      });

      bar.appendChild(label);
      bar.appendChild(btn);
      if (pre.parentElement) {
        pre.parentElement.insertBefore(bar, pre);
      }
    }
  }

  function hideYouTubeShortsShelves() {
    const h = (window.location.hostname || "").toLowerCase();
    if (!h.includes("youtube.com")) return;
    const selectors = [
      "ytd-reel-shelf-renderer",
      "ytd-rich-shelf-renderer[is-shorts]",
      "ytd-guide-entry-renderer a[title='Shorts']",
      "ytd-mini-guide-entry-renderer[aria-label='Shorts']",
    ];
    for (const sel of selectors) {
      document.querySelectorAll(sel).forEach((el) => {
        const container = sel.includes("guide-entry") ? el.closest("ytd-guide-entry-renderer, ytd-mini-guide-entry-renderer") || el : el;
        container.style.display = "none";
      });
    }
  }

  checkCurrentUrl();
  hideYouTubeShortsShelves();
  window.addEventListener("popstate", checkCurrentUrl);
  window.addEventListener("hashchange", checkCurrentUrl);
  setInterval(checkCurrentUrl, 1500);
  setInterval(hideYouTubeShortsShelves, 2000);

  if (isAiPlannerHost()) {
    setInterval(scanForSdesScheduleBlocks, 2000);
  }
})();
