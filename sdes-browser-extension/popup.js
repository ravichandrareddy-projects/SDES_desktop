document.addEventListener('DOMContentLoaded', () => {
  const toggle = document.getElementById('active-toggle');
  const badge = document.getElementById('status-badge');

  // Load current state
  chrome.storage.local.get({ active: true }, (result) => {
    toggle.checked = result.active;
    updateUI(result.active);
  });

  // Handle change
  toggle.addEventListener('change', () => {
    const isActive = toggle.checked;
    chrome.storage.local.set({ active: isActive }, () => {
      updateUI(isActive);
      // Notify service worker immediately to trigger heartbeat update
      chrome.runtime.sendMessage({ action: 'toggleActive', active: isActive });
    });
  });

  function updateUI(isActive) {
    if (isActive) {
      badge.textContent = 'Active';
      badge.className = 'status-badge active';
    } else {
      badge.textContent = 'Inactive';
      badge.className = 'status-badge inactive';
    }
  }
});
