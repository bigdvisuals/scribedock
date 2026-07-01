const assert = require("node:assert/strict");
const test = require("node:test");

const identity = require("../src/utils/libraryIdentity.js");

test("builds a stable video item id from a video id", () => {
  assert.equal(identity.buildVideoItemId("dQw4w9WgXcQ"), "video:dQw4w9WgXcQ");
});

test("builds a video item id from a watch url", () => {
  assert.equal(
    identity.buildVideoItemId("https://www.youtube.com/watch?v=dQw4w9WgXcQ"),
    "video:dQw4w9WgXcQ"
  );
});

test("builds a video item id from a shorts url", () => {
  assert.equal(
    identity.buildVideoItemId("https://www.youtube.com/shorts/dQw4w9WgXcQ"),
    "video:dQw4w9WgXcQ"
  );
});

test("returns empty for invalid video ids", () => {
  assert.equal(identity.buildVideoItemId("not-a-real-id"), "");
  assert.equal(identity.buildVideoItemId(""), "");
});

test("builds playlist item ids", () => {
  assert.equal(identity.buildPlaylistItemId("PLabc123"), "playlist:PLabc123");
  assert.equal(identity.buildPlaylistItemId(""), "");
});

test("prefers UC channel id over handle", () => {
  assert.equal(
    identity.buildChannelItemId("UC1234567890123456789012", "@fireship"),
    "channel:UC1234567890123456789012"
  );
});

test("falls back to normalized handle when no UC id", () => {
  assert.equal(identity.buildChannelItemId("", "@Fireship"), "channel:@fireship");
  assert.equal(identity.buildChannelItemId("fireship", ""), "channel:@fireship");
});

test("parseItemId classifies channel ids correctly", () => {
  assert.deepEqual(identity.parseItemId("video:dQw4w9WgXcQ"), {
    type: "video",
    value: "dQw4w9WgXcQ",
    isChannelHandle: false,
    isChannelUcId: false
  });

  const ucId = identity.parseItemId("channel:UC1234567890123456789012");
  assert.equal(ucId.isChannelUcId, true);
  assert.equal(ucId.isChannelHandle, false);

  const handle = identity.parseItemId("channel:@fireship");
  assert.equal(handle.isChannelHandle, true);
  assert.equal(handle.isChannelUcId, false);
});

test("identifies a video watch page", () => {
  const result = identity.identifyPageFromUrl(
    "https://www.youtube.com/watch?v=dQw4w9WgXcQ"
  );

  assert.equal(result.type, "video");
  assert.equal(result.id, "video:dQw4w9WgXcQ");
});

test("identifies a shorts page as short type", () => {
  const result = identity.identifyPageFromUrl(
    "https://www.youtube.com/shorts/dQw4w9WgXcQ"
  );

  assert.equal(result.type, "short");
  assert.equal(result.id, "video:dQw4w9WgXcQ");
});

test("identifies a playlist page", () => {
  const result = identity.identifyPageFromUrl(
    "https://www.youtube.com/playlist?list=PLabc123"
  );

  assert.equal(result.type, "playlist");
  assert.equal(result.id, "playlist:PLabc123");
});

test("identifies a channel page by handle", () => {
  const result = identity.identifyPageFromUrl(
    "https://www.youtube.com/@fireship/videos"
  );

  assert.equal(result.type, "channel");
  assert.equal(result.id, "channel:@fireship");
});
