const assert = require("node:assert/strict");
const test = require("node:test");

const search = require("../src/utils/librarySearch.js");

function makeItems() {
  return [
    {
      id: "video:aaa",
      type: "video",
      title: "How AI Agents Work",
      channelName: "Fireship",
      languageLabel: "English",
      lastSavedAt: "2026-06-30T18:00:00Z",
      saveCount: 3,
      isFavorite: true,
      tags: ["ai", "research"]
    },
    {
      id: "video:bbb",
      type: "short",
      title: "This AI Tool Is Wild",
      channelName: "Marques Brownlee",
      languageLabel: "English",
      lastSavedAt: "2026-06-29T18:00:00Z",
      saveCount: 1,
      isFavorite: false,
      tags: []
    },
    {
      id: "playlist:ccc",
      type: "playlist",
      title: "AI Coding Course",
      channelName: "",
      lastScannedAt: "2026-06-28T18:00:00Z",
      saveCount: 0,
      isFavorite: false
    },
    {
      id: "channel:@fireship",
      type: "channel",
      title: "Fireship",
      channelName: "Fireship",
      lastScannedAt: "2026-06-27T18:00:00Z",
      saveCount: 0,
      isFavorite: false
    }
  ];
}

test("filters by type tab", () => {
  const items = makeItems();

  assert.equal(search.queryLibraryItems(items, { filter: "videos" }).length, 1);
  assert.equal(search.queryLibraryItems(items, { filter: "shorts" }).length, 1);
  assert.equal(search.queryLibraryItems(items, { filter: "playlists" }).length, 1);
  assert.equal(search.queryLibraryItems(items, { filter: "channels" }).length, 1);
  assert.equal(search.queryLibraryItems(items, { filter: "all" }).length, 4);
});

test("favorites filter returns only starred items", () => {
  const items = makeItems();
  const favorites = search.queryLibraryItems(items, { filter: "favorites" });

  assert.equal(favorites.length, 1);
  assert.equal(favorites[0].id, "video:aaa");
});

test("free-text search matches title, channel, and tags", () => {
  const items = makeItems();

  assert.equal(search.queryLibraryItems(items, { query: "agents" }).length, 1);
  assert.equal(search.queryLibraryItems(items, { query: "fireship" }).length, 2);
  assert.equal(search.queryLibraryItems(items, { query: "research" }).length, 1);
  assert.equal(search.queryLibraryItems(items, { query: "nomatch" }).length, 0);
});

test("multi-token search requires all tokens to match", () => {
  const items = makeItems();

  assert.equal(search.queryLibraryItems(items, { query: "ai agents" }).length, 1);
  assert.equal(search.queryLibraryItems(items, { query: "ai wild" }).length, 1);
  assert.equal(search.queryLibraryItems(items, { query: "ai nope" }).length, 0);
});

test("sort newest and oldest order by saved timestamp", () => {
  const items = makeItems();
  const newest = search.queryLibraryItems(items, { sort: "newest" });
  const oldest = search.queryLibraryItems(items, { sort: "oldest" });

  assert.equal(newest[0].id, "video:aaa");
  assert.equal(oldest[0].id, "channel:@fireship");
});

test("sort a-z orders by title", () => {
  const items = makeItems();
  const sorted = search.queryLibraryItems(items, { sort: "a-z" });

  assert.equal(sorted[0].title, "AI Coding Course");
});

test("sort most-saved orders by save count", () => {
  const items = makeItems();
  const sorted = search.queryLibraryItems(items, { sort: "most-saved" });

  assert.equal(sorted[0].id, "video:aaa");
});

test("does not mutate the source array", () => {
  const items = makeItems();
  const firstIdBefore = items[0].id;

  search.queryLibraryItems(items, { sort: "a-z", filter: "videos" });

  assert.equal(items[0].id, firstIdBefore);
  assert.equal(items.length, 4);
});

test("countByFilter tallies each tab", () => {
  const counts = search.countByFilter(makeItems());

  assert.equal(counts.all, 4);
  assert.equal(counts.videos, 1);
  assert.equal(counts.shorts, 1);
  assert.equal(counts.playlists, 1);
  assert.equal(counts.channels, 1);
  assert.equal(counts.favorites, 1);
});

test("transcript text is only searched when opted in", () => {
  const items = [
    {
      id: "video:zzz",
      type: "video",
      title: "Untitled",
      transcriptText: "a rare needle inside the body"
    }
  ];

  assert.equal(search.queryLibraryItems(items, { query: "needle" }).length, 0);
  assert.equal(
    search.queryLibraryItems(items, { query: "needle", searchTranscriptText: true }).length,
    1,
  );
});
