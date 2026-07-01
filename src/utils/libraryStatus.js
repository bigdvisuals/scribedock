(function attachLibraryStatusHelpers(root) {
  "use strict";

  function getIdentityHelpers() {
    if (root.YTTranscriptLibraryIdentity) {
      return root.YTTranscriptLibraryIdentity;
    }

    if (typeof module !== "undefined" && module.exports) {
      root.YTTranscriptLibraryIdentity = require("./libraryIdentity.js");
      return root.YTTranscriptLibraryIdentity;
    }

    return null;
  }

  function normalizeVideoIdList(videoIds) {
    var seen = {};
    var result = [];

    (Array.isArray(videoIds) ? videoIds : []).forEach(function addId(rawId) {
      var safeId = String(rawId || "").trim();

      if (safeId && !seen[safeId]) {
        seen[safeId] = true;
        result.push(safeId);
      }
    });

    return result;
  }

  function collectVideoIds(videos) {
    return normalizeVideoIdList(
      (Array.isArray(videos) ? videos : []).map(function readId(video) {
        return video && video.videoId ? video.videoId : "";
      })
    );
  }

  function buildSavedVideoIdSet(savedItems) {
    var identity = getIdentityHelpers();
    var set = {};

    (Array.isArray(savedItems) ? savedItems : []).forEach(function addSaved(item) {
      var parsed;

      if (!item || (item.type !== "video" && item.type !== "short")) {
        return;
      }

      if (item.videoId) {
        set[item.videoId] = true;
        return;
      }

      parsed =
        identity && typeof identity.parseItemId === "function"
          ? identity.parseItemId(item.id)
          : null;

      if (parsed && parsed.type === "video" && parsed.value) {
        set[parsed.value] = true;
      }
    });

    return set;
  }

  // Status for a single saved video/short item on the current watch page.
  function getVideoStatus(savedItem) {
    if (!savedItem) {
      return { state: "not-saved" };
    }

    return {
      state: "already-in-library",
      itemId: savedItem.id || "",
      title: savedItem.title || "",
      channelName: savedItem.channelName || "",
      languageLabel: savedItem.languageLabel || "",
      formatsAvailable: Array.isArray(savedItem.formatsAvailable)
        ? savedItem.formatsAvailable.slice()
        : [],
      firstSavedAt: savedItem.firstSavedAt || "",
      lastSavedAt: savedItem.lastSavedAt || "",
      saveCount: Number(savedItem.saveCount) || 0
    };
  }

  // Diff the videos visible/scanned on a playlist or channel page against saved items.
  function getCollectionStatus(scannedVideos, savedItems) {
    var scannedIds = collectVideoIds(scannedVideos);
    var savedSet = buildSavedVideoIdSet(savedItems);
    var savedVideoIds = [];
    var newVideoIds = [];

    scannedIds.forEach(function classify(videoId) {
      if (savedSet[videoId]) {
        savedVideoIds.push(videoId);
      } else {
        newVideoIds.push(videoId);
      }
    });

    return {
      totalSeen: scannedIds.length,
      savedCount: savedVideoIds.length,
      newCount: newVideoIds.length,
      savedVideoIds: savedVideoIds,
      newVideoIds: newVideoIds
    };
  }

  // Given scanned videos + newVideoIds, return the subset that still needs downloading.
  function selectNewVideos(scannedVideos, newVideoIds) {
    var newSet = {};

    normalizeVideoIdList(newVideoIds).forEach(function markNew(videoId) {
      newSet[videoId] = true;
    });

    return (Array.isArray(scannedVideos) ? scannedVideos : []).filter(
      function keepNew(video) {
        return video && video.videoId && newSet[video.videoId];
      }
    );
  }

  var api = {
    getVideoStatus: getVideoStatus,
    getCollectionStatus: getCollectionStatus,
    selectNewVideos: selectNewVideos,
    collectVideoIds: collectVideoIds,
    buildSavedVideoIdSet: buildSavedVideoIdSet
  };

  root.YTTranscriptLibraryStatus = api;

  if (typeof module !== "undefined" && module.exports) {
    root.YTTranscriptLibraryIdentity =
      root.YTTranscriptLibraryIdentity || require("./libraryIdentity.js");
    module.exports = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : window);
