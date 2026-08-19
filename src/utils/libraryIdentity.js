(function attachLibraryIdentityHelpers(root) {
  "use strict";

  function getYouTubeHelpers() {
    if (root.YTTranscriptYouTube) {
      return root.YTTranscriptYouTube;
    }

    if (typeof module !== "undefined" && module.exports) {
      root.YTTranscriptYouTube = require("./youtube.js");
      return root.YTTranscriptYouTube;
    }

    return null;
  }

  function getPageSupportHelpers() {
    if (root.YTTranscriptPageSupport) {
      return root.YTTranscriptPageSupport;
    }

    if (typeof module !== "undefined" && module.exports) {
      root.YTTranscriptPageSupport = require("./page-support.js");
      return root.YTTranscriptPageSupport;
    }

    return null;
  }

  function normalizeHandle(handle) {
    var safeHandle = String(handle || "")
      .trim()
      .replace(/^@+/, "")
      .toLowerCase();

    return safeHandle;
  }

  function isChannelUcId(value) {
    return /^UC[a-zA-Z0-9_-]{22}$/.test(String(value || ""));
  }

  function buildVideoItemId(videoId) {
    var youtube = getYouTubeHelpers();
    var safeVideoId = String(videoId || "");

    if (
      youtube &&
      typeof youtube.isYouTubeWatchPage === "function" &&
      /^https?:/i.test(safeVideoId)
    ) {
      safeVideoId =
        (typeof youtube.getVideoIdFromUrl === "function" &&
          youtube.getVideoIdFromUrl(safeVideoId)) ||
        "";
    }

    if (!/^[a-zA-Z0-9_-]{11}$/.test(safeVideoId)) {
      return "";
    }

    return "video:" + safeVideoId;
  }

  function buildPlaylistItemId(playlistId) {
    var safePlaylistId = String(playlistId || "").trim();

    if (!safePlaylistId) {
      return "";
    }

    return "playlist:" + safePlaylistId;
  }

  // Prefer the stable UCxxxx channel id; fall back to the URL handle.
  function buildChannelItemId(channelIdOrHandle, fallbackHandle) {
    var primary = String(channelIdOrHandle || "").trim();
    var handle;

    if (isChannelUcId(primary)) {
      return "channel:" + primary;
    }

    handle = normalizeHandle(fallbackHandle || primary);

    if (!handle) {
      return "";
    }

    return "channel:@" + handle;
  }

  function parseItemId(itemId) {
    var safeItemId = String(itemId || "");
    var separatorIndex = safeItemId.indexOf(":");
    var type;
    var value;

    if (separatorIndex === -1) {
      return { type: "", value: "", isChannelHandle: false, isChannelUcId: false };
    }

    type = safeItemId.slice(0, separatorIndex);
    value = safeItemId.slice(separatorIndex + 1);

    return {
      type: type,
      value: value,
      isChannelHandle: type === "channel" && value.charAt(0) === "@",
      isChannelUcId: type === "channel" && isChannelUcId(value)
    };
  }

  // Derive an item identity from an arbitrary YouTube URL (video/short/playlist/channel).
  function identifyPageFromUrl(urlValue) {
    var pageSupport = getPageSupportHelpers();
    var youtube = getYouTubeHelpers();
    var context =
      pageSupport && typeof pageSupport.getPageContextFromUrl === "function"
        ? pageSupport.getPageContextFromUrl(urlValue)
        : null;
    var videoId;

    if (!context) {
      return null;
    }

    if (context.mode === "VIDEO_MODE") {
      videoId =
        youtube && typeof youtube.getVideoIdFromUrl === "function"
          ? youtube.getVideoIdFromUrl(urlValue)
          : "";

      return {
        type: isShortUrl(urlValue) ? "short" : "video",
        id: buildVideoItemId(videoId),
        videoId: videoId
      };
    }

    if (context.mode === "PLAYLIST_MODE" && context.playlistId) {
      return {
        type: "playlist",
        id: buildPlaylistItemId(context.playlistId),
        playlistId: context.playlistId
      };
    }

    if (context.mode === "CHANNEL_MODE") {
      return {
        type: "channel",
        id: buildChannelItemId("", context.channelHandle || ""),
        channelHandle: context.channelHandle || "",
        channelTab: context.channelTab || "videos"
      };
    }

    return null;
  }

  function isShortUrl(urlValue) {
    var url;

    try {
      url = new URL(urlValue);
    } catch (error) {
      return false;
    }

    return url.pathname.split("/").filter(Boolean)[0] === "shorts";
  }

  var api = {
    buildVideoItemId: buildVideoItemId,
    buildPlaylistItemId: buildPlaylistItemId,
    buildChannelItemId: buildChannelItemId,
    parseItemId: parseItemId,
    identifyPageFromUrl: identifyPageFromUrl,
    normalizeHandle: normalizeHandle,
    isChannelUcId: isChannelUcId,
    isShortUrl: isShortUrl
  };

  root.YTTranscriptLibraryIdentity = api;

  if (typeof module !== "undefined" && module.exports) {
    root.YTTranscriptYouTube = root.YTTranscriptYouTube || require("./youtube.js");
    root.YTTranscriptPageSupport =
      root.YTTranscriptPageSupport || require("./page-support.js");
    module.exports = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : window);
