const assert = require("node:assert/strict");
const test = require("node:test");

const playlist = require("../src/utils/playlist.js");

function createAnchor(href, title, options = {}) {
  const card = options.noCard
    ? null
    : {
        querySelector(selector) {
          if (selector.indexOf("video-title") !== -1 || selector === "#video-title") {
            return {
              textContent: options.cardTitle || title || "",
              getAttribute(name) {
                return name === "title" ? options.cardTitle || title || "" : "";
              }
            };
          }

          if (selector === "img" && options.thumbnailUrl) {
            return {
              currentSrc: options.thumbnailUrl,
              src: options.thumbnailUrl
            };
          }

          return null;
        }
      };

  return {
    textContent: title || "",
    getAttribute(name) {
      if (name === "href") {
        return href;
      }

      if (name === "title" || name === "aria-label") {
        return title || "";
      }

      return "";
    },
    closest() {
      return card;
    },
    querySelector(selector) {
      if (selector === "img" && options.thumbnailUrl) {
        return {
          currentSrc: options.thumbnailUrl,
          src: options.thumbnailUrl
        };
      }

      return null;
    }
  };
}

function createPlaylistTitleDocument(selectorMap) {
  return {
    querySelector(selector) {
      return selectorMap[selector] || null;
    }
  };
}

function createTextElement(text, attributes = {}) {
  return {
    textContent: text || "",
    innerText: text || "",
    getAttribute(name) {
      return attributes[name] || "";
    }
  };
}

test("detects playlist-capable URLs", () => {
  assert.equal(
    playlist.detectPlaylistPage("https://www.youtube.com/playlist?list=PLabc123"),
    true
  );
  assert.equal(
    playlist.detectPlaylistPage("https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=PLabc123"),
    true
  );
  assert.equal(
    playlist.detectPlaylistPage("https://www.youtube.com/watch?v=dQw4w9WgXcQ"),
    false
  );
});

test("parses watch_videos queue URLs with encoded IDs, duplicates, and title", () => {
  assert.deepEqual(
    playlist.parseWatchVideosQueueUrl(
      "https://www.youtube.com/watch_videos?video_ids=VfohKtPKzeo%2CBXOYyhVRQV0%2Cbad%2CVfohKtPKzeo&title=Next+Level+Kitchen+%E2%80%A2+Top+episodes+for+you"
    ),
    {
      isQueue: true,
      videoIds: ["VfohKtPKzeo", "BXOYyhVRQV0"],
      title: "Next Level Kitchen • Top episodes for you"
    }
  );
});

test("extracts real playlist title from modern visible playlist headers", () => {
  const fakeDocument = createPlaylistTitleDocument({
    "yt-page-header-renderer h1": createTextElement("  Best of   Startup Secrets  ")
  });

  assert.deepEqual(playlist.getPlaylistMetadataFromDocument(fakeDocument), {
    playlistTitle: "Best of Startup Secrets"
  });
});

test("extracts watch-page playlist title from attributes when visible text is empty", () => {
  const fakeDocument = createPlaylistTitleDocument({
    "ytd-playlist-panel-renderer #title": createTextElement("", {
      title: "Best of Startup Secrets &amp; Founder Lessons"
    })
  });

  assert.deepEqual(playlist.getPlaylistMetadataFromDocument(fakeDocument), {
    playlistTitle: "Best of Startup Secrets & Founder Lessons"
  });
});

test("keeps playlist metadata empty when no real title exists", () => {
  const fakeDocument = createPlaylistTitleDocument({});

  assert.deepEqual(playlist.getPlaylistMetadataFromDocument(fakeDocument), {
    playlistTitle: ""
  });
});

test("extracts watch_videos queue items without requiring playlist DOM links", () => {
  const fakeDocument = {
    querySelector() {
      return null;
    },
    querySelectorAll() {
      return [];
    }
  };

  assert.deepEqual(
    playlist.extractPlaylistVideoLinks(
      fakeDocument,
      "https://www.youtube.com/watch_videos?video_ids=VfohKtPKzeo%2CBXOYyhVRQV0%2CVfohKtPKzeo"
    ),
    [
      {
        videoId: "VfohKtPKzeo",
        url: "https://www.youtube.com/watch?v=VfohKtPKzeo",
        title: "",
        thumbnailUrl: "",
        index: 1
      },
      {
        videoId: "BXOYyhVRQV0",
        url: "https://www.youtube.com/watch?v=BXOYyhVRQV0",
        title: "",
        thumbnailUrl: "",
        index: 2
      }
    ]
  );
});

