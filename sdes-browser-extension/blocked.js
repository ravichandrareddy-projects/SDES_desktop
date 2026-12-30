// SDOES Focus Guardian - Blocked Page Script
// Complies with strict Manifest V3 CSP (no inline scripts).

(function () {
  const params = new URLSearchParams(window.location.search);
  const blockedUrl = params.get("url") || "Unknown URL";
  const reason = params.get("reason") || "Focus Schedule Restriction";

  const targetEl = document.getElementById("target-url");
  const reasonEl = document.getElementById("violation-reason");
  const backBtn = document.getElementById("back-btn");

  let host = "This site";
  try { host = new URL(blockedUrl).hostname.replace(/^www\./, "") || host; } catch {}
  if (targetEl) targetEl.textContent = host;
  document.querySelector("sdes-ego").setAttribute("target-name", host);
  reasonEl.textContent = reason.startsWith("SDOES desktop app is not")
    ? reason : "This site isn't part of your current focus block.";
  const ego = document.querySelector("sdes-ego");
  const title = document.querySelector("h1");
  const detail = document.getElementById("focus-task");
  const label = document.getElementById("time-label");
  const open = document.getElementById("open-site");
  let deadline = 0;
  let done = false;
  let waiting = false;
  let lastCheck = 0;
  let exitTimer;
  let url;
  try {
    const parsed = new URL(blockedUrl);
    if (["http:", "https:"].includes(parsed.protocol)) url = parsed;
  } catch {}
  open.onclick = () => { if (url && done) location.replace(url.href); };

  function clock(until, next) {
    label.hidden = !until;
    if (!until) return;
    const timer = document.createElement("sdes-clock");
    timer.setAttribute("until", String(until));
    label.replaceChildren(timer, next ? "" : " left");
  }
  function showFocus(data) {
    clearTimeout(exitTimer);
    deadline = Number(data.focusUntilMs) || 0;
    if (done) {
      document.getElementById("mode").textContent = "SDOES / FOCUS TIME";
      title.textContent = host + " can wait.";
      reasonEl.textContent = "Switch to a site for your current task.";
      ego.removeAttribute("rest");
      ego.classList.remove("leaving");
      ego.hidden = false;
      open.hidden = true;
    }
    done = false;
    detail.textContent = data.task ? "Back to " + data.task : "Return to your focus task";
    clock(deadline, false);
  }
  function finish(data) {
    if (!done) {
      done = true;
      document.getElementById("mode").textContent = "SDOES / FOCUS COMPLETE";
      title.textContent = "Good job!";
      reasonEl.textContent = "Your focus block is complete. You can use " + host + " again.";
      ego.setAttribute("rest", "");
      ego.classList.add("leaving");
      exitTimer = setTimeout(() => { ego.hidden = true; }, 7500);
      open.textContent = "Open " + host;
      open.hidden = !url;
    }
    detail.textContent = data.nextMs ? "Next session in" : "No more sessions scheduled.";
    clock(data.nextMs, true);
    deadline = data.nextMs || 0;
  }
  async function sync() {
    if (waiting) return;
    waiting = true;
    lastCheck = Date.now();
    try {
      const res = await fetch("http://127.0.0.1:4721/api/focus-clock", {
        method: "POST", signal: AbortSignal.timeout(2300), cache: "no-store",
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data.active) showFocus(data);
      else if (done || (deadline && deadline <= Date.now())) finish(data);
      else {
        deadline = 0;
        clock(0, false);
        detail.textContent = "No active focus block.";
      }
    } catch {
      if (deadline && Date.now() >= deadline) {
        detail.textContent = "Check your next session in SDOES.";
        clock(0, false);
      }
    } finally { waiting = false; }
  }
  async function startClock() {
    try {
      const saved = await chrome.storage.local.get({focusUntilMs: 0});
      if (saved.focusUntilMs) showFocus(saved);
    } catch {}
    await sync();
    setInterval(() => {
      if (document.hidden) return;
      if (Date.now() - lastCheck >= (deadline && Date.now() >= deadline ? 1000 : 10000)) void sync();
    }, 1000);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) void sync(); });
  }
  void startClock();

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
