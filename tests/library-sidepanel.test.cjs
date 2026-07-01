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

test("library saves include thumbnail and avatar metadata when available", () => {
  assert.match(sidePanelScript, /function buildYouTubeThumbnailUrl\(videoId\)/);
  assert.match(
    sidePanelScript,
    /thumbnailUrl: safeState\.thumbnailUrl \|\| buildYouTubeThumbnailUrl\(safeState\.videoId\)/,
  );
  assert.match(
    sidePanelScript,
    /thumbnailUrl: safeVideo\.thumbnailUrl \|\| buildYouTubeThumbnailUrl\(safeVideo\.videoId\)/,
  );
  assert.match(
    sidePanelScript,
    /thumbnailUrl: safeData\.thumbnailUrl \|\| firstSavedVideoThumbnail\(safeData\.successes\)/,
  );
  assert.match(sidePanelScript, /avatarUrl: safeData\.channelAvatarUrl \|\| ''/);
});

test("side panel renders a compact library status pill in the header", () => {
  const languageRowIndex = sidePanelHtml.indexOf('<div class="language-row">');
  const libraryPillIndex = sidePanelHtml.indexOf('id="library-status-wrap"');
  const popoverIndex = sidePanelHtml.indexOf('id="library-status-popover"');
  const headerEndIndex = sidePanelHtml.indexOf("</header>");
  const appShellEndIndex = sidePanelHtml.indexOf("</section>");
  const toolbarIndex = sidePanelHtml.indexOf('id="toolbar"');
  const betweenHeaderAndToolbar = sidePanelHtml.slice(headerEndIndex, toolbarIndex);

  assert.ok(languageRowIndex >= 0, "language row exists");
  assert.ok(libraryPillIndex > languageRowIndex, "library status is inside the header language row");
  assert.ok(libraryPillIndex < headerEndIndex, "library status stays inside the video header");
  assert.ok(popoverIndex > appShellEndIndex, "popover is portaled outside the clipped app shell");
  assert.doesNotMatch(betweenHeaderAndToolbar, /library-status/);
  assert.match(sidePanelHtml, /id="library-status-pill"/);
  assert.match(sidePanelCss, /\.library-status-pill \{/);
  assert.match(sidePanelCss, /\.library-status-popover \{/);
  assert.match(sidePanelScript, /function renderLibraryStatusPill\(\)/);
  assert.doesNotMatch(sidePanelHtml, /id="library-status-card"/);
  assert.doesNotMatch(sidePanelCss, /\.library-status-card/);
});

test("library copy uses compact transcript status wording", () => {
  assert.match(sidePanelHtml, /Not in Library/);
  assert.match(sidePanelHtml, /In Library/);
  assert.match(sidePanelScript, /'In Library'/);
  assert.match(sidePanelScript, /'Not in Library'/);
  assert.doesNotMatch(sidePanelScript, /Download this transcript to add it to your Library/);
});

test("library copy never claims videos are downloaded", () => {
  assert.doesNotMatch(sidePanelScript, /video downloaded/i);
  assert.doesNotMatch(sidePanelHtml, /video downloaded/i);
});

test("saved library pill exposes a popover and remove action", () => {
  assert.match(sidePanelHtml, /id="library-status-popover"/);
  assert.match(sidePanelHtml, /id="library-status-remove"/);
  assert.match(sidePanelScript, /function toggleLibraryStatusPopover\(\)/);
  assert.match(sidePanelScript, /function positionLibraryStatusPopover\(\)/);
  assert.match(sidePanelScript, /function removeCurrentLibraryItemFromPill\(\)/);
  assert.match(sidePanelScript, /store\.deleteItem\(itemId\)/);
  assert.match(sidePanelScript, /aria-expanded/);
});

test("saved library popover uses fixed ScribeDock styling", () => {
  assert.match(
    sidePanelCss,
    /\.library-status-popover\s*\{[\s\S]*position:\s*fixed;[\s\S]*top:\s*var\(--library-status-popover-top/,
  );
  assert.match(sidePanelCss, /border:\s*1px solid rgba\(112, 230, 189, 0\.28\);/);
  assert.match(sidePanelCss, /background:[\s\S]*rgba\(20, 32, 27, 0\.98\);/);
  assert.match(sidePanelCss, /backdrop-filter:\s*blur\(10px\) saturate\(125%\);/);
  assert.doesNotMatch(sidePanelHtml, /scribedock-liquid-glass/);
  assert.doesNotMatch(sidePanelCss, /filter:\s*url/);
  assert.match(sidePanelScript, /clearLibraryStatusPopoverPosition/);
  assert.match(sidePanelScript, /positionLibraryStatusPopover\(\);/);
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