test("detects show pages and extracts visible episode links without list parameters", () => {
  const fakeDocument = {
    querySelector() {
      return null;
    },
    querySelectorAll(selector) {
      assert.equal(selector, 'a[href*="/watch?v="]');

      return [
        createAnchor("/watch?v=aaaaaaaaaaa", "Episode one"),
        createAnchor("/watch?v=bbbbbbbbbbb", "Episode two"),
        createAnchor("/watch?v=aaaaaaaaaaa", "Duplicate episode")
      ];
    }
  };

  assert.equal(
    playlist.detectPlaylistPage("https://www.youtube.com/show/SCdemoEpisodes"),
    true
  );
  assert.deepEqual(
    playlist.extractPlaylistVideoLinks(fakeDocument, "https://www.youtube.com/show/SCdemoEpisodes"),
    [
      {
        videoId: "aaaaaaaaaaa",
        url: "https://www.youtube.com/watch?v=aaaaaaaaaaa",
        title: "Episode one",
        thumbnailUrl: "",
        index: 1
      },
      {
        videoId: "bbbbbbbbbbb",
        url: "https://www.youtube.com/watch?v=bbbbbbbbbbb",
        title: "Episode two",
        thumbnailUrl: "",
        index: 2
      }
    ]
  );
});

test("extracts playlist video links in order and removes duplicates", () => {
  const fakeDocument = {
    querySelector(selector) {
      if (selector === "ytd-playlist-video-list-renderer, ytd-playlist-panel-renderer, #playlist, ytd-playlist-panel-video-renderer") {
        return null;
      }

      return null;
    },
    querySelectorAll(selector) {
      assert.equal(selector, 'a[href*="/watch?v="]');

      return [
        createAnchor("/watch?v=aaaaaaaaaaa&list=PLdemo&index=1", "First video", {
          cardTitle: "First video",
          thumbnailUrl: "https://img/one.jpg"
        }),
        createAnchor("/watch?v=bbbbbbbbbbb&list=PLdemo&index=2", "Second video", {
          cardTitle: "Second video"
        }),
        createAnchor("/watch?v=aaaaaaaaaaa&list=PLdemo&index=1", "Duplicate first"),
        createAnchor("/watch?v=ccccccccccc", "Recommendation without list"),
        createAnchor("/shorts/ddddddddddd", "Short not in playlist")
      ];
    }
  };

  assert.deepEqual(
    playlist.extractPlaylistVideoLinks(fakeDocument, "https://www.youtube.com/playlist?list=PLdemo"),
    [
      {
        videoId: "aaaaaaaaaaa",
        url: "https://www.youtube.com/watch?v=aaaaaaaaaaa&list=PLdemo&index=1",
        title: "First video",
        thumbnailUrl: "https://img/one.jpg",
        index: 1
      },
      {
        videoId: "bbbbbbbbbbb",
        url: "https://www.youtube.com/watch?v=bbbbbbbbbbb&list=PLdemo&index=2",
        title: "Second video",
        thumbnailUrl: "",
        index: 2
      }
    ]
  );
});

test("uses watch-page playlist sidebar links when available", () => {
  const playlistPanel = {
    querySelectorAll(selector) {
      assert.equal(selector, 'a[href*="/watch?v="]');

      return [
        createAnchor("/watch?v=aaaaaaaaaaa&list=PLdemo&index=1", "First"),
        createAnchor("/watch?v=bbbbbbbbbbb&list=PLdemo&index=2", "Second")
      ];
    }
  };
  const fakeDocument = {
    querySelector(selector) {
      if (selector === "ytd-playlist-video-list-renderer, ytd-playlist-panel-renderer, #playlist, ytd-playlist-panel-video-renderer") {
        return playlistPanel;
      }

      return null;
    },
    querySelectorAll() {
      return [
        createAnchor("/watch?v=recommend01", "Recommendation")
      ];
    }
  };

  assert.deepEqual(
    playlist.extractPlaylistVideoLinks(fakeDocument, "https://www.youtube.com/watch?v=aaaaaaaaaaa&list=PLdemo"),
    [
      {
        videoId: "aaaaaaaaaaa",
        url: "https://www.youtube.com/watch?v=aaaaaaaaaaa&list=PLdemo&index=1",
        title: "First",
        thumbnailUrl: "",
        index: 1
      },
      {
        videoId: "bbbbbbbbbbb",
        url: "https://www.youtube.com/watch?v=bbbbbbbbbbb&list=PLdemo&index=2",
        title: "Second",
        thumbnailUrl: "",
        index: 2
      }
    ]
  );
});

