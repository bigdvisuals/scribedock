(function attachLibrarySearchHelpers(root) {
  "use strict";

  var VALID_FILTERS = {
    all: true,
    videos: true,
    shorts: true,
    playlists: true,
    channels: true,
    favorites: true
  };

  var VALID_SORTS = {
    newest: true,
    oldest: true,
    "a-z": true,
    channel: true,
    "most-saved": true
  };

  function normalizeText(value) {
    return String(value === undefined || value === null ? "" : value)
      .toLowerCase()
      .trim();
  }

  function getSavedTimestamp(item) {
    var raw = (item && (item.lastSavedAt || item.lastScannedAt || item.firstSavedAt)) || "";
    var parsed = Date.parse(raw);

    return Number.isNaN(parsed) ? 0 : parsed;
  }

  function getSortTitle(item) {
    return normalizeText(item && item.title);
  }

  function getSortChannel(item) {
    return normalizeText(item && (item.channelName || item.title));
  }

  // Filters map to the dashboard tabs: All / Videos / Shorts / Playlists / Channels / Favorites.
  function matchesFilter(item, filter) {
    var safeFilter = VALID_FILTERS[filter] ? filter : "all";

    if (!item) {
      return false;
    }

    switch (safeFilter) {
      case "videos":
        return item.type === "video";
      case "shorts":
        return item.type === "short";
      case "playlists":
        return item.type === "playlist";
      case "channels":
        return item.type === "channel";
      case "favorites":
        return Boolean(item.isFavorite);
      default:
        return true;
    }
  }

  // Free-text search across title, channel, type, tags, and (optionally) transcript text.
  function matchesQuery(item, queryTokens, options) {
    var safeOptions = options || {};
    var tokens = Array.isArray(queryTokens) ? queryTokens : [];

    if (tokens.length === 0) {
      return true;
    }

    var haystackParts = [
      normalizeText(item && item.title),
      normalizeText(item && item.channelName),
      normalizeText(item && item.type),
      normalizeText(item && item.languageLabel)
    ];

    if (Array.isArray(item && item.tags)) {
      item.tags.forEach(function addTag(tag) {
        haystackParts.push(normalizeText(tag));
      });
    }

    if (safeOptions.searchTranscriptText && item && item.transcriptText) {
      haystackParts.push(normalizeText(item.transcriptText));
    }

    var haystack = haystackParts.join(" ");

    return tokens.every(function tokenMatches(token) {
      return haystack.indexOf(token) !== -1;
    });
  }

  function tokenizeQuery(query) {
    return normalizeText(query)
      .split(/\s+/)
      .filter(Boolean);
  }

  function compareItems(sort, a, b) {
    var safeSort = VALID_SORTS[sort] ? sort : "newest";
    var result;

    switch (safeSort) {
      case "oldest":
        return getSavedTimestamp(a) - getSavedTimestamp(b);
      case "a-z":
        result = getSortTitle(a).localeCompare(getSortTitle(b));
        return result !== 0 ? result : getSavedTimestamp(b) - getSavedTimestamp(a);
      case "channel":
        result = getSortChannel(a).localeCompare(getSortChannel(b));
        return result !== 0 ? result : getSavedTimestamp(b) - getSavedTimestamp(a);
      case "most-saved":
        result = (Number(b && b.saveCount) || 0) - (Number(a && a.saveCount) || 0);
        return result !== 0 ? result : getSavedTimestamp(b) - getSavedTimestamp(a);
      default:
        return getSavedTimestamp(b) - getSavedTimestamp(a);
    }
  }

  // Main entry: filter -> search -> sort. Never mutates the input array.
  function queryLibraryItems(items, criteria) {
    var safeCriteria = criteria || {};
    var filter = VALID_FILTERS[safeCriteria.filter] ? safeCriteria.filter : "all";
    var sort = VALID_SORTS[safeCriteria.sort] ? safeCriteria.sort : "newest";
    var queryTokens = tokenizeQuery(safeCriteria.query);
    var options = { searchTranscriptText: Boolean(safeCriteria.searchTranscriptText) };
    var source = Array.isArray(items) ? items.slice() : [];

    var filtered = source.filter(function keep(item) {
      return matchesFilter(item, filter) && matchesQuery(item, queryTokens, options);
    });

    filtered.sort(function sortItems(a, b) {
      return compareItems(sort, a, b);
    });

    return filtered;
  }

  // Counts per filter tab so the dashboard can show badges without re-querying.
  function countByFilter(items) {
    var counts = {
      all: 0,
      videos: 0,
      shorts: 0,
      playlists: 0,
      channels: 0,
      favorites: 0
    };

    (Array.isArray(items) ? items : []).forEach(function tally(item) {
      if (!item) {
        return;
      }

      counts.all += 1;

      if (item.type === "video") {
        counts.videos += 1;
      } else if (item.type === "short") {
        counts.shorts += 1;
      } else if (item.type === "playlist") {
        counts.playlists += 1;
      } else if (item.type === "channel") {
        counts.channels += 1;
      }

      if (item.isFavorite) {
        counts.favorites += 1;
      }
    });

    return counts;
  }

  var api = {
    VALID_FILTERS: Object.keys(VALID_FILTERS),
    VALID_SORTS: Object.keys(VALID_SORTS),
    queryLibraryItems: queryLibraryItems,
    countByFilter: countByFilter,
    matchesFilter: matchesFilter,
    matchesQuery: matchesQuery,
    tokenizeQuery: tokenizeQuery,
    compareItems: compareItems
  };

  root.YTTranscriptLibrarySearch = api;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : window);
