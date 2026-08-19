const WELCOME_PAGE_PATH = 'src/welcome/welcome.html';
const DEBUG_LOGS_STORAGE_KEY = 'scribedockDebugLogs';
const MAX_DEBUG_LOG_ENTRIES = 100;

// Serializes writes so concurrent log events cannot clobber each other's
// read-modify-write of the shared log array.
let debugLogWriteQueue = Promise.resolve();

// Records a crash/debug event (never transcript content or other user data)
// into a rolling buffer in chrome.storage.local for post-mortem inspection.
function recordDebugLog(source, message) {
  if (!chrome.storage || !chrome.storage.local) {
    return Promise.resolve();
  }

  debugLogWriteQueue = debugLogWriteQueue
    .then(() => chrome.storage.local.get(DEBUG_LOGS_STORAGE_KEY))
    .then((stored) => {
      const logs = Array.isArray(stored[DEBUG_LOGS_STORAGE_KEY])
        ? stored[DEBUG_LOGS_STORAGE_KEY]
        : [];

      logs.push({
        at: new Date().toISOString(),
        source: String(source || 'unknown'),
        message: String(message || '').slice(0, 1000)
      });

      return chrome.storage.local.set({
        [DEBUG_LOGS_STORAGE_KEY]: logs.slice(-MAX_DEBUG_LOG_ENTRIES)
      });
    })
    .catch(() => {});

  return debugLogWriteQueue;
}

if (typeof self !== 'undefined' && typeof self.addEventListener === 'function') {
  self.addEventListener('error', (event) => {
    recordDebugLog('background:error', event && event.message ? event.message : 'Unknown error');
  });

  self.addEventListener('unhandledrejection', (event) => {
    const reason = event && event.reason;
    recordDebugLog(
      'background:unhandledrejection',
      reason && reason.message ? reason.message : String(reason)
    );
  });
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message.type !== 'string') {
    return false;
  }

  if (message.type === 'LOG_DEBUG_EVENT') {
    recordDebugLog(message.source, message.message)
      .then(() => sendResponse({ ok: true }))
      .catch((error) => sendResponse({ ok: false, error: error && error.message ? error.message : String(error) }));
    return true;
  }

  // Temporary diagnostics hook: from the service worker console run
  // chrome.runtime.sendMessage({ type: 'GET_DEBUG_LOGS' }, console.log)
  if (message.type === 'GET_DEBUG_LOGS') {
    chrome.storage.local.get(DEBUG_LOGS_STORAGE_KEY)
      .then((stored) => sendResponse({ ok: true, logs: stored[DEBUG_LOGS_STORAGE_KEY] || [] }))
      .catch((error) => sendResponse({ ok: false, error: error && error.message ? error.message : String(error) }));
    return true;
  }

  return false;
});
const UNINSTALL_FEEDBACK_URL = 'https://scribedock.notion.site/Help-improve-ScribeDock-33d3877c21e6486fac09d759a163cbc6?pvs=74';

chrome.runtime.onInstalled.addListener((details) => {
  chrome.runtime.setUninstallURL(UNINSTALL_FEEDBACK_URL).catch((error) => {
    console.warn('Failed to set uninstall feedback URL:', error);
  });

  if (details.reason !== 'install') {
    return;
  }

  chrome.tabs.create({
    url: chrome.runtime.getURL(WELCOME_PAGE_PATH)
  });
});

chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch((error) => console.error(error));
