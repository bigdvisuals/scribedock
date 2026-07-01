const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const sidePanelScript = fs.readFileSync(
  path.join(__dirname, "..", "src", "sidepanel", "sidepanel.js"),
  "utf8",
);
const sidePanelHtml = fs.readFileSync(
  path.join(__dirname, "..", "src", "sidepanel", "sidepanel.html"),
  "utf8",
);
const sidePanelCss = fs.readFileSync(
  path.join(__dirname, "..", "src", "sidepanel", "sidepanel.css"),
  "utf8",
);
const manifest = JSON.parse(
  fs.readFileSync(path.join(__dirname, "..", "manifest.json"), "utf8"),
);

test("side panel loads the library modules", () => {
  assert.match(sidePanelHtml, /<script src="\.\.\/utils\/libraryStore\.js"><\/script>/);
  assert.match(sidePanelHtml, /<script src="\.\.\/utils\/libraryIdentity\.js"><\/script>/);
  assert.match(sidePanelHtml, /<script src="\.\.\/utils\/libraryStatus\.js"><\/script>/);
});

test("single-video exports record a library save on success", () => {
  const txtHooks = sidePanelScript.match(
    /recordSuccessfulLibrarySave\(safeState, \{ format: 'txt' \}\)/g,
  );
  assert.ok(txtHooks && txtHooks.length >= 1, "txt export records to library");
  assert.match(
    sidePanelScript,
    /recordSuccessfulLibrarySave\(safeState, \{ format: 'md' \}\)/,
  );
  assert.match(
    sidePanelScript,
    /recordSuccessfulLibrarySave\(safeState, \{ format: 'json' \}\)/,
  );
});

test("library saves are guarded behind the successful-download check", () => {
  // The library recorder must sit inside the same `if (didDownload)` blocks as
  // the support nudge, so failed downloads are never recorded.
  const guardedBlocks = sidePanelScript.match(
    /if \(didDownload\) \{\s*recordSuccessfulDownloadForSupportNudge\(\);\s*recordSuccessfulLibrarySave\(/g,
  );
  assert.ok(
    guardedBlocks && guardedBlocks.length >= 3,
    "every single-video export guards the library save behind didDownload",
  );
});

test("bulk ZIP exports record library saves for playlists and channels", () => {
  assert.match(
    sidePanelScript,
    /recordBulkLibrarySaves\(successfulVideos, buildChannelParentRecord\(exportData\)/,
  );
  assert.match(
    sidePanelScript,
    /recordBulkLibrarySaves\(successfulVideos, buildPlaylistParentRecord\(exportData\)/,
  );
});

test("side panel renders a library status card in the video view", () => {
  assert.match(sidePanelHtml, /id="library-status-card"/);
  assert.match(sidePanelHtml, /id="library-status-badge"/);
  assert.match(sidePanelHtml, /id="library-status-text"/);
  assert.match(sidePanelCss, /\.library-status-card \{/);
  assert.match(sidePanelScript, /function renderLibraryStatusCard\(\)/);
});

test("library copy uses transcript-saved wording and the privacy line", () => {
  assert.match(sidePanelScript, /Already in Library/);
  assert.match(sidePanelScript, /Not saved yet/);
  assert.match(sidePanelScript, /add it to your Library/);
});

test("library copy never claims videos are downloaded", () => {
  assert.doesNotMatch(sidePanelScript, /video downloaded/i);
  assert.doesNotMatch(sidePanelHtml, /video downloaded/i);
});

test("the library feature adds no new Chrome permissions", () => {
  const allowedPermissions = [
    "downloads",
    "sidePanel",
    "scripting",
    "storage",
    "tabs",
  ];

  manifest.permissions.forEach((permission) => {
    assert.ok(
      allowedPermissions.includes(permission),
      `Unexpected permission added: ${permission}`,
    );
  });

  assert.equal(manifest.host_permissions.includes("<all_urls>"), false);
});
