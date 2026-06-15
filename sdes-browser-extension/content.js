// SDES Focus Guardian Content Script
// Sends messages to the background script to check the current URL

function checkCurrentUrl() {
  try {
    chrome.runtime.sendMessage({ 
      action: "check_url", 
      url: window.location.href 
    }, (response) => {
      // Handle response if needed, or catch error if extension reloaded
      if (chrome.runtime.lastError) {
        // Silently catch extension context invalidated errors
      }
    });
  } catch (err) {
    // Catch any issues when extension context is invalidated
  }
}

// Check on load
checkCurrentUrl();

// Also check periodically if the URL changes (e.g., in SPA/client-side routing)
let lastUrl = window.location.href;
setInterval(() => {
  if (window.location.href !== lastUrl) {
    lastUrl = window.location.href;
    checkCurrentUrl();
  }
}, 2000);
