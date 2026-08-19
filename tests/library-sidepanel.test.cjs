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
  // Each ZIP part is persisted before its rows are released. Awaiting these
  // writes prevents a completed download from losing its channel/playlist card
  // when the side panel closes.
  assert.match(
    sidePanelScript,
    /await recordBulkLibrarySaves\(partVideos, channelParent, \{/,
  );
  assert.match(
    sidePanelScript,
    /await recordBulkLibrarySaves\(partVideos, playlistParent, \{/,
  );
  assert.doesNotMatch(sidePanelScript, /const videosForLibrary = \[\]/);
});

test("bulk saves commit the parent before child transcript batches", () => {
  const start = sidePanelScript.indexOf("function recordBulkLibrarySaves(successes, parent, options)");
  const end = sidePanelScript.indexOf("function buildPlaylistParentRecord(exportData)");
  const body = sidePanelScript.slice(start, end);

  assert.ok(start >= 0, "recordBulkLibrarySaves exists");
  assert.ok(
    body.indexOf("await store.saveTranscriptItem(\n            Object.assign({}, parent") <
      body.indexOf("const records = safeSuccesses"),
    "parent is durable before child batches begin"
  );
  assert.match(body, /const batchSize = 8;/);
  assert.match(body, /await Promise\.all\(/);
});

test("library list views keep transcript bodies lazy and paginate large results", () => {
  const loadStart = sidePanelScript.indexOf("function loadLibraryItems()");
  const loadEnd = sidePanelScript.indexOf("function refreshLibraryAfterSave()");
  const loadBody = sidePanelScript.slice(loadStart, loadEnd);
  const renderStart = sidePanelScript.indexOf("function renderLibraryGrid()");
  const renderBody = sidePanelScript.slice(renderStart, renderStart + 1800);

  assert.match(loadBody, /getLibraryItemSummaries\(store\)/);
  assert.doesNotMatch(loadBody, /store\.getAllItems\(\)/);
  assert.match(sidePanelScript, /function loadFullLibraryItem\(item\)/);
  assert.match(sidePanelScript, /const LIBRARY_PAGE_SIZE = 100;/);
  assert.match(renderBody, /visible\.slice\(pageStart, pageStart \+ LIBRARY_PAGE_SIZE\)/);
  assert.match(sidePanelHtml, /id="library-pagination"/);
});

test("missing legacy channel parents are restored only from channel download records", () => {
  const start = sidePanelScript.indexOf("function restoreMissingChannelParents(items, store)");
  const end = sidePanelScript.indexOf("function loadLibraryItems()");
  const body = sidePanelScript.slice(start, end);

  assert.ok(start >= 0, "legacy channel recovery exists");
  assert.match(body, /download\.source === 'channel'/);
  assert.match(body, /channelDownloadItemIds\[download\.itemId\] = true/);
  assert.match(body, /buildRecoveredChannelItemId\(item\.channelName\)/);
  assert.match(body, /store\.saveTranscriptItem\(cleanParent\)/);
  assert.doesNotMatch(body, /source === 'single-video'/);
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

test("playlist and channel pages render source-level library status", () => {
  assert.match(sidePanelScript, /function getSourceItemIdForMode\(mode\)/);
  assert.match(sidePanelScript, /buildPlaylistItemId\(context\.playlistId/);
  assert.match(sidePanelScript, /buildChannelItemId\(/);
  assert.match(sidePanelScript, /function buildSourceLibraryStatusCopy\(/);
  assert.match(sidePanelScript, /'Partial Library'/);
  assert.match(sidePanelScript, /'Last downloaded ' \+ savedDate/);
  assert.match(sidePanelScript, /maybeRefreshCollectionLibraryStatus\('channel'\)/);
  assert.match(sidePanelScript, /maybeRefreshCollectionLibraryStatus\('playlist'\)/);
});

test("library status refresh is suppressed while a scan is in progress", () => {
  // Regression guard for the mid-scan OOM crash: an active scan fires a
  // state-change message per completed video, and each refresh reads the whole
  // Library. maybeRefreshCollectionLibraryStatus must bail out for in-progress
  // scan statuses so the large-Library read only happens once, on settle.
  const start = sidePanelScript.indexOf("function maybeRefreshCollectionLibraryStatus(mode)");
  const body = sidePanelScript.slice(start, start + 900);

  assert.ok(start >= 0, "maybeRefreshCollectionLibraryStatus exists");
  assert.match(sidePanelScript, /IN_PROGRESS_SCAN_STATUSES = \{ scanning: true, pausing: true, settling: true \}/);
  assert.match(body, /if \(IN_PROGRESS_SCAN_STATUSES\[scanStatus\]\) \{\s*return;/);
});

test("collection status reads library metadata without transcript bodies", () => {
  // The status/count paths use getAllItemSummaries so a large Library's
  // transcript text is never hydrated into the side panel during a scan.
  assert.match(sidePanelScript, /function getLibraryItemSummaries\(store\)/);
  assert.match(sidePanelScript, /safeStore\.getAllItemSummaries\(\)/);
  assert.match(sidePanelScript, /getLibraryItemSummaries\(store\)/);
  assert.doesNotMatch(sidePanelScript, /store\.getAllItems\(\)\.catch\(\(\) => \[\]\),\s*\n\s*splitPromise/);
});

test("playlist and channel library badges refresh after library mutations", () => {
  assert.match(sidePanelScript, /function refreshVisibleCollectionLibraryStatus\(\)/);
  assert.match(sidePanelScript, /function resetCollectionLibraryStatusSignatures\(\)/);
  assert.match(sidePanelScript, /resetCollectionLibraryStatusSignatures\(\);\s*loadLibraryItems\(\)/);
  assert.match(sidePanelScript, /refreshVisibleCollectionLibraryStatus\(\)/);
});

test("channel parent records prefer a real UC channel id when available", () => {
  const start = sidePanelScript.indexOf("function buildChannelParentRecord(exportData)");
  const body = sidePanelScript.slice(start, start + 900);

  assert.ok(start >= 0, "buildChannelParentRecord exists");
  assert.match(body, /getChannelIdFromUrl\(safeData\.channelUrl\)/);
  assert.match(body, /buildChannelItemId\(channelId, handle\)/);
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

// --- Channel grouping (clean Library) ------------------------------------

test("bulk channel saves stamp children with a channel sourceType", () => {
  // buildChildSourceFields is the switch that keeps channel videos out of the
  // top-level grid.
  assert.match(sidePanelScript, /function buildChildSourceFields\(parent\)/);
  assert.match(sidePanelScript, /sourceType: 'channel'/);
  assert.match(sidePanelScript, /channelItemId: safeParent\.id/);
  // The parent record is threaded into the child builder.
  assert.match(
    sidePanelScript,
    /buildChildItemFromBulkVideo\(video, format, parent\)/,
  );
});

test("the top-level grid hides channel children unless searching", () => {
  assert.match(sidePanelScript, /function buildChannelChildIndex\(\)/);
  const start = sidePanelScript.indexOf("function getVisibleItems()");
  const body = sidePanelScript.slice(start, start + 900);
  // Channel children are filtered out of the source list when not searching.
  assert.match(body, /buildChannelChildIndex\(\)/);
  assert.match(body, /isSearching/);
});

test("channel migration infers children from the parent's childVideoIds", () => {
  const start = sidePanelScript.indexOf("function buildChannelChildIndex()");
  const body = sidePanelScript.slice(start, start + 1400);
  assert.match(body, /item\.sourceType === 'channel'/);
  assert.match(body, /item\.childVideoIds/);
  assert.match(body, /buildVideoItemId/);
});

// --- Channel detail view -------------------------------------------------

test("channel cards open a drill-in channel detail view", () => {
  assert.match(sidePanelScript, /function openChannelDetail\(channelItemId\)/);
  assert.match(sidePanelScript, /function renderChannelDetail\(channelItemId\)/);
  // Clicking a channel card (and its Open button) opens the detail view.
  assert.match(sidePanelScript, /openChannelDetail\(item\.id\)/);
});

test("deleting one channel video does not delete the whole channel", () => {
  assert.match(sidePanelScript, /function removeVideoFromChannel\(item, channel\)/);
  const start = sidePanelScript.indexOf("function deleteChannel(channel, children)");
  const body = sidePanelScript.slice(start, start + 900);
  // Deleting a channel confirms and only then removes the group + its children.
  assert.match(body, /window\.confirm/);
  assert.match(body, /channel\.id/);
});

// --- Collections as folders ----------------------------------------------

test("the Library renders a Collections section with an empty state", () => {
  assert.match(sidePanelScript, /function renderCollectionsSection\(\)/);
  assert.match(sidePanelHtml, /id="library-collections-section"/);
  assert.match(sidePanelHtml, /id="library-collections-create"/);
  assert.match(
    sidePanelHtml,
    /No collections yet\. Create folders to organize/,
  );
});

test("collection detail view lists members and can export the folder", () => {
  assert.match(sidePanelScript, /function openCollectionDetail\(collectionId\)/);
  assert.match(sidePanelScript, /function renderCollectionDetail\(collectionId\)/);
  assert.match(sidePanelScript, /function exportItemsAsZip\(items, baseName\)/);
});

test("deleting a collection keeps the saved transcripts", () => {
  const start = sidePanelScript.indexOf("function confirmDeleteCollection(collection)");
  const body = sidePanelScript.slice(start, start + 700);
  // The confirm copy promises transcripts stay, and we only call deleteCollection
  // (which removes join rows, never the items themselves).
  assert.match(body, /saved transcripts stay in your Library/);
  assert.match(body, /organizer\.deleteCollection\(collection\.id\)/);
});

test("every card type can be added to a collection", () => {
  assert.match(
    sidePanelScript,
    /createActionButton\('Add to collection', \(\) => promptMoveToCollection\(\[item\.id\]\)\)/,
  );
});

test("the collections and group-detail styles are defined", () => {
  assert.match(sidePanelCss, /\.library-collection-card/);
  assert.match(sidePanelCss, /\.library-group-row/);
  assert.match(sidePanelCss, /\.library-group-toolbar/);
});
