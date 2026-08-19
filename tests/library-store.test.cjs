const assert = require("node:assert/strict");
const test = require("node:test");

const libraryStore = require("../src/utils/libraryStore.js");

function createStore() {
  return libraryStore.createLibraryStore({
    adapter: libraryStore.createMemoryAdapter()
  });
}

function createVideoRecord(overrides = {}) {
  return Object.assign(
    {
      id: "video:dQw4w9WgXcQ",
      type: "video",
      videoId: "dQw4w9WgXcQ",
      title: "How AI Agents Work",
      channelName: "Fireship",
      url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
      languageLabel: "English",
      languageCode: "en",
      transcriptText: "hello world",
      transcriptLength: 11,
      formatsAvailable: ["txt"],
      sourcePageType: "video"
    },
    overrides
  );
}

test("saving a video creates a library item record", async () => {
  const store = createStore();

  const saved = await store.saveTranscriptItem(createVideoRecord());

  assert.equal(saved.id, "video:dQw4w9WgXcQ");
  assert.equal(saved.saveCount, 1);
  assert.equal(saved.isFavorite, false);
  assert.ok(saved.firstSavedAt, "sets firstSavedAt");
  assert.equal(saved.lastSavedAt, saved.firstSavedAt);

  const items = await store.getAllItems();
  assert.equal(items.length, 1);
  assert.equal(items[0].transcriptText, "hello world");
});

test("getAllItemSummaries returns metadata without transcript bodies", async () => {
  const store = createStore();

  await store.saveTranscriptItem(createVideoRecord());

  const summaries = await store.getAllItemSummaries();

  assert.equal(summaries.length, 1);
  assert.equal(summaries[0].id, "video:dQw4w9WgXcQ");
  assert.equal(summaries[0].videoId, "dQw4w9WgXcQ");
  assert.equal(summaries[0].title, "How AI Agents Work");
  // The whole point of the crash fix: transcript text must NOT be hydrated by
  // the status/count read path.
  assert.equal(summaries[0].transcriptText, undefined);
  assert.equal(summaries[0].rows, undefined);

  // getAllItems still returns full bodies for the dashboard/detail views.
  const full = await store.getAllItems();
  assert.equal(full[0].transcriptText, "hello world");
});

test("getAllItemSummaries uses the adapter summary reader instead of full getAll", async () => {
  const memory = libraryStore.createMemoryAdapter();
  let summaryReads = 0;
  const adapter = Object.assign({}, memory, {
    getAll(storeName) {
      if (storeName === "libraryItems") {
        throw new Error("full library read should not run");
      }

      return memory.getAll(storeName);
    },
    getAllSummaries(storeName) {
      summaryReads += 1;
      return memory.getAllSummaries(storeName);
    }
  });
  const store = libraryStore.createLibraryStore({ adapter });

  await store.saveTranscriptItem(createVideoRecord({ transcriptText: "x".repeat(10000) }));
  const summaries = await store.getAllItemSummaries();

  assert.equal(summaryReads, 1);
  assert.equal(summaries.length, 1);
  assert.equal(summaries[0].transcriptText, undefined);
});

test("saving the same video again upserts instead of duplicating", async () => {
  const store = createStore();

  const first = await store.saveTranscriptItem(createVideoRecord());
  const second = await store.saveTranscriptItem(
    createVideoRecord({ formatsAvailable: ["md"] })
  );

  const items = await store.getAllItems();
  assert.equal(items.length, 1, "no duplicate library item");
  assert.equal(second.saveCount, 2, "increments saveCount");
  assert.equal(second.firstSavedAt, first.firstSavedAt, "keeps firstSavedAt");
  assert.deepEqual(
    second.formatsAvailable.slice().sort(),
    ["md", "txt"],
    "merges formats across saves"
  );
});

test("recording a download appends one row per successful export", async () => {
  const store = createStore();

  await store.saveTranscriptItem(createVideoRecord());
  await store.recordDownload({
    itemId: "video:dQw4w9WgXcQ",
    format: "txt",
    filename: "how-ai-agents-work.txt",
    source: "single-video"
  });
  await store.recordDownload({
    itemId: "video:dQw4w9WgXcQ",
    format: "md",
    filename: "how-ai-agents-work.md",
    source: "single-video"
  });

  const downloads = await store.getDownloadsForItem("video:dQw4w9WgXcQ");
  assert.equal(downloads.length, 2);
  assert.ok(downloads[0].downloadedAt, "stamps downloadedAt");
  assert.ok(downloads[0].id, "assigns an id");
});

test("shorts are tracked with the short type", async () => {
  const store = createStore();

  await store.saveTranscriptItem(
    createVideoRecord({ id: "video:abc12345678", type: "short", videoId: "abc12345678" })
  );

  const item = await store.getItem("video:abc12345678");
  assert.equal(item.type, "short");
});

test("deleting an item removes the item and its download rows", async () => {
  const store = createStore();

  await store.saveTranscriptItem(createVideoRecord());
  await store.recordDownload({ itemId: "video:dQw4w9WgXcQ", format: "txt" });

  await store.deleteItem("video:dQw4w9WgXcQ");

  assert.equal(await store.getItem("video:dQw4w9WgXcQ"), null);
  assert.equal((await store.getDownloadsForItem("video:dQw4w9WgXcQ")).length, 0);
});

test("setFavorite toggles the favorite flag on an existing item", async () => {
  const store = createStore();

  await store.saveTranscriptItem(createVideoRecord());
  const updated = await store.setFavorite("video:dQw4w9WgXcQ", true);

  assert.equal(updated.isFavorite, true);
  assert.equal((await store.getItem("video:dQw4w9WgXcQ")).isFavorite, true);
});

test("saveTranscriptItem rejects records without an id", async () => {
  const store = createStore();

  await assert.rejects(() => store.saveTranscriptItem({ type: "video" }));
});

test("mergeFormats dedupes and lowercases", () => {
  assert.deepEqual(
    libraryStore.mergeFormats(["TXT", "md"], ["md", "json"]),
    ["txt", "md", "json"]
  );
});

test("channel-sourced fields survive a save and re-save", async () => {
  const store = createStore();

  await store.saveTranscriptItem(
    createVideoRecord({
      sourceType: "channel",
      channelItemId: "channel:UC123456789012345678901",
      channelName: "MrBeast"
    })
  );

  // Re-saving the same video (e.g. a second channel scan) must not drop the
  // grouping fields that keep it out of the top-level grid.
  await store.saveTranscriptItem(
    createVideoRecord({
      sourceType: "channel",
      channelItemId: "channel:UC123456789012345678901"
    })
  );

  const saved = await store.getItem("video:dQw4w9WgXcQ");
  assert.equal(saved.sourceType, "channel");
  assert.equal(saved.channelItemId, "channel:UC123456789012345678901");
  assert.equal(saved.saveCount, 2);
});

test("mergeSavedItem keeps sourceType when re-saving without it", () => {
  const existing = libraryStore.mergeSavedItem(
    null,
    { id: "video:a", type: "video", sourceType: "channel", channelItemId: "channel:x" },
    "2026-07-02T00:00:00.000Z"
  );

  // A later save that omits sourceType should not clobber the stored value.
  const merged = libraryStore.mergeSavedItem(
    existing,
    { id: "video:a", type: "video", title: "Updated" },
    "2026-07-02T01:00:00.000Z"
  );

  assert.equal(merged.sourceType, "channel");
  assert.equal(merged.channelItemId, "channel:x");
  assert.equal(merged.title, "Updated");
});
