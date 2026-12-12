// SDES Focus Guardian - Blocked Page Script
// Complies with strict Manifest V3 CSP (no inline scripts).

(function () {
  const params = new URLSearchParams(window.location.search);
  const blockedUrl = params.get("url") || "Unknown URL";
  const reason = params.get("reason") || "Focus Schedule Restriction";

  const targetEl = document.getElementById("target-url");
  const reasonEl = document.getElementById("violation-reason");
  const backBtn = document.getElementById("back-btn");

  if (targetEl) targetEl.textContent = blockedUrl;
  if (reasonEl) reasonEl.textContent = reason;

  function fallbackNewTabUrl() {
    const ua = navigator.userAgent || "";
    if (/Edg\//i.test(ua)) return "edge://newtab/";
    if (/Firefox\//i.test(ua)) return "about:newtab";
    return "chrome://newtab/";
  }

  if (backBtn) {
    backBtn.addEventListener("click", function () {
      const startHref = window.location.href;
      if (window.history.length > 1) {
        window.history.back();
      }
      setTimeout(function () {
        if (window.location.href !== startHref) return;
        try {
          chrome.tabs.getCurrent(function (tab) {
            if (!tab || !tab.id) return;
            chrome.tabs.update(tab.id, { url: fallbackNewTabUrl() }, function () {
              if (chrome.runtime.lastError) {
                chrome.tabs.remove(tab.id);
              }
            });
          });
        } catch (_) {
          window.close();
        }
      }, 350);
    });
  }
})();
