(function startYouTubeTranscriptExtension() {
  "use strict";

  if (window.__YT_TRANSCRIPT_EXTENSION_ACTIVE__) {
    return;
  }

  window.__YT_TRANSCRIPT_EXTENSION_ACTIVE__ = true;

  var NAVIGATION_DEBOUNCE_MS = 150;
  var TRANSCRIPT_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
  var TRANSCRIPT_REQUEST_TIMEOUT_MS = 8000;
  var TRANSCRIPT_PIPELINE_TIMEOUT_MS = 15000;
  // Must cover the whole discovery sequence, not one request: a bounded
  // InnerTube stage (4s) followed by the watch-page fallback (8s fetch cap).
  // An 8s budget here made the watch-page fallback unreachable whenever
  // InnerTube stalled.
  var AVAILABILITY_TIMEOUT_MS = 14000;
  var STATE_RESPONSE_CACHE_WAIT_MS = 150;
  var STATE_RESPONSE_METADATA_WAIT_MS = 650;
  var STORAGE_OPERATION_TIMEOUT_MS = 500;
  var NATIVE_TRANSCRIPT_FALLBACK_TIMEOUT_MS = 8000;
  var CHANNEL_SCAN_DELAY_MS = 400;
  var CHANNEL_SCAN_CONCURRENCY = 3;
  var CHANNEL_DOM_QUIET_MS = 650;
  var CHANNEL_READY_TIMEOUT_MS = 9000;
  var CHANNEL_LOW_COUNT_RETRY_MS = 1000;
  var CHANNEL_FALLBACK_RECHECK_MS = 500;
  var PLAYLIST_SCAN_DELAY_MS = 400;
  var PLAYLIST_SCAN_CONCURRENCY = 3;
  var URL_CHANGE_FALLBACK_INTERVAL_MS = 500;
  var CHANNEL_WAITING_MESSAGE = "Channel detected - waiting for videos to load...";
  var CHANNEL_TIMEOUT_MESSAGE =
    "Only some videos may be loaded. Scroll down or refresh if needed.";
  var lastUrl = window.location.href;
  var currentVideoId = null;
  var renderTimerId = null;
  var availabilityRequestId = 0;
  var transcriptRequestId = 0;
  var currentCaptionTracks = [];
  var currentSelectedTrackIndex = -1;
  var currentAvailableLanguages = [];
  var currentTranscriptRows = [];
  var currentTranscriptApiKey = null;
  var currentCaptionSource = "";
  var currentTranscriptStatus = "checking";
  var currentTranscriptError = "";
  var currentPreferredTranscriptLanguageCode = "";
  var currentSelectionMode = "auto";
  var currentLanguageNotice = "";
  var currentTranscriptTitle = "";
  var currentVideoMetadata = {
    videoId: null,
    title: "",
    channelName: "",
  };
  var currentCacheReadPromise = null;
  var currentPrefetchPromise = null;
  var currentMetadataPromise = null;
  var metadataRequestId = 0;
  var currentLoadStartedAt = 0;
  var hasRenderedFirstTranscriptForVideo = false;
  var channelScanRequestId = 0;
  var channelScanState = createInitialChannelScanState();
  var channelPageRequestId = 0;
  var channelPageState = createInitialChannelPageState();
  var channelDomObserver = null;
  var channelDomQuietTimerId = null;
  var channelReadyTimeoutId = null;
  var channelLowCountRetryTimerId = null;
  var lastChannelReadinessDiagnosticSignature = "";
  var playlistScanRequestId = 0;
  var playlistScanState = createInitialPlaylistScanState();
  var urlChangeFallbackIntervalId = null;
  // Backoff schedule for transient transcript-detection failures. Its length
  // is the retry budget; an empty slot ends the attempts.
  var AVAILABILITY_RETRY_DELAYS_MS = [1200, 3000];
  var availabilityRetryCount = 0;
  var availabilityRetryTimerId = null;
  var DOCUMENT_PARSE_WAIT_TIMEOUT_MS = 5000;

  function getYouTubeHelpers() {
    return window.YTTranscriptYouTube;
  }

  function getNavigationHelpers() {
    return window.YTTranscriptNavigation;
  }

  function getPageSupportHelpers() {
    return window.YTTranscriptPageSupport;
  }

  function getTranscriptHelpers() {
    return window.YTTranscriptTranscript;
  }

  function getChannelHelpers() {
    return window.YTTranscriptChannel;
  }

  function getPlaylistHelpers() {
    return window.YTTranscriptPlaylist;
  }

  function createInitialChannelScanState() {
    var channel = getChannelHelpers();

    if (channel && typeof channel.createChannelScanState === "function") {
      return channel.createChannelScanState();
    }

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
      status: "idle",
    };
  }

  function createInitialChannelPageState() {
    return {
      url: "",
      channelTab: "",
      status: "idle",
      message: "",
      channelName: "",
      channelAvatarUrl: "",
      visibleVideos: [],
      lowCountRetried: false,
      previousUrl: "",
      newUrl: "",
      previousPageType: "",
      newPageType: "",
    };
  }

  function createInitialPlaylistScanState() {
    var playlist = getPlaylistHelpers();

    if (playlist && typeof playlist.createPlaylistScanState === "function") {
      return playlist.createPlaylistScanState();
    }

    return {
      playlistUrl: "",
      playlistTitle: "",
      playlistId: "",
      sourceType: "",
      pageKey: "",
      discoveredVideos: [],
      processedVideoIds: {},
      queuedVideoIds: {},
      queue: [],
      successes: [],
      failures: [],
      currentVideo: null,
      preferredTranscriptLanguage: "",
      status: "idle",
    };
  }

  function notifyRuntime(message) {
    var runtimeMessage = window.YTTranscriptRuntimeMessage;

    if (
      runtimeMessage &&
      typeof runtimeMessage.sendRuntimeMessageSafely === "function"
    ) {
      runtimeMessage.sendRuntimeMessageSafely(window, message);
      return;
    }

    try {
      if (
        chrome &&
        chrome.runtime &&
        chrome.runtime.id &&
        typeof chrome.runtime.sendMessage === "function"
      ) {
        var sendResult = chrome.runtime.sendMessage(message);

        if (sendResult && typeof sendResult.catch === "function") {
          sendResult.catch(function ignoreRuntimeMessageError() {});
        }
      }
    } catch (error) {}
  }

  function removePanel() {
    availabilityRequestId += 1;
    transcriptRequestId += 1;
    currentCaptionTracks = [];
    currentSelectedTrackIndex = -1;
    currentAvailableLanguages = [];
    currentTranscriptRows = [];
    currentTranscriptApiKey = null;
    currentCaptionSource = "";
    currentVideoId = null;
    currentTranscriptStatus = "checking";
    currentTranscriptError = "";
    currentPreferredTranscriptLanguageCode = "";
    currentSelectionMode = "auto";
    currentLanguageNotice = "";
    currentTranscriptTitle = "";
    currentVideoMetadata = {
      videoId: null,
      title: "",
      channelName: "",
    };
    currentCacheReadPromise = null;
    currentPrefetchPromise = null;
    currentMetadataPromise = null;
    metadataRequestId += 1;
    currentLoadStartedAt = 0;
    hasRenderedFirstTranscriptForVideo = false;
  }

  function getPageContext() {
    var pageSupport = getPageSupportHelpers();

    if (
      pageSupport &&
      typeof pageSupport.getPageContextFromUrl === "function"
    ) {
      return pageSupport.getPageContextFromUrl(window.location.href);
    }

    return {
      mode: currentVideoId ? "VIDEO_MODE" : "UNSUPPORTED_MODE",
      isYouTubePage: true,
    };
  }

  function getPageTypeFromUrl(urlValue) {
    var pageSupport = getPageSupportHelpers();
    var context;

    if (
      pageSupport &&
      typeof pageSupport.getPageContextFromUrl === "function"
    ) {
      context = pageSupport.getPageContextFromUrl(urlValue);

      if (context.mode === "CHANNEL_MODE") {
        return context.channelTab === "shorts" ? "channel-shorts" : "channel-videos";
      }

      if (context.mode === "PLAYLIST_MODE") {
        return "playlist";
      }

      if (context.mode === "VIDEO_MODE") {
        return "video";
      }

      return context.isYouTubePage ? "youtube-other" : "non-youtube";
    }

    return "";
  }

  function getPageKeyFromContext(context, urlValue) {
    var safeContext = context || {};
    var youtube = getYouTubeHelpers();
    var videoId;

    if (safeContext.pageKey) {
      return safeContext.pageKey;
    }

    if (safeContext.mode === "PLAYLIST_MODE") {
      return "playlist:" + (safeContext.playlistId || urlValue || "");
    }

    if (safeContext.mode === "CHANNEL_MODE") {
      return [
        "channel",
        safeContext.channelHandle || urlValue || "",
        safeContext.channelTab || "videos"
      ].join(":");
    }

    if (safeContext.mode === "VIDEO_MODE") {
      videoId = youtube && typeof youtube.getVideoIdFromUrl === "function"
        ? youtube.getVideoIdFromUrl(urlValue || window.location.href)
        : currentVideoId;

      return "video:" + (videoId || "");
    }

    return safeContext.isYouTubePage ? "youtube-other:" + (urlValue || "") : "non-youtube";
  }

  function getVisibleChannelVideos() {
    var channel = getChannelHelpers();

    if (!channel || typeof channel.extractVisibleChannelVideos !== "function") {
      return [];
    }

    return channel.extractVisibleChannelVideos(document, window.location.href);
  }

  function getCurrentChannelMetadata() {
    var channel = getChannelHelpers();

    if (
      !channel ||
      typeof channel.getChannelMetadataFromDocument !== "function"
    ) {
      return {
        channelName: "",
        channelAvatarUrl: "",
      };
    }

    return channel.getChannelMetadataFromDocument(document);
  }

  function getCurrentChannelReadiness() {
    var channel = getChannelHelpers();
    var metadata;
    var videos;
    var context;

    if (
      channel &&
      typeof channel.getChannelPageReadiness === "function"
    ) {
      return channel.getChannelPageReadiness(document, window.location.href);
    }

    metadata = getCurrentChannelMetadata();
    videos = getVisibleChannelVideos();
    context = getPageContext();

    return {
      channelName: metadata.channelName,
      channelAvatarUrl: metadata.channelAvatarUrl,
      expectedTab: context.channelTab || "videos",
      activeTab: context.channelTab || "videos",
      hasChannelHeader: Boolean(metadata.channelName),
      hasExpectedActiveTab: true,
      channelNameFound: Boolean(metadata.channelName),
      expectedTabFound: true,
      validCardsFound: videos.length > 0,
      visibleVideoCount: videos.length,
      urlTabType: context.channelTab || "videos",
      activeTabType: context.channelTab || "videos",
      visibleVideos: videos,
      isReady: Boolean(metadata.channelName && videos.length > 0),
    };
  }

  function buildChannelReadinessDiagnostics(readiness, status) {
    var safeReadiness = readiness || {};

    return {
      previousUrl: channelPageState.previousUrl || "",
      newUrl: channelPageState.newUrl || channelPageState.url || window.location.href,
      previousPageType: channelPageState.previousPageType || "",
      newPageType: channelPageState.newPageType || "",
      channelNameFound: Boolean(safeReadiness.channelNameFound),
      expectedTabFound: Boolean(safeReadiness.expectedTabFound),
      validCardsFound: Boolean(safeReadiness.validCardsFound),
      validVideoLinksFound: Boolean(safeReadiness.validCardsFound),
      visibleVideoCount: safeReadiness.visibleVideoCount || 0,
      urlTabType: safeReadiness.urlTabType || safeReadiness.expectedTab || "",
      activeTabType: safeReadiness.activeTabType || safeReadiness.activeTab || "",
      loadStatus: status || channelPageState.status || "idle",
    };
  }

  function logChannelReadinessDiagnostics(status, readiness, force) {
    var diagnostics = buildChannelReadinessDiagnostics(readiness, status);
    var signature = [
      status || "",
      diagnostics.previousUrl,
      diagnostics.newUrl,
      diagnostics.previousPageType,
      diagnostics.newPageType,
      diagnostics.channelNameFound,
      diagnostics.expectedTabFound,
      diagnostics.validVideoLinksFound,
      diagnostics.visibleVideoCount,
      diagnostics.urlTabType,
      diagnostics.activeTabType,
      diagnostics.loadStatus,
    ].join("|");

    if (!force && signature === lastChannelReadinessDiagnosticSignature) {
      return;
    }

    lastChannelReadinessDiagnosticSignature = signature;

    if (!window.console || typeof window.console.debug !== "function") {
      return;
    }

    window.console.debug("[YT Transcript Channel] readiness", diagnostics);
  }

  function getChannelLoadMessage(status, count) {
    if (status === "ready") {
      return "Visible videos found: " + count;
    }

    if (status === "timeout") {
      return CHANNEL_TIMEOUT_MESSAGE;
    }

    return CHANNEL_WAITING_MESSAGE;
  }

  function clearChannelPageTimers() {
    if (channelDomQuietTimerId) {
      window.clearTimeout(channelDomQuietTimerId);
      channelDomQuietTimerId = null;
    }

    if (channelReadyTimeoutId) {
      window.clearTimeout(channelReadyTimeoutId);
      channelReadyTimeoutId = null;
    }

    if (channelLowCountRetryTimerId) {
      window.clearTimeout(channelLowCountRetryTimerId);
      channelLowCountRetryTimerId = null;
    }
  }

  function resetChannelScanState() {
    channelScanRequestId += 1;
    channelScanState = createInitialChannelScanState();
  }

  function resetPlaylistScanState() {
    playlistScanRequestId += 1;
    playlistScanState = createInitialPlaylistScanState();
  }

  function resetChannelPageState() {
    channelPageRequestId += 1;
    clearChannelPageTimers();

    if (channelDomObserver) {
      channelDomObserver.disconnect();
      channelDomObserver = null;
    }

    channelPageState = createInitialChannelPageState();
  }

  function applyChannelReadinessSnapshot(readiness) {
    var safeReadiness = readiness || {};

    channelPageState.channelName =
      safeReadiness.channelName || "";
    channelPageState.channelAvatarUrl =
      safeReadiness.channelAvatarUrl || "";
    channelPageState.visibleVideos = Array.isArray(safeReadiness.visibleVideos)
      ? safeReadiness.visibleVideos.slice()
      : [];

    channelScanState.channelUrl = channelPageState.url || window.location.href;
    channelScanState.channelName =
      channelPageState.channelName || "";
    channelScanState.channelAvatarUrl =
      channelPageState.channelAvatarUrl || "";
  }

  function notifyChannelPageStateChanged() {
    notifyChannelScanStateChanged();
  }

  function getChannelObserverTarget() {
    return (
      document.documentElement ||
      document.body ||
      document.querySelector("ytd-browse, ytd-two-column-browse-results-renderer, #contents")
    );
  }

  function scheduleChannelSettleCheck(delayMs) {
    if (channelDomQuietTimerId) {
      window.clearTimeout(channelDomQuietTimerId);
    }

    channelDomQuietTimerId = window.setTimeout(function runSettleCheck() {
      channelDomQuietTimerId = null;
      evaluateChannelPageReadiness(channelPageRequestId, false);
    }, delayMs || CHANNEL_DOM_QUIET_MS);
  }

  function handleChannelDomMutation() {
    var context = getPageContext();

    if (context.mode !== "CHANNEL_MODE") {
      return;
    }

    if (!channelPageState.url || channelPageState.url !== window.location.href) {
      startChannelPageSettling("dom-mutation");
      return;
    }

    scheduleChannelSettleCheck(CHANNEL_DOM_QUIET_MS);
  }

  function observeChannelDom() {
    var target = getChannelObserverTarget();

    if (!window.MutationObserver || !target) {
      return;
    }

    if (!channelDomObserver) {
      channelDomObserver = new MutationObserver(handleChannelDomMutation);
    } else {
      channelDomObserver.disconnect();
    }

    channelDomObserver.observe(target, {
      attributes: true,
      attributeFilter: ["aria-selected", "href", "src", "title"],
      childList: true,
      subtree: true,
    });
  }

  function finishChannelPageSettling(status, readiness) {
    var count;

    clearChannelPageTimers();
    applyChannelReadinessSnapshot(readiness);

    count = channelPageState.visibleVideos.length;
    channelPageState.status = status;
    channelPageState.message = getChannelLoadMessage(status, count);

    notifyChannelPageStateChanged();
  }

  function scheduleLowInitialCountRefresh(requestId, count) {
    if (count > 2 || channelPageState.lowCountRetried) {
      return;
    }

    channelPageState.lowCountRetried = true;
    channelLowCountRetryTimerId = window.setTimeout(
      function refreshLowInitialCount() {
        channelLowCountRetryTimerId = null;
        evaluateChannelPageReadiness(requestId, false);
      },
      CHANNEL_LOW_COUNT_RETRY_MS,
    );
  }

  function evaluateChannelPageReadiness(requestId, timedOut) {
    var context = getPageContext();
    var readiness;
    var count;

    if (requestId !== channelPageRequestId) {
      return;
    }

    if (context.mode !== "CHANNEL_MODE") {
      resetChannelPageState();
      resetChannelScanState();
      notifyChannelPageStateChanged();
      return;
    }

    readiness = getCurrentChannelReadiness();

    if (
      !timedOut &&
      !readiness.isReady &&
      (
        channelPageState.status === "ready" ||
        channelPageState.status === "timeout"
      )
    ) {
      return;
    }

    applyChannelReadinessSnapshot(readiness);
    count = channelPageState.visibleVideos.length;

    if (readiness.isReady) {
      logChannelReadinessDiagnostics("ready", readiness, timedOut);
      finishChannelPageSettling("ready", readiness);
      if (!timedOut) {
        scheduleLowInitialCountRefresh(requestId, count);
      }
      return;
    }

    if (timedOut && readiness.channelNameFound && readiness.validCardsFound) {
      logChannelReadinessDiagnostics("ready", readiness, true);
      finishChannelPageSettling("ready", readiness);
      return;
    }

    if (timedOut) {
      logChannelReadinessDiagnostics("timeout", readiness, true);
      finishChannelPageSettling("timeout", readiness);
      return;
    }

    channelPageState.status = "settling";
    channelPageState.message = getChannelLoadMessage("settling", count);
    logChannelReadinessDiagnostics("settling", readiness, false);
    scheduleChannelSettleCheck(CHANNEL_FALLBACK_RECHECK_MS);
    notifyChannelPageStateChanged();
  }

  function startChannelPageSettling(reason, routeInfo) {
    var context = getPageContext();
    var safeRouteInfo = routeInfo || {};
    var sameChannelPage =
      channelPageState.url === window.location.href &&
      channelPageState.channelTab === context.channelTab;
    var requestId;

    if (context.mode !== "CHANNEL_MODE") {
      resetChannelPageState();
      resetChannelScanState();
      notifyChannelPageStateChanged();
      return;
    }

    if (
      sameChannelPage &&
      channelPageState.status !== "idle" &&
      reason !== "navigation"
    ) {
      observeChannelDom();
      scheduleChannelSettleCheck(CHANNEL_DOM_QUIET_MS);
      return;
    }

    removePanel();
    resetChannelScanState();
    channelPageRequestId += 1;
    requestId = channelPageRequestId;
    channelPageState = createInitialChannelPageState();
    channelPageState.url = window.location.href;
    channelPageState.channelTab = context.channelTab || "videos";
    channelPageState.status = "settling";
    channelPageState.message = CHANNEL_WAITING_MESSAGE;
    channelPageState.previousUrl = safeRouteInfo.previousUrl || "";
    channelPageState.newUrl = safeRouteInfo.newUrl || window.location.href;
    channelPageState.previousPageType = safeRouteInfo.previousPageType || "";
    channelPageState.newPageType =
      safeRouteInfo.newPageType || getPageTypeFromUrl(window.location.href);
    channelScanState.channelUrl = channelPageState.url;

    observeChannelDom();
    scheduleChannelSettleCheck(CHANNEL_DOM_QUIET_MS);
    channelReadyTimeoutId = window.setTimeout(function settleChannelTimeout() {
      evaluateChannelPageReadiness(requestId, true);
    }, CHANNEL_READY_TIMEOUT_MS);

    notifyChannelPageStateChanged();
  }

  function syncChannelScanContext() {
    var context = getPageContext();

    if (context.mode !== "CHANNEL_MODE") {
      if (
        channelScanState.status !== "idle" ||
        channelScanState.discoveredVideos.length > 0 ||
        channelPageState.status !== "idle"
      ) {
        resetChannelPageState();
        resetChannelScanState();
      }

      return context;
    }

    if (
      !channelPageState.url ||
      channelPageState.url !== window.location.href ||
      channelPageState.channelTab !== context.channelTab
    ) {
      startChannelPageSettling("navigation");
    }

    channelScanState.channelUrl = window.location.href;
    channelScanState.channelName =
      channelPageState.channelName || "";
    channelScanState.channelAvatarUrl =
      channelPageState.channelAvatarUrl || "";

    return context;
  }

  function getCurrentPlaylistMetadata() {
    var playlist = getPlaylistHelpers();

    if (
      !playlist ||
      typeof playlist.getPlaylistMetadataFromDocument !== "function"
    ) {
      return {
        playlistTitle: "",
      };
    }

    return playlist.getPlaylistMetadataFromDocument(document);
  }

  function getVisiblePlaylistVideos() {
    var playlist = getPlaylistHelpers();

    if (!playlist || typeof playlist.extractPlaylistVideoLinks !== "function") {
      return [];
    }

    return playlist.extractPlaylistVideoLinks(document, window.location.href);
  }

  function syncPlaylistScanContext() {
    var context = getPageContext();
    var metadata;
    var pageKey = getPageKeyFromContext(context, window.location.href);

    if (context.mode !== "PLAYLIST_MODE") {
      if (
        playlistScanState.status !== "idle" ||
        playlistScanState.discoveredVideos.length > 0
      ) {
        resetPlaylistScanState();
      }

      return context;
    }

    metadata = getCurrentPlaylistMetadata();
    playlistScanState.playlistUrl = window.location.href;
    playlistScanState.playlistTitle =
      context.playlistTitle ||
      metadata.playlistTitle ||
      (context.sourceType === "queue"
        ? "YouTube video queue"
        : context.sourceType === "show"
          ? "YouTube show"
          : "YouTube playlist");
    playlistScanState.playlistId = context.playlistId || "";
    playlistScanState.sourceType = context.sourceType || "playlist";
    playlistScanState.pageKey = pageKey;

    return context;
  }

  function getSettledChannelVideos() {
    if (
      channelPageState.url !== window.location.href ||
      (channelPageState.status !== "ready" && channelPageState.status !== "timeout")
    ) {
      return [];
    }

    return channelPageState.visibleVideos.slice();
  }

  function buildPageContextResponse() {
    var context = syncChannelScanContext();
    var playlistContext;
    var videos;

    if (context.mode !== "CHANNEL_MODE") {
      playlistContext = syncPlaylistScanContext();

      if (playlistContext.mode === "PLAYLIST_MODE") {
        videos = getVisiblePlaylistVideos();

        return {
          mode: playlistContext.mode,
          isYouTubePage: playlistContext.isYouTubePage,
          currentUrl: window.location.href,
          playlistId: playlistContext.playlistId || "",
          sourceType: playlistContext.sourceType || "playlist",
          pageKey: getPageKeyFromContext(playlistContext, window.location.href),
          playlistUrl: playlistScanState.playlistUrl,
          playlistTitle: playlistScanState.playlistTitle || "YouTube playlist",
          videoId: playlistContext.videoId || "",
          visibleVideoCount: videos.length,
        };
      }
    }

    if (context.mode !== "CHANNEL_MODE") {
      return {
        mode: context.mode,
        isYouTubePage: context.isYouTubePage,
      };
    }

    videos = getSettledChannelVideos();

    return {
      mode: context.mode,
      isYouTubePage: context.isYouTubePage,
      channelTab: context.channelTab,
      currentUrl: window.location.href,
      channelIdFromUrl: context.channelId || "",
      channelHandleFromUrl: context.channelHandle || "",
      channelUrl: channelScanState.channelUrl,
      channelNameFromDom: channelPageState.channelName || "",
      channelAvatarFromDom: channelPageState.channelAvatarUrl || "",
      channelName: channelPageState.channelName || "",
      channelAvatarUrl: channelPageState.channelAvatarUrl || "",
      channelLoadStatus: channelPageState.status,
      channelLoadMessage: channelPageState.message,
      visibleVideoCount: videos.length,
    };
  }

  function buildChannelVideosResponse() {
    var context = syncChannelScanContext();
    var videos =
      context.mode === "CHANNEL_MODE" ? getSettledChannelVideos() : [];

    return {
      mode: context.mode,
      channelTab: context.channelTab,
      currentUrl: window.location.href,
      channelIdFromUrl: context.channelId || "",
      channelHandleFromUrl: context.channelHandle || "",
      channelUrl: channelScanState.channelUrl,
      channelNameFromDom: channelPageState.channelName || "",
      channelAvatarFromDom: channelPageState.channelAvatarUrl || "",
      channelName: channelPageState.channelName || "",
      channelAvatarUrl: channelPageState.channelAvatarUrl || "",
      videos: videos,
    };
  }

  function buildChannelScanStateResponse() {
    return {
      status: channelScanState.status,
      channelUrl: channelScanState.channelUrl,
      channelName: channelScanState.channelName,
      channelAvatarUrl: channelScanState.channelAvatarUrl,
      discoveredCount: channelScanState.discoveredVideos.length,
      queuedCount: channelScanState.queue.length,
      completedCount:
        channelScanState.successes.length + channelScanState.failures.length,
      successCount: channelScanState.successes.length,
      failureCount: channelScanState.failures.length,
      currentVideo: channelScanState.currentVideo,
    };
  }

  // Builds the successes payload for an export-data response. Full transcript
  // rows are heavy (a whole channel's worth can be tens of MB), so callers that
  // only need counts/ids pass metaOnly, and the ZIP flow pages through slices
  // with offset/limit instead of cloning every transcript into one message.
  function buildExportSuccessesSlice(successes, options) {
    var safeOptions = options || {};
    var offset = Number.isInteger(safeOptions.offset) ? Math.max(0, safeOptions.offset) : 0;
    var limit = Number.isInteger(safeOptions.limit) ? Math.max(0, safeOptions.limit) : successes.length;
    var slice = offset === 0 && limit >= successes.length
      ? successes.slice()
      : successes.slice(offset, offset + limit);

    if (!safeOptions.metaOnly) {
      return slice;
    }

    return slice.map(function stripTranscriptRows(video) {
      var copy = Object.assign({}, video);

      delete copy.rows;

      return copy;
    });
  }

  function buildChannelExportDataResponse(options) {
    var context = getPageContext();

    return {
      channelId: context.channelId || "",
      channelUrl: channelScanState.channelUrl,
      channelName: channelScanState.channelName,
      channelAvatarUrl: channelScanState.channelAvatarUrl,
      channelTab: context.channelTab || "videos",
      status: channelScanState.status,
      discoveredCount: channelScanState.discoveredVideos.length,
      preferredTranscriptLanguage:
        channelScanState.preferredTranscriptLanguage || "",
      successCount: channelScanState.successes.length,
      successes: buildExportSuccessesSlice(channelScanState.successes, options),
      failures: channelScanState.failures.slice(),
    };
  }

  function notifyChannelScanStateChanged() {
    notifyRuntime({ type: "YT_CHANNEL_SCAN_STATE_CHANGED" });
  }

  function buildPlaylistScanStateResponse() {
    return {
      status: playlistScanState.status,
      playlistUrl: playlistScanState.playlistUrl,
      playlistTitle: playlistScanState.playlistTitle,
      playlistId: playlistScanState.playlistId,
      sourceType: playlistScanState.sourceType || "playlist",
      pageKey: playlistScanState.pageKey || "",
      discoveredCount: playlistScanState.discoveredVideos.length,
      queuedCount: playlistScanState.queue.length,
      completedCount:
        playlistScanState.successes.length + playlistScanState.failures.length,
      videosFound: playlistScanState.discoveredVideos.length,
      downloadedCount: playlistScanState.successes.length,
      skippedCount: playlistScanState.failures.length,
      successCount: playlistScanState.successes.length,
      failureCount: playlistScanState.failures.length,
      currentVideo: playlistScanState.currentVideo,
      currentTitle: playlistScanState.currentVideo
        ? playlistScanState.currentVideo.title || ""
        : "",
      canCancel: playlistScanState.status === "scanning",
    };
  }

  function buildPlaylistExportDataResponse(options) {
    return {
      playlistUrl: playlistScanState.playlistUrl,
      playlistTitle: playlistScanState.playlistTitle,
      playlistId: playlistScanState.playlistId,
      sourceType: playlistScanState.sourceType || "playlist",
      pageKey: playlistScanState.pageKey || "",
      status: playlistScanState.status,
      discoveredCount: playlistScanState.discoveredVideos.length,
      preferredTranscriptLanguage:
        playlistScanState.preferredTranscriptLanguage || "",
      successCount: playlistScanState.successes.length,
      successes: buildExportSuccessesSlice(playlistScanState.successes, options),
      failures: playlistScanState.failures.slice(),
    };
  }

  function notifyPlaylistScanStateChanged() {
    notifyRuntime({ type: "YT_PLAYLIST_SCAN_STATE_CHANGED" });
  }

  function delay(ms) {
    return new Promise(function resolveAfterDelay(resolve) {
      window.setTimeout(resolve, ms);
    });
  }

  function addVisibleVideosToChannelScan() {
    var channel = getChannelHelpers();
    var videos = getSettledChannelVideos();

    if (!channel || typeof channel.addVideosToScanState !== "function") {
      return [];
    }

    return channel.addVideosToScanState(channelScanState, videos);
  }

  function getChannelFailureReason(result) {
    return result && result.reason
      ? result.reason
      : "No YouTube transcript is available for this video.";
  }

  function getTranscriptFailureMessage(selectedTrack, result, error) {
    var reason = result && result.reason
      ? result.reason
      : error && error.message
        ? error.message
        : "";

    if (selectedTrack && selectedTrack.isTranslated) {
      return reason && result && result.reasonCode !== "empty-transcript-response"
        ? reason
        : (selectedTrack.label || selectedTrack.language || "Selected") +
          " translation is not available for this video.";
    }

    if (reason) {
      return reason;
    }

    return "No YouTube transcript is available for this video.";
  }

  async function fetchChannelTranscript(video, scanState) {
    var transcript = getTranscriptHelpers();
    var safeScanState = scanState || channelScanState;
    var fetchFn = createFetchWithTimeout(
      window.fetch ? window.fetch.bind(window) : null,
    );
    var trackSource;
    var preferredLanguageCode = "";
    var selectedTrack;
    var loadedTrack;
    var result;

    if (
      !transcript ||
      typeof transcript.getCaptionTracksFromWatchPageFetch !== "function" ||
      typeof transcript.fetchTranscriptRowsWithFallbacks !== "function"
    ) {
      return {
        ok: false,
        reason: "Transcript loading is not available in this build.",
      };
    }

    trackSource = await transcript.getCaptionTracksFromWatchPageFetch(
      video.videoId,
      fetchFn,
    );

    if (!trackSource || !trackSource.ok) {
      return {
        ok: false,
        reason: getChannelFailureReason(trackSource),
      };
    }

    if (
      typeof transcript.getPreferredTranscriptLanguage === "function"
    ) {
      preferredLanguageCode =
        (await transcript.getPreferredTranscriptLanguage()) || "";
    }
    safeScanState.preferredTranscriptLanguage = preferredLanguageCode;

    selectedTrack =
      typeof transcript.selectBestTranscriptTrack === "function"
        ? transcript.selectBestTranscriptTrack(
            trackSource.tracks,
            preferredLanguageCode,
            getBrowserLanguageCodes(),
          )
        : trackSource.tracks[0] || null;

    if (!selectedTrack) {
      return {
        ok: false,
        reason: "No caption tracks found",
      };
    }

    result = await transcript.fetchTranscriptRowsWithFallbacks({
      videoId: video.videoId,
      track: selectedTrack,
      tracks: trackSource.tracks,
      fetchFn: fetchFn,
      apiKey: trackSource.apiKey,
    });

    if (!result || !result.ok) {
      return {
        ok: false,
        reason: getChannelFailureReason(result),
      };
    }

    loadedTrack = result.track || selectedTrack;

    return {
      ok: true,
      rows: result.rows,
      transcriptLanguage: getTrackDisplayLabel(loadedTrack),
      source: result.source || trackSource.source || "",
    };
  }

  async function runChannelScan(requestId) {
    var channel = getChannelHelpers();

    if (!channel || typeof channel.runChannelScanQueue !== "function") {
      return;
    }

    await channel.runChannelScanQueue(channelScanState, {
      fetchTranscript: fetchChannelTranscript,
      concurrency: CHANNEL_SCAN_CONCURRENCY,
      delay: function delayBetweenVideos() {
        return delay(CHANNEL_SCAN_DELAY_MS);
      },
      onStateChange: notifyChannelScanStateChanged,
      shouldContinue: function shouldContinueChannelScan() {
        return (
          requestId === channelScanRequestId &&
          getPageContext().mode === "CHANNEL_MODE"
        );
      },
    });
  }

  function startChannelScan() {
    var context = syncChannelScanContext();
    var newVideos;

    if (context.mode !== "CHANNEL_MODE") {
      return buildChannelScanStateResponse();
    }

    if (channelPageState.status !== "ready" && channelPageState.status !== "timeout") {
      notifyChannelPageStateChanged();
      return buildChannelScanStateResponse();
    }

    newVideos = addVisibleVideosToChannelScan();

    if (
      channelScanState.discoveredVideos.length === 0 &&
      newVideos.length === 0
    ) {
      notifyChannelPageStateChanged();
      return buildChannelScanStateResponse();
    }

    if (channelScanState.status !== "scanning") {
      channelScanState.status = "scanning";
      channelScanRequestId += 1;
      notifyChannelScanStateChanged();
      runChannelScan(channelScanRequestId);
    } else if (newVideos.length > 0) {
      notifyChannelScanStateChanged();
    }

    return buildChannelScanStateResponse();
  }

  function cancelChannelScan() {
    var channel = getChannelHelpers();

    channelScanRequestId += 1;

    if (channel && typeof channel.cancelChannelScanState === "function") {
      channel.cancelChannelScanState(channelScanState);
    } else {
      channelScanState.status = "cancelled";
      channelScanState.currentVideo = null;
    }

    notifyChannelScanStateChanged();

    return buildChannelScanStateResponse();
  }

  function pauseChannelScan() {
    var channel = getChannelHelpers();

    if (channel && typeof channel.pauseChannelScanState === "function") {
      channel.pauseChannelScanState(channelScanState);
    } else if (channelScanState.status === "scanning") {
      channelScanState.status = "pausing";
    }

    notifyChannelScanStateChanged();
    return buildChannelScanStateResponse();
  }

  function resumeChannelScan() {
    var channel = getChannelHelpers();
    var context = syncChannelScanContext();

    if (context.mode !== "CHANNEL_MODE") {
      return buildChannelScanStateResponse();
    }

    addVisibleVideosToChannelScan();

    if (channel && typeof channel.resumeChannelScanState === "function") {
      channel.resumeChannelScanState(channelScanState);
    } else if (channelScanState.status === "paused") {
      channelScanState.status = "scanning";
    }

    if (channelScanState.status === "scanning") {
      channelScanRequestId += 1;
      notifyChannelScanStateChanged();
      runChannelScan(channelScanRequestId);
    }

    return buildChannelScanStateResponse();
  }

  function addVideosToPlaylistScan(videos) {
    var playlist = getPlaylistHelpers();

    if (!playlist || typeof playlist.addVideosToPlaylistScanState !== "function") {
      return [];
    }

    return playlist.addVideosToPlaylistScanState(playlistScanState, videos);
  }

  async function fetchPlaylistTranscript(video) {
    return fetchChannelTranscript(video, playlistScanState);
  }

  async function collectPlaylistVideosForScan(requestId) {
    var playlist = getPlaylistHelpers();
    var videos;

    if (!playlist) {
      return [];
    }

    if (typeof playlist.scanPlaylistVideos === "function") {
      videos = await playlist.scanPlaylistVideos(document, window.location.href, {
        delay: delay,
        shouldContinue: function shouldContinuePlaylistCollection() {
          return (
            requestId === playlistScanRequestId &&
            playlistScanState.status === "scanning" &&
            getPageContext().mode === "PLAYLIST_MODE"
          );
        },
      });
    } else if (typeof playlist.extractPlaylistVideoLinks === "function") {
      videos = playlist.extractPlaylistVideoLinks(document, window.location.href);
    } else {
      videos = [];
    }

    if (
      requestId !== playlistScanRequestId ||
      getPageContext().mode !== "PLAYLIST_MODE"
    ) {
      return [];
    }

    return addVideosToPlaylistScan(videos);
  }

  async function runPlaylistScan(requestId) {
    var playlist = getPlaylistHelpers();
    var newVideos;

    if (!playlist || typeof playlist.runPlaylistScanQueue !== "function") {
      return;
    }

    notifyPlaylistScanStateChanged();
    newVideos = await collectPlaylistVideosForScan(requestId);

    if (
      requestId !== playlistScanRequestId ||
      getPageContext().mode !== "PLAYLIST_MODE"
    ) {
      return;
    }

    if (
      playlistScanState.discoveredVideos.length === 0 &&
      newVideos.length === 0
    ) {
      playlistScanState.status = "completed";
      notifyPlaylistScanStateChanged();
      return;
    }

    notifyPlaylistScanStateChanged();

    await playlist.runPlaylistScanQueue(playlistScanState, {
      fetchTranscript: fetchPlaylistTranscript,
      concurrency: PLAYLIST_SCAN_CONCURRENCY,
      delay: function delayBetweenVideos() {
        return delay(PLAYLIST_SCAN_DELAY_MS);
      },
      onStateChange: notifyPlaylistScanStateChanged,
      shouldContinue: function shouldContinuePlaylistScan() {
        return (
          requestId === playlistScanRequestId &&
          getPageContext().mode === "PLAYLIST_MODE"
        );
      },
    });
  }

  function startPlaylistScan() {
    var context = syncPlaylistScanContext();

    if (context.mode !== "PLAYLIST_MODE") {
      return buildPlaylistScanStateResponse();
    }

    if (playlistScanState.status === "scanning") {
      return buildPlaylistScanStateResponse();
    }

    playlistScanState.status = "scanning";
    playlistScanRequestId += 1;
    notifyPlaylistScanStateChanged();
    runPlaylistScan(playlistScanRequestId);

    return buildPlaylistScanStateResponse();
  }

  function cancelPlaylistOperation() {
    var playlist = getPlaylistHelpers();

    playlistScanRequestId += 1;

    if (playlist && typeof playlist.cancelPlaylistScanState === "function") {
      playlist.cancelPlaylistScanState(playlistScanState);
    } else {
      playlistScanState.status = "cancelled";
      playlistScanState.currentVideo = null;
    }

    notifyPlaylistScanStateChanged();
    return buildPlaylistScanStateResponse();
  }

  function getSelectedTrack() {
    return currentCaptionTracks[currentSelectedTrackIndex] || null;
  }

  function getBrowserLanguageCodes() {
    var browserLanguages = [];

    if (window.navigator) {
      if (Array.isArray(window.navigator.languages)) {
        browserLanguages = browserLanguages.concat(window.navigator.languages);
      }

      if (window.navigator.language) {
        browserLanguages.push(window.navigator.language);
      }
    }

    return browserLanguages;
  }

  function getEffectiveTrackLanguageCode(track) {
    var transcript = getTranscriptHelpers();

    if (!track) {
      return "";
    }

    if (
      transcript &&
      typeof transcript.normalizeLanguageCode === "function"
    ) {
      return transcript.normalizeLanguageCode(
        track.isTranslated
          ? track.translationLanguageCode || track.languageCode
          : track.languageCode,
      );
    }

    return track.isTranslated
      ? track.translationLanguageCode || track.languageCode || ""
      : track.languageCode || "";
  }

  function getTrackDisplayLabel(track) {
    var transcript = getTranscriptHelpers();

    if (
      transcript &&
      typeof transcript.getTrackLabel === "function"
    ) {
      return transcript.getTrackLabel(track);
    }

    return (track && (track.label || track.languageCode)) || "";
  }

  function getLanguageNameForCode(languageCode) {
    var transcript = getTranscriptHelpers();

    if (
      transcript &&
      typeof transcript.getTrackLabel === "function"
    ) {
      return transcript.getTrackLabel({
        languageCode: languageCode,
        kind: "manual",
      });
    }

    return languageCode || "Unknown language";
  }

  function tracksMatchLanguage(track, languageCode) {
    var transcript = getTranscriptHelpers();
    var trackLanguageCode = getEffectiveTrackLanguageCode(track);
    var normalizedLanguageCode;

    if (!trackLanguageCode || !languageCode) {
      return false;
    }

    if (
      transcript &&
      typeof transcript.normalizeLanguageCode === "function" &&
      typeof transcript.getBaseLanguageCode === "function"
    ) {
      normalizedLanguageCode = transcript.normalizeLanguageCode(languageCode);

      return (
        trackLanguageCode === normalizedLanguageCode ||
        transcript.getBaseLanguageCode(trackLanguageCode) ===
          transcript.getBaseLanguageCode(normalizedLanguageCode)
      );
    }

    return trackLanguageCode === languageCode;
  }

  function hasEnglishTrack() {
    var transcript = getTranscriptHelpers();

    if (
      transcript &&
      typeof transcript.isEnglishTrack === "function"
    ) {
      return currentCaptionTracks.some(transcript.isEnglishTrack);
    }

    return currentCaptionTracks.some(function findEnglishTrack(track) {
      return getEffectiveTrackLanguageCode(track).split("-")[0] === "en";
    });
  }

  function getUniqueTrackLanguageCount() {
    var seen = {};
    var count = 0;

    currentCaptionTracks.forEach(function countLanguage(track) {
      var languageCode = getEffectiveTrackLanguageCode(track);

      if (!languageCode || seen[languageCode]) {
        return;
      }

      seen[languageCode] = true;
      count += 1;
    });

    return count;
  }

  function buildLanguageNotice(preferredLanguageCode, selectedTrack) {
    var selectedLanguageName;

    if (!selectedTrack) {
      return "";
    }

    selectedLanguageName = getLanguageNameForCode(
      getEffectiveTrackLanguageCode(selectedTrack),
    );

    if (
      preferredLanguageCode &&
      !tracksMatchLanguage(selectedTrack, preferredLanguageCode)
    ) {
      return (
        getLanguageNameForCode(preferredLanguageCode) +
        " unavailable. Showing " +
        selectedLanguageName +
        "."
      );
    }

    if (!hasEnglishTrack() && !tracksMatchLanguage(selectedTrack, "en")) {
      return getUniqueTrackLanguageCount() === 1
        ? "English transcript unavailable. Showing " +
            selectedLanguageName +
            "."
        : "English unavailable. Showing " + selectedLanguageName + ".";
    }

    return "";
  }

  function findTrackIndex(track) {
    return currentCaptionTracks.indexOf(track);
  }

  async function selectBestTrackForCurrentVideo() {
    var transcript = getTranscriptHelpers();
    var selectionVideoId = currentVideoId;
    var preferredLanguageCode = "";
    var selectedTrack;

    if (
      transcript &&
      typeof transcript.getPreferredTranscriptLanguage === "function"
    ) {
      preferredLanguageCode =
        (await transcript.getPreferredTranscriptLanguage()) || "";
    }

    if (selectionVideoId !== currentVideoId) {
      return null;
    }

    currentPreferredTranscriptLanguageCode = preferredLanguageCode;
    currentSelectionMode = preferredLanguageCode ? "preferred" : "auto";

    selectedTrack =
      transcript &&
      typeof transcript.selectBestTranscriptTrack === "function"
        ? transcript.selectBestTranscriptTrack(
            currentCaptionTracks,
            preferredLanguageCode,
            getBrowserLanguageCodes(),
          )
        : null;

    currentSelectedTrackIndex = findTrackIndex(selectedTrack);
    currentLanguageNotice = buildLanguageNotice(
      preferredLanguageCode,
      selectedTrack,
    );

    return selectedTrack;
  }

  async function selectTranscriptTrackByIndex(trackIndex) {
    var transcript = getTranscriptHelpers();
    var nextTrackIndex = Number(trackIndex);
    var selectedTrack;
    var preferredLanguageCode;

    if (
      !Number.isInteger(nextTrackIndex) ||
      nextTrackIndex < 0 ||
      nextTrackIndex >= currentCaptionTracks.length
    ) {
      return false;
    }

    currentSelectedTrackIndex = nextTrackIndex;
    selectedTrack = getSelectedTrack();
    preferredLanguageCode = getEffectiveTrackLanguageCode(selectedTrack);
    currentPreferredTranscriptLanguageCode = preferredLanguageCode;
    currentSelectionMode = "preferred";
    currentLanguageNotice = "";

    if (
      transcript &&
      typeof transcript.savePreferredTranscriptLanguage === "function"
    ) {
      await transcript.savePreferredTranscriptLanguage(preferredLanguageCode);
    }

    fetchAndRenderSelectedTranscript();
    notifyRuntime({ type: "YT_TRANSCRIPT_STATE_CHANGED" });
    return true;
  }

  async function selectAutomaticTranscriptTrack() {
    var transcript = getTranscriptHelpers();
    var selectedTrack;

    currentPreferredTranscriptLanguageCode = "";
    currentSelectionMode = "auto";

    if (
      transcript &&
      typeof transcript.clearPreferredTranscriptLanguage === "function"
    ) {
      await transcript.clearPreferredTranscriptLanguage();
    }

    selectedTrack =
      transcript &&
      typeof transcript.selectBestTranscriptTrack === "function"
        ? transcript.selectBestTranscriptTrack(
            currentCaptionTracks,
            "",
            getBrowserLanguageCodes(),
          )
        : null;

    currentSelectedTrackIndex = findTrackIndex(selectedTrack);
    currentLanguageNotice = buildLanguageNotice("", selectedTrack);

    fetchAndRenderSelectedTranscript();
    notifyRuntime({ type: "YT_TRANSCRIPT_STATE_CHANGED" });
    return Boolean(selectedTrack);
  }

  function getTranscriptDebugOptions() {
    var isEnabled = false;
    var storageArea;

    try {
      storageArea = window.localStorage;
      isEnabled = Boolean(
        storageArea &&
          (storageArea.getItem("scribedockDebug") === "true" ||
            storageArea.getItem("ytTranscriptHelperDebug") === "true"),
      );
    } catch (error) {
      isEnabled = false;
    }

    if (
      !isEnabled ||
      !window.console ||
      typeof window.console.debug !== "function"
    ) {
      return undefined;
    }

    return {
      debugLogger: function debugLogger(message) {
        window.console.debug("[ScribeDock] " + message);
      },
    };
  }

  function logTranscriptDebug(message) {
    var options = getTranscriptDebugOptions();

    if (!options || typeof options.debugLogger !== "function") {
      return;
    }

    options.debugLogger(message);
  }

  function getNow() {
    return window.performance && typeof window.performance.now === "function"
      ? window.performance.now()
      : Date.now();
  }

  function logTranscriptPerformance(label, startTime, detail) {
    var duration = Math.round((getNow() - startTime) * 10) / 10;

    if (!window.console || typeof window.console.debug !== "function") {
      return;
    }

    window.console.debug(
      "[YT Transcript Perf] " +
        label +
        ": " +
        duration +
        "ms" +
        (detail ? " (" + detail + ")" : ""),
    );
  }

  function markFirstTranscriptRender(source) {
    if (hasRenderedFirstTranscriptForVideo || !currentLoadStartedAt) {
      return;
    }

    hasRenderedFirstTranscriptForVideo = true;
    logTranscriptPerformance(
      "total time to first transcript render",
      currentLoadStartedAt,
      source ? "source=" + source : "",
    );
  }

  function promiseWithTimeout(promise, timeoutMs, message) {
    return new Promise(function withTimeout(resolve, reject) {
      var timerId = window.setTimeout(function handleTimeout() {
        reject(new Error(message || "Request timed out"));
      }, timeoutMs);

      Promise.resolve(promise).then(
        function handleResolve(value) {
          window.clearTimeout(timerId);
          resolve(value);
        },
        function handleReject(error) {
          window.clearTimeout(timerId);
          reject(error);
        },
      );
    });
  }

  function createFetchWithTimeout(fetchFn) {
    if (typeof fetchFn !== "function") {
      return null;
    }

    return function fetchWithTimeout(url, options) {
      return promiseWithTimeout(
        fetchFn(url, options),
        TRANSCRIPT_REQUEST_TIMEOUT_MS,
        "YouTube transcript request timed out",
      );
    };
  }

  function getTranscriptStorageArea() {
    try {
      if (chrome && chrome.storage && chrome.storage.session) {
        return chrome.storage.session;
      }

      if (chrome && chrome.storage && chrome.storage.local) {
        return chrome.storage.local;
      }
    } catch (error) {}

    return null;
  }

  function storageGet(area, key) {
    return new Promise(function getFromStorage(resolve) {
      var didResolve = false;
      var timeoutId = window.setTimeout(function handleStorageTimeout() {
        finish({});
      }, STORAGE_OPERATION_TIMEOUT_MS);

      function finish(value) {
        if (didResolve) {
          return;
        }

        didResolve = true;
        window.clearTimeout(timeoutId);
        resolve(value || {});
      }

      try {
        var result = area.get(key, finish);

        if (result && typeof result.then === "function") {
          result.then(finish).catch(function handleStorageError() {
            finish({});
          });
        }
      } catch (error) {
        finish({});
      }
    });
  }

  function storageSet(area, value) {
    return new Promise(function setInStorage(resolve) {
      var didResolve = false;
      var timeoutId = window.setTimeout(finish, STORAGE_OPERATION_TIMEOUT_MS);

      function finish() {
        if (didResolve) {
          return;
        }

        didResolve = true;
        window.clearTimeout(timeoutId);
        resolve();
      }

      try {
        var result = area.set(value, finish);

        if (result && typeof result.then === "function") {
          result.then(finish).catch(finish);
        }
      } catch (error) {
        finish();
      }
    });
  }

  function createCacheKey(videoId, track) {
    var transcript = getTranscriptHelpers();

    if (
      transcript &&
      typeof transcript.createTranscriptCacheKey === "function"
    ) {
      return transcript.createTranscriptCacheKey(videoId, track);
    }

    return [
      "transcript",
      videoId || "",
      track && track.isTranslated
        ? track.sourceLanguageCode || track.languageCode || "auto"
        : track && track.languageCode
          ? track.languageCode
          : "auto",
      track && track.vssId ? track.vssId : "none",
      track && track.kind ? track.kind : "none",
      track && track.isTranslated ? "translated" : "direct",
      track && track.isTranslated
        ? track.translationLanguageCode || track.languageCode || "none"
        : "none",
      "",
    ].join(":");
  }

  function getCacheKeyForTrack(videoId, track) {
    return createCacheKey(videoId, track);
  }

  async function readTranscriptCache(cacheKey) {
    var storageArea = getTranscriptStorageArea();
    var transcript = getTranscriptHelpers();
    var startTime = getNow();
    var storedValue;
    var entry;

    if (!storageArea) {
      logTranscriptPerformance("cache read time", startTime, "storage=none");
      return null;
    }

    storedValue = await storageGet(storageArea, cacheKey);
    entry = storedValue && storedValue[cacheKey];
    logTranscriptPerformance("cache read time", startTime, "key=" + cacheKey);

    if (
      transcript &&
      typeof transcript.isTranscriptCacheEntryFresh === "function" &&
      transcript.isTranscriptCacheEntryFresh(
        entry,
        Date.now(),
        TRANSCRIPT_CACHE_TTL_MS,
      )
    ) {
      return {
        key: cacheKey,
        entry: entry,
      };
    }

    return null;
  }

  async function writeTranscriptCache(cacheKey, entry) {
    var storageArea = getTranscriptStorageArea();
    var value = {};

    if (!storageArea || !cacheKey || !entry) {
      return;
    }

    value[cacheKey] = entry;
    await storageSet(storageArea, value);
  }

  function getCurrentTitleForCache() {
    return (
      currentVideoMetadata.title ||
      currentTranscriptTitle ||
      "Current YouTube video"
    );
  }

  function getTrackDebugBaseUrl(track) {
    var url;
    var lang;
    var targetLanguage;

    if (!track || !track.baseUrl) {
      return "unknown";
    }

    try {
      url = new URL(track.baseUrl);
      lang = url.searchParams.get("lang") || "";
      targetLanguage = url.searchParams.get("tlang") || "";

      return (
        url.origin +
        url.pathname +
        "?lang=" +
        (lang || "unknown") +
        (targetLanguage ? "&tlang=" + targetLanguage : "")
      );
    } catch (error) {
      return "unparseable";
    }
  }

  function createTranscriptCacheEntry(rows, selectedTrack, source) {
    return {
      videoId: currentVideoId,
      rows: Array.isArray(rows) ? rows : [],
      tracks: currentCaptionTracks,
      availableLanguages: currentAvailableLanguages,
      title: getCurrentTitleForCache(),
      selectedTrack: selectedTrack || null,
      source: source || currentCaptionSource || "unknown",
      timestamp: Date.now(),
    };
  }

  function isTranscriptRequestStale(requestId, videoId) {
    var isStale = requestId !== transcriptRequestId || videoId !== currentVideoId;

    if (isStale) {
      logTranscriptDebug("The YouTube page changed before the transcript finished loading.");
    }

    return isStale;
  }

  function shouldUseNativeTranscriptFallback(track) {
    var transcript = getTranscriptHelpers();

    if (!track) {
      return false;
    }

    if (transcript && typeof transcript.isTranslatedTrack === "function") {
      return !transcript.isTranslatedTrack(track);
    }

    return track.isTranslated !== true && track.kind !== "translated";
  }

  function updateTranscriptTitle(title) {
    currentTranscriptTitle = title || currentTranscriptTitle;
  }

  function waitForCurrentVideoMetadata(videoId, previousTitle) {
    var helpers = getYouTubeHelpers();
    var requestId = metadataRequestId + 1;

    metadataRequestId = requestId;

    currentMetadataPromise = (async function loadVideoMetadata() {
      var metadata;

      // buildTranscriptStateResponse reports status "loading" until metadata
      // lands, so this promise must always settle with a usable title — a
      // rejection here would park the side panel on "loading" until its
      // watchdog shows a false timeout.
      try {
        if (
          helpers &&
          typeof helpers.waitForVideoMetadata === "function"
        ) {
          metadata = await helpers.waitForVideoMetadata(videoId, previousTitle, {
            document: document,
            getPlayerResponse: function getPlayerResponse() {
              return window.ytInitialPlayerResponse || null;
            },
          });
        } else {
          metadata = {
            title: "",
            channelName: "",
          };
        }
      } catch (error) {
        metadata = {
          title: "",
          channelName: "",
        };
      }

      if (requestId !== metadataRequestId || currentVideoId !== videoId) {
        return null;
      }

      currentVideoMetadata = {
        videoId: videoId,
        title: metadata && metadata.title ? metadata.title : "Unknown video",
        channelName:
          metadata && metadata.channelName ? metadata.channelName : "",
      };
      currentTranscriptTitle = currentVideoMetadata.title;
      notifyRuntime({ type: "YT_TRANSCRIPT_STATE_CHANGED" });

      return currentVideoMetadata;
    })();

    return currentMetadataPromise;
  }

  function applyCachedTranscript(cacheResult) {
    var entry = cacheResult && cacheResult.entry;

    if (!entry || !Array.isArray(entry.rows) || entry.rows.length === 0) {
      return false;
    }

    if (!entry.videoId || entry.videoId !== currentVideoId) {
      return false;
    }

    if (currentCaptionTracks.length === 0) {
      currentCaptionTracks = Array.isArray(entry.tracks) ? entry.tracks : [];
    }

    if (currentAvailableLanguages.length === 0) {
      currentAvailableLanguages = Array.isArray(entry.availableLanguages)
        ? entry.availableLanguages
        : [];
    }

    currentTranscriptRows = entry.rows;
    currentTranscriptStatus = "loaded";
    currentTranscriptError = "";
    currentCaptionSource = entry.source || "cache";
    logTranscriptDebug("Transcript rows loaded from cache key: " + cacheResult.key);

    updateTranscriptTitle(entry.title);

    markFirstTranscriptRender("cache");
    notifyRuntime({ type: "YT_TRANSCRIPT_STATE_CHANGED" });
    return true;
  }

  function createPerformanceLogger(videoId) {
    return function performanceLogger(label, duration, detail) {
      if (!window.console || typeof window.console.debug !== "function") {
        return;
      }

      window.console.debug(
        "[YT Transcript Perf] " +
          label +
          ": " +
          Math.round(Number(duration || 0) * 10) / 10 +
          "ms" +
          " (videoId=" +
          (videoId || "unknown") +
          (detail ? ", " + detail : "") +
          ")",
      );
    };
  }

  function fetchAndRenderSelectedTranscript(options) {
    var safeOptions = options || {};
    var transcript = getTranscriptHelpers();
    var selectedTrack = getSelectedTrack();
    var loadedTrack;
    var loadedTrackIndex;
    var requestId = transcriptRequestId + 1;
    var requestVideoId = currentVideoId;
    var baseFetchFn = window.fetch ? window.fetch.bind(window) : null;
    var fetchFn = createFetchWithTimeout(baseFetchFn);
    var cacheKey = getCacheKeyForTrack(requestVideoId, selectedTrack);
    var debugOptions = getTranscriptDebugOptions();
    var performanceLogger = createPerformanceLogger(requestVideoId);

    transcriptRequestId = requestId;
    currentTranscriptRows = [];
    currentTranscriptStatus = "loading";
    currentTranscriptError = "";

    currentPrefetchPromise = (async function loadTranscriptRows() {
      var cachedTranscript;
      var fetchStartTime;
      var result;
      var cacheEntry;
      if (!selectedTrack) {
        currentTranscriptStatus = "unavailable";
        currentTranscriptError = "YouTube does not expose captions for this video.";
        notifyRuntime({ type: "YT_TRANSCRIPT_STATE_CHANGED" });
        return null;
      }

      if (!safeOptions.skipCacheRead) {
        currentCacheReadPromise = readTranscriptCache(cacheKey);
        cachedTranscript = await currentCacheReadPromise;

        if (isTranscriptRequestStale(requestId, requestVideoId)) {
          return null;
        }

        if (cachedTranscript && applyCachedTranscript(cachedTranscript)) {
          return cachedTranscript;
        }
      }

      logTranscriptDebug("Selected video ID: " + (requestVideoId || "unknown"));
      logTranscriptDebug("Caption track count: " + currentCaptionTracks.length);
      logTranscriptDebug("Selected track index: " + currentSelectedTrackIndex);
      logTranscriptDebug(
        "Caption track source: " + (currentCaptionSource || "unknown"),
      );
      logTranscriptDebug(
        "Selected caption track: " +
          'label="' +
          (selectedTrack.label || "unknown") +
          '", ' +
          'language="' +
          (selectedTrack.languageCode || "unknown") +
          '", ' +
          'kind="' +
          (selectedTrack.kind || "unknown") +
          '", ' +
          'vssId="' +
          (selectedTrack.vssId || "unknown") +
          '"',
      );
      logTranscriptDebug(
        "Selected caption track URL: " + getTrackDebugBaseUrl(selectedTrack),
      );

      if (
        !transcript ||
        typeof transcript.fetchTranscriptRowsWithFallbacks !== "function"
      ) {
        currentTranscriptStatus = "error";
        currentTranscriptError = "Transcript loading is not available in this build.";
        notifyRuntime({ type: "YT_TRANSCRIPT_STATE_CHANGED" });
        return null;
      }

      try {
        fetchStartTime = getNow();
        result = await promiseWithTimeout(
          transcript.fetchTranscriptRowsWithFallbacks({
            videoId: requestVideoId,
            track: selectedTrack,
            tracks: currentCaptionTracks,
            fetchFn: fetchFn,
            apiKey: currentTranscriptApiKey,
            debugLogger: debugOptions && debugOptions.debugLogger,
            performanceLogger: performanceLogger,
            nativeTranscriptFetcher: shouldUseNativeTranscriptFallback(selectedTrack)
              ? function nativeTranscriptFetcher() {
                  if (isTranscriptRequestStale(requestId, requestVideoId)) {
                    return [];
                  }

                  return fetchNativeTranscriptRows(transcript, requestId, requestVideoId);
                }
              : null,
          }),
          TRANSCRIPT_PIPELINE_TIMEOUT_MS,
          "Transcript loading timed out",
        );
        logTranscriptPerformance(
          "transcript fetch time",
          fetchStartTime,
          "source=" + ((result && result.source) || "unknown"),
        );

        if (isTranscriptRequestStale(requestId, requestVideoId)) {
          return null;
        }

        if (!result || !result.ok) {
          currentTranscriptStatus = "error";
          currentTranscriptError = getTranscriptFailureMessage(selectedTrack, result);
          currentTranscriptRows = [];
          notifyRuntime({ type: "YT_TRANSCRIPT_STATE_CHANGED" });
          return null;
        }

        loadedTrack = result.track || selectedTrack;
        loadedTrackIndex = currentCaptionTracks.indexOf(loadedTrack);

        if (loadedTrackIndex !== -1 && loadedTrackIndex !== currentSelectedTrackIndex) {
          currentSelectedTrackIndex = loadedTrackIndex;
          currentSelectionMode = currentSelectionMode === "preferred" ? "fallback" : currentSelectionMode;
          currentLanguageNotice = "Selected caption track could not load. Showing " + getTrackDisplayLabel(loadedTrack) + ".";
          selectedTrack = loadedTrack;
          cacheKey = getCacheKeyForTrack(requestVideoId, selectedTrack);
        }

        currentTranscriptStatus = "loaded";
        currentTranscriptError = "";
        currentCaptionSource = result.source || currentCaptionSource;
        logTranscriptDebug("Transcript rows loaded from: " + result.source);
        currentTranscriptRows = result.rows;
        markFirstTranscriptRender(currentCaptionSource || "render");

        cacheEntry = createTranscriptCacheEntry(
          result.rows,
          selectedTrack,
          result.source,
        );
        await writeTranscriptCache(cacheKey, cacheEntry);

        notifyRuntime({ type: "YT_TRANSCRIPT_STATE_CHANGED" });
        return result;
      } catch (error) {
        if (isTranscriptRequestStale(requestId, requestVideoId)) {
          return null;
        }

        logTranscriptDebug(
          "Transcript pipeline failed: " +
            (error && error.message ? error.message : "Unknown error"),
        );
        currentTranscriptStatus = "error";
        currentTranscriptError = getTranscriptFailureMessage(selectedTrack, null, error);
        currentTranscriptRows = [];
        notifyRuntime({ type: "YT_TRANSCRIPT_STATE_CHANGED" });
        return null;
      }
    })();

    return currentPrefetchPromise;
  }

  function getNativeTranscriptRows(transcript) {
    if (
      !transcript ||
      typeof transcript.parseNativeTranscriptRowsFromDocument !== "function"
    ) {
      return [];
    }

    try {
      return transcript.parseNativeTranscriptRowsFromDocument(document);
    } catch (error) {
      logTranscriptDebug(
        "Native transcript parser failed: " +
          (error && error.message ? error.message : "Unknown error"),
      );
      return [];
    }
  }

  function normalizeElementText(value) {
    return String(value || "").replace(/\s+/g, " ").trim().toLowerCase();
  }

  function getClickableElements() {
    return Array.prototype.slice.call(
      document.querySelectorAll("button, [role=\"button\"], tp-yt-paper-button"),
    );
  }

  function isElementVisible(element) {
    var rect;

    if (!element || typeof element.getBoundingClientRect !== "function") {
      return false;
    }

    rect = element.getBoundingClientRect();

    return rect.width > 0 && rect.height > 0;
  }

  function findClickableByLabels(labels) {
    var normalizedLabels = labels.map(normalizeElementText);
    var elements = getClickableElements();
    var visibleMatch = null;
    var firstMatch = null;

    elements.some(function findElement(element) {
      var text = normalizeElementText(element.textContent);
      var ariaLabel = normalizeElementText(element.getAttribute("aria-label"));
      var title = normalizeElementText(element.getAttribute("title"));
      var matches = normalizedLabels.some(function matchesLabel(label) {
        return text === label || ariaLabel === label || title === label;
      });

      if (!matches) {
        return false;
      }

      if (!firstMatch) {
        firstMatch = element;
      }

      if (isElementVisible(element)) {
        visibleMatch = element;
        return true;
      }

      return false;
    });

    return visibleMatch || firstMatch;
  }

  function findNativeTranscriptButton(label) {
    return findClickableByLabels([label]);
  }

  function waitForNativeTranscriptButton(label, timeoutMs) {
    return new Promise(function waitForButton(resolve) {
      var observer = null;
      var timeoutId = null;

      function finish(button) {
        if (observer) {
          observer.disconnect();
        }

        if (timeoutId) {
          window.clearTimeout(timeoutId);
        }

        resolve(button || null);
      }

      function checkButton() {
        var button = findNativeTranscriptButton(label);

        if (button) {
          finish(button);
        }
      }

      timeoutId = window.setTimeout(function handleTimeout() {
        finish(null);
      }, timeoutMs || 1500);

      if (window.MutationObserver && document.body) {
        observer = new MutationObserver(checkButton);
        observer.observe(document.body, {
          childList: true,
          subtree: true,
        });
      }

      checkButton();
    });
  }

  function clickElement(element) {
    if (!element || typeof element.click !== "function") {
      return false;
    }

    try {
      if (typeof element.scrollIntoView === "function") {
        element.scrollIntoView({
          block: "center",
          inline: "nearest",
        });
      }
    } catch (error) {}

    element.click();
    return true;
  }

  async function expandDescriptionForTranscriptButton() {
    var expandButton = findClickableByLabels([
      "...more",
      "…more",
      "more",
      "show more",
      "show more description",
    ]);

    if (!expandButton) {
      return null;
    }

    logTranscriptDebug("Expanding YouTube description to find transcript button");
    clickElement(expandButton);

    return waitForNativeTranscriptButton("Show transcript", 1500);
  }

  function waitForNativeTranscriptRows(transcript) {
    return new Promise(function waitForRows(resolve) {
      var observer = null;
      var timeoutId = null;

      function finish(rows) {
        if (observer) {
          observer.disconnect();
        }

        if (timeoutId) {
          window.clearTimeout(timeoutId);
        }

        resolve(rows);
      }

      function checkRows() {
        var rows = getNativeTranscriptRows(transcript);

        if (rows.length > 0) {
          finish(rows);
        }
      }

      timeoutId = window.setTimeout(function handleNativeTranscriptTimeout() {
        finish(getNativeTranscriptRows(transcript));
      }, NATIVE_TRANSCRIPT_FALLBACK_TIMEOUT_MS);

      if (window.MutationObserver && document.body) {
        observer = new MutationObserver(checkRows);
        observer.observe(document.body, {
          childList: true,
          subtree: true,
        });
      }

      checkRows();
    });
  }

  async function openNativeTranscriptPanel() {
    var showButton = findNativeTranscriptButton("Show transcript");

    if (!showButton) {
      showButton = await expandDescriptionForTranscriptButton();
    }

    if (!showButton) {
      showButton = await waitForNativeTranscriptButton("Show transcript", 1000);
    }

    if (!showButton) {
      logTranscriptDebug(
        "Native transcript fallback skipped: Show transcript button was not found",
      );
      return false;
    }

    logTranscriptDebug(
      "Timedtext was empty; opening YouTube native transcript panel fallback",
    );

    return clickElement(showButton);
  }

  function closeNativeTranscriptPanel() {
    var closeButton = findNativeTranscriptButton("Close transcript");

    clickElement(closeButton);
  }

  async function fetchNativeTranscriptRows(transcript, requestId, videoId) {
    var rows = getNativeTranscriptRows(transcript);
    var openedNativePanel = false;

    if (isTranscriptRequestStale(requestId, videoId)) {
      logTranscriptDebug("Native transcript fallback skipped: stale video/navigation mismatch");
      return [];
    }

    if (rows.length > 0) {
      logTranscriptDebug(
        "Native transcript panel already has " + rows.length + " rows",
      );
      return rows;
    }

    openedNativePanel = await openNativeTranscriptPanel();

    if (!openedNativePanel) {
      return [];
    }

    try {
      if (isTranscriptRequestStale(requestId, videoId)) {
        logTranscriptDebug("Native transcript fallback stopped: stale video/navigation mismatch");
        return [];
      }

      rows = await waitForNativeTranscriptRows(transcript);

      if (isTranscriptRequestStale(requestId, videoId)) {
        logTranscriptDebug("Native transcript fallback ignored: stale video/navigation mismatch");
        return [];
      }

      logTranscriptDebug("Native transcript fallback rows: " + rows.length);

      return rows;
    } finally {
      if (openedNativePanel) {
        closeNativeTranscriptPanel();
      }
    }
  }

  function jumpToTranscriptTime(startSeconds) {
    var video = document.querySelector("video");
    var safeSeconds = Number(startSeconds);

    if (!video || Number.isNaN(safeSeconds)) {
      return;
    }

    video.currentTime = safeSeconds;

    var playResult = video.play();

    if (playResult && typeof playResult.catch === "function") {
      playResult.catch(function ignorePlayError() {
        // Browsers can block autoplay. Seeking still works without playback.
      });
    }
  }

  async function applyTranscriptAvailabilityResult(result, options) {
    var safeResult = result || {};
    var safeOptions = options || {};
    var status = safeResult.status || "failed";
    var preserveTranscriptRows = safeOptions.preserveTranscriptRows === true;

    if (status === "checking") {
      currentCaptionTracks = [];
      currentSelectedTrackIndex = -1;
      currentAvailableLanguages = [];
      currentTranscriptRows = [];
      currentTranscriptApiKey = null;
      currentCaptionSource = "";
      currentTranscriptStatus = "checking";
      currentLanguageNotice = "";
      transcriptRequestId += 1;
    } else if (status === "available") {
      currentCaptionTracks = Array.isArray(safeResult.tracks)
        ? safeResult.tracks
        : [];
      currentAvailableLanguages = Array.isArray(safeResult.languages)
        ? safeResult.languages
        : [];
      currentTranscriptApiKey = safeResult.apiKey || null;
      currentCaptionSource = safeResult.source || "";
      await selectBestTrackForCurrentVideo();
      if (preserveTranscriptRows && currentTranscriptRows.length > 0) {
        currentTranscriptStatus = "loaded";
      } else {
        currentTranscriptRows = [];
        currentTranscriptStatus = "loading";
      }
    } else if (status === "unavailable") {
      currentCaptionTracks = [];
      currentSelectedTrackIndex = -1;
      currentAvailableLanguages = [];
      currentTranscriptRows = [];
      currentTranscriptApiKey = null;
      currentCaptionSource = "";
      currentTranscriptStatus = "unavailable";
      currentTranscriptError = safeResult.message || "YouTube does not expose captions for this video.";
      currentLanguageNotice = "";
      transcriptRequestId += 1;
    } else {
      currentCaptionTracks = [];
      currentSelectedTrackIndex = -1;
      currentAvailableLanguages = [];
      currentTranscriptRows = [];
      currentTranscriptApiKey = null;
      currentCaptionSource = "";
      currentTranscriptStatus = "error";
      currentTranscriptError = safeResult.message || "Transcript detection failed";
      currentLanguageNotice = "";
      transcriptRequestId += 1;
    }

    if (status === "available" && !preserveTranscriptRows) {
      fetchAndRenderSelectedTranscript();
    }
  }

  // Resolves once the document has parsed far enough to expose <script> tags.
  // Always resolves (never rejects) and is bounded, so a missing
  // DOMContentLoaded can never strand the transcript pipeline.
  function waitForParsedDocument() {
    if (document.readyState !== "loading") {
      return Promise.resolve();
    }

    return new Promise(function waitForDomContentLoaded(resolve) {
      var settled = false;
      var timeoutId = null;

      function finish() {
        if (settled) {
          return;
        }

        settled = true;

        if (timeoutId) {
          window.clearTimeout(timeoutId);
        }

        document.removeEventListener("DOMContentLoaded", finish);
        resolve();
      }

      timeoutId = window.setTimeout(finish, DOCUMENT_PARSE_WAIT_TIMEOUT_MS);
      document.addEventListener("DOMContentLoaded", finish);
    });
  }

  function clearAvailabilityRetryTimer() {
    if (availabilityRetryTimerId) {
      window.clearTimeout(availabilityRetryTimerId);
      availabilityRetryTimerId = null;
    }
  }

  // A transient detection failure (throttled watch-page fetch, YouTube still
  // settling after SPA navigation) used to be terminal: the panel showed an
  // error and nothing re-ran the pipeline until a full page reload. Retry a
  // bounded number of times first, staying in the "checking" state so the
  // panel keeps showing progress instead of a dead end.
  function scheduleAvailabilityRetry(videoId) {
    var delayMs = AVAILABILITY_RETRY_DELAYS_MS[availabilityRetryCount];

    clearAvailabilityRetryTimer();

    if (typeof delayMs !== "number" || videoId !== currentVideoId) {
      return false;
    }

    availabilityRetryCount += 1;
    logTranscriptDebug(
      "Retrying transcript detection in " +
        delayMs +
        "ms (attempt " +
        availabilityRetryCount +
        "/" +
        AVAILABILITY_RETRY_DELAYS_MS.length +
        ")",
    );

    availabilityRetryTimerId = window.setTimeout(function runAvailabilityRetry() {
      availabilityRetryTimerId = null;

      if (videoId !== currentVideoId) {
        return;
      }

      startTranscriptAvailabilityCheck(videoId, { isRetry: true });
    }, delayMs);

    return true;
  }

  // Forces a full re-run of detection and fetching for the active video. The
  // side panel's Retry button needs this: re-reading state would only surface
  // the same stored failure again.
  function reloadTranscriptForCurrentVideo() {
    var videoId = currentVideoId;

    if (!videoId) {
      return { ok: false, reason: "no-active-video" };
    }

    availabilityRetryCount = 0;
    startTranscriptAvailabilityCheck(videoId);

    return { ok: true, videoId: videoId };
  }

  function startTranscriptAvailabilityCheck(videoId, options) {
    var safeOptions = options || {};
    var transcript = getTranscriptHelpers();
    var requestId = availabilityRequestId + 1;
    var fetchFn = createFetchWithTimeout(
      window.fetch ? window.fetch.bind(window) : null,
    );
    var availabilityPromise;

    clearAvailabilityRetryTimer();

    if (!safeOptions.isRetry) {
      availabilityRetryCount = 0;
    }

    availabilityRequestId = requestId;
    currentLoadStartedAt = getNow();
    hasRenderedFirstTranscriptForVideo = false;

    if (
      transcript &&
      typeof transcript.createCheckingAvailabilityResult === "function"
    ) {
      applyTranscriptAvailabilityResult(
        transcript.createCheckingAvailabilityResult(),
      );
    } else {
      applyTranscriptAvailabilityResult({
        status: "checking",
        message: "Checking transcript availability...",
        tracks: [],
        languages: [],
      });
    }

    if (
      !transcript ||
      typeof transcript.detectTranscriptAvailability !== "function"
    ) {
      applyTranscriptAvailabilityResult({
        status: "failed",
        message: "Transcript detection failed",
        tracks: [],
        languages: [],
      });
      return;
    }

    currentCacheReadPromise = null;

    currentPrefetchPromise = (async function prefetchTranscript() {
      var result;

      if (requestId !== availabilityRequestId || currentVideoId !== videoId) {
        return null;
      }

      try {
        // Content scripts run at document_start, where the DOM still has no
        // <script> tags. Detecting now would find neither the player response
        // nor the InnerTube key and would fall back to refetching the entire
        // watch page while the page itself is still loading — the slowest and
        // most throttle-prone path, chosen at the worst possible moment.
        await waitForParsedDocument();

        if (requestId !== availabilityRequestId || currentVideoId !== videoId) {
          return null;
        }

        availabilityPromise = promiseWithTimeout(
          transcript.detectTranscriptAvailability({
            videoId: videoId,
            document: document,
            fetchFn: fetchFn,
          }),
          AVAILABILITY_TIMEOUT_MS,
          "Transcript availability check timed out",
        );

        result = await availabilityPromise;

        if (requestId !== availabilityRequestId || currentVideoId !== videoId) {
          return null;
        }

        // "failed" means detection could not reach a verdict, which is often
        // transient. "unavailable" is definitive (no captions) and must stay.
        if (
          result &&
          result.status === "failed" &&
          scheduleAvailabilityRetry(videoId)
        ) {
          return null;
        }

        await applyTranscriptAvailabilityResult(result);
        return result;
      } catch (error) {
        if (requestId !== availabilityRequestId || currentVideoId !== videoId) {
          return null;
        }

        if (scheduleAvailabilityRetry(videoId)) {
          return null;
        }

        await applyTranscriptAvailabilityResult({
          status: "failed",
          message:
            error && error.message
              ? "Transcript detection failed: " + error.message
              : "Transcript detection failed",
          tracks: [],
          languages: [],
        });

        return null;
      }
    })();
  }

  function renderForCurrentPage() {
    var helpers = getYouTubeHelpers();
    var navigation = getNavigationHelpers();
    var detectionStartTime = getNow();
    var detectedVideoId;
    var previousVideoId = currentVideoId;

    if (!helpers) {
      return;
    }

    var action;
    // During YouTube SPA back/forward navigation, old watch-page DOM can linger
    // after the URL has already changed to a channel or playlist page. Trust the
    // URL here so stale ytd-watch-flexy nodes cannot keep an old video active.
    detectedVideoId =
      typeof helpers.getVideoIdFromUrl === "function"
        ? helpers.getVideoIdFromUrl(window.location.href)
        : helpers.getCurrentVideoId(document, window.location.href);
    logTranscriptPerformance(
      "video ID detection time",
      detectionStartTime,
      detectedVideoId ? "videoId=" + detectedVideoId : "no video",
    );

    if (navigation && typeof navigation.getPageAction === "function") {
      action = navigation.getPageAction(
        currentVideoId,
        window.location.href,
        function getDetectedVideoId() {
          return detectedVideoId;
        },
      );
    } else {
      action = detectedVideoId
        ? { type: "render", videoId: detectedVideoId }
        : { type: "remove", videoId: null };
    }

    if (action.type === "remove") {
      removePanel();
      return;
    }

    currentVideoId = action.videoId;

    if (action.videoId && action.videoId !== previousVideoId) {
      var previousTitle =
        currentVideoMetadata.title || currentTranscriptTitle || "";

      currentTranscriptTitle = "";
      currentVideoMetadata = {
        videoId: action.videoId,
        title: "",
        channelName: "",
      };
      waitForCurrentVideoMetadata(action.videoId, previousTitle);
      notifyRuntime({
        type: "VIDEO_CHANGED",
        videoId: action.videoId,
      });
    }

    if (action.type === "keep") {
      return;
    }

    startTranscriptAvailabilityCheck(action.videoId);
  }

  function scheduleRenderForCurrentPage() {
    if (renderTimerId) {
      window.clearTimeout(renderTimerId);
    }

    renderTimerId = window.setTimeout(function runScheduledRender() {
      renderTimerId = null;
      renderForCurrentPage();
    }, NAVIGATION_DEBOUNCE_MS);
  }

  function handleChannelNavigationForCurrentUrl(reason, routeInfo) {
    var context = getPageContext();

    if (context.mode === "CHANNEL_MODE") {
      startChannelPageSettling(reason || "navigation", routeInfo);
      return;
    }

    if (
      channelPageState.status !== "idle" ||
      channelScanState.status !== "idle" ||
      channelScanState.discoveredVideos.length > 0
    ) {
      resetChannelPageState();
      resetChannelScanState();
      notifyChannelPageStateChanged();
    }
  }

  function handlePlaylistNavigationForCurrentUrl(reason, routeInfo) {
    var context = getPageContext();
    var routeChanged = routeInfo && routeInfo.previousUrl !== routeInfo.newUrl;
    var nextPageKey = getPageKeyFromContext(context, window.location.href);

    if (context.mode === "PLAYLIST_MODE") {
      if (
        routeChanged ||
        playlistScanState.playlistUrl !== window.location.href ||
        playlistScanState.playlistId !== (context.playlistId || "") ||
        playlistScanState.pageKey !== nextPageKey
      ) {
        resetPlaylistScanState();
      }

      syncPlaylistScanContext();
      notifyPlaylistScanStateChanged();
      return;
    }

    if (
      playlistScanState.status !== "idle" ||
      playlistScanState.discoveredVideos.length > 0
    ) {
      resetPlaylistScanState();
      notifyPlaylistScanStateChanged();
    }
  }

  function handlePossibleNavigation() {
    var previousUrl;
    var newUrl;
    var routeInfo;

    if (lastUrl === window.location.href) {
      return;
    }

    previousUrl = lastUrl;
    newUrl = window.location.href;
    routeInfo = {
      previousUrl: previousUrl,
      newUrl: newUrl,
      previousPageType: getPageTypeFromUrl(previousUrl),
      newPageType: getPageTypeFromUrl(newUrl),
    };
    lastUrl = newUrl;
    handleChannelNavigationForCurrentUrl("navigation", routeInfo);
    handlePlaylistNavigationForCurrentUrl("navigation", routeInfo);
    scheduleRenderForCurrentPage();
    notifyRuntime({ type: "YT_TRANSCRIPT_NAVIGATED" });
  }

  function handleYouTubeNavigationFinish() {
    var previousUrl = lastUrl;
    var newUrl = window.location.href;
    var urlChanged = previousUrl !== newUrl;
    var routeInfo = {
      previousUrl: previousUrl,
      newUrl: newUrl,
      previousPageType: getPageTypeFromUrl(previousUrl),
      newPageType: getPageTypeFromUrl(newUrl),
    };

    lastUrl = newUrl;
    handleChannelNavigationForCurrentUrl(
      urlChanged ? "navigation" : "yt-navigate-finish",
      routeInfo,
    );
    handlePlaylistNavigationForCurrentUrl(
      urlChanged ? "navigation" : "yt-navigate-finish",
      routeInfo,
    );
    scheduleRenderForCurrentPage();
    notifyRuntime({ type: "YT_TRANSCRIPT_NAVIGATED" });
  }

  function patchHistoryMethod(methodName) {
    var originalMethod = window.history[methodName];

    if (typeof originalMethod !== "function") {
      return;
    }

    window.history[methodName] = function patchedHistoryMethod() {
      var result = originalMethod.apply(this, arguments);
      window.dispatchEvent(new Event("yt-transcript-helper-location-change"));
      return result;
    };
  }

  function listenForYouTubeNavigation() {
    patchHistoryMethod("pushState");
    patchHistoryMethod("replaceState");

    window.addEventListener("popstate", handlePossibleNavigation);
    window.addEventListener(
      "yt-navigate-finish",
      handleYouTubeNavigationFinish,
    );
    document.addEventListener(
      "yt-navigate-finish",
      handleYouTubeNavigationFinish,
    );
    window.addEventListener(
      "yt-page-data-updated",
      handleYouTubeNavigationFinish,
    );
    document.addEventListener(
      "yt-page-data-updated",
      handleYouTubeNavigationFinish,
    );
    window.addEventListener(
      "yt-transcript-helper-location-change",
      handlePossibleNavigation,
    );
    urlChangeFallbackIntervalId = window.setInterval(
      handlePossibleNavigation,
      URL_CHANGE_FALLBACK_INTERVAL_MS,
    );
  }

  function removeNavigationListeners() {
    window.removeEventListener("popstate", handlePossibleNavigation);
    window.removeEventListener("yt-navigate-finish", handleYouTubeNavigationFinish);
    document.removeEventListener("yt-navigate-finish", handleYouTubeNavigationFinish);
    window.removeEventListener("yt-page-data-updated", handleYouTubeNavigationFinish);
    document.removeEventListener("yt-page-data-updated", handleYouTubeNavigationFinish);
    window.removeEventListener(
      "yt-transcript-helper-location-change",
      handlePossibleNavigation,
    );

    if (urlChangeFallbackIntervalId) {
      window.clearInterval(urlChangeFallbackIntervalId);
      urlChangeFallbackIntervalId = null;
    }
  }

  function buildTranscriptStateResponse() {
    var metadataReady =
      currentVideoMetadata.videoId === currentVideoId &&
      Boolean(currentVideoMetadata.title);
    var selectedTrack = getSelectedTrack();

    return {
      videoId: currentVideoId,
      videoUrl: currentVideoId ? "https://www.youtube.com/watch?v=" + currentVideoId : "",
      videoTitle: metadataReady ? currentVideoMetadata.title : "",
      channelName: metadataReady ? currentVideoMetadata.channelName : "",
      captionLabel: selectedTrack ? getTrackDisplayLabel(selectedTrack) : "",
      languageCode: selectedTrack ? getEffectiveTrackLanguageCode(selectedTrack) : "",
      source: currentCaptionSource || "",
      status: metadataReady ? currentTranscriptStatus : "loading",
      error: currentTranscriptError,
      rows: metadataReady ? currentTranscriptRows : [],
      tracks: currentCaptionTracks,
      availableLanguages: currentAvailableLanguages,
      selectedTrackIndex: currentSelectedTrackIndex,
      selectionMode: currentSelectionMode,
      languageNotice: currentLanguageNotice,
    };
  }

  async function settleFastCacheForStateResponse() {
    var cachedTranscript;

    if (!currentCacheReadPromise || currentTranscriptStatus === "loaded") {
      return;
    }

    try {
      cachedTranscript = await promiseWithTimeout(
        currentCacheReadPromise,
        STATE_RESPONSE_CACHE_WAIT_MS,
        "Cache read did not finish before state response",
      );

      if (cachedTranscript && currentTranscriptStatus !== "loaded") {
        applyCachedTranscript(cachedTranscript);
      }
    } catch (error) {}
  }

  async function settleFastMetadataForStateResponse() {
    if (!currentMetadataPromise || currentVideoMetadata.title) {
      return;
    }

    try {
      await promiseWithTimeout(
        currentMetadataPromise,
        STATE_RESPONSE_METADATA_WAIT_MS,
        "Metadata did not finish before state response",
      );
    } catch (error) {}
  }

  function handleRuntimeMessage(message, sender, sendResponse) {
    if (!message) return;

    if (message.type === "PING") {
      sendResponse({ ok: true });
      return true;
    }

    if (message.type === "GET_PAGE_CONTEXT") {
      sendResponse(buildPageContextResponse());
      return true;
    }

    if (message.type === "GET_CHANNEL_VIDEOS") {
      sendResponse(buildChannelVideosResponse());
      return true;
    }

    if (message.type === "SCAN_CHANNEL_TRANSCRIPTS") {
      sendResponse(startChannelScan());
      return true;
    }

    if (message.type === "GET_CHANNEL_SCAN_STATE") {
      sendResponse(buildChannelScanStateResponse());
      return true;
    }

    if (message.type === "GET_CHANNEL_EXPORT_DATA") {
      sendResponse(buildChannelExportDataResponse({
        metaOnly: message.metaOnly === true,
        offset: message.offset,
        limit: message.limit,
      }));
      return true;
    }

    if (message.type === "GET_PLAYLIST_SCAN_STATE") {
      syncPlaylistScanContext();
      sendResponse(buildPlaylistScanStateResponse());
      return true;
    }

    if (message.type === "SCAN_PLAYLIST_TRANSCRIPTS") {
      sendResponse(startPlaylistScan());
      return true;
    }

    if (message.type === "CANCEL_PLAYLIST_OPERATION") {
      sendResponse(cancelPlaylistOperation());
      return true;
    }

    if (message.type === "GET_PLAYLIST_EXPORT_DATA") {
      sendResponse(buildPlaylistExportDataResponse({
        metaOnly: message.metaOnly === true,
        offset: message.offset,
        limit: message.limit,
      }));
      return true;
    }

    if (message.type === "PAUSE_CHANNEL_SCAN") {
      sendResponse(pauseChannelScan());
      return true;
    }

    if (message.type === "RESUME_CHANNEL_SCAN") {
      sendResponse(resumeChannelScan());
      return true;
    }

    if (message.type === "CANCEL_CHANNEL_SCAN") {
      sendResponse(cancelChannelScan());
      return true;
    }

    if (message.type === "GET_TRANSCRIPT_STATE") {
      // Always answer: a dropped response makes the side panel treat the page
      // as disconnected. Even if the fast-settle helpers fail, the current
      // state snapshot is still valid.
      Promise.all([
        settleFastCacheForStateResponse(),
        settleFastMetadataForStateResponse(),
      ])
        .catch(function ignoreSettleErrors() {})
        .then(function sendStateResponse() {
          var response;

          try {
            response = buildTranscriptStateResponse();
          } catch (error) {
            response = {
              videoId: currentVideoId,
              status: "error",
              error: "Failed to read transcript state",
              rows: [],
              tracks: [],
            };
          }

          try {
            sendResponse(response);
          } catch (error) {}
        });
      return true;
    }

    if (message.type === "GET_CURRENT_TIME") {
      var video = document.querySelector("video");
      sendResponse({ currentTime: video ? video.currentTime : -1 });
      return true;
    }

    if (message.type === "JUMP_TO_TIME") {
      jumpToTranscriptTime(message.time);
      sendResponse({ success: true });
      return true;
    }

    if (message.type === "SET_TRANSCRIPT_TRACK") {
      selectTranscriptTrackByIndex(message.trackIndex).then(function handleTrackSelection(success) {
        sendResponse({ success: success });
      });
      return true;
    }

    if (message.type === "RELOAD_TRANSCRIPT") {
      sendResponse(reloadTranscriptForCurrentVideo());
      return true;
    }

    if (message.type === "SET_TRANSCRIPT_MODE_AUTO") {
      selectAutomaticTranscriptTrack().then(function handleAutomaticSelection(success) {
        sendResponse({ success: success });
      });
      return true;
    }

  }

  try {
    chrome.runtime.onMessage.addListener(handleRuntimeMessage);
    listenForYouTubeNavigation();
    handleChannelNavigationForCurrentUrl("initial");
    handlePlaylistNavigationForCurrentUrl("initial");
    renderForCurrentPage();
  } catch (error) {
    // If bootstrap fails, unregister everything this copy installed and clear
    // the single-run sentinel so the side panel's recovery injection can run a
    // fresh copy without duplicate listeners racing to answer messages.
    try {
      chrome.runtime.onMessage.removeListener(handleRuntimeMessage);
      removeNavigationListeners();
    } catch (cleanupError) {}

    window.__YT_TRANSCRIPT_EXTENSION_ACTIVE__ = false;
    throw error;
  }
})();
