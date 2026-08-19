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

test("side panel loads the search + collections library modules", () => {
  assert.match(sidePanelHtml, /<script src="\.\.\/utils\/librarySearch\.js"><\/script>/);
  assert.match(sidePanelHtml, /<script src="\.\.\/utils\/libraryCollections\.js"><\/script>/);
});

test("top tab navigation exposes only Transcript and Library", () => {
  assert.match(sidePanelHtml, /id="tab-transcript"[\s\S]*>Transcript</);
  assert.match(sidePanelHtml, /id="tab-library"[\s\S]*>Library/);
  assert.doesNotMatch(sidePanelHtml, /id="tab-settings"/);
  // No Settings *tab* in the tab nav (a footer Settings button is fine).
  const navStart = sidePanelHtml.indexOf('id="tab-nav"');
  const navEnd = sidePanelHtml.indexOf("</nav>", navStart);
  assert.doesNotMatch(sidePanelHtml.slice(navStart, navEnd), />Settings</);
  assert.match(sidePanelHtml, /id="view-transcript"/);
  assert.match(sidePanelHtml, /id="view-library"/);
  assert.doesNotMatch(sidePanelHtml, /id="view-settings"/);
  assert.match(sidePanelScript, /function switchTab\(/);
  assert.doesNotMatch(sidePanelScript, /switchTab\('settings'\)/);
  assert.doesNotMatch(sidePanelScript, /tab === 'settings'/);
  assert.match(sidePanelCss, /\.tab-nav \{/);
  assert.match(sidePanelCss, /#view-transcript\[hidden\]/);
});

test("library heading is kept for a11y but visually hidden (tab already labels it)", () => {
  // The Library tab already names the view, so the heading is not shown.
  assert.match(sidePanelHtml, /<h1 class="library-heading visually-hidden">Library<\/h1>/);
  assert.doesNotMatch(sidePanelHtml, /<h1 class="library-heading">Library<\/h1>/);
  // The visible library header wrapper is gone.
  assert.doesNotMatch(sidePanelHtml, /<header class="library-header">/);
  assert.doesNotMatch(sidePanelCss, /\.library-header \{/);
  assert.doesNotMatch(sidePanelHtml, /Your Transcript Library/);
  assert.doesNotMatch(sidePanelCss, /\.library-subheading/);
});

test("search is the first control in the Library tab", () => {
  const headingIndex = sidePanelHtml.indexOf('class="library-heading');
  const searchIndex = sidePanelHtml.indexOf('id="library-search-input"');
  const filtersIndex = sidePanelHtml.indexOf('id="library-filters"');

  assert.ok(searchIndex > headingIndex, "search follows the hidden heading");
  assert.ok(searchIndex < filtersIndex, "search comes before the filters");
});

test("library dashboard has search, filters, and sort controls", () => {
  assert.match(sidePanelHtml, /id="library-search-input"/);
  assert.match(sidePanelHtml, /data-library-filter="all"/);
  assert.match(sidePanelHtml, /data-library-filter="videos"/);
  assert.match(sidePanelHtml, /data-library-filter="shorts"/);
  assert.match(sidePanelHtml, /data-library-filter="playlists"/);
  assert.match(sidePanelHtml, /data-library-filter="channels"/);
  assert.match(sidePanelHtml, /data-library-filter="favorites"/);
  assert.match(sidePanelHtml, /class="library-utility-row"/);
  assert.match(sidePanelHtml, /id="library-saved-count"/);
  assert.match(sidePanelHtml, /id="library-sort-select"/);
  assert.match(sidePanelHtml, /id="library-select-toggle"/);
  assert.match(sidePanelHtml, /class="library-sort-label visually-hidden">Sort saved transcripts<\/span>/);
  assert.doesNotMatch(sidePanelHtml, /class="library-sort-label">Sort<\/span>/);
  assert.match(sidePanelScript, /function renderLibraryGrid\(/);
  assert.match(sidePanelScript, /savedCount: document\.getElementById\('library-saved-count'\)/);
  assert.match(sidePanelScript, /function updateLibrarySavedCount\(/);
  assert.match(sidePanelScript, /queryLibraryItems/);
});

test("library controls use a quieter utility row", () => {
  assert.match(
    sidePanelHtml,
    /id="library-filters"[\s\S]*class="library-utility-row"[\s\S]*id="library-saved-count"[\s\S]*id="library-sort-select"[\s\S]*id="library-select-toggle"/,
  );
  assert.match(
    sidePanelCss,
    /\.library-filter\s*\{[\s\S]*?min-height:\s*20px;[\s\S]*?font-size:\s*10px;[\s\S]*?white-space:\s*nowrap;/,
  );
  assert.match(sidePanelCss, /\.library-utility-row\s*\{/);
  assert.match(sidePanelCss, /\.library-saved-count\s*\{/);
  assert.match(sidePanelCss, /\.library-utility-actions\s*\{/);
  assert.match(
    sidePanelCss,
    /\.library-select-toggle\s*\{[\s\S]*?border:\s*1px solid transparent;[\s\S]*?background:\s*transparent;/,
  );
  assert.doesNotMatch(sidePanelHtml, /library-sort-row/);
  assert.doesNotMatch(sidePanelCss, /\.library-sort-row/);
});

test("library dashboard renders cards with open, copy, export, and manage", () => {
  assert.match(sidePanelScript, /function renderLibraryCard\(/);
  assert.match(sidePanelScript, /library-card/);
  assert.match(sidePanelScript, /function createThumb\(/);
  assert.match(sidePanelScript, /function openItemUrl\(/);
  assert.match(sidePanelScript, /function copyItemTranscript\(/);
  assert.match(sidePanelScript, /function exportItemTranscript\(/);
  assert.match(sidePanelScript, /function openDetail\(/);
  assert.match(sidePanelScript, /createActionButton\('Open'/);
  assert.match(sidePanelScript, /createActionButton\('Copy'/);
  assert.match(sidePanelScript, /createActionButton\('Export'/);
  assert.match(sidePanelScript, /createActionButton\('Manage'/);
  assert.doesNotMatch(sidePanelScript, /createActionButton\('Details'/);
  assert.match(sidePanelCss, /\.library-card \{/);
});

test("library dashboard renders thumbnails and avatars inside one fixed media slot", () => {
  assert.match(sidePanelScript, /item\.type === 'channel'/);
  assert.match(sidePanelScript, /item\.avatarUrl/);
  assert.match(sidePanelScript, /item\.thumbnailUrl/);
  assert.match(sidePanelScript, /document\.createElement\('img'\)/);
  assert.match(sidePanelScript, /img\.loading = 'lazy'/);
  assert.match(sidePanelScript, /img\.addEventListener\('error'/);
  assert.match(sidePanelScript, /function createMediaSlot\(/);
  assert.match(sidePanelScript, /function createThumbFallback\(/);
  assert.match(sidePanelScript, /createMediaSlot\(item, 'library-card-media'\)/);
  assert.match(sidePanelScript, /slot\.appendChild\(createThumbFallback\(item\)\)/);
  assert.match(sidePanelCss, /\.library-card\s*\{[\s\S]*grid-template-columns:\s*58px minmax\(0, 1fr\);/);
  assert.match(sidePanelCss, /\.library-card\.has-select\s*\{[\s\S]*grid-template-columns:\s*18px 58px minmax\(0, 1fr\);/);
  assert.match(sidePanelCss, /\.library-card-media\s*\{[\s\S]*width:\s*58px;[\s\S]*height:\s*36px;/);
  assert.match(sidePanelCss, /\.library-card-thumb \{/);
  assert.match(sidePanelCss, /\.library-card-thumb\.is-avatar \{/);
  assert.match(sidePanelCss, /\.library-card-media\.is-avatar \.library-card-thumb-fallback \{/);
  assert.match(sidePanelCss, /\.library-card-thumb-fallback \{/);
});

test("library manage view focuses metadata and organization instead of duplicate quick actions", () => {
  assert.match(sidePanelScript, /library-detail-hero/);
  assert.match(sidePanelScript, /createMediaSlot\(item, 'library-detail-media'\)/);
  assert.match(sidePanelScript, /createDetailSection\('Saved info'\)/);
  assert.match(sidePanelScript, /createDetailSection\('Organization'\)/);
  assert.match(sidePanelScript, /appendDetailControlLabel\(tagGroup, 'Tags'\)/);
  assert.match(sidePanelScript, /appendDetailControlLabel\(collectionGroup, 'Collections'\)/);
  assert.match(sidePanelScript, /library-manage-favorite/);
  assert.match(sidePanelScript, /Remove from Library/);
  assert.match(sidePanelCss, /\.library-detail-hero \{/);
  assert.match(sidePanelCss, /\.library-detail-media \{/);
  assert.match(sidePanelCss, /\.library-manage-favorite \{/);
  assert.match(sidePanelCss, /\.library-detail-danger-btn \{/);
  assert.doesNotMatch(sidePanelScript, /Open on YouTube/);
  assert.doesNotMatch(sidePanelScript, /Copy Again/);
  assert.doesNotMatch(sidePanelScript, /Export Again/);
});

test("library dashboard has an empty state", () => {
  assert.match(sidePanelHtml, /id="library-empty"/);
  assert.match(sidePanelHtml, /Your Library is empty/);
  assert.match(sidePanelHtml, /Saved transcripts appear here after you export them\./);
  assert.match(sidePanelScript, /Saved transcripts appear here after you export them\./);
  assert.match(sidePanelCss, /\.library-empty \{/);
});

test("library exposes organization: favorites, tags, and collections", () => {
  assert.match(sidePanelScript, /function toggleFavorite\(/);
  assert.match(sidePanelScript, /function applyTagToItems\(/);
  assert.match(sidePanelScript, /function removeTagFromItem\(/);
  assert.match(sidePanelScript, /function toggleItemCollection\(/);
  assert.match(sidePanelScript, /function createCollectionAndAssign\(/);
});

test("library exposes bulk actions (export, tag, collection, delete)", () => {
  assert.match(sidePanelHtml, /id="library-bulk-export"/);
  assert.match(sidePanelHtml, /id="library-bulk-tag"/);
  assert.match(sidePanelHtml, /id="library-bulk-collection"/);
  assert.match(sidePanelHtml, /id="library-bulk-delete"/);
  assert.match(sidePanelScript, /function bulkExportSelected\(/);
  assert.match(sidePanelScript, /function deleteItems\(/);
  assert.match(sidePanelScript, /function setSelectMode\(/);
});

test("library view carries the local-privacy copy", () => {
  assert.match(
    sidePanelHtml,
    /Your Library is stored locally in your browser\./,
  );
  assert.match(
    sidePanelHtml,
    /ScribeDock only remembers transcripts you save through the extension\./,
  );
  assert.doesNotMatch(sidePanelHtml, /id="view-settings"/);
});

test("the Library footer shows one Settings button, not admin buttons", () => {
  assert.match(sidePanelHtml, /id="library-maintenance-summary"/);
  assert.match(sidePanelHtml, /id="library-settings-open"[\s\S]*>Settings</);
  // The footer no longer exposes export/clear directly.
  const footerStart = sidePanelHtml.indexOf('class="library-maintenance-actions"');
  const footerEnd = sidePanelHtml.indexOf("</div>", footerStart);
  const footer = sidePanelHtml.slice(footerStart, footerEnd);
  assert.doesNotMatch(footer, /library-export-backup/);
  assert.doesNotMatch(footer, /library-clear-library/);
  assert.match(sidePanelCss, /\.library-maintenance \{/);
});

test("the settings modal holds export, import, and a danger-zone clear", () => {
  assert.match(sidePanelHtml, /id="library-settings"/);
  assert.match(sidePanelHtml, /role="dialog"[\s\S]*aria-labelledby="library-settings-title"/);
  assert.match(sidePanelHtml, /id="library-export-backup"[\s\S]*>Export backup</);
  assert.match(sidePanelHtml, /id="library-import-backup"[\s\S]*>Import backup</);
  assert.match(sidePanelHtml, /id="library-clear-library"[\s\S]*is-danger[\s\S]*>Clear Library</);
  assert.match(sidePanelHtml, /is-danger-zone/);
  // Hidden JSON file input for importing.
  assert.match(sidePanelHtml, /id="library-import-file"[\s\S]*type="file"[\s\S]*accept="application\/json,\.json"/);
  // Local-privacy note lives in the modal.
  assert.match(sidePanelHtml, /Your Library is stored locally in your browser\./);
  assert.match(sidePanelScript, /function openLibrarySettings\(/);
  assert.match(sidePanelScript, /function closeLibrarySettings\(/);
  assert.match(sidePanelCss, /\.library-settings-card \{/);
});

test("import validates the backup and merges by stable id without clearing", () => {
  assert.match(sidePanelScript, /function importLibraryBackup\(data\)/);
  assert.match(sidePanelScript, /function isValidLibraryBackup\(data\)/);
  assert.match(sidePanelScript, /function handleImportFileSelected\(/);
  // Invalid JSON / not-a-backup toast.
  assert.match(sidePanelScript, /This does not look like a valid ScribeDock backup\./);
  // No valid items toast.
  assert.match(sidePanelScript, /No saved transcripts found in this backup\./);
  // Confirm before importing, mentioning merge (not duplicate) behavior.
  assert.match(sidePanelScript, /Existing matching items will be updated, not duplicated\./);
  // Upsert by id via the store; never clears during import.
  assert.match(sidePanelScript, /store\.saveTranscriptItem\(item\)/);
  assert.doesNotMatch(
    sidePanelScript.slice(
      sidePanelScript.indexOf("function importLibraryBackup"),
      sidePanelScript.indexOf("function openLibrarySettings"),
    ),
    /store\.clear\(/,
  );
});

test("import behaviour: validation + item counting", () => {
  // Evaluate isValidLibraryBackup and countValidBackupItems in isolation.
  function extract(name) {
    const marker = "function " + name + "(";
    const start = sidePanelScript.indexOf(marker);
    const bodyStart = sidePanelScript.indexOf("{", start);
    let depth = 0;
    let end = bodyStart;
    for (let i = bodyStart; i < sidePanelScript.length; i += 1) {
      if (sidePanelScript[i] === "{") depth += 1;
      if (sidePanelScript[i] === "}") {
        depth -= 1;
        if (depth === 0) {
          end = i + 1;
          break;
        }
      }
    }
    return sidePanelScript.slice(start, end);
  }

  const src = extract("isValidLibraryBackup") + "\n" + extract("countValidBackupItems");
  // eslint-disable-next-line no-new-func
  const api = new Function(
    src + "\nreturn { isValidLibraryBackup, countValidBackupItems };",
  )();

  assert.equal(api.isValidLibraryBackup(null), false);
  assert.equal(api.isValidLibraryBackup({ nope: 1 }), false);
  assert.equal(api.isValidLibraryBackup({ items: [] }), true);
  // Older backups with only items still validate.
  assert.equal(api.isValidLibraryBackup({ items: [{ id: "video:a" }] }), true);
  assert.equal(
    api.countValidBackupItems({ items: [{ id: "video:a" }, { id: "video:b" }, { noId: 1 }] }),
    2,
  );
  assert.equal(api.countValidBackupItems({ items: [] }), 0);
  assert.equal(api.countValidBackupItems(null), 0);
});

test("dashboard never claims videos are downloaded", () => {
  assert.doesNotMatch(sidePanelHtml, /video downloaded/i);
  assert.doesNotMatch(sidePanelScript, /video downloaded/i);
});

test("playlist and channel download rows expose a single download button", () => {
  // The separate "Download unsaved" / "Download New Only" button is gone.
  assert.doesNotMatch(sidePanelHtml, /id="btn-download-channel-new"/);
  assert.doesNotMatch(sidePanelHtml, /id="btn-download-playlist-new"/);
  assert.doesNotMatch(sidePanelHtml, /Download unsaved/);
  assert.doesNotMatch(sidePanelHtml, /Download New Only/);
  assert.doesNotMatch(sidePanelScript, /newOnly/);
  assert.doesNotMatch(sidePanelCss, /\.library-new-only/);

  // Exactly one download button remains per collection view.
  assert.match(sidePanelHtml, /id="btn-download-channel-zip"/);
  assert.match(sidePanelHtml, /id="btn-download-playlist-zip"/);

  // A quiet Library-awareness status line remains.
  assert.match(sidePanelHtml, /id="channel-library-status"/);
  assert.match(sidePanelHtml, /id="playlist-library-status"/);
  assert.match(sidePanelCss, /\.library-collection-status \{/);
});

test("collection status line stays subtle (no heavy pill/green block)", () => {
  const start = sidePanelCss.indexOf(".library-collection-status {");
  const end = sidePanelCss.indexOf("}", start);
  const rule = sidePanelCss.slice(start, end);

  assert.ok(start >= 0, "collection status rule exists");
  assert.match(rule, /border:\s*0/);
  assert.match(rule, /background:\s*none/);
  assert.doesNotMatch(rule, /var\(--accent-bg\)/);
});

test("collection status uses subtle saved-vs-unsaved copy states", () => {
  assert.match(sidePanelScript, /function buildCollectionStatusCopy\(split\)/);
  // Mixed state: "1 saved · 2 unsaved" (middot stored as a · escape).
  assert.match(sidePanelScript, /savedCount \+ ' saved \\u00b7 ' \+ newCount \+ ' unsaved'/);
  // All unsaved: "3 transcripts ready"
  assert.match(sidePanelScript, /total \+ ' ' \+ noun \+ ' ready'/);
  // All saved: "All 3 transcripts are already in Library"
  assert.match(sidePanelScript, /'All ' \+ total \+ ' ' \+ noun \+ ' are already in Library'/);
  assert.doesNotMatch(sidePanelScript, /video downloaded/i);
});

test("collection status copy handles each saved/unsaved combination", () => {
  // Extract and evaluate buildCollectionStatusCopy in isolation.
  const marker = "function buildCollectionStatusCopy(split)";
  const start = sidePanelScript.indexOf(marker);
  assert.ok(start >= 0, "buildCollectionStatusCopy exists");
  const bodyStart = sidePanelScript.indexOf("{", start);
  let depth = 0;
  let end = bodyStart;
  for (let i = bodyStart; i < sidePanelScript.length; i += 1) {
    if (sidePanelScript[i] === "{") depth += 1;
    if (sidePanelScript[i] === "}") {
      depth -= 1;
      if (depth === 0) {
        end = i + 1;
        break;
      }
    }
  }
  const source = sidePanelScript.slice(start, end);
  // eslint-disable-next-line no-new-func
  const buildCopy = new Function(source + "\nreturn buildCollectionStatusCopy;")();

  assert.equal(buildCopy({ total: 3, savedCount: 1, newCount: 2 }), "1 saved · 2 unsaved");
  assert.equal(buildCopy({ total: 3, savedCount: 0, newCount: 3 }), "3 transcripts ready");
  assert.equal(buildCopy({ total: 1, savedCount: 0, newCount: 1 }), "1 transcript ready");
  assert.equal(
    buildCopy({ total: 3, savedCount: 3, newCount: 0 }),
    "All 3 transcripts are already in Library",
  );
  assert.equal(buildCopy({ total: 0, savedCount: 0, newCount: 0 }), "");
  assert.equal(buildCopy(null), "");
});

test("paused/stopped scans still offer a clear download-ready action", () => {
  // The single download button is shown for paused/cancelled/completed states.
  assert.match(
    sidePanelScript,
    /shouldShowDownloadAction = !isSettling && \(isScanning \|\| isPausing \|\| isPaused \|\| isCancelled \|\| isCompleted\)/,
  );
  // When paused or stopped early, the label says "ready" so it's obviously
  // the action that downloads what's already available.
  assert.match(sidePanelScript, /const readyWord = isPaused \|\| isCancelled \? 'ready ' : ''/);
  assert.match(sidePanelScript, /\$\{readyWord\}\$\{transcriptLabel\}/);
  // The paused summary still tells the user results can be downloaded now.
  assert.match(sidePanelScript, /available transcripts can be downloaded now/);
  // The button only shows when there is something to download.
  assert.match(
    sidePanelScript,
    /btnDownloadChannelZip\.hidden = !canDownloadTranscripts \|\| !shouldShowDownloadAction/,
  );
});

test("channel rows use a bare circular avatar, not the video thumbnail box", () => {
  // Channel media is flagged is-avatar in the renderer.
  assert.match(sidePanelScript, /isChannel \? ' is-avatar' : ''/);

  // The is-avatar media container drops the rectangular box (border/background)
  // and becomes a round container.
  const start = sidePanelCss.indexOf(".library-card-media.is-avatar {");
  const end = sidePanelCss.indexOf("}", start);
  const rule = sidePanelCss.slice(start, end);

  assert.ok(start >= 0, "channel avatar media rule exists");
  assert.match(rule, /border:\s*0/);
  assert.match(rule, /border-radius:\s*999px/);
  assert.match(rule, /background:\s*transparent/);

  // Video rows still use the rectangular thumbnail box.
  assert.match(sidePanelCss, /\.library-card-media \{[\s\S]*?border:\s*1px solid var\(--border-subtle\)/);
});

test("library cards render up to two tags with a +N pill and a collection pill", () => {
  assert.match(sidePanelScript, /function buildCardChips\(item\)/);
  // Max two tags shown, then a +N overflow pill.
  assert.match(sidePanelScript, /tags\.slice\(0, 2\)/);
  assert.match(sidePanelScript, /'\+' \+ \(tags\.length - 2\)/);
  // A subtle single collection pill, not a big section.
  assert.match(sidePanelScript, /is-collection/);
  assert.match(sidePanelScript, /collectionNames\[0\]/);
  assert.match(sidePanelCss, /\.library-card-chip\.is-tag \{/);
  assert.match(sidePanelCss, /\.library-card-chip\.is-collection \{/);
});

test("tag removal and bulk tag/collection actions run through the store", () => {
  assert.match(sidePanelScript, /organizer\.removeTagFromItem\(itemId, tagId\)/);
  assert.match(sidePanelScript, /organizer\.addTagToItem\(itemId, label\)/);
  assert.match(sidePanelScript, /organizer\.addItemToCollection\(itemId, collectionId\)/);
  assert.match(sidePanelScript, /organizer\.createCollection\(name\)/);
  // Manage panel wires a remove (x) button per tag.
  assert.match(sidePanelScript, /removeTagFromItem\(item\.id, tagId\)/);
  assert.match(sidePanelScript, /Remove tag /);
});

test("every library mutation refreshes the shared UI (counts + badge)", () => {
  assert.match(sidePanelScript, /function refreshLibraryUi\(\)/);
  // Mutations call the shared refresh instead of ad-hoc renders.
  const mutationRefreshes = sidePanelScript.match(/refreshLibraryUi\(\)/g) || [];
  assert.ok(mutationRefreshes.length >= 6, "refreshLibraryUi is used by mutations");
  // The refresh reloads items and updates the maintenance summary + open detail.
  const start = sidePanelScript.indexOf("function refreshLibraryUi()");
  const body = sidePanelScript.slice(start, start + 500);
  assert.match(body, /loadLibraryItems\(\)/);
  assert.match(body, /renderLibraryMaintenanceSummary\(\)/);
  // The refresh re-renders whichever detail screen is open (item, channel, or
  // collection) via the shared dispatcher.
  assert.match(body, /renderActiveDetail\(\)/);
});

test("the Library tab badge hides at zero and updates after mutations", () => {
  // Badge shows a count when > 0 and is hidden when the library is empty.
  assert.match(
    sidePanelScript,
    /if \(count > 0\) \{[\s\S]*tabLibraryCount\.hidden = false;[\s\S]*\} else \{[\s\S]*tabLibraryCount\.hidden = true;/,
  );
  // Clear + delete both go through the shared refresh so the badge is never stale.
  const clearStart = sidePanelScript.indexOf("function clearLibrary()");
  const clearBody = sidePanelScript.slice(clearStart, clearStart + 700);
  assert.match(clearBody, /refreshLibraryUi\(\)/);
});

test("the dashboard adds no new Chrome permissions", () => {
  const allowedPermissions = ["downloads", "sidePanel", "scripting", "storage", "tabs"];

  manifest.permissions.forEach((permission) => {
    assert.ok(
      allowedPermissions.includes(permission),
      `Unexpected permission added: ${permission}`,
    );
  });

  assert.equal(manifest.host_permissions.includes("<all_urls>"), false);
});
