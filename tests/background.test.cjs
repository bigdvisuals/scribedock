const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const backgroundScript = fs.readFileSync(
  path.join(__dirname, "..", "src", "background", "background.js"),
  "utf8",
);

function loadBackgroundWithMockChrome() {
  const onInstalledListeners = [];
  const onMessageListeners = [];
  const createdTabs = [];
  const panelBehaviorCalls = [];
  const caughtPanelErrors = [];
  const uninstallUrlCalls = [];
  const caughtUninstallErrors = [];
  const storedValues = {};
  const mockChrome = {
    runtime: {
      getURL: (extensionPath) => `chrome-extension://scribedock/${extensionPath}`,
      setUninstallURL: (url) => {
        uninstallUrlCalls.push(url);
        return {
          catch: (handler) => {
            caughtUninstallErrors.push(handler);
          }
        };
      },
      onInstalled: {
        addListener: (listener) => {
          onInstalledListeners.push(listener);
        }
      },
      onMessage: {
        addListener: (listener) => {
          onMessageListeners.push(listener);
        }
      }
    },
    storage: {
      local: {
        get: (key) => Promise.resolve(
          storedValues[key] === undefined ? {} : { [key]: storedValues[key] }
        ),
        set: (values) => {
          Object.assign(storedValues, values);
          return Promise.resolve();
        }
      }
    },
    sidePanel: {
      setPanelBehavior: (options) => {
        panelBehaviorCalls.push(options);
        return {
          catch: (handler) => {
            caughtPanelErrors.push(handler);
          }
        };
      }
    },
    tabs: {
      create: (options) => {
        createdTabs.push(options);
      }
    }
  };

  vm.runInNewContext(backgroundScript, {
    chrome: mockChrome,
    console
  });

  return {
    onInstalledListeners,
    onMessageListeners,
    createdTabs,
    panelBehaviorCalls,
    caughtPanelErrors,
    uninstallUrlCalls,
    caughtUninstallErrors,
    storedValues
  };
}

test("background opens the welcome page only on first install", () => {
  const {
    onInstalledListeners,
    createdTabs
  } = loadBackgroundWithMockChrome();

  assert.equal(onInstalledListeners.length, 1);

  onInstalledListeners[0]({ reason: "update" });
  onInstalledListeners[0]({ reason: "chrome_update" });
  assert.equal(createdTabs.length, 0);

  onInstalledListeners[0]({ reason: "install" });
  assert.equal(createdTabs.length, 1);
  assert.equal(createdTabs[0].url, "chrome-extension://scribedock/src/welcome/welcome.html");
});

test("background keeps the extension action wired to the side panel", () => {
  const {
    panelBehaviorCalls,
    caughtPanelErrors
  } = loadBackgroundWithMockChrome();

  assert.equal(panelBehaviorCalls.length, 1);
  assert.equal(panelBehaviorCalls[0].openPanelOnActionClick, true);
  assert.equal(caughtPanelErrors.length, 1);
});

test("background registers the uninstall feedback form", () => {
  const {
    onInstalledListeners,
    uninstallUrlCalls,
    caughtUninstallErrors
  } = loadBackgroundWithMockChrome();

  onInstalledListeners[0]({ reason: "install" });
  onInstalledListeners[0]({ reason: "update" });

  assert.deepEqual(uninstallUrlCalls, [
    "https://scribedock.notion.site/Help-improve-ScribeDock-33d3877c21e6486fac09d759a163cbc6?pvs=74",
    "https://scribedock.notion.site/Help-improve-ScribeDock-33d3877c21e6486fac09d759a163cbc6?pvs=74"
  ]);
  assert.equal(caughtUninstallErrors.length, 2);
});

function sendRuntimeMessage(onMessageListeners, message) {
  return new Promise((resolve) => {
    const handled = onMessageListeners.some((listener) => {
      return listener(message, { id: "scribedock" }, resolve) === true;
    });

    if (!handled) {
      resolve(undefined);
    }
  });
}

test("background stores debug log events and serves them via GET_DEBUG_LOGS", async () => {
  const { onMessageListeners, storedValues } = loadBackgroundWithMockChrome();

  assert.equal(onMessageListeners.length, 1);

  const logResponse = await sendRuntimeMessage(onMessageListeners, {
    type: "LOG_DEBUG_EVENT",
    source: "sidepanel:error",
    message: "Something broke"
  });

  assert.equal(logResponse.ok, true);
  assert.equal(storedValues.scribedockDebugLogs.length, 1);
  assert.equal(storedValues.scribedockDebugLogs[0].source, "sidepanel:error");
  assert.equal(storedValues.scribedockDebugLogs[0].message, "Something broke");

  const getResponse = await sendRuntimeMessage(onMessageListeners, {
    type: "GET_DEBUG_LOGS"
  });

  assert.equal(getResponse.ok, true);
  assert.equal(getResponse.logs.length, 1);
  assert.equal(getResponse.logs[0].message, "Something broke");
});

test("background debug log keeps only the most recent 100 entries", async () => {
  const { onMessageListeners, storedValues } = loadBackgroundWithMockChrome();

  for (let index = 0; index < 105; index += 1) {
    await sendRuntimeMessage(onMessageListeners, {
      type: "LOG_DEBUG_EVENT",
      source: "test",
      message: `event ${index}`
    });
  }

  assert.equal(storedValues.scribedockDebugLogs.length, 100);
  assert.equal(storedValues.scribedockDebugLogs[0].message, "event 5");
  assert.equal(storedValues.scribedockDebugLogs[99].message, "event 104");
});

test("background ignores unrelated runtime messages", async () => {
  const { onMessageListeners } = loadBackgroundWithMockChrome();

  const response = await sendRuntimeMessage(onMessageListeners, {
    type: "YT_CHANNEL_SCAN_STATE_CHANGED"
  });

  assert.equal(response, undefined);
});
