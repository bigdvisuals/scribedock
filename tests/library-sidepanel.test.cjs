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
  const headerEndIndex = sidePanelHtml.indexOf("</header>");

  assert.ok(languageRowIndex >= 0, "language row exists");
  assert.ok(libraryPillIndex > languageRowIndex, "library status is inside the header language row");
  assert.ok(libraryPillIndex < headerEndIndex, "library status stays inside the video header");
  assert.match(sidePanelHtml, /id="library-status-pill"/);
  assert.match(sidePanelCss, /\.library-status-pill \{/);
  assert.match(sidePanelScript, /function renderLibraryStatusPill\(\)/);
  assert.doesNotMatch(sidePanelHtml, /id="library-status-card"/);
  assert.doesNotMatch(sidePanelCss, /\.library-status-card/);
});

test("the In Library pill is a Library shortcut, not a popover", () => {
  // The old saved-item popover and its Remove action are gone.
  assert.doesNotMatch(sidePanelHtml, /id="library-status-popover"/);
  assert.doesNotMatch(sidePanelHtml, /id="library-status-remove"/);
  assert.doesNotMatch(sidePanelCss, /\.library-status-popover/);
  assert.doesNotMatch(sidePanelScript, /function toggleLibraryStatusPopover\(/);
  assert.doesNotMatch(sidePanelScript, /function removeCurrentLibraryItemFromPill\(/);

  // Clicking the pill navigates to the exact saved item in the Library.
  assert.match(sidePanelScript, /function openSavedLibraryItemFromPill\(/);
  assert.match(sidePanelScript, /function showLibraryItem\(itemId\)/);
  assert.match(sidePanelScript, /openSavedLibraryItemFromPill\(\)/);

  // The pill uses the accessible shortcut label.
  assert.match(sidePanelScript, /View saved transcript in Library/);
});

test("showLibraryItem clears search/filter and finds the exact card", () => {
  const start = sidePanelScript.indexOf("function showLibraryItem(itemId)");
  const end = sidePanelScript.indexOf("function highlightLibraryCard(");
  const showBody = sidePanelScript.slice(start, end);

  assert.ok(start >= 0, "showLibraryItem exists");
  assert.match(showBody, /switchTab\('library'\)/);
  assert.match(showBody, /libraryState\.query = ''/);
  assert.match(showBody, /libraryState\.filter = 'all'/);
  assert.match(showBody, /highlightLibraryCard\(itemId\)/);

  // The highlight helper locates the exact card by item id and glows it.
  assert.match(sidePanelScript, /data-item-id="/);
  assert.match(sidePanelScript, /is-library-target/);
  assert.match(sidePanelCss, /\.library-card\.is-library-target \{/);
});

test("the In Library pill stays non-clickable when not saved", () => {
  // Not-saved pills are aria-disabled and removed from the tab order; the click
  // and keydown handlers bail out on aria-disabled.
  assert.match(sidePanelScript, /setAttribute\('aria-disabled', isSaved \? 'false' : 'true'\)/);
  assert.match(sidePanelScript, /tabIndex = isSaved \? 0 : -1/);
  assert.match(
    sidePanelScript,
    /getAttribute\('aria-disabled'\) === 'true'\)\s*\{\s*return;/,
  );
});

test("library copy uses compact transcript status wording", () => {
  assert.match(sidePanelHtml, /Not in Library/);
  assert.match(sidePanelScript, /'In Library'/);
  assert.match(sidePanelScript, /'Not in Library'/);
  assert.doesNotMatch(sidePanelScript, /Download this transcript to add it to your Library/);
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
