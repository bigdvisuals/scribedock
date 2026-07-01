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