test("playlist scan queue records skipped transcripts without crashing", async () => {
  const state = playlist.createPlaylistScanState();

  playlist.addVideosToPlaylistScanState(state, [
    { videoId: "aaaaaaaaaaa", title: "Available", url: "https://www.youtube.com/watch?v=aaaaaaaaaaa&list=PLdemo" },
    { videoId: "bbbbbbbbbbb", title: "Unavailable", url: "https://www.youtube.com/watch?v=bbbbbbbbbbb&list=PLdemo" }
  ]);
  state.status = "scanning";

  await playlist.runPlaylistScanQueue(state, {
    fetchTranscript(video) {
      if (video.videoId === "aaaaaaaaaaa") {
        return Promise.resolve({
          ok: true,
          rows: [{ timestamp: "0:01", text: "Hello" }],
          transcriptLanguage: "English"
        });
      }

      return Promise.resolve({
        ok: false,
        reason: "No caption tracks found"
      });
    }
  });

  assert.equal(state.status, "completed");
  assert.deepEqual(state.successes.map((video) => video.videoId), ["aaaaaaaaaaa"]);
  assert.deepEqual(state.failures, [
    {
      videoId: "bbbbbbbbbbb",
      title: "Unavailable",
      url: "https://www.youtube.com/watch?v=bbbbbbbbbbb&list=PLdemo",
      reason: "No caption tracks found"
    }
  ]);
});

test("playlist scan successes preserve thumbnail metadata", async () => {
  const state = playlist.createPlaylistScanState();

  playlist.addVideosToPlaylistScanState(state, [
    {
      videoId: "aaaaaaaaaaa",
      title: "Available",
      url: "https://www.youtube.com/watch?v=aaaaaaaaaaa&list=PLdemo",
      thumbnailUrl: "https://img.example/playlist-first.jpg"
    }
  ]);
  state.status = "scanning";

  await playlist.runPlaylistScanQueue(state, {
    fetchTranscript() {
      return Promise.resolve({
        ok: true,
        rows: [],
        transcriptLanguage: "English"
      });
    }
  });

  assert.equal(state.successes[0].thumbnailUrl, "https://img.example/playlist-first.jpg");
});

test("playlist scan queue stops after cancel and keeps the active video retryable", async () => {
  const state = playlist.createPlaylistScanState();
  const fetchedVideoIds = [];

  playlist.addVideosToPlaylistScanState(state, [
    { videoId: "aaaaaaaaaaa", title: "First video", url: "https://www.youtube.com/watch?v=aaaaaaaaaaa&list=PLdemo" },
    { videoId: "bbbbbbbbbbb", title: "Second video", url: "https://www.youtube.com/watch?v=bbbbbbbbbbb&list=PLdemo" }
  ]);
  state.status = "scanning";

  await playlist.runPlaylistScanQueue(state, {
    fetchTranscript(video) {
      fetchedVideoIds.push(video.videoId);
      state.status = "cancelled";
      return Promise.resolve({
        ok: true,
        rows: [{ timestamp: "0:01", text: "Ignored after cancel" }],
        transcriptLanguage: "English"
      });
    }
  });

  assert.deepEqual(fetchedVideoIds, ["aaaaaaaaaaa"]);
  assert.equal(state.successes.length, 0);
  assert.equal(state.failures.length, 0);
  assert.equal(state.queue[0].videoId, "aaaaaaaaaaa");
  assert.equal(state.queue[1].videoId, "bbbbbbbbbbb");
  assert.equal(state.currentVideo, null);
});

test("playlist scrolling scan stops when cancellation says not to continue", async () => {
  let delayCalls = 0;
  let shouldContinueCalls = 0;
  const fakeDocument = {
    scrollingElement: {
      scrollHeight: 500,
      scrollTo() {}
    },
    querySelector() {
      return null;
    },
    querySelectorAll() {
      return [];
    }
  };

  await playlist.scanPlaylistVideos(
    fakeDocument,
    "https://www.youtube.com/playlist?list=PLdemo",
    {
      maxScrolls: 10,
      delay() {
        delayCalls += 1;
        return Promise.resolve();
      },
      shouldContinue() {
        shouldContinueCalls += 1;
        return delayCalls === 0;
      }
    }
  );

  assert.equal(delayCalls, 1);
  assert.ok(shouldContinueCalls >= 1);
});
