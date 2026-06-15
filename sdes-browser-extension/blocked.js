// SDES Focus Guardian - Blocked Page Script
// Extracts query parameters and handles the back button.
// This file exists to comply with Manifest V3 CSP (no inline scripts allowed).

(function () {
  const params = new URLSearchParams(window.location.search);
  const blockedUrl = params.get('url') || 'Unknown URL';
  const reason = params.get('reason') || 'Focus Schedule Restriction';

  const targetEl = document.getElementById('target-url');
  const reasonEl = document.getElementById('violation-reason');
  const backBtn = document.getElementById('back-btn');

  if (targetEl) targetEl.textContent = blockedUrl;
  if (reasonEl) reasonEl.textContent = reason;

  if (backBtn) {
    backBtn.addEventListener('click', function () {
      window.history.back();
    });
  }
})();
