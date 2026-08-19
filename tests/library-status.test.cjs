const assert = require("node:assert/strict");
const test = require("node:test");

const status = require("../src/utils/libraryStatus.js");

test("reports not-saved when there is no saved item", () => {
  assert.deepEqual(status.getVideoStatus(null), { state: "not-saved" });
});

test("reports already-in-library with saved metadata", () => {
  const result = status.getVideoStatus({
    id: "video:dQw4w9WgXcQ",
    title: "How AI Agents Work",
    channelName: "Fireship",
    languageLabel: "English",
    formatsAvailable: ["txt", "md"],
    firstSavedAt: "2026-06-30T18:00:00Z",
    lastSavedAt: "2026-06-30T18:05:00Z",
    saveCount: 2
  });

  assert.equal(result.state, "already-in-library");
  assert.equal(result.itemId, "video:dQw4w9WgXcQ");
  assert.equal(result.saveCount, 2);
  assert.deepEqual(result.formatsAvailable, ["txt", "md"]);
});

test("computes partial saved/new counts for a playlist", () => {
  const scanned = [
    { videoId: "aaaaaaaaaaa" },
    { videoId: "bbbbbbbbbbb" },
    { videoId: "ccccccccccc" },
    { videoId: "ddddddddddd" }
  ];
  const saved = [
    { id: "video:aaaaaaaaaaa", type: "video", videoId: "aaaaaaaaaaa" },
    { id: "video:ccccccccccc", type: "video", videoId: "ccccccccccc" }
  ];

  const result = status.getCollectionStatus(scanned, saved);

  assert.equal(result.totalSeen, 4);
  assert.equal(result.savedCount, 2);
  assert.equal(result.newCount, 2);
  assert.deepEqual(result.newVideoIds, ["bbbbbbbbbbb", "ddddddddddd"]);
});

test("derives saved video ids from item id when videoId is missing", () => {
  const scanned = [{ videoId: "aaaaaaaaaaa" }, { videoId: "bbbbbbbbbbb" }];
  const saved = [{ id: "video:aaaaaaaaaaa", type: "video" }];

  const result = status.getCollectionStatus(scanned, saved);

  assert.equal(result.savedCount, 1);
  assert.deepEqual(result.newVideoIds, ["bbbbbbbbbbb"]);
});

test("ignores non-video saved items and dedupes scanned ids", () => {
  const scanned = [
    { videoId: "aaaaaaaaaaa" },
    { videoId: "aaaaaaaaaaa" },
    { videoId: "bbbbbbbbbbb" }
  ];
  const saved = [
    { id: "playlist:PLxyz", type: "playlist" },
    { id: "channel:@fireship", type: "channel" }
  ];

  const result = status.getCollectionStatus(scanned, saved);

  assert.equal(result.totalSeen, 2, "dedupes scanned ids");
  assert.equal(result.savedCount, 0);
  assert.equal(result.newCount, 2);
});

test("selectNewVideos returns only the missing videos", () => {
  const scanned = [
    { videoId: "aaaaaaaaaaa", title: "A" },
    { videoId: "bbbbbbbbbbb", title: "B" },
    { videoId: "ccccccccccc", title: "C" }
  ];

  const result = status.selectNewVideos(scanned, ["bbbbbbbbbbb", "ccccccccccc"]);

  assert.equal(result.length, 2);
  assert.deepEqual(
    result.map((video) => video.videoId),
    ["bbbbbbbbbbb", "ccccccccccc"]
  );
});

test("selectNewVideos returns empty when nothing is new", () => {
  const scanned = [{ videoId: "aaaaaaaaaaa" }];

  assert.deepEqual(status.selectNewVideos(scanned, []), []);
});
