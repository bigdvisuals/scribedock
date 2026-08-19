(function attachChannelHelpers(root) {
  "use strict";

  function normalizeText(value) {
    return String(value || "").replace(/\s+/g, " ").trim();
  }

  function isDurationText(value) {
    return /^\d{1,2}:\d{2}(?::\d{2})?$/.test(normalizeText(value));
  }

  function cleanVideoTitle(value) {
    var title = normalizeText(value);

    if (!title || isDurationText(title)) {
      return "";
    }

    return title;
  }

  var CHANNEL_VIDEO_CANDIDATE_SELECTOR = [
    'a[href*="/watch?v="]',
    'a[href*="/shorts/"]'
  ].join(", ");
  var CHANNEL_VIDEO_CARD_SELECTOR =
    "ytd-rich-item-renderer, ytd-rich-grid-media, ytd-rich-grid-slim-media, ytd-grid-video-renderer, ytd-video-renderer";
  var CHANNEL_ACTIVE_TAB_SELECTOR = [
    'yt-tab-shape[aria-selected="true"]',
    'yt-tab-shape[aria-current="page"]',
    "yt-tab-shape[selected]",
    "yt-tab-shape[tab-title].yt-tab-shape-wiz__tab--tab-selected",
    'tp-yt-paper-tab[aria-selected="true"]',
    "tp-yt-paper-tab.iron-selected",
    '[role="tab"][aria-selected="true"]',
    '[role="tab"][aria-current="page"]'
  ].join(", ");

  function normalizeAnchorUrl(href, baseUrl) {
    try {
      return new URL(href, baseUrl).toString();
    } catch (error) {
      return "";
    }
  }

  function getVideoInfoFromUrl(urlValue) {
    var youtube = root.YTTranscriptYouTube;
    var url;
    var videoId;
    var pathParts;

    if (!youtube || typeof youtube.getVideoIdFromUrl !== "function") {
      return null;
    }

    videoId = youtube.getVideoIdFromUrl(urlValue);

    if (!videoId) {
      return null;
    }

    try {
      url = new URL(urlValue);
      pathParts = url.pathname.split("/").filter(Boolean);
    } catch (error) {
      return null;
    }

    return {
      videoId: videoId,
      isShort: pathParts[0] === "shorts"
    };
  }

  function getChannelTabFromUrl(urlValue) {
    var url;
    var pathParts;

    try {
      url = new URL(urlValue);
      pathParts = url.pathname.split("/").filter(Boolean);
    } catch (error) {
      return "videos";
    }

    return pathParts[1] === "shorts" ? "shorts" : "videos";
  }

  function getChannelContentRoot(documentValue) {
    return queryFirst(documentValue, [
      "ytd-browse[page-subtype=\"channels\"]",
      "ytd-browse",
      "ytd-rich-grid-renderer",
      "ytd-two-column-browse-results-renderer",
      "#contents"
    ]) || documentValue;
  }

  function getChannelVideoLinkSelector(channelTab) {
    return channelTab === "shorts"
      ? 'a[href*="/shorts/"]'
      : 'a[href*="/watch?v="]';
  }

  function queryVideoAnchors(rootValue, selector) {
    if (!rootValue || typeof rootValue.querySelectorAll !== "function") {
      return [];
    }

    try {
      return Array.prototype.slice.call(rootValue.querySelectorAll(selector));
    } catch (error) {
      return [];
    }
  }

  function getChannelVideoAnchors(documentValue, channelTab) {
    var selector = getChannelVideoLinkSelector(channelTab);
    var contentRoot = getChannelContentRoot(documentValue);
    var anchors = queryVideoAnchors(contentRoot, selector);

    if (anchors.length === 0 && contentRoot !== documentValue) {
      anchors = queryVideoAnchors(documentValue, selector);
    }

    return anchors;
  }

  function matchesChannelTab(videoInfo, channelTab) {
    if (!videoInfo) {
      return false;
    }

    return channelTab === "shorts" ? videoInfo.isShort : !videoInfo.isShort;
  }

  function getActiveChannelTabFromDocument(documentValue) {
    var activeTab;
    var label;

    if (!documentValue || typeof documentValue.querySelector !== "function") {
      return "";
    }

    activeTab = documentValue.querySelector(CHANNEL_ACTIVE_TAB_SELECTOR);

    if (!activeTab) {
      return "";
    }

    label = normalizeText(
      (typeof activeTab.getAttribute === "function" &&
        (activeTab.getAttribute("tab-title") ||
          activeTab.getAttribute("title") ||
          activeTab.getAttribute("aria-label"))) ||
        activeTab.textContent ||
        ""
    ).toLowerCase();

    if (label.indexOf("shorts") !== -1) {
      return "shorts";
    }

    if (label.indexOf("videos") !== -1) {
      return "videos";
    }

    return "";
  }

  function getAnchorCard(anchor) {
    return anchor && typeof anchor.closest === "function"
      ? anchor.closest(CHANNEL_VIDEO_CARD_SELECTOR)
      : null;
  }

  function getAnchorTitle(anchor, card) {
    var titleElement;

    if (!anchor) {
      return "";
    }

    titleElement =
      card && typeof card.querySelector === "function"
          ? card.querySelector(
              "#video-title, #video-title-link, a#video-title-link, yt-formatted-string#video-title, .title, h3 a",
            )
          : null;

    return cleanVideoTitle(
      (titleElement &&
        typeof titleElement.getAttribute === "function" &&
        titleElement.getAttribute("title")) ||
      (titleElement && titleElement.textContent) ||
      (typeof anchor.getAttribute === "function" && anchor.getAttribute("title")) ||
      (typeof anchor.getAttribute === "function" && anchor.getAttribute("aria-label")) ||
      anchor.textContent ||
      ""
    );
  }

  function getAnchorThumbnailUrl(anchor, card) {
    var image = card && typeof card.querySelector === "function"
      ? card.querySelector("img")
      : null;

    if (!image && anchor && typeof anchor.querySelector === "function") {
      image = anchor.querySelector("img");
    }

    return image && (image.currentSrc || image.src) ? image.currentSrc || image.src : "";
  }

  function extractVisibleChannelVideos(documentValue, baseUrl) {
    var channelTab = getChannelTabFromUrl(baseUrl);
    var anchors = getChannelVideoAnchors(documentValue, channelTab);
    var seenVideoIds = {};
    var videos = [];

    anchors.forEach(function addAnchor(anchor) {
      var href = anchor && typeof anchor.getAttribute === "function"
        ? anchor.getAttribute("href")
        : "";
      var url = normalizeAnchorUrl(href, baseUrl);
      var info = getVideoInfoFromUrl(url);
      var card = getAnchorCard(anchor);
      var title;
      var thumbnailUrl;
      var existingVideo;

      if (
        !info ||
        !matchesChannelTab(info, channelTab)
      ) {
        return;
      }

      title = getAnchorTitle(anchor, card);
      thumbnailUrl = getAnchorThumbnailUrl(anchor, card);
      existingVideo = seenVideoIds[info.videoId];

      if (existingVideo) {
        if (!existingVideo.title && title) {
          existingVideo.title = title;
        }

        if (!existingVideo.thumbnailUrl && thumbnailUrl) {
          existingVideo.thumbnailUrl = thumbnailUrl;
        }

        return;
      }

      existingVideo = {
        videoId: info.videoId,
        url: url,
        title: title,
        thumbnailUrl: thumbnailUrl,
        isShort: info.isShort
      };
      seenVideoIds[info.videoId] = existingVideo;
      videos.push(existingVideo);
    });

    return videos;
  }

  function mergeChannelVideos(state, videos) {
    var safeState = state || {};
    var discoveredVideos = Array.isArray(safeState.discoveredVideos)
      ? safeState.discoveredVideos.slice()
      : [];
    var processedVideoIds = safeState.processedVideoIds || {};
    var queuedVideoIds = safeState.queuedVideoIds || {};
    var seenVideoIds = {};
    var newVideos = [];

    discoveredVideos.forEach(function rememberVideo(video) {
      if (video && video.videoId) {
        seenVideoIds[video.videoId] = video;
      }
    });

    (Array.isArray(videos) ? videos : []).forEach(function mergeVideo(video) {
      var existingVideo;

      if (!video || !video.videoId) {
        return;
      }

      existingVideo = seenVideoIds[video.videoId];

      if (existingVideo) {
        if (!existingVideo.title && video.title) {
          existingVideo.title = video.title;
        }

        if (!existingVideo.thumbnailUrl && video.thumbnailUrl) {
          existingVideo.thumbnailUrl = video.thumbnailUrl;
        }

        return;
      }

      seenVideoIds[video.videoId] = video;
      discoveredVideos.push(video);

      if (!processedVideoIds[video.videoId] && !queuedVideoIds[video.videoId]) {
        newVideos.push(video);
      }
    });

    return {
      discoveredVideos: discoveredVideos,
      newVideos: newVideos
    };
  }

  function createChannelScanState() {
    return {
      channelUrl: "",
      channelName: "",
      channelAvatarUrl: "",
      discoveredVideos: [],
      processedVideoIds: {},
      queuedVideoIds: {},
      queue: [],
      successes: [],
      failures: [],
      currentVideo: null,
      preferredTranscriptLanguage: "",
      status: "idle"
    };
  }

  function addVideosToScanState(state, videos) {
    var safeState = state || createChannelScanState();
    var merged = mergeChannelVideos(safeState, videos);

    safeState.discoveredVideos = merged.discoveredVideos;
    merged.newVideos.forEach(function queueVideo(video) {
      safeState.queuedVideoIds[video.videoId] = true;
      safeState.queue.push(video);
    });

    return merged.newVideos;
  }

  function cancelChannelScanState(state) {
    var safeState = state || createChannelScanState();

    safeState.status = "cancelled";
    safeState.currentVideo = null;

    return safeState;
  }

  function pauseChannelScanState(state) {
    var safeState = state || createChannelScanState();

    if (safeState.status === "scanning") {
      safeState.status = "pausing";
    }

    return safeState;
  }

  function resumeChannelScanState(state) {
    var safeState = state || createChannelScanState();

    if (safeState.status === "paused") {
      safeState.status = "scanning";
    }

    return safeState;
  }

  function getChannelFailureReason(result) {
    return result && result.reason
      ? result.reason
      : "No YouTube transcript is available for this video.";
  }

  function addChannelScanResult(state, video, result) {
    state.processedVideoIds[video.videoId] = true;

    if (result && result.ok) {
      state.successes.push({
        videoId: video.videoId,
        title: video.title || "",
        url: video.url || "",
        thumbnailUrl: video.thumbnailUrl || "",
        rows: result.rows,
        transcriptLanguage: result.transcriptLanguage || "",
        source: result.source || ""
      });
      return;
    }

    state.failures.push({
      videoId: video.videoId,
      title: video.title || "",
      url: video.url || "",
      reason: getChannelFailureReason(result)
    });
  }

  function normalizeConcurrency(value) {
    var parsed = Math.floor(Number(value));

    if (!Number.isFinite(parsed) || parsed < 1) {
      return 1;
    }

    // Cap at a conservative ceiling so a caller can never accidentally hammer
    // YouTube hard enough to trip rate limiting (which would surface as extra
    // "no transcript" failures).
    return Math.min(parsed, 6);
  }

  // Drives the scan queue with a bounded pool of workers so several transcript
  // fetches run at once instead of strictly one-at-a-time. This is a throughput
  // change only: every video still runs through the exact same fetchTranscript
  // path, so transcript quality is untouched. Pause/cancel semantics are
  // preserved: pausing lets the in-flight fetches finish and leaves the rest of
  // the queue untouched, and cancelling stops starting new work immediately.
  async function runChannelScanQueue(state, options) {
    var safeState = state || createChannelScanState();
    var safeOptions = options || {};
    var fetchTranscript = safeOptions.fetchTranscript;
    var onStateChange = safeOptions.onStateChange || function noop() {};
    var delay = safeOptions.delay || function noDelay() {
      return Promise.resolve();
    };
    var shouldContinue = safeOptions.shouldContinue || function alwaysContinue() {
      return true;
    };
    var concurrency = normalizeConcurrency(safeOptions.concurrency);
    var inFlight = 0;
    var launchedAny = false;

    if (typeof fetchTranscript !== "function") {
      throw new Error("fetchTranscript is required");
    }

    // A worker may start a new video only while the scan is actively running,
    // the caller still wants us here, and there is work left to do.
    function canStartNewWork() {
      return (
        safeState.status === "scanning" &&
        safeState.queue.length > 0 &&
        shouldContinue()
      );
    }

    function claimNextVideo() {
      while (safeState.queue.length > 0) {
        var candidate = safeState.queue.shift();

        if (!candidate || safeState.processedVideoIds[candidate.videoId]) {
          continue;
        }

        delete safeState.queuedVideoIds[candidate.videoId];
        return candidate;
      }

      return null;
    }

    async function processVideo(video) {
      var result;

      // currentVideo tracks the most recently started fetch so the panel has
      // something to display; with a pool it is the latest, not the only, item.
      safeState.currentVideo = video;
      onStateChange();

      try {
        result = await fetchTranscript(video);
      } catch (error) {
        result = {
          ok: false,
          reason: error && error.message ? error.message : "Transcript fetch failed"
        };
      }

      // Discard the result if the caller navigated away or cancelled while the
      // fetch was in flight, matching the original serial behavior.
      if (!shouldContinue() || safeState.status === "cancelled") {
        return;
      }

      addChannelScanResult(safeState, video, result);
      onStateChange();
    }

    async function worker() {
      while (canStartNewWork()) {
        var video = claimNextVideo();

        if (!video) {
          return;
        }

        // Stagger the *start* of each fetch so a pool of workers does not fire
        // all of its requests on the exact same tick.
        if (launchedAny) {
          await delay();

          if (!canStartNewWork() && safeState.processedVideoIds[video.videoId]) {
            // Nothing to do; fall through to the guard below.
          }

          // If we were paused/cancelled during the stagger, requeue this video
          // so pause leaves the remaining queue untouched.
          if (safeState.status !== "scanning" || !shouldContinue()) {
            safeState.queue.unshift(video);
            safeState.queuedVideoIds[video.videoId] = true;
            return;
          }
        }

        launchedAny = true;
        inFlight += 1;

        try {
          await processVideo(video);
        } finally {
          inFlight -= 1;
        }
      }
    }

    var workerCount = Math.min(concurrency, Math.max(1, safeState.queue.length));
    var workers = [];

    for (var i = 0; i < workerCount; i += 1) {
      workers.push(worker());
    }

    await Promise.all(workers);

    safeState.currentVideo = null;

    if (safeState.status === "cancelled") {
      return safeState;
    }

    if (safeState.status === "pausing") {
      safeState.status = "paused";
      onStateChange();
    } else if (
      safeState.status === "scanning" &&
      safeState.queue.length === 0 &&
      inFlight === 0 &&
      shouldContinue()
    ) {
      safeState.status = "completed";
      onStateChange();
    } else if (safeState.status === "scanning") {
      // Stopped early (shouldContinue went false). Leave status as-is so a
      // later resume/rescan can pick up the remaining queue.
      onStateChange();
    }

    return safeState;
  }

  function queryFirst(documentValue, selectors) {
    var index;
    var found;

    if (!documentValue || typeof documentValue.querySelector !== "function") {
      return null;
    }

    for (index = 0; index < selectors.length; index += 1) {
      found = documentValue.querySelector(selectors[index]);

      if (found) {
        return found;
      }
    }

    return null;
  }

  function isValidAvatarUrl(urlValue) {
    var value = String(urlValue || "").trim();

    if (!value) {
      return false;
    }

    if (/^data:|^blob:/i.test(value)) {
      return false;
    }

    return value.indexOf("i.ytimg.com") === -1;
  }

  function getAvatarUrlFromImage(image) {
    if (!image) {
      return "";
    }

    if (isValidAvatarUrl(image.currentSrc)) {
      return image.currentSrc;
    }

    if (isValidAvatarUrl(image.src)) {
      return image.src;
    }

    return "";
  }

  function getChannelAvatarUrlFromDocument(documentValue) {
    var selectors = [
      "yt-page-header-renderer #avatar img",
      "yt-page-header-renderer yt-avatar-shape img",
      "yt-page-header-renderer yt-decorated-avatar-view-model img",
      "yt-page-header-renderer yt-img-shadow img",
      "ytd-c4-tabbed-header-renderer #avatar img",
      "ytd-c4-tabbed-header-renderer yt-avatar-shape img",
      "ytd-c4-tabbed-header-renderer yt-img-shadow img",
      "ytd-channel-header-renderer #avatar img",
      "ytd-channel-header-renderer yt-avatar-shape img",
      "ytd-channel-header-renderer yt-img-shadow img",
      "#channel-header img",
      "#page-header #avatar img",
      "#page-header yt-avatar-shape img"
    ];
    var index;
    var image;
    var avatarUrl;

    if (!documentValue || typeof documentValue.querySelector !== "function") {
      return "";
    }

    for (index = 0; index < selectors.length; index += 1) {
      image = documentValue.querySelector(selectors[index]);
      avatarUrl = getAvatarUrlFromImage(image);

      if (avatarUrl) {
        return avatarUrl;
      }
    }

    return "";
  }

  function getChannelMetadataFromDocument(documentValue) {
    var titleElement = queryFirst(documentValue, [
      "yt-page-header-renderer h1",
      "yt-page-header-renderer #page-header #title",
      "yt-page-header-renderer [role=\"heading\"]",
      "yt-page-header-renderer #title",
      "ytd-channel-header-renderer #channel-name #text",
      "ytd-channel-header-renderer #channel-name",
      "ytd-c4-tabbed-header-renderer #channel-name"
    ]);

    return {
      channelName: normalizeText(titleElement && titleElement.textContent),
      channelAvatarUrl: getChannelAvatarUrlFromDocument(documentValue)
    };
  }

  function getChannelPageReadiness(documentValue, baseUrl) {
    var metadata = getChannelMetadataFromDocument(documentValue);
    var expectedTab = getChannelTabFromUrl(baseUrl);
    var activeTab = getActiveChannelTabFromDocument(documentValue);
    var visibleVideos = extractVisibleChannelVideos(documentValue, baseUrl);
    var channelNameFound = Boolean(metadata.channelName);
    var hasExpectedActiveTab = activeTab === expectedTab;
    var validCardsFound = visibleVideos.length > 0;

    return {
      channelName: metadata.channelName,
      channelAvatarUrl: metadata.channelAvatarUrl,
      expectedTab: expectedTab,
      activeTab: activeTab,
      hasChannelHeader: channelNameFound,
      hasExpectedActiveTab: hasExpectedActiveTab,
      channelNameFound: channelNameFound,
      expectedTabFound: hasExpectedActiveTab,
      validCardsFound: validCardsFound,
      visibleVideoCount: visibleVideos.length,
      urlTabType: expectedTab,
      activeTabType: activeTab,
      visibleVideos: visibleVideos,
      isReady:
        channelNameFound &&
        validCardsFound
    };
  }

  var api = {
    addVideosToScanState: addVideosToScanState,
    cancelChannelScanState: cancelChannelScanState,
    cleanVideoTitle: cleanVideoTitle,
    createChannelScanState: createChannelScanState,
    extractVisibleChannelVideos: extractVisibleChannelVideos,
    getActiveChannelTabFromDocument: getActiveChannelTabFromDocument,
    getChannelPageReadiness: getChannelPageReadiness,
    getChannelMetadataFromDocument: getChannelMetadataFromDocument,
    mergeChannelVideos: mergeChannelVideos,
    pauseChannelScanState: pauseChannelScanState,
    resumeChannelScanState: resumeChannelScanState,
    runChannelScanQueue: runChannelScanQueue
  };

  root.YTTranscriptChannel = api;

  if (typeof module !== "undefined" && module.exports) {
    root.YTTranscriptYouTube = root.YTTranscriptYouTube || require("./youtube.js");
    module.exports = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : window);
