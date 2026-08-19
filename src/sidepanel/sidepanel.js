// Forward uncaught side-panel errors to the background debug log (a rolling
// buffer in chrome.storage.local) so crashes leave an inspectable trace. Only
// error text is logged - never transcript content or other user data.
function reportSidePanelError(source, message) {
  try {
    chrome.runtime.sendMessage(
      {
        type: 'LOG_DEBUG_EVENT',
        source,
        message: String(message || '').slice(0, 1000)
      },
      () => {
        void chrome.runtime.lastError;
      }
    );
  } catch (error) {
    // Logging must never throw into the page.
  }
}

window.addEventListener('error', (event) => {
  reportSidePanelError('sidepanel:error', event && event.message ? event.message : 'Unknown error');
});

window.addEventListener('unhandledrejection', (event) => {
  const reason = event && event.reason;
  reportSidePanelError(
    'sidepanel:unhandledrejection',
    reason && reason.message ? reason.message : String(reason)
  );
});

document.addEventListener('DOMContentLoaded', () => {
  const CONTENT_SCRIPT_FILES = [
    'src/utils/youtube.js',
    'src/utils/page-support.js',
    'src/utils/navigation.js',
    'src/utils/transcript.js',
    'src/utils/channel.js',
    'src/utils/playlist.js',
    'src/utils/export.js',
    'src/utils/runtime-message.js',
    'src/content/content.js'
  ];
  const CONTENT_CSS_FILES = [];

  const elements = {
    header: document.getElementById('video-header'),
    title: document.getElementById('video-title'),
    channel: document.getElementById('video-channel'),
    status: document.getElementById('transcript-status'),
    languageControl: document.getElementById('language-control'),
    languageTrigger: document.getElementById('language-trigger'),
    languageTriggerLabel: document.getElementById('language-trigger-label'),
    languageMenu: document.getElementById('language-menu'),
    languagePill: document.getElementById('language-pill'),
    languageNote: document.getElementById('language-note'),
    panelStatus: document.getElementById('panel-status'),
    currentTimePill: document.getElementById('current-time-pill'),
    toolbar: document.getElementById('toolbar'),
    searchInput: document.getElementById('search-input'),
    searchCount: document.getElementById('search-count'),
    btnCopy: document.getElementById('btn-copy'),
    btnExportToggle: document.getElementById('btn-export-toggle'),
    exportMenuWrap: document.querySelector('.export-menu-wrap'),
    exportMenu: document.getElementById('export-menu'),
    btnDownloadTxt: document.getElementById('btn-download-txt'),
    btnDownloadMd: document.getElementById('btn-download-md'),
    btnDownloadJson: document.getElementById('btn-download-json'),
    transcriptShell: document.getElementById('transcript-shell'),
    transcriptContainer: document.getElementById('transcript-container'),
    btnJumpCurrent: document.getElementById('btn-jump-current'),
    footer: document.getElementById('panel-footer'),
    lineCount: document.getElementById('line-count'),
    followStatus: document.getElementById('follow-status'),
    footerTime: document.getElementById('footer-time'),
    supportLinks: Array.from(document.querySelectorAll('[data-support-link]')),
    feedbackLinks: Array.from(document.querySelectorAll('[data-feedback-link]')),
    supportNudgeCard: document.getElementById('support-nudge-card'),
    supportNudgeVideoSlot: document.getElementById('support-nudge-video-slot'),
    supportNudgeChannelSlot: document.getElementById('support-nudge-channel-slot'),
    supportNudgePlaylistSlot: document.getElementById('support-nudge-playlist-slot'),
    supportNudgeActionLinks: Array.from(document.querySelectorAll('[data-support-nudge-action]')),
    btnSupportNudgeDismiss: document.getElementById('btn-support-nudge-dismiss'),
    stateNotYoutube: document.getElementById('state-not-youtube'),
    stateChannelMode: document.getElementById('state-channel-mode'),
    statePlaylistMode: document.getElementById('state-playlist-mode'),
    stateLoading: document.getElementById('state-loading'),
    stateNoTranscript: document.getElementById('state-no-transcript'),
    noTranscriptMessage: document.getElementById('no-transcript-message'),
    stateError: document.getElementById('state-error'),
    errorMessage: document.getElementById('error-message'),
    btnRetry: document.getElementById('btn-retry'),
    channelAvatarFallback: document.getElementById('channel-avatar-fallback'),
    channelAvatar: document.getElementById('channel-avatar'),
    channelModeLabel: document.getElementById('channel-mode-label'),
    channelTabBadge: document.getElementById('channel-tab-badge'),
    channelName: document.getElementById('channel-name'),
    channelStatusPill: document.getElementById('channel-status-pill'),
    channelVisibleKind: document.getElementById('channel-visible-kind'),
    channelVisibleCount: document.getElementById('channel-visible-count'),
    channelHelperText: document.getElementById('channel-helper-text'),
    channelNoteText: document.getElementById('channel-note-text'),
    channelProgress: document.getElementById('channel-progress'),
    channelProgressFill: document.getElementById('channel-progress-fill'),
    channelProgressLabel: document.getElementById('channel-progress-label'),
    channelCurrentVideo: document.getElementById('channel-current-video'),
    channelSuccessCount: document.getElementById('channel-success-count'),
    channelFailureCount: document.getElementById('channel-failure-count'),
    channelSummary: document.getElementById('channel-summary'),
    btnScanVisibleVideos: document.getElementById('btn-scan-visible-videos'),
    btnPauseChannelScan: document.getElementById('btn-pause-channel-scan'),
    btnResumeChannelScan: document.getElementById('btn-resume-channel-scan'),
    btnCancelChannelScan: document.getElementById('btn-cancel-channel-scan'),
    bulkExportFormatChannel: document.getElementById('bulk-export-format-channel'),
    bulkExportFormatChannelLabel: document.getElementById('bulk-export-format-channel-label'),
    bulkExportFormatChannelMenu: document.getElementById('bulk-export-format-channel-menu'),
    btnDownloadChannelZip: document.getElementById('btn-download-channel-zip'),
    channelLibraryStatus: document.getElementById('channel-library-status'),
    playlistTitle: document.getElementById('playlist-title'),
    playlistStatusPill: document.getElementById('playlist-status-pill'),
    playlistVisibleCount: document.getElementById('playlist-visible-count'),
    playlistHelperText: document.getElementById('playlist-helper-text'),
    playlistProgress: document.getElementById('playlist-progress'),
    playlistProgressFill: document.getElementById('playlist-progress-fill'),
    playlistProgressLabel: document.getElementById('playlist-progress-label'),
    playlistCurrentVideo: document.getElementById('playlist-current-video'),
    playlistSuccessCount: document.getElementById('playlist-success-count'),
    playlistFailureCount: document.getElementById('playlist-failure-count'),
    playlistSummary: document.getElementById('playlist-summary'),
    playlistCurrentVideoSection: document.getElementById('playlist-current-video-section'),
    btnDownloadPlaylistCurrentVideo: document.getElementById('btn-download-playlist-current-video'),
    btnScanPlaylist: document.getElementById('btn-scan-playlist'),
    btnCancelPlaylistOperation: document.getElementById('btn-cancel-playlist-operation'),
    bulkExportFormatPlaylist: document.getElementById('bulk-export-format'),
    bulkExportFormatPlaylistLabel: document.getElementById('bulk-export-format-label'),
    bulkExportFormatPlaylistMenu: document.getElementById('bulk-export-format-menu'),
    btnDownloadPlaylistZip: document.getElementById('btn-download-playlist-zip'),
    playlistLibraryStatus: document.getElementById('playlist-library-status'),
    libraryStatusWrap: document.getElementById('library-status-wrap'),
    libraryStatusPill: document.getElementById('library-status-pill')
  };

  let currentTabId = null;
  let activeLoadContext = { tabId: null, videoId: null, pageKey: '' };
  let pollInterval = null;
  let activeStartSeconds = -1;
  let stateRefreshTimer = null;
  let loadingWatchdogTimer = null;
  let loadStartedAt = 0;
  let activeLoadId = 0;
  // True once the content script has answered during the current load, which
  // means its own bounded timeouts guarantee a definitive result.
  let contentAliveForLoad = false;
  let lastRenderedSignature = '';
  let isAutoScrollEnabled = true;
  let isProgrammaticScroll = false;
  let lastActiveRowStart = null;
  let currentActiveRow = null;
  let programmaticScrollTimer = null;
  let manualSeekLockUntil = 0;
  let languageOptions = [];
  let isLanguageMenuOpen = false;
  let isExportMenuOpen = false;
  let openBulkFormatMenuMode = '';
  let focusedLanguageOptionIndex = -1;
  let supportNudgeReady = Promise.resolve();
  let currentLibraryStatusItemId = '';
  let libraryStore = null;
  let libraryReady = Promise.resolve();
  const sidePanelState = {
    videoId: null,
    videoUrl: '',
    title: '',
    channel: '',
    captionLabel: '',
    languageCode: '',
    source: '',
    selectedTrackIndex: -1,
    selectionMode: 'auto',
    languageNotice: '',
    rows: [],
    status: 'not-youtube',
    mode: 'UNSUPPORTED_MODE',
    channelContext: null,
    channelScanState: null,
    playlistContext: null,
    playlistScanState: null,
    isPreparingZip: false
  };
  const supportNudgeState = {
    downloadCount: 0,
    hasShown: false,
    isVisible: false,
    isLoaded: false
  };
  const STATE_REFRESH_INTERVAL_MS = 250;
  const MAX_LOADING_MS = 15000;
  // Upper bound when the content script is alive and reporting a bounded
  // "checking"/"loading" status. Its worst case is ~46s (detection attempts of
  // 14s with 1.2s and 3s backoff between them, then a 15s transcript
  // pipeline), so the panel must outlast that: the content script's real
  // error message is always better than a generic panel timeout. Keep this
  // above that budget if the retry schedule or any pipeline timeout changes.
  const MAX_ACTIVE_LOADING_MS = 60000;
  // Longest a single tab message may wait for a reply. Content-script
  // handlers answer within ~1s (state responses wait at most 650ms + 150ms
  // internally); 10s covers slow machines without letting a dead port hang
  // the panel's load loop.
  const TAB_MESSAGE_TIMEOUT_MS = 10000;
  // ZIP export parts serialize up to 100 full transcripts per message and can
  // legitimately take longer than ordinary state requests.
  const ZIP_PART_MESSAGE_TIMEOUT_MS = 60000;
  // Retry should feel immediate: if the page cannot answer quickly, fall
  // through to the normal load path (which reinjects) instead of waiting.
  const RETRY_MESSAGE_TIMEOUT_MS = 4000;
  const TRANSCRIPT_SYNC_OFFSET_SECONDS = 0.35;
  const MANUAL_SEEK_LOCK_MS = 700;
  const SUPPORT_URL = 'https://ko-fi.com/scribedock';
  const FEEDBACK_URL = SUPPORT_URL;
  const SUPPORT_NUDGE_STORAGE_KEY = 'scribedockSupportNudge';
  const SUPPORT_NUDGE_DOWNLOAD_THRESHOLD = 2;
  const BULK_ZIP_TRANSCRIPTS_PER_PART = 100;
  const COMMON_LANGUAGE_PRIORITY = [
    'en',
    'es',
    'fr',
    'de',
    'pt',
    'hi',
    'zh',
    'ja',
    'ko'
  ];

  elements.supportLinks.forEach((supportLink) => {
    supportLink.href = SUPPORT_URL;
    supportLink.target = '_blank';
    supportLink.rel = 'noopener noreferrer';
  });

  elements.feedbackLinks.forEach((feedbackLink) => {
    feedbackLink.href = FEEDBACK_URL;
    feedbackLink.target = '_blank';
    feedbackLink.rel = 'noopener noreferrer';
  });

  // --- ScribeDock Library: record transcripts the user saves ---

  function getLibraryStore() {
    const libraryStoreApi = window.YTTranscriptLibraryStore;

    if (
      libraryStore ||
      !libraryStoreApi ||
      typeof libraryStoreApi.createLibraryStore !== 'function'
    ) {
      return libraryStore;
    }

    try {
      libraryStore = libraryStoreApi.createLibraryStore({});
    } catch (error) {
      libraryStore = null;
    }

    return libraryStore;
  }

  function buildYouTubeThumbnailUrl(videoId) {
    const safeVideoId = String(videoId || '').trim();

    if (!safeVideoId) {
      return '';
    }

    return `https://i.ytimg.com/vi/${encodeURIComponent(safeVideoId)}/hqdefault.jpg`;
  }

  function firstSavedVideoThumbnail(videos) {
    const safeVideos = Array.isArray(videos) ? videos : [];

    for (let index = 0; index < safeVideos.length; index += 1) {
      const video = safeVideos[index] || {};

      if (video.thumbnailUrl) {
        return video.thumbnailUrl;
      }

      if (video.videoId) {
        return buildYouTubeThumbnailUrl(video.videoId);
      }
    }

    return '';
  }

  function buildLibraryItemFromExportState(state, format) {
    const identity = window.YTTranscriptLibraryIdentity;
    const safeState = state || {};
    const rows = Array.isArray(safeState.rows) ? safeState.rows : [];
    const url =
      safeState.videoUrl ||
      (safeState.videoId
        ? `https://www.youtube.com/watch?v=${safeState.videoId}`
        : '');
    const itemId =
      identity && typeof identity.buildVideoItemId === 'function'
        ? identity.buildVideoItemId(safeState.videoId || url)
        : safeState.videoId
          ? `video:${safeState.videoId}`
          : '';
    const isShort =
      identity && typeof identity.isShortUrl === 'function'
        ? identity.isShortUrl(url)
        : false;
    const transcriptText =
      window.YTTranscriptExport &&
      typeof window.YTTranscriptExport.buildPlainTextTranscript === 'function'
        ? window.YTTranscriptExport.buildPlainTextTranscript('', '', rows)
        : '';

    if (!itemId) {
      return null;
    }

    return {
      id: itemId,
      type: isShort ? 'short' : 'video',
      videoId: safeState.videoId || '',
      url,
      title: safeState.videoTitle || '',
      channelName: safeState.channelName || '',
      languageLabel: safeState.captionLabel || '',
      languageCode: safeState.languageCode || '',
      thumbnailUrl: safeState.thumbnailUrl || buildYouTubeThumbnailUrl(safeState.videoId),
      transcriptText,
      transcriptLength: transcriptText.length,
      formatsAvailable: [String(format || 'txt').toLowerCase()],
      sourcePageType: isShort ? 'short' : 'video'
    };
  }

  function recordSuccessfulLibrarySave(state, options) {
    const store = getLibraryStore();
    const safeOptions = options || {};
    const format = safeOptions.format || 'txt';
    const record = buildLibraryItemFromExportState(state, format);

    if (!store || !record) {
      return Promise.resolve();
    }

    const filename =
      window.YTTranscriptExport &&
      typeof window.YTTranscriptExport.createSafeFileName === 'function'
        ? window.YTTranscriptExport.createSafeFileName(record.title, format)
        : '';

    libraryReady = libraryReady
      .catch(() => {})
      .then(() => store.saveTranscriptItem(record))
      .then(() =>
        store.recordDownload({
          itemId: record.id,
          format: String(format).toLowerCase(),
          filename,
          source: safeOptions.source || 'single-video'
        })
      )
      .then(() => {
        renderLibraryStatusPill();
        refreshLibraryAfterSave();
      })
      .catch(() => {});

    return libraryReady;
  }

  function formatSavedDate(isoValue) {
    const date = new Date(isoValue || '');

    if (Number.isNaN(date.getTime())) {
      return '';
    }

    try {
      return date.toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
      });
    } catch (error) {
      return date.toISOString().slice(0, 10);
    }
  }

  function hideLibraryStatusPill() {
    currentLibraryStatusItemId = '';

    if (elements.libraryStatusWrap) {
      elements.libraryStatusWrap.hidden = true;
    }
  }

  // Renders the header pill. When the transcript is saved, the pill is a
  // clickable shortcut that jumps to the exact saved card in the Library tab.
  function applyLibraryStatusPill(statusResult, itemId) {
    if (!elements.libraryStatusWrap || !elements.libraryStatusPill) {
      return;
    }

    const safeResult = statusResult || { state: 'not-saved' };
    const isSaved = safeResult.state === 'already-in-library';

    currentLibraryStatusItemId = isSaved ? itemId || '' : '';
    elements.libraryStatusWrap.hidden = false;
    elements.libraryStatusPill.classList.toggle('is-saved', isSaved);
    elements.libraryStatusPill.classList.toggle('is-unsaved', !isSaved);
    elements.libraryStatusPill.textContent = isSaved ? 'In Library' : 'Not in Library';
    elements.libraryStatusPill.title = isSaved
      ? 'View saved transcript in Library'
      : 'Transcript not saved in Library.';
    elements.libraryStatusPill.setAttribute(
      'aria-label',
      isSaved ? 'View saved transcript in Library' : 'Transcript not saved in Library'
    );
    elements.libraryStatusPill.setAttribute('aria-disabled', isSaved ? 'false' : 'true');
    elements.libraryStatusPill.tabIndex = isSaved ? 0 : -1;
  }

  // Jumps from the transcript header pill to the saved card in the Library.
  // If the item was removed since the pill rendered, it falls back to
  // "Not in Library" and does not navigate.
  function openSavedLibraryItemFromPill() {
    const store = getLibraryStore();
    const itemId = currentLibraryStatusItemId;

    if (!store || !itemId) {
      return;
    }

    store
      .getItem(itemId)
      .then((savedItem) => {
        if (!savedItem) {
          applyLibraryStatusPill({ state: 'not-saved' }, '');
          return;
        }

        showLibraryItem(itemId);
      })
      .catch(() => {});
  }

  function renderLibraryStatusPill() {
    const store = getLibraryStore();
    const statusApi = window.YTTranscriptLibraryStatus;
    const identity = window.YTTranscriptLibraryIdentity;

    if (!elements.libraryStatusWrap) {
      return;
    }

    if (
      sidePanelState.status !== 'loaded' ||
      !store ||
      !statusApi ||
      !identity ||
      !sidePanelState.videoId
    ) {
      hideLibraryStatusPill();
      return;
    }

    const itemId = identity.buildVideoItemId(sidePanelState.videoId);
    const requestedVideoId = sidePanelState.videoId;

    if (!itemId) {
      hideLibraryStatusPill();
      return;
    }

    store
      .getItem(itemId)
      .then((savedItem) => {
        // Ignore a stale lookup if the user navigated to another video.
        if (sidePanelState.videoId !== requestedVideoId) {
          return;
        }

        applyLibraryStatusPill(statusApi.getVideoStatus(savedItem), itemId);
      })
      .catch(() => {
        hideLibraryStatusPill();
      });
  }

  // Derives the grouping fields that keep a bulk-scanned child video out of the
  // top-level grid and linked to its parent playlist/channel. sourceType is the
  // switch the grid uses to hide channel children; playlists still show at the
  // top level, so their children stay sourceType "manual" but carry a
  // playlistItemId so a playlist detail view can find them.
  function buildChildSourceFields(parent) {
    const safeParent = parent || {};

    if (safeParent.type === 'channel') {
      return {
        sourceType: 'channel',
        channelItemId: safeParent.id || '',
        channelName: safeParent.title || ''
      };
    }

    if (safeParent.type === 'playlist') {
      return {
        sourceType: 'playlist',
        playlistItemId: safeParent.id || ''
      };
    }

    return { sourceType: 'manual' };
  }

  function buildChildItemFromBulkVideo(video, format, parent) {
    const identity = window.YTTranscriptLibraryIdentity;
    const safeVideo = video || {};
    const url =
      safeVideo.url ||
      (safeVideo.videoId
        ? `https://www.youtube.com/watch?v=${safeVideo.videoId}`
        : '');
    const itemId =
      identity && typeof identity.buildVideoItemId === 'function'
        ? identity.buildVideoItemId(safeVideo.videoId || url)
        : safeVideo.videoId
          ? `video:${safeVideo.videoId}`
          : '';
    const isShort =
      identity && typeof identity.isShortUrl === 'function'
        ? identity.isShortUrl(url)
        : false;
    const rows = Array.isArray(safeVideo.rows) ? safeVideo.rows : [];
    const transcriptText =
      window.YTTranscriptExport &&
      typeof window.YTTranscriptExport.buildPlainTextTranscript === 'function'
        ? window.YTTranscriptExport.buildPlainTextTranscript('', '', rows)
        : '';

    if (!itemId) {
      return null;
    }

    const sourceFields = buildChildSourceFields(parent);

    return Object.assign(
      {
        id: itemId,
        type: isShort ? 'short' : 'video',
        videoId: safeVideo.videoId || '',
        url,
        title: safeVideo.title || '',
        channelName: safeVideo.channelName || (parent && parent.type === 'channel' ? parent.title : '') || '',
        languageLabel: safeVideo.transcriptLanguage || '',
        thumbnailUrl: safeVideo.thumbnailUrl || buildYouTubeThumbnailUrl(safeVideo.videoId),
        transcriptText,
        transcriptLength: transcriptText.length,
        formatsAvailable: [String(format || 'txt').toLowerCase()],
        sourcePageType: isShort ? 'short' : 'video'
      },
      sourceFields
    );
  }

  // Records each successfully-scanned child transcript and updates the parent
  // playlist/channel summary after a bulk ZIP export succeeds.
  function recordBulkLibrarySaves(successes, parent, options) {
    const store = getLibraryStore();
    const safeOptions = options || {};
    const format = String(safeOptions.format || 'txt').toLowerCase();
    const safeSuccesses = Array.isArray(successes) ? successes : [];
    const parentVideoIds = (Array.isArray(safeOptions.parentVideoIds)
      ? safeOptions.parentVideoIds
      : safeSuccesses.map((video) => (video && video.videoId ? video.videoId : ''))
    ).filter(Boolean);

    if (!store || (safeSuccesses.length === 0 && !(parent && parent.id))) {
      return Promise.resolve();
    }

    const operation = libraryReady
      .catch(() => {})
      .then(async () => {
        // Commit the parent before its children. A completed ZIP therefore
        // always gets a channel/playlist card even if the panel closes while a
        // very large set of child transcripts is still being persisted.
        if (parent && parent.id) {
          const existingParent = await store.getItem(parent.id);
          const knownIds = [];
          const seenIds = {};

          [
            existingParent && existingParent.childVideoIds,
            existingParent && existingParent.knownVideoIds,
            parentVideoIds
          ].forEach((ids) => {
            (Array.isArray(ids) ? ids : []).forEach((videoId) => {
              if (videoId && !seenIds[videoId]) {
                seenIds[videoId] = true;
                knownIds.push(videoId);
              }
            });
          });

          await store.saveTranscriptItem(
            Object.assign({}, parent, {
              savedVideoCount: knownIds.length,
              childVideoIds: knownIds,
              knownVideoIds: knownIds,
              lastScannedAt: new Date().toISOString()
            })
          );
        }

        const records = safeSuccesses
          .map((video) => ({ video, record: buildChildItemFromBulkVideo(video, format, parent) }))
          .filter((entry) => entry.record);
        const batchSize = 8;

        // A small bounded batch is substantially faster than one transaction at
        // a time without opening hundreds of IndexedDB transactions together.
        for (let offset = 0; offset < records.length; offset += batchSize) {
          const batch = records.slice(offset, offset + batchSize);

          await Promise.all(
            batch.map(async (entry) => {
              await store.saveTranscriptItem(entry.record);
              await store.recordDownload({
                itemId: entry.record.id,
                format,
                filename: entry.video && entry.video.filename ? entry.video.filename : '',
                source: safeOptions.source || 'bulk'
              });
            })
          );
        }
      });

    const completion = operation.then(() => {
      if (safeOptions.refresh !== false) {
        refreshLibraryAfterSave();
      }
    });

    // Keep later Library mutations usable after a failed persistence attempt,
    // but return the original rejection to the download flow so it can report it.
    libraryReady = completion.catch((error) => {
      reportSidePanelError(
        'sidepanel:library-bulk-save',
        error && error.message ? error.message : 'Bulk Library save failed'
      );
    });

    return completion;
  }

  function buildPlaylistParentRecord(exportData) {
    const identity = window.YTTranscriptLibraryIdentity;
    const safeData = exportData || {};
    const parentId =
      identity && typeof identity.buildPlaylistItemId === 'function'
        ? identity.buildPlaylistItemId(safeData.playlistId)
        : safeData.playlistId
          ? `playlist:${safeData.playlistId}`
          : '';

    if (!parentId) {
      return null;
    }

    return {
      id: parentId,
      type: 'playlist',
      playlistId: safeData.playlistId || '',
      title: safeData.playlistTitle || '',
      url: safeData.playlistUrl || '',
      thumbnailUrl: safeData.thumbnailUrl || firstSavedVideoThumbnail(safeData.successes),
      sourcePageType: 'playlist'
    };
  }

  function buildChannelParentRecord(exportData) {
    const identity = window.YTTranscriptLibraryIdentity;
    const pageSupport = window.YTTranscriptPageSupport;
    const safeData = exportData || {};
    const channelId =
      safeData.channelId ||
      (pageSupport && typeof pageSupport.getChannelIdFromUrl === 'function'
        ? pageSupport.getChannelIdFromUrl(safeData.channelUrl)
        : '');
    const handle =
      pageSupport && typeof pageSupport.getChannelHandleFromUrl === 'function'
        ? pageSupport.getChannelHandleFromUrl(safeData.channelUrl)
        : '';
    const parentId =
      identity && typeof identity.buildChannelItemId === 'function'
        ? identity.buildChannelItemId(channelId, handle)
        : '';

    if (!parentId) {
      return null;
    }

    return {
      id: parentId,
      type: 'channel',
      channelKey: parentId,
      handle,
      title: safeData.channelName || '',
      url: safeData.channelUrl || '',
      avatarUrl: safeData.channelAvatarUrl || '',
      sourcePageType: 'channel'
    };
  }

  function getSupportNudgeStorageArea() {
    if (
      typeof chrome === 'undefined' ||
      !chrome.storage ||
      !chrome.storage.local
    ) {
      return null;
    }

    return chrome.storage.local;
  }

  function normalizeSupportNudgeState(storedState) {
    const safeState = storedState || {};
    const downloadCount = Number(safeState.downloadCount);

    supportNudgeState.downloadCount = Number.isFinite(downloadCount)
      ? Math.max(0, Math.floor(downloadCount))
      : 0;
    supportNudgeState.hasShown = Boolean(safeState.hasShown);
    supportNudgeState.isVisible = false;
    supportNudgeState.isLoaded = true;
  }

  function loadSupportNudgeState() {
    const storageArea = getSupportNudgeStorageArea();

    return new Promise((resolve) => {
      if (!storageArea || typeof storageArea.get !== 'function') {
        normalizeSupportNudgeState(null);
        renderSupportNudge();
        resolve();
        return;
      }

      storageArea.get([SUPPORT_NUDGE_STORAGE_KEY], (result) => {
        normalizeSupportNudgeState(result && result[SUPPORT_NUDGE_STORAGE_KEY]);
        renderSupportNudge();
        resolve();
      });
    });
  }

  function saveSupportNudgeState() {
    const storageArea = getSupportNudgeStorageArea();

    if (!storageArea || typeof storageArea.set !== 'function') {
      return Promise.resolve();
    }

    return new Promise((resolve) => {
      storageArea.set({
        [SUPPORT_NUDGE_STORAGE_KEY]: {
          downloadCount: supportNudgeState.downloadCount,
          hasShown: supportNudgeState.hasShown
        }
      }, resolve);
    });
  }

  function getSupportNudgeSlotForState() {
    if (sidePanelState.status === 'channel') {
      return elements.supportNudgeChannelSlot;
    }

    if (sidePanelState.status === 'playlist') {
      return elements.supportNudgePlaylistSlot;
    }

    return elements.supportNudgeVideoSlot;
  }

  function moveSupportNudgeToActiveSlot() {
    const targetSlot = getSupportNudgeSlotForState();

    if (!elements.supportNudgeCard || !targetSlot) {
      return;
    }

    if (elements.supportNudgeCard.parentElement !== targetSlot) {
      targetSlot.appendChild(elements.supportNudgeCard);
    }
  }

  function renderSupportNudge() {
    if (!elements.supportNudgeCard) {
      return;
    }

    const canShowInState = sidePanelState.status === 'loaded' ||
      sidePanelState.status === 'channel' ||
      sidePanelState.status === 'playlist';

    if (canShowInState) {
      moveSupportNudgeToActiveSlot();
    }

    elements.supportNudgeCard.hidden = !(canShowInState && supportNudgeState.isVisible);
  }

  async function markSupportNudgeShown() {
    await supportNudgeReady;
    supportNudgeState.hasShown = true;
    supportNudgeState.isVisible = false;
    renderSupportNudge();
    await saveSupportNudgeState();
  }

  async function recordSuccessfulDownloadForSupportNudge() {
    await supportNudgeReady;

    if (supportNudgeState.hasShown) {
      return;
    }

    supportNudgeState.downloadCount += 1;

    if (supportNudgeState.downloadCount >= SUPPORT_NUDGE_DOWNLOAD_THRESHOLD) {
      supportNudgeState.hasShown = true;
      supportNudgeState.isVisible = true;
    }

    renderSupportNudge();
    await saveSupportNudgeState();
  }

  elements.supportNudgeActionLinks.forEach((supportNudgeActionLink) => {
    supportNudgeActionLink.addEventListener('click', () => {
      markSupportNudgeShown();
    });
  });

  if (elements.btnSupportNudgeDismiss) {
    elements.btnSupportNudgeDismiss.addEventListener('click', () => {
      markSupportNudgeShown();
    });
  }

  supportNudgeReady = loadSupportNudgeState();

  function setStatusPillState(pill, statusState) {
    if (!pill) {
      return;
    }

    pill.classList.remove('is-ready', 'is-loading', 'is-scanning', 'is-error');

    if (statusState) {
      pill.classList.add(`is-${statusState}`);
    }
  }

  function showState(stateName) {
    sidePanelState.status = stateName;

    // Watchdog: the panel must never sit on "loading" indefinitely. If the
    // state-refresh retry loop stalls for any reason (a stale early-return, a
    // dropped message), force a visible error after MAX_LOADING_MS so the user
    // can recover instead of staring at a frozen spinner.
    if (loadingWatchdogTimer) {
      clearTimeout(loadingWatchdogTimer);
      loadingWatchdogTimer = null;
    }

    if (stateName === 'loading') {
      // Anchor the watchdog to when this load began, not to this call: each
      // refresh tick re-enters 'loading', so a per-call timer would either
      // fire while the content script is legitimately still working (the old
      // false "timed out") or be pushed out forever by frequent ticks.
      const watchdogDeadlineMs = contentAliveForLoad ? MAX_ACTIVE_LOADING_MS : MAX_LOADING_MS;
      const elapsedMs = Date.now() - loadStartedAt;
      const remainingMs = Math.max(1000, watchdogDeadlineMs - elapsedMs);

      loadingWatchdogTimer = setTimeout(() => {
        loadingWatchdogTimer = null;

        if (sidePanelState.status !== 'loading') {
          return;
        }

        clearStateRefreshTimer();

        if (elements.errorMessage) {
          elements.errorMessage.textContent =
            'Transcript loading timed out. Try reloading the YouTube tab.';
        }

        showState('error');
      }, remainingMs);
    }

    if (stateName !== 'loaded' && pollInterval) {
      clearInterval(pollInterval);
      pollInterval = null;
    }

    elements.stateNotYoutube.hidden = stateName !== 'not-youtube';
    elements.stateChannelMode.hidden = stateName !== 'channel';
    elements.statePlaylistMode.hidden = stateName !== 'playlist';
    elements.stateLoading.hidden = stateName !== 'loading';
    elements.stateNoTranscript.hidden = stateName !== 'no-transcript';
    elements.stateError.hidden = stateName !== 'error';
    if (elements.transcriptShell) {
      elements.transcriptShell.hidden = stateName !== 'loaded';
    } else {
      elements.transcriptContainer.hidden = stateName !== 'loaded';
    }

    if (elements.footer) {
      elements.footer.hidden = stateName !== 'loaded';
    }

    if (stateName !== 'loaded') {
      hideJumpToCurrentButton();
    }
    
    const showHeaderAndToolbar = stateName === 'loaded' || stateName === 'no-transcript' || stateName === 'loading';
    elements.header.hidden = !showHeaderAndToolbar;
    elements.toolbar.hidden = !showHeaderAndToolbar;
    renderSupportNudge();

    if (stateName === 'loaded') {
      renderLibraryStatusPill();
    } else {
      hideLibraryStatusPill();
    }
    
    const exportDisabled = stateName !== 'loaded';
    elements.btnCopy.disabled = exportDisabled;
    elements.btnExportToggle.disabled = exportDisabled;
    elements.btnDownloadTxt.disabled = exportDisabled;
    elements.btnDownloadMd.disabled = exportDisabled;
    elements.btnDownloadJson.disabled = exportDisabled;
    elements.bulkExportFormatChannel.disabled = sidePanelState.isPreparingZip;
    elements.bulkExportFormatPlaylist.disabled = sidePanelState.isPreparingZip;

    if (exportDisabled) {
      closeExportMenu();
    }

    if (elements.panelStatus) {
      const labelByState = {
        loaded: 'Ready',
        loading: 'Loading',
        'no-transcript': 'No transcript',
        error: 'Error',
        'not-youtube': 'Waiting',
        channel: 'Channel',
        playlist: 'Playlist'
      };
      const statusStateByState = {
        loaded: 'ready',
        loading: 'loading',
        'no-transcript': 'error',
        error: 'error',
        'not-youtube': 'loading',
        channel: 'ready',
        playlist: 'ready'
      };
      elements.panelStatus.textContent = labelByState[stateName] || 'Ready';
      setStatusPillState(elements.panelStatus, statusStateByState[stateName] || 'ready');
    }
  }

  function clearStateRefreshTimer() {
    if (stateRefreshTimer) {
      clearTimeout(stateRefreshTimer);
      stateRefreshTimer = null;
    }
  }

  function canPreserveLoadedTranscript(loadContext) {
    const context = loadContext || {};

    return (
      sidePanelState.status === 'loaded' &&
      Array.isArray(sidePanelState.rows) &&
      sidePanelState.rows.length > 0 &&
      (!context.videoId || context.videoId === sidePanelState.videoId) &&
      (!context.tabId || context.tabId === currentTabId)
    );
  }

  function resetVideoReaderState(videoId) {
    sidePanelState.videoId = videoId || null;
    sidePanelState.videoUrl = '';
    sidePanelState.title = '';
    sidePanelState.channel = '';
    sidePanelState.captionLabel = '';
    sidePanelState.languageCode = '';
    sidePanelState.source = '';
    sidePanelState.selectedTrackIndex = -1;
    sidePanelState.selectionMode = 'auto';
    sidePanelState.languageNotice = '';
    sidePanelState.rows = [];
    activeStartSeconds = -1;
    lastRenderedSignature = '';
    lastActiveRowStart = null;
    currentActiveRow = null;
    setAutoScrollEnabled(true);

    elements.title.textContent = 'Loading video...';
    elements.channel.textContent = '';
    elements.status.textContent = 'Loading transcript...';
    renderLanguageControl([], -1, 'auto', '');
    elements.searchInput.value = '';
    elements.transcriptContainer.innerHTML = '';
    updateVisibleRowMeta(0, 0);
    updateCurrentTime(0);
  }

  function renderVideoLoading(videoId) {
    clearStateRefreshTimer();
    resetVideoReaderState(videoId);
    elements.title.textContent = 'Loading current video...';
    elements.status.textContent = 'Loading current video...';
    showState('loading');
  }

  function renderCurrentPageLoading() {
    clearStateRefreshTimer();
    resetVideoReaderState(null);
    elements.title.textContent = 'Loading current page...';
    elements.status.textContent = 'Loading current page...';
    showState('loading');
  }

  function renderNotYouTubeState() {
    clearStateRefreshTimer();
    resetVideoReaderState(null);
    showState('not-youtube');
  }

  function getExportMenuItems() {
    if (!elements.exportMenu) {
      return [];
    }

    return Array.from(elements.exportMenu.querySelectorAll('.export-menu-item:not(:disabled)'));
  }

  function focusExportMenuItem(index) {
    const menuItems = getExportMenuItems();

    if (menuItems.length === 0) {
      return;
    }

    const nextIndex = Math.max(0, Math.min(index, menuItems.length - 1));
    menuItems[nextIndex].focus();
  }

  function closeExportMenu({ restoreFocus = false } = {}) {
    if (elements.exportMenu) {
      isExportMenuOpen = false;
      elements.exportMenu.classList.remove('is-open');
      elements.exportMenu.hidden = true;
    }

    if (elements.btnExportToggle) {
      elements.btnExportToggle.setAttribute('aria-expanded', 'false');

      if (restoreFocus) {
        elements.btnExportToggle.focus();
      }
    }
  }

  function openExportMenu({ focus = 'first' } = {}) {
    if (!elements.exportMenu || elements.btnExportToggle.disabled) {
      return;
    }

    isExportMenuOpen = true;
    elements.exportMenu.classList.add('is-open');
    elements.exportMenu.hidden = false;
    elements.btnExportToggle.setAttribute('aria-expanded', 'true');

    if (focus === 'last') {
      focusExportMenuItem(getExportMenuItems().length - 1);
    } else if (focus === 'first') {
      focusExportMenuItem(0);
    }
  }

  function toggleExportMenu() {
    if (!elements.exportMenu || elements.btnExportToggle.disabled) {
      return;
    }

    if (isExportMenuOpen) {
      closeExportMenu();
    } else {
      openExportMenu({ focus: 'none' });
    }
  }

  function scheduleStateRefresh(loadId, loadContext, refreshOptions = {}) {
    clearStateRefreshTimer();

    // While the content script answers with a progressing status its own
    // bounded timeouts guarantee a final "loaded"/"error"/"unavailable"
    // report, so allow the longer deadline. The short deadline only applies
    // when the page is unreachable (no responses at all).
    //
    // contentAliveForLoad must be consulted too: once this load has had any
    // reply, a single later dropped message must not collapse the deadline
    // back to the short one and fail a load that is still progressing.
    const contentAlive = contentAliveForLoad || refreshOptions.contentAlive === true;
    const deadlineMs = contentAlive ? MAX_ACTIVE_LOADING_MS : MAX_LOADING_MS;

    if (Date.now() - loadStartedAt >= deadlineMs) {
      // A background YouTube lifecycle event must not replace a transcript the
      // user is already reading with a false Retry screen. If refreshes cannot
      // reconnect, keep the last known-good rows and stop the retry loop.
      if (canPreserveLoadedTranscript(loadContext)) {
        return;
      }

      elements.errorMessage.textContent = refreshOptions.failureMessage ||
        'Transcript loading timed out. Try reloading the YouTube tab.';
      showState('error');
      return;
    }

    stateRefreshTimer = setTimeout(() => {
      loadTranscriptState({
        loadId,
        preserveState: true,
        expectedTabId: loadContext && loadContext.tabId,
        expectedVideoId: loadContext && loadContext.videoId
      });
    }, STATE_REFRESH_INTERVAL_MS);
  }

  function scheduleChannelStateRefresh(loadId, loadContext) {
    clearStateRefreshTimer();

    stateRefreshTimer = setTimeout(() => {
      loadTranscriptState({
        loadId,
        preserveState: true,
        expectedTabId: loadContext && loadContext.tabId,
        expectedVideoId: loadContext && loadContext.videoId
      });
    }, STATE_REFRESH_INTERVAL_MS);
  }

  function getRowsSignature(rows) {
    if (!Array.isArray(rows) || rows.length === 0) {
      return 'empty';
    }

    const first = rows[0];
    const last = rows[rows.length - 1];

    return [
      rows.length,
      first.startSeconds,
      first.text,
      last.startSeconds,
      last.text
    ].join('|');
  }

  function buildRenderSignature(rows, query) {
    return [
      sidePanelState.videoId || '',
      sidePanelState.captionLabel || '',
      getRowsSignature(rows),
      query || ''
    ].join('::');
  }

  function getTrackLabel(track) {
    const transcriptHelpers = window.YTTranscriptTranscript;

    if (transcriptHelpers && typeof transcriptHelpers.getTrackLabel === 'function') {
      return transcriptHelpers.getTrackLabel(track);
    }

    return (track && (track.label || track.languageCode)) || 'Unknown language';
  }

  function getTrackLanguageCode(track) {
    const transcriptHelpers = window.YTTranscriptTranscript;
    const languageCode = track && track.isTranslated
      ? track.translationLanguageCode || track.languageCode
      : track && track.languageCode;

    if (transcriptHelpers && typeof transcriptHelpers.normalizeLanguageCode === 'function') {
      return transcriptHelpers.normalizeLanguageCode(languageCode);
    }

    return languageCode || '';
  }

  function getTrackBaseLanguageCode(track) {
    const transcriptHelpers = window.YTTranscriptTranscript;
    const languageCode = getTrackLanguageCode(track);

    if (transcriptHelpers && typeof transcriptHelpers.getBaseLanguageCode === 'function') {
      return transcriptHelpers.getBaseLanguageCode(languageCode);
    }

    return languageCode.split('-')[0] || '';
  }

  function createTrackLanguageOption(track, index) {
    return {
      value: String(index),
      trackIndex: index,
      label: getTrackLabel(track),
      languageCode: getTrackBaseLanguageCode(track)
    };
  }

  function getOrderedLanguageOptions(tracks, selectedTrackIndex, selectionMode) {
    const safeTracks = Array.isArray(tracks) ? tracks : [];
    const availableOptions = safeTracks.map(createTrackLanguageOption);
    const currentSelectedOption = availableOptions.find((option) => option.trackIndex === selectedTrackIndex) || null;
    const preferredOption = selectionMode === 'preferred' ? currentSelectedOption : null;
    const priorityLanguageCodes = COMMON_LANGUAGE_PRIORITY.slice();
    const orderedOptions = [];
    const seenValues = new Set();

    function pushUniqueOption(option) {
      if (!option || seenValues.has(option.value)) {
        return;
      }

      seenValues.add(option.value);
      orderedOptions.push(option);
    }

    pushUniqueOption(currentSelectedOption);
    pushUniqueOption(preferredOption);

    priorityLanguageCodes.forEach((languageCode) => {
      availableOptions
        .filter((option) => option.languageCode === languageCode)
        .sort((left, right) => left.label.localeCompare(right.label))
        .forEach(pushUniqueOption);
    });

    availableOptions
      .filter((option) => !seenValues.has(option.value))
      .sort((left, right) => left.label.localeCompare(right.label))
      .forEach(pushUniqueOption);

    return orderedOptions;
  }

  function getSelectedLanguageValue() {
    return sidePanelState.selectionMode === 'auto'
      ? 'auto'
      : String(sidePanelState.selectedTrackIndex >= 0 ? sidePanelState.selectedTrackIndex : 0);
  }

  function getLanguageOptionIndexByValue(value) {
    return languageOptions.findIndex((option) => option.value === value);
  }

  function focusLanguageOption(index) {
    const options = Array.from(elements.languageMenu.querySelectorAll('.language-option'));

    if (options.length === 0) {
      return;
    }

    focusedLanguageOptionIndex = Math.max(0, Math.min(index, options.length - 1));
    options.forEach((option, optionIndex) => {
      option.classList.toggle('is-focused', optionIndex === focusedLanguageOptionIndex);
    });
    options[focusedLanguageOptionIndex].focus();
  }

  function closeLanguageMenu({ restoreFocus = false } = {}) {
    if (!elements.languageControl || !elements.languageTrigger || !elements.languageMenu) {
      return;
    }

    isLanguageMenuOpen = false;
    focusedLanguageOptionIndex = -1;
    elements.languageControl.classList.remove('is-open');
    elements.languageTrigger.setAttribute('aria-expanded', 'false');
    elements.languageMenu.hidden = true;
    clearLanguageMenuPosition();

    if (restoreFocus) {
      elements.languageTrigger.focus();
    }
  }

  function getBulkFormatElements(mode) {
    return mode === 'channel'
      ? {
          trigger: elements.bulkExportFormatChannel,
          label: elements.bulkExportFormatChannelLabel,
          menu: elements.bulkExportFormatChannelMenu
        }
      : {
          trigger: elements.bulkExportFormatPlaylist,
          label: elements.bulkExportFormatPlaylistLabel,
          menu: elements.bulkExportFormatPlaylistMenu
        };
  }

  function closeBulkFormatMenu({ restoreFocus = false } = {}) {
    const mode = openBulkFormatMenuMode;
    const bulkElements = mode ? getBulkFormatElements(mode) : null;

    if (!bulkElements || !bulkElements.menu || !bulkElements.trigger) {
      openBulkFormatMenuMode = '';
      return;
    }

    bulkElements.menu.classList.remove('is-open');
    bulkElements.menu.hidden = true;
    bulkElements.trigger.setAttribute('aria-expanded', 'false');
    openBulkFormatMenuMode = '';

    if (restoreFocus) {
      bulkElements.trigger.focus();
    }
  }

  function openBulkFormatMenu(mode) {
    const bulkElements = getBulkFormatElements(mode);
    const firstItem = bulkElements.menu
      ? bulkElements.menu.querySelector('.bulk-format-menu-item')
      : null;

    if (!bulkElements.trigger || !bulkElements.menu || bulkElements.trigger.disabled) {
      return;
    }

    if (openBulkFormatMenuMode && openBulkFormatMenuMode !== mode) {
      closeBulkFormatMenu();
    }

    openBulkFormatMenuMode = mode;
    bulkElements.menu.classList.add('is-open');
    bulkElements.menu.hidden = false;
    bulkElements.trigger.setAttribute('aria-expanded', 'true');

    if (firstItem) {
      firstItem.focus();
    }
  }

  function toggleBulkFormatMenu(mode) {
    if (openBulkFormatMenuMode === mode) {
      closeBulkFormatMenu({ restoreFocus: true });
      return;
    }

    openBulkFormatMenu(mode);
  }

  function setBulkExportFormat(mode, format) {
    const bulkElements = getBulkFormatElements(mode);
    const safeFormat = format === 'md' || format === 'json' ? format : 'txt';
    const label = safeFormat === 'json' ? 'JSON' : safeFormat === 'md' ? 'MD' : 'TXT';

    if (!bulkElements.trigger || !bulkElements.label || !bulkElements.menu) {
      return;
    }

    bulkElements.trigger.dataset.format = safeFormat;
    bulkElements.label.textContent = label;
    bulkElements.menu.querySelectorAll('.bulk-format-menu-item').forEach((item) => {
      item.classList.toggle('is-selected', item.dataset.format === safeFormat);
    });
  }

  function clearLanguageMenuPosition() {
    if (!elements.languageMenu) {
      return;
    }

    elements.languageMenu.style.removeProperty('--language-menu-top');
    elements.languageMenu.style.removeProperty('--language-menu-left');
    elements.languageMenu.style.removeProperty('--language-menu-width');
    elements.languageMenu.style.removeProperty('--language-menu-max-height');
  }

  function positionLanguageMenu() {
    if (!isLanguageMenuOpen || !elements.languageTrigger || !elements.languageMenu) {
      return;
    }

    const triggerRect = elements.languageTrigger.getBoundingClientRect();
    const viewportWidth = window.innerWidth || document.documentElement.clientWidth || 320;
    const viewportHeight = window.innerHeight || document.documentElement.clientHeight || 480;
    const edgePadding = viewportWidth <= 360 ? 14 : 16;
    const preferredWidth = Math.min(240, Math.max(190, viewportWidth - (edgePadding * 2)));
    const maxLeft = Math.max(edgePadding, viewportWidth - preferredWidth - edgePadding);
    const left = Math.min(Math.max(edgePadding, triggerRect.left), maxLeft);
    const top = Math.max(8, triggerRect.bottom + 6);
    const maxHeight = Math.max(120, Math.min(280, viewportHeight - top - 12));

    elements.languageMenu.style.setProperty('--language-menu-top', `${top}px`);
    elements.languageMenu.style.setProperty('--language-menu-left', `${left}px`);
    elements.languageMenu.style.setProperty('--language-menu-width', `${preferredWidth}px`);
    elements.languageMenu.style.setProperty('--language-menu-max-height', `${maxHeight}px`);
  }

  function openLanguageMenu({ focus = 'selected' } = {}) {
    if (!elements.languageControl || !elements.languageTrigger || !elements.languageMenu || languageOptions.length === 0) {
      return;
    }

    isLanguageMenuOpen = true;
    elements.languageControl.classList.add('is-open');
    elements.languageTrigger.setAttribute('aria-expanded', 'true');
    elements.languageMenu.hidden = false;
    positionLanguageMenu();

    const selectedIndex = getLanguageOptionIndexByValue(getSelectedLanguageValue());
    const nextIndex = focus === 'last'
      ? languageOptions.length - 1
      : focus === 'first'
        ? 0
        : Math.max(selectedIndex, 0);

    focusLanguageOption(nextIndex);
  }

  async function applyLanguageSelection(value) {
    if (value === 'auto') {
      await sendMessageToTab({ type: 'SET_TRANSCRIPT_MODE_AUTO' });
    } else {
      await sendMessageToTab({
        type: 'SET_TRANSCRIPT_TRACK',
        trackIndex: Number(value)
      });
    }

    closeLanguageMenu({ restoreFocus: true });
    loadTranscriptState({ expectedVideoId: sidePanelState.videoId });
  }

  function renderLanguageMenu() {
    if (!elements.languageMenu) {
      return;
    }

    const selectedValue = getSelectedLanguageValue();
    elements.languageMenu.innerHTML = '';

    languageOptions.forEach((option) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'language-option';
      button.dataset.value = option.value;
      button.setAttribute('role', 'option');
      button.setAttribute('aria-selected', String(option.value === selectedValue));
      button.textContent = option.label;
      button.addEventListener('click', () => {
        applyLanguageSelection(option.value);
      });
      elements.languageMenu.appendChild(button);
    });
  }

  function renderLanguageControl(tracks, selectedTrackIndex, selectionMode, languageNotice) {
    const safeTracks = Array.isArray(tracks) ? tracks : [];

    if (elements.languageNote) {
      elements.languageNote.textContent = languageNotice || '';
      elements.languageNote.hidden = !languageNotice;
    }

    if (safeTracks.length === 0) {
      if (elements.languageControl) {
        elements.languageControl.hidden = true;
      }
      closeLanguageMenu();

      if (elements.languagePill) {
        elements.languagePill.hidden = true;
        elements.languagePill.textContent = '';
      }

      return;
    }

    if (safeTracks.length === 1) {
      if (elements.languageControl) {
        elements.languageControl.hidden = true;
      }
      closeLanguageMenu();

      if (elements.languagePill) {
        elements.languagePill.textContent = getTrackLabel(safeTracks[0]);
        elements.languagePill.hidden = false;
      }

      return;
    }

    const selectedTrack = safeTracks[selectedTrackIndex];
    sidePanelState.selectedTrackIndex = selectedTrackIndex;
    sidePanelState.selectionMode = selectionMode === 'preferred' ? 'preferred' : 'auto';
    languageOptions = [
      {
        value: 'auto',
        label: 'Auto / Best match',
        trackIndex: -1,
        languageCode: ''
      },
      ...getOrderedLanguageOptions(safeTracks, selectedTrackIndex, sidePanelState.selectionMode)
    ];

    if (elements.languageTriggerLabel) {
      elements.languageTriggerLabel.textContent = sidePanelState.selectionMode === 'auto'
        ? 'Auto / Best match'
        : getTrackLabel(selectedTrack);
    }

    renderLanguageMenu();

    if (elements.languageControl) {
      elements.languageControl.hidden = false;
    }

    if (elements.languagePill) {
      elements.languagePill.hidden = true;
      elements.languagePill.textContent = '';
    }
  }

  async function getActiveTab() {
    return new Promise((resolve) => {
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        resolve(tabs[0] || null);
      });
    });
  }

  async function getTabById(tabId) {
    return new Promise((resolve) => {
      if (!tabId || !chrome.tabs.get) {
        resolve(null);
        return;
      }

      chrome.tabs.get(tabId, (tab) => {
        if (chrome.runtime.lastError) {
          resolve(null);
          return;
        }

        resolve(tab || null);
      });
    });
  }

  function getVideoIdFromTab(tab) {
    const youtube = window.YTTranscriptYouTube;

    if (!tab || !tab.url || !youtube || typeof youtube.getVideoIdFromUrl !== 'function') {
      return null;
    }

    return youtube.getVideoIdFromUrl(tab.url);
  }

  function getPageKeyFromTabContext(tab, urlContext) {
    const safeUrlContext = urlContext || {};
    const tabUrl = tab && tab.url ? tab.url : '';
    const videoId = getVideoIdFromTab(tab);

    if (safeUrlContext.pageKey) {
      return safeUrlContext.pageKey;
    }

    if (safeUrlContext.mode === 'VIDEO_MODE') {
      return `video:${videoId || ''}`;
    }

    if (safeUrlContext.mode === 'CHANNEL_MODE') {
      return [
        'channel',
        safeUrlContext.channelHandle || getChannelHandleFromUrl(tabUrl),
        safeUrlContext.channelTab || 'videos'
      ].join(':');
    }

    if (safeUrlContext.mode === 'PLAYLIST_MODE') {
      return `playlist:${safeUrlContext.playlistId || normalizeContextUrl(tabUrl)}`;
    }

    return normalizeContextUrl(tabUrl);
  }

  function isCurrentLoadContext(loadContext) {
    if (!loadContext || loadContext.tabId !== currentTabId) {
      return false;
    }

    if (
      loadContext.pageKey &&
      activeLoadContext.pageKey &&
      loadContext.pageKey !== activeLoadContext.pageKey
    ) {
      return false;
    }

    if (!loadContext.videoId) {
      return true;
    }

    return sidePanelState.videoId === loadContext.videoId;
  }

  function isMessageFromCurrentTab(sender) {
    if (!sender || !sender.tab || typeof sender.tab.id !== 'number') {
      return true;
    }

    if (currentTabId === null) {
      return true;
    }

    if (sender.tab.id !== currentTabId) {
      return false;
    }

    return true;
  }

  async function syncToActiveTab(tabId) {
    const tab = tabId ? await getTabById(tabId) : await getActiveTab();
    const pageSupport = window.YTTranscriptPageSupport;
    const tabVideoId = getVideoIdFromTab(tab);
    const urlContext = tab && tab.url && pageSupport
      ? pageSupport.getPageContextFromUrl(tab.url)
      : null;

    currentTabId = tab && tab.id ? tab.id : null;
    activeLoadId += 1;
    activeLoadContext = {
      tabId: currentTabId,
      videoId: tabVideoId || null,
      pageKey: getPageKeyFromTabContext(tab, urlContext)
    };

    if (!tab || !tab.url || !urlContext || urlContext.mode === 'UNSUPPORTED_MODE') {
      renderNotYouTubeState();
      loadTranscriptState({ expectedTabId: currentTabId });
      return;
    }

    if (tabVideoId) {
      renderVideoLoading(tabVideoId);
      loadTranscriptState({ expectedTabId: tab.id, expectedVideoId: tabVideoId });
      return;
    }

    if (urlContext.mode === 'CHANNEL_MODE') {
      // Channel pages must never sit on the single-video "Loading transcript"
      // screen; show the channel scan shell immediately while the page context
      // is fetched.
      clearStateRefreshTimer();
      resetVideoReaderState(null);
      renderLanguageControl([], -1, 'auto', '');
      renderChannelMode(buildLoadingChannelContext(tab, urlContext), null);
      showState('channel');
      loadTranscriptState({ preserveState: true, expectedTabId: tab.id });
      return;
    }

    renderCurrentPageLoading();
    loadTranscriptState({ expectedTabId: tab.id });
  }

  function normalizeContextUrl(urlValue) {
    try {
      const url = new URL(urlValue);
      return `${url.origin}${url.pathname}${url.search}`;
    } catch (error) {
      return '';
    }
  }

  function getChannelHandleFromUrl(urlValue) {
    const pageSupport = window.YTTranscriptPageSupport;

    if (pageSupport && typeof pageSupport.getChannelHandleFromUrl === 'function') {
      return pageSupport.getChannelHandleFromUrl(urlValue);
    }

    try {
      const pathParts = new URL(urlValue).pathname.split('/').filter(Boolean);

      if (pathParts[0] && pathParts[0][0] === '@') {
        return decodeURIComponent(pathParts[0].slice(1)).toLowerCase();
      }
    } catch (error) {}

    return '';
  }

  function getChannelIdFromUrl(urlValue) {
    const pageSupport = window.YTTranscriptPageSupport;

    if (pageSupport && typeof pageSupport.getChannelIdFromUrl === 'function') {
      return pageSupport.getChannelIdFromUrl(urlValue);
    }

    try {
      const pathParts = new URL(urlValue).pathname.split('/').filter(Boolean);
      const candidate = pathParts[0] === 'channel' && pathParts[1]
        ? decodeURIComponent(pathParts[1])
        : '';

      return /^UC[a-zA-Z0-9_-]{22}$/.test(candidate) ? candidate : '';
    } catch (error) {}

    return '';
  }

  function buildLoadingChannelContext(tab, urlContext) {
    return {
      mode: 'CHANNEL_MODE',
      isYouTubePage: true,
      currentUrl: tab && tab.url ? tab.url : '',
      channelIdFromUrl:
        (urlContext && urlContext.channelId) ||
        (tab && tab.url ? getChannelIdFromUrl(tab.url) : ''),
      channelHandleFromUrl:
        (urlContext && urlContext.channelHandle) ||
        (tab && tab.url ? getChannelHandleFromUrl(tab.url) : ''),
      channelTab: (urlContext && urlContext.channelTab) || 'videos',
      channelName: '',
      channelNameFromDom: '',
      channelAvatarUrl: '',
      channelAvatarFromDom: '',
      channelLoadStatus: 'settling',
      channelLoadMessage: 'Channel detected - waiting for videos to load...',
      visibleVideoCount: 0
    };
  }

  function isCurrentChannelContext(pageContext, tab) {
    const activeUrl = tab && tab.url ? tab.url : '';
    const activeHandle = getChannelHandleFromUrl(activeUrl);
    const responseUrl = pageContext && pageContext.currentUrl ? pageContext.currentUrl : '';
    const responseHandle = pageContext && pageContext.channelHandleFromUrl
      ? pageContext.channelHandleFromUrl
      : getChannelHandleFromUrl(responseUrl);

    if (!pageContext || pageContext.mode !== 'CHANNEL_MODE' || !activeUrl) {
      return false;
    }

    if (tab.id !== currentTabId) {
      return false;
    }

    if (responseUrl && normalizeContextUrl(responseUrl) !== normalizeContextUrl(activeUrl)) {
      return false;
    }

    if (activeHandle && responseHandle && activeHandle !== responseHandle) {
      return false;
    }

    return true;
  }

  function isCurrentChannelScanState(scanState, tab) {
    if (!scanState || !scanState.channelUrl) {
      return true;
    }

    return normalizeContextUrl(scanState.channelUrl) === normalizeContextUrl(tab && tab.url);
  }

  function sendMessageToTab(message, tabId = currentTabId, timeoutMs = TAB_MESSAGE_TIMEOUT_MS) {
    return new Promise((resolve) => {
      if (!tabId) return resolve(null);

      // Caller-side timeout: if the content script accepts the message but
      // never answers (async handler died, port left open), the callback
      // never fires and every await on this promise would hang — freezing the
      // state-refresh loop until the watchdog shows a false timeout. Treat a
      // silent port like a dropped message so callers can retry.
      let settled = false;
      const settle = (value) => {
        if (!settled) {
          settled = true;
          resolve(value);
        }
      };
      const timeoutId = setTimeout(() => settle(null), timeoutMs);

      try {
        chrome.tabs.sendMessage(tabId, message, (response) => {
          clearTimeout(timeoutId);

          if (chrome.runtime.lastError) {
            settle(null);
          } else {
            settle(response);
          }
        });
      } catch (error) {
        clearTimeout(timeoutId);
        settle(null);
      }
    });
  }

  function handleStaleTranscriptState(loadId, loadContext) {
    elements.status.textContent = 'Waiting for the current YouTube video...';
    elements.errorMessage.textContent = 'The YouTube page changed before the transcript finished loading.';
    showState('loading');
    scheduleStateRefresh(loadId, loadContext, { contentAlive: true });
  }

  function injectContentAssets(tabId = currentTabId) {
    if (!tabId || !chrome.scripting) {
      return Promise.resolve(false);
    }

    const cssPromises = CONTENT_CSS_FILES.map(file => {
      return chrome.scripting.insertCSS({
        target: { tabId },
        files: [file]
      }).catch(() => null);
    });

    return Promise.all(cssPromises)
      .then(() => chrome.scripting.executeScript({
        target: { tabId },
        files: CONTENT_SCRIPT_FILES
      }))
      .then(() => true)
      .catch(() => false);
  }

  async function getTranscriptStateFromTab(tabId = currentTabId) {
    let state = await sendMessageToTab({ type: 'GET_TRANSCRIPT_STATE' }, tabId);

    if (!state) {
      const injected = await injectContentAssets(tabId);

      if (injected) {
        state = await sendMessageToTab({ type: 'GET_TRANSCRIPT_STATE' }, tabId);
      }
    }

    return state;
  }

  async function getPageContextFromTab(tabId = currentTabId) {
    let state = await sendMessageToTab({ type: 'GET_PAGE_CONTEXT' }, tabId);

    if (!state) {
      const injected = await injectContentAssets(tabId);

      if (injected) {
        state = await sendMessageToTab({ type: 'GET_PAGE_CONTEXT' }, tabId);
      }
    }

    return state;
  }

  async function getChannelScanStateFromTab(tabId = currentTabId) {
    return sendMessageToTab({ type: 'GET_CHANNEL_SCAN_STATE' }, tabId);
  }

  async function getPlaylistScanStateFromTab(tabId = currentTabId) {
    return sendMessageToTab({ type: 'GET_PLAYLIST_SCAN_STATE' }, tabId);
  }

  function formatTimestamp(seconds) {
    const safeSeconds = Math.max(0, Math.floor(Number(seconds) || 0));
    const hours = Math.floor(safeSeconds / 3600);
    const minutes = Math.floor((safeSeconds % 3600) / 60);
    const secs = safeSeconds % 60;
    const minStr = String(minutes).padStart(hours > 0 ? 2 : 1, '0');
    const secStr = String(secs).padStart(2, '0');
    return hours > 0 ? `${hours}:${minStr}:${secStr}` : `${minStr}:${secStr}`;
  }

  function getRowEndSeconds(rows, index) {
    const row = rows[index];
    const nextRow = rows[index + 1];
    const durationSeconds = Number(row && row.durationSeconds);

    if (Number.isFinite(durationSeconds) && durationSeconds > 0) {
      return row.startSeconds + durationSeconds;
    }

    if (nextRow && Number.isFinite(nextRow.startSeconds)) {
      return nextRow.startSeconds;
    }

    return Number.POSITIVE_INFINITY;
  }

  function activateTranscriptRow(rowElement, startSeconds) {
    activeStartSeconds = startSeconds;
    manualSeekLockUntil = Date.now() + MANUAL_SEEK_LOCK_MS;
    updateCurrentTime(activeStartSeconds);
    setActiveTranscriptRow(rowElement);
    resumeAutoScroll(rowElement);
    sendMessageToTab({ type: 'JUMP_TO_TIME', time: startSeconds });
  }

  function renderRows(rows, query = '') {
    elements.transcriptContainer.innerHTML = '';
    const frag = document.createDocumentFragment();
    const lowerQuery = query.toLowerCase().trim();

    let visibleRows = 0;
    currentActiveRow = null;
    lastActiveRowStart = null;

    rows.forEach((row, index) => {
      if (lowerQuery && !row.text.toLowerCase().includes(lowerQuery) && !formatTimestamp(row.startSeconds).includes(lowerQuery)) {
        return;
      }
      const div = document.createElement('div');
      div.className = 'transcript-row';
      div.dataset.start = row.startSeconds;
      div.dataset.end = getRowEndSeconds(rows, index);
      div.tabIndex = 0;
      div.setAttribute('role', 'button');
      div.setAttribute('aria-label', `Jump to ${formatTimestamp(row.startSeconds)}: ${row.text}`);
      div.title = 'Jump to this point in the video';
      
      const timeSpan = document.createElement('div');
      timeSpan.className = 'row-timestamp';
      timeSpan.textContent = formatTimestamp(row.startSeconds);
      
      const textSpan = document.createElement('div');
      textSpan.className = 'row-text';
      textSpan.textContent = row.text;

      div.appendChild(timeSpan);
      div.appendChild(textSpan);
      
      div.addEventListener('click', () => {
        activateTranscriptRow(div, row.startSeconds);
      });
      div.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          activateTranscriptRow(div, row.startSeconds);
        }
      });

      frag.appendChild(div);
      visibleRows += 1;
    });

    elements.transcriptContainer.appendChild(frag);
    updateVisibleRowMeta(visibleRows, lowerQuery ? visibleRows : 0);
    updateActiveHighlight(activeStartSeconds);
  }

  function updateVisibleRowMeta(visibleRows, matchCount) {
    if (elements.lineCount) {
      elements.lineCount.textContent = `${visibleRows} lines`;
    }

    if (elements.searchCount) {
      elements.searchCount.textContent = `${matchCount} ${matchCount === 1 ? 'match' : 'matches'}`;
    }
  }

  function hideJumpToCurrentButton() {
    if (elements.btnJumpCurrent) {
      elements.btnJumpCurrent.hidden = true;
    }
  }

  function showJumpToCurrentButton() {
    if (elements.btnJumpCurrent && sidePanelState.status === 'loaded') {
      elements.btnJumpCurrent.hidden = false;
    }
  }

  function setAutoScrollEnabled(enabled) {
    isAutoScrollEnabled = enabled;

    if (enabled) {
      hideJumpToCurrentButton();
    } else {
      showJumpToCurrentButton();
    }

    if (elements.followStatus) {
      elements.followStatus.textContent = enabled ? 'Transcript ready' : 'Auto-scroll paused';
    }
  }

  function markProgrammaticScroll() {
    isProgrammaticScroll = true;

    if (programmaticScrollTimer) {
      clearTimeout(programmaticScrollTimer);
    }

    programmaticScrollTimer = setTimeout(() => {
      isProgrammaticScroll = false;
      programmaticScrollTimer = null;
    }, 700);
  }

  function scrollRowIntoView(row, block = 'center') {
    if (!row) return;
    markProgrammaticScroll();
    row.scrollIntoView({ behavior: 'smooth', block });
  }

  function resumeAutoScroll(row = elements.transcriptContainer.querySelector('.active-row')) {
    setAutoScrollEnabled(true);

    if (row && !isElementInViewport(row)) {
      scrollRowIntoView(row);
    }
  }

  function setActiveTranscriptRow(activeRow) {
    const nextActiveRowStart = activeRow ? activeRow.dataset.start : null;
    const activeRowChanged = nextActiveRowStart !== lastActiveRowStart;
    lastActiveRowStart = nextActiveRowStart;

    if (activeRowChanged) {
      if (currentActiveRow) {
        currentActiveRow.classList.remove('active-row');
      }

      if (activeRow) {
        activeRow.classList.add('active-row');
      }

      currentActiveRow = activeRow;
    }

    return activeRowChanged;
  }

  function updateActiveHighlight(currentTimeSeconds) {
    if (currentTimeSeconds < 0) return;
    
    const adjustedTimeSeconds = currentTimeSeconds + TRANSCRIPT_SYNC_OFFSET_SECONDS;
    const rows = elements.transcriptContainer.querySelectorAll('.transcript-row');
    let activeRow = null;

    for (const row of rows) {
      const start = parseFloat(row.dataset.start);
      if (Number.isFinite(start) && start <= adjustedTimeSeconds) {
        activeRow = row;
      } else {
        break;
      }
    }

    const activeRowChanged = setActiveTranscriptRow(activeRow);

    if (activeRow && activeRowChanged && isAutoScrollEnabled && !isElementInViewport(activeRow)) {
      scrollRowIntoView(activeRow);
    }
  }

  function isElementInViewport(el) {
    const rect = el.getBoundingClientRect();
    const containerRect = elements.transcriptContainer.getBoundingClientRect();
    return (
      rect.top >= containerRect.top &&
      rect.bottom <= containerRect.bottom
    );
  }

  async function pollCurrentTime() {
    if (document.hidden) return; // don't poll if panel is not visible
    const res = await sendMessageToTab({ type: 'GET_CURRENT_TIME' });
    if (res && typeof res.currentTime === 'number') {
      activeStartSeconds = res.currentTime;
      updateCurrentTime(activeStartSeconds);
      if (Date.now() >= manualSeekLockUntil) {
        updateActiveHighlight(activeStartSeconds);
      }
    }
  }

  function updateCurrentTime(seconds) {
    const timestamp = formatTimestamp(seconds);

    if (elements.currentTimePill) {
      elements.currentTimePill.textContent = timestamp;
    }

    if (elements.footerTime) {
      elements.footerTime.textContent = timestamp;
    }
  }

  function startPolling() {
    if (pollInterval) clearInterval(pollInterval);
    pollInterval = setInterval(pollCurrentTime, 1000);
  }

  function showChannelAvatarFallback() {
    elements.channelAvatar.hidden = true;
    elements.channelAvatarFallback.hidden = false;
  }

  function showChannelAvatarImage() {
    if (!elements.channelAvatar.getAttribute('src')) {
      showChannelAvatarFallback();
      return;
    }

    elements.channelAvatar.hidden = false;
    elements.channelAvatarFallback.hidden = true;
  }

  function renderChannelAvatar(avatarUrl) {
    const safeAvatarUrl = avatarUrl || '';
    const currentAvatarUrl = elements.channelAvatar.getAttribute('src') || '';

    if (!safeAvatarUrl) {
      elements.channelAvatar.removeAttribute('src');
      showChannelAvatarFallback();
      return;
    }

    elements.channelAvatar.hidden = true;
    elements.channelAvatarFallback.hidden = true;

    if (currentAvatarUrl !== safeAvatarUrl) {
      elements.channelAvatar.src = safeAvatarUrl;
      return;
    }

    if (elements.channelAvatar.complete && elements.channelAvatar.naturalWidth > 0) {
      showChannelAvatarImage();
    }
  }

  function getChannelInitials(channelName) {
    const words = String(channelName || '')
      .replace(/^@+/, '')
      .split(/\s+/)
      .filter(Boolean);
    const initials = words
      .slice(0, 2)
      .map((word) => word.charAt(0))
      .join('')
      .toUpperCase();

    return initials || 'YT';
  }

  function updateChannelAvatarFallback(channelName) {
    if (!elements.channelAvatarFallback) {
      return;
    }

    elements.channelAvatarFallback.textContent = getChannelInitials(channelName);
  }

  function setLineBreakText(element, lines) {
    if (!element) {
      return;
    }

    element.textContent = '';
    lines.forEach((line, index) => {
      if (index > 0) {
        element.appendChild(document.createElement('br'));
      }

      element.appendChild(document.createTextNode(line));
    });
  }

  function renderChannelMode(pageContext, scanState) {
    const safePageContext = pageContext || {};
    const safeScanState = scanState || {
      status: 'idle',
      discoveredCount: 0,
      queuedCount: 0,
      completedCount: 0,
      successCount: 0,
      failureCount: 0,
      currentVideo: null,
      canCancel: false
    };
    const totalCount = Math.max(
      safeScanState.discoveredCount || 0,
      safePageContext.visibleVideoCount || 0
    );
    const completedCount = safeScanState.completedCount || 0;
    const successCount = safeScanState.successCount || 0;
    const failureCount = safeScanState.failureCount || 0;
    const progressPercent = totalCount > 0
      ? Math.min(100, Math.round((completedCount / totalCount) * 100))
      : 0;
    const availableCount = successCount;
    const transcriptLabel = availableCount === 1 ? 'transcript' : 'transcripts';
    const isScanning = safeScanState.status === 'scanning';
    const isPausing = safeScanState.status === 'pausing';
    const isPaused = safeScanState.status === 'paused';
    const isReady = safeScanState.status === 'idle';
    const hasAnyResults = successCount > 0 || failureCount > 0;
    const isCancelled = safeScanState.status === 'cancelled';
    const isCompleted = safeScanState.status === 'completed';
    const isSettling = safePageContext.channelLoadStatus === 'settling';
    const isTimedOut = safePageContext.channelLoadStatus === 'timeout';
    const showProgress = totalCount > 0 || isScanning || isPausing || isPaused || isCancelled || isCompleted || hasAnyResults;
    const isShortsTab = safePageContext.channelTab === 'shorts';
    const canDownloadTranscripts = availableCount > 0;
    const canScanNewlyLoaded = isCompleted && safePageContext.visibleVideoCount > (safeScanState.discoveredCount || 0);
    const shouldShowScanAction = isSettling || isReady || canScanNewlyLoaded || isCancelled;
    const shouldShowDownloadAction = !isSettling && (isScanning || isPausing || isPaused || isCancelled || isCompleted);
    const itemLabel = isShortsTab ? 'Shorts' : 'videos';
    const channelLoadMessage = safePageContext.channelLoadMessage || (
      isSettling
        ? 'Channel detected - waiting for videos to load...'
        : isTimedOut
          ? 'Only some videos may be loaded. Scroll down or refresh if needed.'
          : `Visible videos found: ${safePageContext.visibleVideoCount || 0}`
    );
    const canUseVisibleVideos = !isSettling && safePageContext.visibleVideoCount > 0;
    const canPauseChannelScan = !isSettling && isScanning;
    const canResumeChannelScan = !isSettling && isPaused;
    const canCancelChannelScan = !isSettling && (isScanning || isPausing || isPaused);
    const scanStatusLabel = isScanning
      ? 'Scanning'
      : isPausing
        ? 'Pausing'
        : isPaused
          ? 'Paused'
          : isCompleted
            ? 'Complete'
            : isCancelled
              ? 'Cancelled'
              : 'Ready';
    const channelProgressLabel = isSettling
      ? 'Channel detected - waiting for videos to load...'
      : isScanning
        ? `Scanning — ${completedCount} / ${totalCount}`
        : isPausing
          ? `Pausing — ${completedCount} / ${totalCount} scanned`
          : isPaused
            ? `Paused — ${completedCount} / ${totalCount} scanned`
            : isCompleted
              ? `Done — ${availableCount} ${transcriptLabel} ready`
              : isCancelled
                ? `Stopped — ${completedCount} / ${totalCount} scanned`
                : 'Ready to scan';

    sidePanelState.mode = 'CHANNEL_MODE';
    sidePanelState.channelContext = safePageContext;
    sidePanelState.channelScanState = safeScanState;

    elements.channelTabBadge.textContent = isShortsTab ? 'Shorts' : 'Videos';
    elements.channelName.textContent = safePageContext.channelName || (isSettling ? 'Loading channel...' : 'YouTube channel');
    elements.channelVisibleKind.textContent = itemLabel;
    elements.channelVisibleCount.textContent = isSettling
      ? '...'
      : String(safePageContext.visibleVideoCount || 0);
    setLineBreakText(
      elements.channelNoteText,
      isShortsTab
        ? ['Scanning visible Shorts only.', 'Scroll down to load more.']
        : ['Scanning visible videos only.', 'Scroll down to load more.']
    );
    elements.channelStatusPill.textContent = isSettling
      ? 'Loading'
      : isTimedOut
        ? 'Partial'
        : scanStatusLabel;
    setStatusPillState(
      elements.channelStatusPill,
      isSettling
        ? 'loading'
        : isScanning || isPausing
          ? 'scanning'
          : isTimedOut
            ? 'error'
            : 'ready'
    );

    updateChannelAvatarFallback(safePageContext.channelName);
    renderChannelAvatar(safePageContext.channelAvatarUrl);

    elements.channelProgress.hidden = !(showProgress || isSettling);
    elements.channelProgressFill.style.width = `${progressPercent}%`;
    elements.channelProgressLabel.textContent = channelProgressLabel;
    elements.channelCurrentVideo.textContent =
      safeScanState.currentVideo && safeScanState.currentVideo.title
        ? safeScanState.currentVideo.title
        : '';
    elements.channelSuccessCount.textContent = `${successCount} available`;
    elements.channelFailureCount.textContent = `${failureCount} unavailable`;

    elements.btnScanVisibleVideos.hidden = !shouldShowScanAction;
    elements.btnScanVisibleVideos.disabled = !canUseVisibleVideos;
    elements.btnScanVisibleVideos.textContent = isCompleted || hasAnyResults
      ? `Scan newly loaded ${itemLabel}`
      : isShortsTab
        ? 'Scan visible Shorts'
        : 'Scan visible videos';
    elements.btnScanVisibleVideos.title = isCompleted || hasAnyResults
      ? isShortsTab
        ? 'Scan newly loaded Shorts'
        : 'Scan newly loaded channel videos'
      : isShortsTab
        ? 'Scan currently visible Shorts'
        : 'Scan currently visible channel videos';
    elements.btnPauseChannelScan.hidden = !canPauseChannelScan;
    elements.btnPauseChannelScan.disabled = !canPauseChannelScan;
    elements.btnResumeChannelScan.hidden = !canResumeChannelScan;
    elements.btnResumeChannelScan.disabled = !canResumeChannelScan;
    elements.btnCancelChannelScan.hidden = !canCancelChannelScan;
    elements.btnCancelChannelScan.disabled = !canCancelChannelScan;
    elements.btnDownloadChannelZip.hidden = !canDownloadTranscripts || !shouldShowDownloadAction;
    elements.btnDownloadChannelZip.disabled = !canDownloadTranscripts || sidePanelState.isPreparingZip;
    elements.bulkExportFormatChannel.disabled = sidePanelState.isPreparingZip;

    if (!sidePanelState.isPreparingZip) {
      // When the scan is paused or stopped early, make it obvious the button
      // downloads the transcripts that are already available ("ready").
      const readyWord = isPaused || isCancelled ? 'ready ' : '';
      elements.btnDownloadChannelZip.textContent =
        `Download ${availableCount} ${isShortsTab ? 'Shorts ' : ''}${readyWord}${transcriptLabel}`;
    }

    maybeRefreshCollectionLibraryStatus('channel');

    if (isSettling) {
      elements.channelHelperText.textContent = channelLoadMessage;
      elements.channelSummary.hidden = true;
      elements.channelSummary.textContent = '';
      return;
    }

    if (isScanning || isPausing) {
      elements.channelHelperText.textContent = isShortsTab
        ? 'Some Shorts may not have transcripts.'
        : 'Some videos may not have transcripts.';
      elements.channelSummary.hidden = true;
      elements.channelSummary.textContent = '';
      return;
    }

    if (isPaused || isCancelled) {
      elements.channelHelperText.textContent = "Download what's ready so far.";
    } else if (isTimedOut) {
      elements.channelHelperText.textContent = channelLoadMessage;
    } else {
      elements.channelHelperText.textContent = safePageContext.visibleVideoCount > 0
        ? 'Transcripts will be downloaded only when available.'
        : isShortsTab
          ? 'Scroll the Shorts tab to load more Shorts, then scan again.'
          : 'Scroll the channel page to load more videos, then scan again.';
    }

    if (!hasAnyResults) {
      elements.channelSummary.hidden = true;
      elements.channelSummary.textContent = '';
      maybeRefreshCollectionLibraryStatus('channel');
      return;
    }

    elements.channelSummary.hidden = false;
    elements.channelSummary.textContent = isPaused
      ? `Scan paused. ${successCount} available transcripts can be downloaded now.`
      : isCancelled
      ? `Scan cancelled. ${successCount} available transcripts can still be downloaded.`
      : `Scan complete. ${successCount} available transcripts, ${failureCount} unavailable.`;

    maybeRefreshCollectionLibraryStatus('channel');
  }

  function renderPlaylistMode(pageContext, scanState) {
    const safePageContext = pageContext || {};
    const safeScanState = scanState || {
      status: 'idle',
      discoveredCount: safePageContext.visibleVideoCount || 0,
      queuedCount: 0,
      completedCount: 0,
      successCount: 0,
      failureCount: 0,
      currentVideo: null
    };
    const totalCount = Math.max(
      safeScanState.discoveredCount || 0,
      safePageContext.visibleVideoCount || 0
    );
    const completedCount = safeScanState.completedCount || 0;
    const successCount = safeScanState.successCount || 0;
    const failureCount = safeScanState.failureCount || 0;
    const progressPercent = totalCount > 0
      ? Math.min(100, Math.round((completedCount / totalCount) * 100))
      : 0;
    const isScanning = safeScanState.status === 'scanning';
    const isCancelled = safeScanState.status === 'cancelled';
    const isCompleted = safeScanState.status === 'completed';
    const hasCurrentVideo = Boolean(safePageContext.videoId);
    const hasAnyResults = successCount > 0 || failureCount > 0;
    const canDownloadTranscripts = successCount > 0;
    const playlistTranscriptLabel = successCount === 1 ? 'transcript' : 'transcripts';
    const canCancelPlaylist = Boolean(safeScanState.canCancel) || isScanning;
    const showProgress = totalCount > 0 || isScanning || isCompleted || hasAnyResults;
    const playlistTitle = safePageContext.playlistTitle || 'YouTube playlist';
    const scanStatusLabel = isScanning
      ? 'Scanning'
      : isCancelled
        ? 'Canceled'
      : isCompleted
        ? 'Complete'
        : 'Ready';
    const progressLabel = isScanning
      ? `Downloading ${completedCount} / ${totalCount}`
      : isCancelled
        ? 'Playlist download canceled'
      : isCompleted
        ? `Skipped ${failureCount} unavailable transcripts`
        : totalCount > 0
          ? `Found ${totalCount} videos`
          : 'Scanning playlist...';

    sidePanelState.mode = 'PLAYLIST_MODE';
    sidePanelState.playlistContext = safePageContext;
    sidePanelState.playlistScanState = safeScanState;

    elements.playlistCurrentVideoSection.hidden = !hasCurrentVideo;
    elements.btnDownloadPlaylistCurrentVideo.disabled = !hasCurrentVideo;
    elements.btnDownloadPlaylistCurrentVideo.textContent = 'Download current transcript';
    elements.playlistTitle.textContent = playlistTitle;
    elements.playlistVisibleCount.textContent = String(totalCount || 0);
    elements.playlistStatusPill.textContent = scanStatusLabel;
    setStatusPillState(
      elements.playlistStatusPill,
      isScanning
        ? 'scanning'
        : isCancelled
          ? 'error'
          : 'ready'
    );
    elements.playlistProgress.hidden = !showProgress;
    elements.playlistProgressFill.style.width = `${progressPercent}%`;
    elements.playlistProgressLabel.textContent = progressLabel;
    elements.playlistCurrentVideo.textContent =
      safeScanState.currentVideo && safeScanState.currentVideo.title
        ? safeScanState.currentVideo.title
        : '';
    elements.playlistSuccessCount.textContent = `${successCount} available`;
    elements.playlistFailureCount.textContent = `${failureCount} skipped`;
    elements.btnScanPlaylist.disabled = isScanning;
    elements.btnScanPlaylist.textContent = isCompleted ? 'Scan playlist again' : 'Scan playlist';
    elements.btnDownloadPlaylistZip.hidden = !canDownloadTranscripts;
    elements.btnDownloadPlaylistZip.disabled = isScanning || !canDownloadTranscripts || sidePanelState.isPreparingZip;
    elements.bulkExportFormatPlaylist.disabled = sidePanelState.isPreparingZip;

    if (!sidePanelState.isPreparingZip) {
      const readyWord = isCancelled ? 'ready ' : '';
      elements.btnDownloadPlaylistZip.textContent =
        `Download ${successCount} ${readyWord}${playlistTranscriptLabel}`;
    }
    elements.btnCancelPlaylistOperation.hidden = !canCancelPlaylist;
    elements.btnCancelPlaylistOperation.disabled = !canCancelPlaylist;

    maybeRefreshCollectionLibraryStatus('playlist');

    if (isScanning) {
      elements.playlistHelperText.textContent = `Downloading ${completedCount} / ${totalCount}`;
      elements.playlistSummary.hidden = true;
      elements.playlistSummary.textContent = '';
      return;
    }

    if (isCancelled) {
      elements.playlistHelperText.textContent = 'Playlist download canceled';
      elements.playlistSummary.hidden = !hasAnyResults;
      elements.playlistSummary.textContent = hasAnyResults
        ? `Playlist download canceled. ${successCount} available transcripts, ${failureCount} skipped.`
        : '';
      if (hasAnyResults) {
        maybeRefreshCollectionLibraryStatus('playlist');
      }
      return;
    }

    elements.playlistHelperText.textContent = totalCount > 0
      ? `Found ${totalCount} videos. Missing transcripts will be listed in the ZIP report.`
      : 'Scan the playlist to download available transcripts.';

    if (!hasAnyResults) {
      elements.playlistSummary.hidden = true;
      elements.playlistSummary.textContent = '';
      maybeRefreshCollectionLibraryStatus('playlist');
      return;
    }

    elements.playlistSummary.hidden = false;
    elements.playlistSummary.textContent =
      `Playlist scan complete. ${successCount} available transcripts, ${failureCount} skipped.`;

    maybeRefreshCollectionLibraryStatus('playlist');
  }

  async function loadTranscriptState(options = {}) {
    // Guard the whole load so a thrown error can never leave the panel frozen on
    // "Loading". Without this, an unhandled rejection kills the state-refresh
    // retry loop and the panel sits on the loading state forever with no error.
    try {
      return await loadTranscriptStateInner(options);
    } catch (error) {
      const loadId = options.loadId || activeLoadId;
      const refreshContext = {
        tabId: options.expectedTabId || currentTabId,
        videoId: options.expectedVideoId || sidePanelState.videoId
      };

      // Ignore stale loads whose result we no longer care about.
      if (options.loadId && loadId !== activeLoadId) {
        return undefined;
      }

      if (options.preserveState && canPreserveLoadedTranscript(refreshContext)) {
        reportSidePanelError(
          'sidepanel:transcript-refresh',
          error && error.message ? error.message : 'Background transcript refresh failed'
        );
        return undefined;
      }

      clearStateRefreshTimer();

      if (elements.errorMessage) {
        elements.errorMessage.textContent =
          'ScribeDock hit an error while loading. Try reloading the YouTube tab.' +
          (error && error.message ? ' (' + error.message + ')' : '');
      }

      showState('error');
      return undefined;
    }
  }

  async function loadTranscriptStateInner(options = {}) {
    const loadId = options.loadId || activeLoadId + 1;
    const expectedTabId = options.expectedTabId || currentTabId;
    const expectedVideoId = options.expectedVideoId || sidePanelState.videoId;
    let loadContext = {
      tabId: expectedTabId,
      videoId: expectedVideoId || null,
      pageKey: activeLoadContext.pageKey || ''
    };

    if (!options.loadId) {
      activeLoadId = loadId;
      activeLoadContext = loadContext;
      loadStartedAt = Date.now();
      contentAliveForLoad = false;
      lastRenderedSignature = '';
    }

    if (!options.preserveState) {
      showState('loading');
    }

    const tab = await getActiveTab();
    const pageSupport = window.YTTranscriptPageSupport;

    if (loadId !== activeLoadId) return;

    if (expectedTabId && (!tab || tab.id !== expectedTabId)) {
      return;
    }

    if (!tab || !tab.url || !pageSupport) {
      renderNotYouTubeState();
      return;
    }

    currentTabId = tab.id;
    const urlContext = pageSupport.getPageContextFromUrl(tab.url);
    const tabVideoId = getVideoIdFromTab(tab);
    loadContext = {
      tabId: tab.id,
      videoId: urlContext.mode === 'VIDEO_MODE' ? tabVideoId : null,
      pageKey: getPageKeyFromTabContext(tab, urlContext)
    };

    if (!options.loadId) {
      activeLoadContext = loadContext;
    }

    if (urlContext.mode === 'CHANNEL_MODE') {
      const pageContext = await getPageContextFromTab(tab.id);

      if (loadId !== activeLoadId || !isCurrentLoadContext(loadContext)) return;

      if (!pageContext || pageContext.mode !== 'CHANNEL_MODE') {
        // A dropped message (content script still booting, SPA navigation in
        // flight) is usually transient; keep the channel shell up and retry
        // until the deadline instead of failing on the first miss.
        renderChannelMode(buildLoadingChannelContext(tab, urlContext), null);
        showState('channel');
        scheduleStateRefresh(loadId, loadContext, {
          failureMessage: 'Could not connect to this YouTube channel page. Please refresh.'
        });
        return;
      }

      if (!isCurrentChannelContext(pageContext, tab)) {
        renderLanguageControl([], -1, 'auto', '');
        renderChannelMode(buildLoadingChannelContext(tab, urlContext), null);
        showState('channel');
        scheduleChannelStateRefresh(loadId, loadContext);
        return;
      }

      const scanState = await getChannelScanStateFromTab(tab.id);

      if (loadId !== activeLoadId || !isCurrentLoadContext(loadContext)) return;

      renderLanguageControl([], -1, 'auto', '');
      renderChannelMode(pageContext, isCurrentChannelScanState(scanState, tab) ? scanState : null);
      showState('channel');

      if (pageContext.channelLoadStatus === 'settling') {
        scheduleChannelStateRefresh(loadId, loadContext);
      } else {
        clearStateRefreshTimer();
      }

      return;
    }

    if (urlContext.mode === 'PLAYLIST_MODE') {
      const pageContext = await getPageContextFromTab(tab.id);

      if (loadId !== activeLoadId || !isCurrentLoadContext(loadContext)) return;

      if (!pageContext || pageContext.mode !== 'PLAYLIST_MODE') {
        // Transient miss (content script booting / SPA navigation): retry
        // until the deadline instead of failing on the first dropped message.
        scheduleStateRefresh(loadId, loadContext, {
          failureMessage: 'Could not connect to this YouTube playlist page. Please refresh.'
        });
        return;
      }

      const scanState = await getPlaylistScanStateFromTab(tab.id);

      if (loadId !== activeLoadId || !isCurrentLoadContext(loadContext)) return;

      renderLanguageControl([], -1, 'auto', '');
      renderPlaylistMode(pageContext, scanState);
      showState('playlist');

      if (scanState && scanState.status === 'scanning') {
        scheduleChannelStateRefresh(loadId, loadContext);
      } else {
        clearStateRefreshTimer();
      }

      return;
    }

    if (urlContext.mode !== 'VIDEO_MODE') {
      resetVideoReaderState(null);
      sidePanelState.mode = urlContext.mode;
      showState('not-youtube');
      return;
    }

    sidePanelState.mode = 'VIDEO_MODE';

    if (!sidePanelState.videoId || sidePanelState.videoId !== tabVideoId) {
      renderVideoLoading(tabVideoId);
    }

    const state = await getTranscriptStateFromTab(tab.id);

    if (loadId !== activeLoadId || !isCurrentLoadContext(loadContext)) return;

    if (state) {
      contentAliveForLoad = true;
    }

    if (!state) {
      // Content script might be between YouTube lifecycle states. A transient
      // miss during a background refresh is harmless when good rows are already
      // on screen, so keep them and retry quietly.
      if (options.preserveState && canPreserveLoadedTranscript(loadContext)) {
        scheduleStateRefresh(loadId, loadContext);
        return;
      }

      // On a fresh load a null response is usually the content script still
      // booting (tab mid-load, SPA navigation, service worker restart). Keep
      // the loading state and retry until the deadline; only report a
      // connection error if the page never answers.
      elements.status.textContent = 'Connecting to the YouTube page...';
      showState('loading');
      scheduleStateRefresh(loadId, loadContext, {
        failureMessage: 'Could not connect to YouTube page. Please refresh.'
      });
      return;
    }

    if (state.videoId !== tabVideoId) {
      handleStaleTranscriptState(loadId, loadContext);
      return;
    }

    if (
      (expectedVideoId && state.videoId !== expectedVideoId) ||
      (sidePanelState.videoId && state.videoId !== sidePanelState.videoId)
    ) {
      handleStaleTranscriptState(loadId, loadContext);
      return;
    }

    if (
      options.preserveState &&
      canPreserveLoadedTranscript(loadContext) &&
      !(state.status === 'loaded' && state.rows && state.rows.length > 0)
    ) {
      // Same-video refreshes can briefly report checking/loading (and YouTube
      // occasionally reports a transient fetch error) after the transcript was
      // already loaded. The last known-good transcript remains authoritative.
      if (state.status === 'loading' || state.status === 'checking' || !state.status) {
        scheduleStateRefresh(loadId, loadContext, { contentAlive: true });
      } else {
        clearStateRefreshTimer();
      }
      return;
    }

    if (!state.videoTitle && state.status === 'loading') {
      elements.status.textContent = 'Loading transcript...';
      showState('loading');
      scheduleStateRefresh(loadId, loadContext, { contentAlive: true });
      return;
    }

    sidePanelState.videoId = state.videoId || tabVideoId;
    sidePanelState.videoUrl = state.videoUrl || (sidePanelState.videoId ? `https://www.youtube.com/watch?v=${sidePanelState.videoId}` : '');
    sidePanelState.title = state.videoTitle || 'Unknown video';
    sidePanelState.channel = state.channelName || '';
    sidePanelState.languageCode = state.languageCode || '';
    sidePanelState.source = state.source || '';
    sidePanelState.selectedTrackIndex = Number.isInteger(state.selectedTrackIndex)
      ? state.selectedTrackIndex
      : -1;
    sidePanelState.selectionMode = state.selectionMode === 'preferred'
      ? 'preferred'
      : 'auto';
    sidePanelState.languageNotice = state.languageNotice || '';

    elements.title.textContent = sidePanelState.title;
    elements.channel.textContent = sidePanelState.channel;
    renderLanguageControl(
      state.tracks,
      sidePanelState.selectedTrackIndex,
      sidePanelState.selectionMode,
      sidePanelState.languageNotice
    );

    if (state.status === 'unavailable') {
      clearStateRefreshTimer();
      elements.status.textContent = 'No transcript available';
      elements.noTranscriptMessage.textContent = state.error || 'This video does not expose a transcript right now.';
      showState('no-transcript');
    } else if (state.status === 'error') {
      clearStateRefreshTimer();
      elements.errorMessage.textContent = state.error || 'Failed to load transcript.';
      showState('error');
    } else if (state.status === 'loaded' && state.rows && state.rows.length > 0) {
      clearStateRefreshTimer();
      sidePanelState.rows = state.rows;
      const selectedTrack = state.tracks && state.tracks[sidePanelState.selectedTrackIndex];
      const trackLabel = state.captionLabel || getTrackLabel(selectedTrack);
      sidePanelState.captionLabel = trackLabel;
      elements.status.textContent = 'Transcript: ' + trackLabel;
      const renderSignature = buildRenderSignature(sidePanelState.rows, elements.searchInput.value);

      if (renderSignature !== lastRenderedSignature) {
        renderRows(sidePanelState.rows, elements.searchInput.value);
        lastRenderedSignature = renderSignature;
      }

      showState('loaded');
      startPolling();
    } else {
      elements.status.textContent = state.status === 'loading' ? 'Loading transcript...' : 'Checking...';
      showState('loading');
      scheduleStateRefresh(loadId, loadContext, { contentAlive: true });
    }
  }

  elements.searchInput.addEventListener('input', (e) => {
    renderRows(sidePanelState.rows, e.target.value);
    lastRenderedSignature = buildRenderSignature(sidePanelState.rows, e.target.value);
  });

  elements.channelAvatar.addEventListener('load', showChannelAvatarImage);
  elements.channelAvatar.addEventListener('error', showChannelAvatarFallback);

  elements.languageTrigger.addEventListener('click', () => {
    if (isLanguageMenuOpen) {
      closeLanguageMenu({ restoreFocus: true });
      return;
    }

    openLanguageMenu();
  });

  elements.languageTrigger.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      openLanguageMenu({ focus: 'first' });
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      openLanguageMenu({ focus: 'last' });
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (isLanguageMenuOpen) {
        closeLanguageMenu({ restoreFocus: true });
      } else {
        openLanguageMenu();
      }
    }
  });

  elements.languageMenu.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      focusLanguageOption((focusedLanguageOptionIndex + 1) % languageOptions.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      focusLanguageOption(
        focusedLanguageOptionIndex <= 0
          ? languageOptions.length - 1
          : focusedLanguageOptionIndex - 1
      );
    } else if (event.key === 'Home') {
      event.preventDefault();
      focusLanguageOption(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      focusLanguageOption(languageOptions.length - 1);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      closeLanguageMenu({ restoreFocus: true });
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      const focusedOption = languageOptions[focusedLanguageOptionIndex];

      if (focusedOption) {
        applyLanguageSelection(focusedOption.value);
      }
    }
  });

  document.addEventListener('click', (event) => {
    if (!isLanguageMenuOpen || !elements.languageControl.contains(event.target)) {
      if (isLanguageMenuOpen) {
        closeLanguageMenu();
      }
    }
  });

  if (elements.libraryStatusPill) {
    elements.libraryStatusPill.addEventListener('click', (event) => {
      if (elements.libraryStatusPill.getAttribute('aria-disabled') === 'true') {
        return;
      }

      event.stopPropagation();
      openSavedLibraryItemFromPill();
    });

    elements.libraryStatusPill.addEventListener('keydown', (event) => {
      if (elements.libraryStatusPill.getAttribute('aria-disabled') === 'true') {
        return;
      }

      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        openSavedLibraryItemFromPill();
      }
    });
  }

  window.addEventListener('resize', positionLanguageMenu);

  elements.transcriptContainer.addEventListener('scroll', () => {
    if (sidePanelState.status !== 'loaded' || isProgrammaticScroll) return;
    setAutoScrollEnabled(false);
  });

  ['wheel', 'touchmove'].forEach(eventName => {
    elements.transcriptContainer.addEventListener(eventName, () => {
      isProgrammaticScroll = false;
    }, { passive: true });
  });

  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'f') {
      e.preventDefault();
      elements.searchInput.focus();
    }
  });

  elements.btnCopy.addEventListener('click', async () => {
    if (!sidePanelState.rows.length) return;
    const text = window.YTTranscriptExport.buildPlainTextTranscript(elements.title.textContent, '', sidePanelState.rows);
    try {
      await navigator.clipboard.writeText(text);
      const originalText = elements.btnCopy.textContent;
      elements.btnCopy.textContent = 'Copied!';
      setTimeout(() => { elements.btnCopy.textContent = originalText; }, 2000);
    } catch (err) {
      console.error('Copy failed', err);
    }
  });

  function exportTxtTranscriptFromState(state, fallbackTitle = 'transcript') {
    const safeState = state || {};
    const rows = Array.isArray(safeState.rows) ? safeState.rows : [];

    if (!rows.length) return false;

    const title = safeState.videoTitle || fallbackTitle || 'transcript';
    const exportHelpers = window.YTTranscriptExport;
    const text = exportHelpers.buildPlainTextTranscript(title, safeState.videoUrl || '', rows);
    const filename = exportHelpers.createSafeFileName(title, 'txt');
    const didDownload = exportHelpers.downloadTextFile(filename, text, document);

    if (didDownload) {
      recordSuccessfulDownloadForSupportNudge();
      recordSuccessfulLibrarySave(safeState, { format: 'txt' });
    }

    return Boolean(didDownload);
  }

  function buildCurrentExportState() {
    return {
      videoTitle: sidePanelState.title || elements.title.textContent || 'transcript',
      videoId: sidePanelState.videoId || '',
      videoUrl: sidePanelState.videoUrl || (sidePanelState.videoId ? `https://www.youtube.com/watch?v=${sidePanelState.videoId}` : ''),
      channelName: sidePanelState.channel || '',
      captionLabel: sidePanelState.captionLabel || '',
      languageCode: sidePanelState.languageCode || '',
      thumbnailUrl: buildYouTubeThumbnailUrl(sidePanelState.videoId),
      source: sidePanelState.source || '',
      rows: sidePanelState.rows
    };
  }

  function exportTxtTranscript() {
    closeExportMenu();
    exportTxtTranscriptFromState(buildCurrentExportState());
  }

  function exportMarkdownTranscript() {
    const safeState = buildCurrentExportState();
    const rows = Array.isArray(safeState.rows) ? safeState.rows : [];

    closeExportMenu();
    if (!rows.length) return;

    const title = safeState.videoTitle || 'transcript';
    const exportHelpers = window.YTTranscriptExport;
    const markdown = exportHelpers.buildMarkdownTranscript(title, safeState.videoUrl || '', rows);

    const didDownload = exportHelpers.downloadTextFile(
      exportHelpers.createSafeFileName(title, 'md'),
      markdown,
      document
    );

    if (didDownload) {
      recordSuccessfulDownloadForSupportNudge();
      recordSuccessfulLibrarySave(safeState, { format: 'md' });
    }
  }

  function exportJsonTranscript() {
    const safeState = buildCurrentExportState();
    const rows = Array.isArray(safeState.rows) ? safeState.rows : [];

    closeExportMenu();
    if (!rows.length) return;

    const title = safeState.videoTitle || 'transcript';
    const exportHelpers = window.YTTranscriptExport;
    const json = exportHelpers.buildJsonTranscriptExport({
      title,
      videoId: safeState.videoId || '',
      url: safeState.videoUrl || '',
      channel: safeState.channelName || '',
      languageLabel: safeState.captionLabel || '',
      languageCode: safeState.languageCode || '',
      source: safeState.source || '',
      exportedAt: new Date().toISOString(),
      rows
    });

    const didDownload = exportHelpers.downloadTextFile(
      exportHelpers.createSafeFileName(title, 'json'),
      json,
      document,
      'application/json;charset=utf-8'
    );

    if (didDownload) {
      recordSuccessfulDownloadForSupportNudge();
      recordSuccessfulLibrarySave(safeState, { format: 'json' });
    }
  }

  elements.btnExportToggle.addEventListener('click', toggleExportMenu);

  elements.btnExportToggle.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      openExportMenu({ focus: 'first' });
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      openExportMenu({ focus: 'last' });
    } else if (event.key === 'Escape' && isExportMenuOpen) {
      event.preventDefault();
      closeExportMenu({ restoreFocus: true });
    }
  });

  elements.exportMenu.addEventListener('keydown', (event) => {
    const menuItems = getExportMenuItems();
    const currentIndex = menuItems.indexOf(document.activeElement);

    if (menuItems.length === 0) {
      return;
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      focusExportMenuItem(currentIndex >= 0 ? (currentIndex + 1) % menuItems.length : 0);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      focusExportMenuItem(currentIndex <= 0 ? menuItems.length - 1 : currentIndex - 1);
    } else if (event.key === 'Home') {
      event.preventDefault();
      focusExportMenuItem(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      focusExportMenuItem(menuItems.length - 1);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      closeExportMenu({ restoreFocus: true });
    }
  });

  elements.exportMenuWrap.addEventListener('focusout', (event) => {
    if (
      isExportMenuOpen &&
      elements.exportMenuWrap &&
      !elements.exportMenuWrap.contains(event.relatedTarget)
    ) {
      closeExportMenu();
    }
  });

  elements.btnDownloadTxt.addEventListener('click', () => {
    exportTxtTranscript();
  });

  elements.btnDownloadMd.addEventListener('click', () => {
    exportMarkdownTranscript();
  });

  elements.btnDownloadJson.addEventListener('click', () => {
    exportJsonTranscript();
  });

  function wireBulkFormatMenu(mode) {
    const bulkElements = getBulkFormatElements(mode);

    if (!bulkElements.trigger || !bulkElements.menu) {
      return;
    }

    bulkElements.trigger.addEventListener('click', () => {
      toggleBulkFormatMenu(mode);
    });

    bulkElements.trigger.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        openBulkFormatMenu(mode);
      } else if (event.key === 'Escape' && openBulkFormatMenuMode === mode) {
        event.preventDefault();
        closeBulkFormatMenu({ restoreFocus: true });
      }
    });

    bulkElements.menu.addEventListener('click', (event) => {
      const item = event.target && event.target.closest
        ? event.target.closest('.bulk-format-menu-item')
        : null;

      if (!item) {
        return;
      }

      setBulkExportFormat(mode, item.dataset.format || 'txt');
      closeBulkFormatMenu({ restoreFocus: true });
    });

    bulkElements.menu.addEventListener('keydown', (event) => {
      const items = Array.from(bulkElements.menu.querySelectorAll('.bulk-format-menu-item'));
      const currentIndex = items.indexOf(document.activeElement);

      if (event.key === 'Escape') {
        event.preventDefault();
        closeBulkFormatMenu({ restoreFocus: true });
      } else if (event.key === 'ArrowDown') {
        event.preventDefault();
        items[(currentIndex + 1) % items.length].focus();
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        items[currentIndex <= 0 ? items.length - 1 : currentIndex - 1].focus();
      }
    });
  }

  wireBulkFormatMenu('channel');
  wireBulkFormatMenu('playlist');

  document.addEventListener('click', (event) => {
    if (
      isExportMenuOpen &&
      elements.exportMenuWrap &&
      !elements.exportMenuWrap.contains(event.target)
    ) {
      closeExportMenu();
    }

    if (openBulkFormatMenuMode) {
      const bulkElements = getBulkFormatElements(openBulkFormatMenuMode);
      const wrap = bulkElements.trigger
        ? bulkElements.trigger.closest('.bulk-format-menu-wrap')
        : null;

      if (wrap && !wrap.contains(event.target)) {
        closeBulkFormatMenu();
      }
    }
  });

  async function downloadCurrentPlaylistVideoTranscript() {
    const originalText = elements.btnDownloadPlaylistCurrentVideo.textContent;

    elements.btnDownloadPlaylistCurrentVideo.disabled = true;
    elements.btnDownloadPlaylistCurrentVideo.textContent = 'Preparing...';

    try {
      const state = await getTranscriptStateFromTab();

      if (state && state.status === 'loaded' && exportTxtTranscriptFromState(state, state.videoTitle)) {
        elements.playlistHelperText.textContent = 'Current video transcript downloaded.';
        return;
      }

      if (state && state.status === 'unavailable') {
        elements.playlistHelperText.textContent = 'This video does not expose a transcript right now.';
        return;
      }

      elements.playlistHelperText.textContent = 'Current video transcript is still loading. Try again in a moment.';
    } finally {
      elements.btnDownloadPlaylistCurrentVideo.disabled = false;
      elements.btnDownloadPlaylistCurrentVideo.textContent = originalText;
    }
  }

  elements.btnDownloadPlaylistCurrentVideo.addEventListener('click', () => {
    downloadCurrentPlaylistVideoTranscript();
  });

  elements.btnScanVisibleVideos.addEventListener('click', async () => {
    await sendMessageToTab({ type: 'SCAN_CHANNEL_TRANSCRIPTS' });
    loadTranscriptState();
  });

  elements.btnPauseChannelScan.addEventListener('click', async () => {
    await sendMessageToTab({ type: 'PAUSE_CHANNEL_SCAN' });
    loadTranscriptState();
  });

  elements.btnResumeChannelScan.addEventListener('click', async () => {
    await sendMessageToTab({ type: 'RESUME_CHANNEL_SCAN' });
    loadTranscriptState();
  });

  elements.btnCancelChannelScan.addEventListener('click', async () => {
    await sendMessageToTab({ type: 'CANCEL_CHANNEL_SCAN' });
    loadTranscriptState();
  });

  function getBulkExportFormat(mode) {
    const element = mode === 'channel'
      ? elements.bulkExportFormatChannel
      : elements.bulkExportFormatPlaylist;
    const value = element && element.dataset ? element.dataset.format : 'txt';

    return value === 'md' || value === 'json' ? value : 'txt';
  }

  function showZipDownloadError(targetElement, error) {
    const message = error && error.message ? error.message : String(error || 'ZIP download failed.');

    if (targetElement) {
      targetElement.textContent = message;
    }

    console.error('ZIP download failed', error);
  }

  function createBulkZipParts(exportHelpers, successfulVideos) {
    if (exportHelpers && typeof exportHelpers.createBulkZipParts === 'function') {
      return exportHelpers.createBulkZipParts(successfulVideos, BULK_ZIP_TRANSCRIPTS_PER_PART);
    }

    return [successfulVideos];
  }

  // Fetches the transcript rows for one ZIP part and re-attaches them to the
  // part's metadata entries. The ZIP flows page through successes like this so
  // a big channel never travels through a single runtime message (Chrome caps
  // message size and the giant clones crashed the extension).
  async function attachRowsToZipPart(messageType, partVideos, offset) {
    // Paged parts carry up to 100 full transcripts, so serialization can
    // legitimately outlast the default message timeout on big channels.
    const partData = await sendMessageToTab(
      { type: messageType, offset, limit: partVideos.length },
      currentTabId,
      ZIP_PART_MESSAGE_TIMEOUT_MS
    );
    const rowsByVideoId = {};

    if (!partData || !Array.isArray(partData.successes)) {
      // Continuing with a null part would silently write empty transcript
      // files into the ZIP; fail the export instead so the user can retry.
      throw new Error('Lost connection to the YouTube tab while collecting transcripts. Please try again.');
    }

    (partData && Array.isArray(partData.successes) ? partData.successes : []).forEach((video) => {
      if (video && video.videoId) {
        rowsByVideoId[video.videoId] = Array.isArray(video.rows) ? video.rows : [];
      }
    });

    return partVideos.map((video) => ({
      ...video,
      rows: rowsByVideoId[video.videoId] || []
    }));
  }

  // Reads all Library items WITHOUT transcript bodies for status/count work.
  // Falls back to getAllItems on older stores that predate the summary reader.
  function getLibraryItemSummaries(store) {
    const safeStore = store || getLibraryStore();

    if (!safeStore) {
      return Promise.resolve([]);
    }

    if (typeof safeStore.getAllItemSummaries === 'function') {
      return safeStore.getAllItemSummaries().catch(() => []);
    }

    return safeStore.getAllItems().catch(() => []);
  }

  // Reads the saved-video id set from the Library so playlist/channel flows can
  // tell how many scanned transcripts are saved vs. unsaved.
  function getSavedVideoIdSet() {
    const store = getLibraryStore();
    const statusApi = window.YTTranscriptLibraryStatus;

    if (!store || !statusApi || typeof statusApi.buildSavedVideoIdSet !== 'function') {
      return Promise.resolve({});
    }

    return getLibraryItemSummaries(store)
      .then((items) => statusApi.buildSavedVideoIdSet(items))
      .catch(() => ({}));
  }

  // Given a fetched exportData, split its successes into already-saved vs new.
  function splitExportSuccessesBySaved(exportData) {
    const successes = exportData && Array.isArray(exportData.successes)
      ? exportData.successes
      : [];

    return getSavedVideoIdSet().then((savedSet) => {
      const newVideos = [];
      const savedVideos = [];

      successes.forEach((video) => {
        if (video && video.videoId && savedSet[video.videoId]) {
          savedVideos.push(video);
        } else {
          newVideos.push(video);
        }
      });

      return {
        total: successes.length,
        savedCount: savedVideos.length,
        newCount: newVideos.length,
        newVideos,
        savedVideos
      };
    });
  }

  // Tracks the last-rendered collection-status signature per mode so we only
  // re-query the tab when the scan results actually change (renders are frequent).
  const collectionStatusSignatures = { channel: '', playlist: '' };

  function resetCollectionLibraryStatusSignatures() {
    collectionStatusSignatures.channel = '';
    collectionStatusSignatures.playlist = '';
  }

  function refreshVisibleCollectionLibraryStatus() {
    if (sidePanelState.mode === 'CHANNEL_MODE') {
      refreshCollectionLibraryStatus('channel');
    } else if (sidePanelState.mode === 'PLAYLIST_MODE') {
      refreshCollectionLibraryStatus('playlist');
    }
  }

  function hideCollectionLibraryStatus(mode) {
    const isChannel = mode === 'channel';
    const statusEl = isChannel ? elements.channelLibraryStatus : elements.playlistLibraryStatus;

    collectionStatusSignatures[mode] = '';

    if (statusEl) {
      statusEl.hidden = true;
      statusEl.textContent = '';
    }
  }

  function getSourceItemIdForMode(mode) {
    const identity = window.YTTranscriptLibraryIdentity;

    if (!identity) {
      return '';
    }

    if (mode === 'playlist') {
      const context = sidePanelState.playlistContext || {};

      return typeof identity.buildPlaylistItemId === 'function'
        ? identity.buildPlaylistItemId(context.playlistId || '')
        : context.playlistId
          ? `playlist:${context.playlistId}`
          : '';
    }

    if (mode === 'channel') {
      const context = sidePanelState.channelContext || {};

      return typeof identity.buildChannelItemId === 'function'
        ? identity.buildChannelItemId(
            context.channelIdFromUrl || context.channelId || '',
            context.channelHandleFromUrl || context.channelHandle || ''
          )
        : '';
    }

    return '';
  }

  function countLinkedSourceChildren(mode, sourceId, sourceItem, allItems) {
    const items = Array.isArray(allItems) ? allItems : [];
    const directCount = items.filter((item) => {
      if (!item || item.id === sourceId) {
        return false;
      }

      if (mode === 'channel') {
        return item.channelItemId === sourceId;
      }

      if (mode === 'playlist') {
        return item.playlistItemId === sourceId;
      }

      return false;
    }).length;
    const childIds = sourceItem && Array.isArray(sourceItem.childVideoIds)
      ? sourceItem.childVideoIds.length
      : 0;
    const savedVideoCount = Number(sourceItem && sourceItem.savedVideoCount) || 0;

    return Math.max(directCount, childIds, savedVideoCount);
  }

  function findLibraryItemById(items, itemId) {
    return (Array.isArray(items) ? items : []).find((item) => item && item.id === itemId) || null;
  }

  function buildSourceLibraryStatusCopy(mode, sourceId, sourceItem, allItems, split) {
    const safeSplit = split || {};
    const savedCount = Number(safeSplit.savedCount) || 0;
    const newCount = Number(safeSplit.newCount) || 0;
    let childCount;
    let savedDate;
    let parts;

    if (!sourceId) {
      return '';
    }

    if (sourceItem) {
      childCount = countLinkedSourceChildren(mode, sourceId, sourceItem, allItems);
      savedDate = formatSavedDate(sourceItem.lastSavedAt);
      parts = ['In Library'];

      if (childCount > 0) {
        parts.push(childCount + ' saved');
      }

      if (savedDate) {
        parts.push('Last downloaded ' + savedDate);
      }

      return parts.join(' \u00b7 ');
    }

    if (savedCount > 0) {
      return (newCount > 0 ? 'Partial Library' : 'In Library') + ' \u00b7 ' + savedCount + ' saved';
    }

    return 'Not in Library';
  }

  // Scan states whose progress ticks must NOT trigger a Library re-read. While
  // a scan is running it fires a state-change message per completed video, and
  // each refresh reads the entire Library into the side panel. On a large
  // Library that repeated full read is what OOM-crashed the extension mid-scan,
  // so we defer the status refresh until the scan settles (completed / paused /
  // cancelled / idle), where it runs exactly once.
  const IN_PROGRESS_SCAN_STATUSES = { scanning: true, pausing: true, settling: true };

  // Refreshes the source-level Library status at most once per distinct scan
  // result. It still shows Not/In Library before a scan has produced ZIP data.
  function maybeRefreshCollectionLibraryStatus(mode) {
    if (sidePanelState.isPreparingZip) {
      return;
    }

    const isChannel = mode === 'channel';
    const zipButton = isChannel ? elements.btnDownloadChannelZip : elements.btnDownloadPlaylistZip;
    const scanState = isChannel ? sidePanelState.channelScanState : sidePanelState.playlistScanState;
    const sourceId = getSourceItemIdForMode(mode);
    const scanStatus = scanState && scanState.status ? scanState.status : '';

    if (!sourceId) {
      hideCollectionLibraryStatus(mode);
      return;
    }

    // Skip the whole-Library read while the scan is actively progressing; the
    // settle tick (or the ZIP finally block) refreshes the line afterwards.
    if (IN_PROGRESS_SCAN_STATUSES[scanStatus]) {
      return;
    }

    const signature = [
      mode,
      sourceId,
      zipButton && !zipButton.hidden ? zipButton.textContent || '' : 'no-zip',
      scanStatus,
      scanState && scanState.successCount ? scanState.successCount : 0,
      scanState && scanState.failureCount ? scanState.failureCount : 0
    ].join('|');

    if (collectionStatusSignatures[mode] === signature) {
      return;
    }

    collectionStatusSignatures[mode] = signature;
    refreshCollectionLibraryStatus(mode);
  }

  // Builds the quiet Library-awareness line for a playlist/channel scan result.
  // Returns '' when there is nothing useful to say (which hides the line).
  function buildCollectionStatusCopy(split) {
    if (!split || split.total === 0) {
      return '';
    }

    const total = split.total;
    const savedCount = split.savedCount;
    const newCount = split.newCount;

    if (savedCount > 0 && newCount > 0) {
      return savedCount + ' saved \u00b7 ' + newCount + ' unsaved';
    }

    if (savedCount === 0 && newCount > 0) {
      const noun = total === 1 ? 'transcript' : 'transcripts';
      return total + ' ' + noun + ' ready';
    }

    // savedCount > 0 && newCount === 0
    const noun = total === 1 ? 'transcript' : 'transcripts';
    return 'All ' + total + ' ' + noun + ' are already in Library';
  }

  // Renders the quiet saved-vs-unsaved status line for a playlist or channel.
  // The single ZIP button remains the primary download action.
  function refreshCollectionLibraryStatus(mode) {
    const isChannel = mode === 'channel';
    const statusEl = isChannel ? elements.channelLibraryStatus : elements.playlistLibraryStatus;
    const zipButton = isChannel ? elements.btnDownloadChannelZip : elements.btnDownloadPlaylistZip;
    const messageType = isChannel ? 'GET_CHANNEL_EXPORT_DATA' : 'GET_PLAYLIST_EXPORT_DATA';
    const store = getLibraryStore();
    const sourceId = getSourceItemIdForMode(mode);
    const hasZipResults = Boolean(zipButton && !zipButton.hidden);
    let splitPromise;

    if (!statusEl) {
      return Promise.resolve();
    }

    if (!sourceId || !store) {
      statusEl.hidden = true;
      statusEl.textContent = '';
      return Promise.resolve();
    }

    // metaOnly keeps this frequent status refresh cheap: it only needs video
    // ids, so the content script must not clone every transcript into the
    // response (a large channel scan used to OOM-crash the extension here).
    splitPromise = hasZipResults
      ? sendMessageToTab({ type: messageType, metaOnly: true }).then((exportData) => splitExportSuccessesBySaved(exportData))
      : Promise.resolve(null);

    return Promise.all([
      getLibraryItemSummaries(store),
      splitPromise.catch(() => null)
    ])
      .then(([items, split]) => {
        const sourceItem = findLibraryItemById(items, sourceId);
        const copy = buildSourceLibraryStatusCopy(mode, sourceId, sourceItem, items, split);

        if (!copy) {
          statusEl.hidden = true;
          statusEl.textContent = '';
          return;
        }

        statusEl.hidden = false;
        statusEl.textContent = copy;
      })
      .catch(() => {
        statusEl.hidden = true;
        statusEl.textContent = '';
      });
  }

  async function downloadChannelZip() {
    if (sidePanelState.isPreparingZip) {
      return;
    }

    const originalText = elements.btnDownloadChannelZip.textContent;
    const exportHelpers = window.YTTranscriptExport;
    const zipCtor = window.JSZip;
    const format = getBulkExportFormat('channel');

    sidePanelState.isPreparingZip = true;
    elements.btnDownloadChannelZip.disabled = true;
    elements.bulkExportFormatChannel.disabled = true;
    elements.btnDownloadChannelZip.textContent = 'Preparing ZIP...';

    try {
      // metaOnly: transcript rows are fetched per ZIP part below.
      const exportData = await sendMessageToTab({ type: 'GET_CHANNEL_EXPORT_DATA', metaOnly: true });

      if (!exportHelpers) {
        throw new Error('Export tools were not loaded. Close and reopen the side panel.');
      }

      if (typeof zipCtor !== 'function') {
        throw new Error('ZIP tools were not loaded. Close and reopen the side panel.');
      }

      if (typeof exportHelpers.downloadBlobWithChromeDownloads !== 'function') {
        throw new Error('Chrome download tools were not loaded. Close and reopen the side panel.');
      }

      if (!exportData || !Array.isArray(exportData.successes) || exportData.successes.length === 0) {
        throw new Error('No downloaded transcripts are ready for this ZIP.');
      }

      const downloadedAt = new Date().toISOString();
      const successfulVideos = exportData.successes.map((video, index) => {
        const filename = exportHelpers.createBulkTranscriptFileName(index + 1, video.title, format, true, video.videoId);

        return {
          ...video,
          index: index + 1,
          filename
        };
      });
      const zipParts = createBulkZipParts(exportHelpers, successfulVideos);
      const totalZipParts = zipParts.length;
      const channelParent = buildChannelParentRecord(exportData);

      for (let partIndex = 0; partIndex < totalZipParts; partIndex += 1) {
        const zip = new zipCtor();
        const partLabel = totalZipParts > 1 ? ` ${partIndex + 1}/${totalZipParts}` : '';

        elements.btnDownloadChannelZip.textContent = `Preparing ZIP${partLabel}...`;
        if (totalZipParts > 1) {
          elements.channelHelperText.textContent = `Preparing ZIP part ${partIndex + 1} of ${totalZipParts}.`;
        }

        const partVideos = await attachRowsToZipPart(
          'GET_CHANNEL_EXPORT_DATA',
          zipParts[partIndex],
          partIndex * BULK_ZIP_TRANSCRIPTS_PER_PART
        );

        partVideos.forEach((video) => {
          zip.file(
            video.filename,
            exportHelpers.buildBulkTranscriptFile(video, format, exportData.channelName, downloadedAt)
          );
        });
        zip.file('manifest.json', exportHelpers.buildChannelManifest({
          channelName: exportData.channelName,
          channelUrl: exportData.channelUrl,
          exportedAt: downloadedAt,
          totalDiscoveredVideos: exportData.discoveredCount,
          scanStatus: exportData.status,
          preferredTranscriptLanguage: exportData.preferredTranscriptLanguage,
          successes: partVideos,
          failures: exportData.failures
        }));
        zip.file('README.txt', exportHelpers.buildChannelReadme({
          channelName: exportData.channelName,
          channelUrl: exportData.channelUrl,
          exportedAt: downloadedAt,
          scanStatus: exportData.status,
          totalVisibleVideos: exportData.discoveredCount,
          successes: partVideos,
          failures: exportData.failures
        }));
        zip.file('failed-videos.txt', exportHelpers.buildFailedVideosReport(exportData.failures));

        const blob = await zip.generateAsync({
          type: 'blob',
          compression: 'DEFLATE'
        });

        elements.btnDownloadChannelZip.textContent = `Downloading ZIP${partLabel}...`;

        await exportHelpers.downloadBlobWithChromeDownloads(
          exportHelpers.createChannelZipFileName(
            exportData.channelName,
            exportData.channelTab,
            partIndex + 1,
            totalZipParts
          ),
          blob,
          { chromeApi: chrome, urlApi: URL }
        );

        elements.btnDownloadChannelZip.textContent = `Saving to Library${partLabel}...`;
        await recordBulkLibrarySaves(partVideos, channelParent, {
          format,
          source: 'channel',
          refresh: false
        });
      }

      recordSuccessfulDownloadForSupportNudge();
      refreshLibraryAfterSave();
    } catch (error) {
      showZipDownloadError(elements.channelHelperText, error);
    } finally {
      sidePanelState.isPreparingZip = false;
      elements.bulkExportFormatChannel.disabled = false;
      elements.btnDownloadChannelZip.disabled = false;
      elements.btnDownloadChannelZip.textContent = originalText;
      refreshCollectionLibraryStatus('channel');
    }
  }

  elements.btnDownloadChannelZip.addEventListener('click', () => {
    downloadChannelZip();
  });

  elements.btnScanPlaylist.addEventListener('click', async () => {
    await sendMessageToTab({ type: 'SCAN_PLAYLIST_TRANSCRIPTS' });
    loadTranscriptState();
  });

  elements.btnCancelPlaylistOperation.addEventListener('click', async () => {
    await sendMessageToTab({ type: 'CANCEL_PLAYLIST_OPERATION' });
    loadTranscriptState();
  });

  async function downloadPlaylistZip() {
    if (
      sidePanelState.isPreparingZip ||
      (sidePanelState.playlistScanState && sidePanelState.playlistScanState.status === 'scanning')
    ) {
      return;
    }
    const exportHelpers = window.YTTranscriptExport;
    const zipCtor = window.JSZip;
    const format = getBulkExportFormat('playlist');
    const originalText = elements.btnDownloadPlaylistZip.textContent;

    sidePanelState.isPreparingZip = true;
    elements.btnDownloadPlaylistZip.disabled = true;
    elements.bulkExportFormatPlaylist.disabled = true;
    elements.btnDownloadPlaylistZip.textContent = 'Preparing ZIP...';

    try {
      // metaOnly: transcript rows are fetched per ZIP part below.
      const exportData = await sendMessageToTab({ type: 'GET_PLAYLIST_EXPORT_DATA', metaOnly: true });

      if (!exportHelpers) {
        throw new Error('Export tools were not loaded. Close and reopen the side panel.');
      }

      if (typeof zipCtor !== 'function') {
        throw new Error('ZIP tools were not loaded. Close and reopen the side panel.');
      }

      if (typeof exportHelpers.downloadBlobWithChromeDownloads !== 'function') {
        throw new Error('Chrome download tools were not loaded. Close and reopen the side panel.');
      }

      if (!exportData || !Array.isArray(exportData.successes) || exportData.successes.length === 0) {
        throw new Error('No downloaded transcripts are ready for this ZIP.');
      }

      const downloadedAt = new Date().toISOString();
      const successfulVideos = exportData.successes.map((video, index) => {
        const filename = exportHelpers.createBulkTranscriptFileName(index + 1, video.title, format, false, video.videoId);

        return {
          ...video,
          index: index + 1,
          filename
        };
      });
      const zipParts = createBulkZipParts(exportHelpers, successfulVideos);
      const totalZipParts = zipParts.length;
      const playlistParent = buildPlaylistParentRecord(exportData);

      for (let partIndex = 0; partIndex < totalZipParts; partIndex += 1) {
        const zip = new zipCtor();
        const partLabel = totalZipParts > 1 ? ` ${partIndex + 1}/${totalZipParts}` : '';

        elements.btnDownloadPlaylistZip.textContent = `Preparing ZIP${partLabel}...`;
        if (totalZipParts > 1) {
          elements.playlistHelperText.textContent = `Preparing ZIP part ${partIndex + 1} of ${totalZipParts}.`;
        }

        const partVideos = await attachRowsToZipPart(
          'GET_PLAYLIST_EXPORT_DATA',
          zipParts[partIndex],
          partIndex * BULK_ZIP_TRANSCRIPTS_PER_PART
        );

        partVideos.forEach((video) => {
          zip.file(
            video.filename,
            exportHelpers.buildBulkTranscriptFile(video, format, exportData.playlistTitle, downloadedAt)
          );
        });
        zip.file('manifest.json', exportHelpers.buildPlaylistManifest({
          playlistTitle: exportData.playlistTitle,
          playlistUrl: exportData.playlistUrl,
          exportedAt: downloadedAt,
          totalVideosFound: exportData.discoveredCount,
          successes: partVideos,
          failures: exportData.failures
        }));
        zip.file('failed-videos.txt', exportHelpers.buildFailedVideosReport(exportData.failures));

        const blob = await zip.generateAsync({
          type: 'blob',
          compression: 'DEFLATE'
        });

        elements.btnDownloadPlaylistZip.textContent = `Downloading ZIP${partLabel}...`;

        await exportHelpers.downloadBlobWithChromeDownloads(
          exportHelpers.createPlaylistZipFileName(
            exportData.playlistTitle,
            partIndex + 1,
            totalZipParts
          ),
          blob,
          { chromeApi: chrome, urlApi: URL }
        );

        elements.btnDownloadPlaylistZip.textContent = `Saving to Library${partLabel}...`;
        await recordBulkLibrarySaves(partVideos, playlistParent, {
          format,
          source: 'playlist',
          refresh: false
        });
      }

      recordSuccessfulDownloadForSupportNudge();
      refreshLibraryAfterSave();
    } catch (error) {
      showZipDownloadError(elements.playlistHelperText, error);
    } finally {
      sidePanelState.isPreparingZip = false;
      elements.bulkExportFormatPlaylist.disabled = false;
      elements.btnDownloadPlaylistZip.disabled = false;
      elements.btnDownloadPlaylistZip.textContent = originalText;
      refreshCollectionLibraryStatus('playlist');
    }
  }

  elements.btnDownloadPlaylistZip.addEventListener('click', () => {
    downloadPlaylistZip();
  });

  elements.btnJumpCurrent.addEventListener('click', () => {
    resumeAutoScroll();
  });

  // Retry must make the content script redo detection and fetching. Simply
  // reloading panel state would re-read the same stored failure and appear to
  // do nothing at all.
  async function retryTranscriptLoad() {
    // Re-anchor the load clock before showing 'loading': the watchdog measures
    // from loadStartedAt, which still points at the failed load until
    // loadTranscriptState runs after the round trip below.
    loadStartedAt = Date.now();
    contentAliveForLoad = false;
    activeLoadId += 1;

    showState('loading');
    elements.status.textContent = 'Retrying transcript...';

    await sendMessageToTab({ type: 'RELOAD_TRANSCRIPT' }, currentTabId, RETRY_MESSAGE_TIMEOUT_MS);

    loadTranscriptState({ expectedTabId: currentTabId });
  }

  elements.btnRetry.addEventListener('click', () => {
    retryTranscriptLoad();
  });

  // Listen for active tab and navigation updates so the panel never reuses another tab's video state.
  chrome.tabs.onActivated.addListener((activeInfo) => {
    syncToActiveTab(activeInfo.tabId);
  });

  chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    const isCurrentTab = tabId === currentTabId;
    const isActiveTab = Boolean(tab && tab.active);

    if ((isCurrentTab || isActiveTab) && (changeInfo.url || changeInfo.status === 'complete')) {
      syncToActiveTab(tabId);
    }
  });

  // Also listen for messages from content script about SPA navigation or state changes
  chrome.runtime.onMessage.addListener((message, sender) => {
    if (!isMessageFromCurrentTab(sender)) {
      return;
    }

    if (message && message.type === 'VIDEO_CHANGED') {
      const senderVideoId = sender && sender.tab ? getVideoIdFromTab(sender.tab) : null;

      if (senderVideoId && message.videoId && senderVideoId !== message.videoId) {
        return;
      }

      activeLoadId += 1;
      renderVideoLoading(message.videoId);
      loadTranscriptState({
        expectedTabId: sender && sender.tab ? sender.tab.id : currentTabId,
        expectedVideoId: message.videoId
      });
      return;
    }

    if (
      message &&
      (
        message.type === 'YT_TRANSCRIPT_NAVIGATED' ||
        message.type === 'YT_TRANSCRIPT_STATE_CHANGED' ||
        message.type === 'YT_CHANNEL_SCAN_STATE_CHANGED' ||
        message.type === 'YT_PLAYLIST_SCAN_STATE_CHANGED'
      )
    ) {
      // preserveState keeps the current UI (channel scan, loaded transcript,
      // ...) on screen while the refreshed state is fetched. Without it every
      // scan progress tick flashed the single-video "Loading transcript"
      // screen, and slow ticks parked the panel there until the watchdog
      // showed a false "timed out" error.
      loadTranscriptState({
        preserveState: true,
        expectedTabId: sender && sender.tab ? sender.tab.id : currentTabId
      });
    }
  });


  // ===========================================================================
  // ScribeDock Library dashboard controller (Phase 2)
  // ===========================================================================
  const libraryUi = {
    tabNav: document.getElementById('tab-nav'),
    tabTranscript: document.getElementById('tab-transcript'),
    tabLibrary: document.getElementById('tab-library'),
    tabLibraryCount: document.getElementById('tab-library-count'),
    viewTranscript: document.getElementById('view-transcript'),
    viewLibrary: document.getElementById('view-library'),
    viewDetail: document.getElementById('view-library-detail'),
    searchInput: document.getElementById('library-search-input'),
    filters: document.getElementById('library-filters'),
    savedCount: document.getElementById('library-saved-count'),
    sortSelect: document.getElementById('library-sort-select'),
    selectToggle: document.getElementById('library-select-toggle'),
    bulkbar: document.getElementById('library-bulkbar'),
    bulkCount: document.getElementById('library-bulk-count'),
    bulkExport: document.getElementById('library-bulk-export'),
    bulkTag: document.getElementById('library-bulk-tag'),
    bulkCollection: document.getElementById('library-bulk-collection'),
    bulkDelete: document.getElementById('library-bulk-delete'),
    body: document.getElementById('library-body'),
    grid: document.getElementById('library-grid'),
    collectionsSection: document.getElementById('library-collections-section'),
    collectionsGrid: document.getElementById('library-collections-grid'),
    collectionsEmpty: document.getElementById('library-collections-empty'),
    collectionsCreate: document.getElementById('library-collections-create'),
    empty: document.getElementById('library-empty'),
    emptyText: document.getElementById('library-empty-text'),
    pagination: document.getElementById('library-pagination'),
    pagePrev: document.getElementById('library-page-prev'),
    pageInfo: document.getElementById('library-page-info'),
    pageNext: document.getElementById('library-page-next'),
    detailBack: document.getElementById('library-detail-back'),
    detailBody: document.getElementById('library-detail-body'),
    maintenanceSummary: document.getElementById('library-maintenance-summary'),
    settingsOpen: document.getElementById('library-settings-open'),
    settings: document.getElementById('library-settings'),
    settingsClose: document.getElementById('library-settings-close'),
    maintenanceBackup: document.getElementById('library-export-backup'),
    maintenanceImport: document.getElementById('library-import-backup'),
    maintenanceClear: document.getElementById('library-clear-library'),
    importFile: document.getElementById('library-import-file'),
    prompt: document.getElementById('library-prompt'),
    promptTitle: document.getElementById('library-prompt-title'),
    promptInput: document.getElementById('library-prompt-input'),
    promptOptions: document.getElementById('library-prompt-options'),
    promptCancel: document.getElementById('library-prompt-cancel'),
    promptConfirm: document.getElementById('library-prompt-confirm'),
    toast: document.getElementById('library-toast')
  };

  const libraryState = {
    activeTab: 'transcript',
    filter: 'all',
    sort: 'newest',
    query: '',
    items: [],
    collections: [],
    selectMode: false,
    selected: {},
    page: 1,
    detailItemId: '',
    // Detail view can show a single item, a channel group, or a collection.
    detailMode: 'item',
    detailGroupId: '',
    groupQuery: '',
    groupSort: 'newest',
    groupPage: 1,
    loaded: false
  };

  const LIBRARY_PAGE_SIZE = 100;

  let libraryOrganizer = null;
  let toastTimer = null;

  function getLibraryOrganizer() {
    if (libraryOrganizer) {
      return libraryOrganizer;
    }

    const store = getLibraryStore();
    const collectionsApi = window.YTTranscriptLibraryCollections;

    if (
      !store ||
      !collectionsApi ||
      typeof collectionsApi.createLibraryOrganizer !== 'function'
    ) {
      return null;
    }

    try {
      libraryOrganizer = collectionsApi.createLibraryOrganizer({ store });
    } catch (error) {
      libraryOrganizer = null;
    }

    return libraryOrganizer;
  }

  function showLibraryToast(message) {
    if (!libraryUi.toast) {
      return;
    }

    libraryUi.toast.textContent = message;
    libraryUi.toast.hidden = false;

    if (toastTimer) {
      clearTimeout(toastTimer);
    }

    toastTimer = setTimeout(() => {
      libraryUi.toast.hidden = true;
    }, 2600);
  }

  function switchTab(tab) {
    const validTab = tab === 'library' ? 'library' : 'transcript';

    libraryState.activeTab = validTab;

    const isTranscript = validTab === 'transcript';
    const isLibrary = validTab === 'library';

    if (libraryUi.viewTranscript) {
      libraryUi.viewTranscript.hidden = !isTranscript;
    }

    if (libraryUi.viewLibrary) {
      libraryUi.viewLibrary.hidden = !isLibrary;
    }

    if (!isLibrary && libraryUi.viewDetail) {
      libraryUi.viewDetail.hidden = true;
      libraryState.detailItemId = '';
    }

    [
      [libraryUi.tabTranscript, isTranscript],
      [libraryUi.tabLibrary, isLibrary]
    ].forEach(([button, active]) => {
      if (!button) {
        return;
      }

      button.classList.toggle('is-active', active);
      button.setAttribute('aria-selected', active ? 'true' : 'false');
    });

    if (isLibrary) {
      loadLibraryItems();
      renderLibraryMaintenanceSummary();
    }
  }

  // Navigates to the Library tab and reveals a specific saved card. Clears any
  // active search/filter that would hide it, scrolls it into view, and applies a
  // brief highlight. Used by the transcript header "In Library" shortcut pill.
  function showLibraryItem(itemId) {
    if (!itemId) {
      return;
    }

    switchTab('library');

    // Clear search/filter so the target is never filtered out of the grid.
    if (libraryState.query) {
      libraryState.query = '';
      if (libraryUi.searchInput) {
        libraryUi.searchInput.value = '';
      }
    }

    if (libraryState.filter !== 'all') {
      libraryState.filter = 'all';

      if (libraryUi.filters) {
        Array.prototype.forEach.call(
          libraryUi.filters.querySelectorAll('[data-library-filter]'),
          (el) => {
            const isAll = el.getAttribute('data-library-filter') === 'all';
            el.classList.toggle('is-active', isAll);
            el.setAttribute('aria-selected', isAll ? 'true' : 'false');
          }
        );
      }
    }

    // The grid may still be loading (switchTab kicks off an async reload), so
    // reveal the card once items are on screen.
    libraryReady = libraryReady
      .catch(() => {})
      .then(() => {
        const visible = getVisibleItems();
        const targetIndex = visible.findIndex((item) => item && item.id === itemId);

        if (targetIndex >= 0) {
          libraryState.page = Math.floor(targetIndex / LIBRARY_PAGE_SIZE) + 1;
        }

        renderLibraryGrid();
        highlightLibraryCard(itemId);
      })
      .catch(() => {});
  }

  let libraryHighlightTimer = null;

  function highlightLibraryCard(itemId) {
    if (!libraryUi.grid) {
      return;
    }

    const card = libraryUi.grid.querySelector(
      '[data-item-id="' + (window.CSS && CSS.escape ? CSS.escape(itemId) : itemId) + '"]'
    );

    if (!card) {
      return;
    }

    if (typeof card.scrollIntoView === 'function') {
      card.scrollIntoView({ block: 'center' });
    }

    if (libraryHighlightTimer) {
      clearTimeout(libraryHighlightTimer);
    }

    // Restart the glow if it is already highlighted.
    card.classList.remove('is-library-target');
    // Force reflow so re-adding the class replays the transition.
    void card.offsetWidth;
    card.classList.add('is-library-target');

    libraryHighlightTimer = setTimeout(() => {
      card.classList.remove('is-library-target');
      libraryHighlightTimer = null;
    }, 2500);
  }

  function formatLibraryDate(isoValue) {
    return formatSavedDate(isoValue);
  }

  function formatLibraryCardDate(isoValue) {
    const date = new Date(isoValue || '');

    if (Number.isNaN(date.getTime())) {
      return '';
    }

    try {
      return date.toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric'
      });
    } catch (error) {
      return date.toISOString().slice(5, 10);
    }
  }

  function getItemById(itemId) {
    return libraryState.items.filter((item) => item && item.id === itemId)[0] || null;
  }

  function normalizeRecoveredChannelName(value) {
    return String(value || '').trim().toLowerCase().replace(/\s+/g, ' ');
  }

  function buildRecoveredChannelItemId(channelName) {
    const value = normalizeRecoveredChannelName(channelName);
    let hash = 5381;

    for (let index = 0; index < value.length; index += 1) {
      hash = ((hash << 5) + hash) ^ value.charCodeAt(index);
    }

    return value ? 'channel:recovered-' + (hash >>> 0).toString(36) : '';
  }

  function getLibraryVideoId(item) {
    if (item && item.videoId) {
      return item.videoId;
    }

    if (item && typeof item.id === 'string' && item.id.indexOf('video:') === 0) {
      return item.id.slice('video:'.length);
    }

    return '';
  }

  // Early Library versions sometimes finished the ZIP but lost the channel
  // parent because it was queued after every child write. Downloads retain a
  // small `source: channel` record, so use that explicit evidence to restore
  // missing parents. Ordinary single-video saves are never inferred as channel
  // downloads. Existing parents are extended instead of duplicated.
  function restoreMissingChannelParents(items, store) {
    const safeItems = Array.isArray(items) ? items : [];
    const adapter = store && store.adapter;

    if (
      !adapter ||
      (typeof adapter.getAllSummaries !== 'function' && typeof adapter.getAll !== 'function')
    ) {
      return Promise.resolve(safeItems);
    }

    const readDownloads = typeof adapter.getAllSummaries === 'function'
      ? adapter.getAllSummaries.bind(adapter)
      : adapter.getAll.bind(adapter);

    return readDownloads('downloads')
      .then((downloads) => {
        const channelDownloadItemIds = {};
        const claimedItemIds = {};
        const channelsByName = {};
        const channelIds = {};
        const pendingParents = {};

        (Array.isArray(downloads) ? downloads : []).forEach((download) => {
          if (download && download.source === 'channel' && download.itemId) {
            channelDownloadItemIds[download.itemId] = true;
          }
        });

        if (Object.keys(channelDownloadItemIds).length === 0) {
          return safeItems;
        }

        safeItems.forEach((item) => {
          if (item && item.type === 'channel') {
            channelIds[item.id] = true;
            const nameKey = normalizeRecoveredChannelName(item.title);

            if (nameKey && !channelsByName[nameKey]) {
              channelsByName[nameKey] = item;
            }

            (Array.isArray(item.childVideoIds) ? item.childVideoIds : []).forEach((videoId) => {
              if (videoId) {
                claimedItemIds['video:' + videoId] = true;
              }
            });
          }
        });

        safeItems.forEach((item) => {
          if (
            item &&
            item.sourceType === 'channel' &&
            item.channelItemId &&
            channelIds[item.channelItemId]
          ) {
            claimedItemIds[item.id] = true;
          }
        });

        safeItems.forEach((item) => {
          const nameKey = normalizeRecoveredChannelName(item && item.channelName);

          if (
            !item ||
            (item.type !== 'video' && item.type !== 'short') ||
            !channelDownloadItemIds[item.id] ||
            claimedItemIds[item.id] ||
            !nameKey
          ) {
            return;
          }

          const existingChannel = channelsByName[nameKey];
          const parentId = existingChannel && existingChannel.id
            ? existingChannel.id
            : item.sourceType === 'channel' && item.channelItemId
              ? item.channelItemId
              : buildRecoveredChannelItemId(item.channelName);
          const parent = pendingParents[parentId] || Object.assign(
            {},
            existingChannel || {},
            {
              id: parentId,
              type: 'channel',
              channelKey: parentId,
              title: (existingChannel && existingChannel.title) || item.channelName,
              url: (existingChannel && existingChannel.url) || '',
              avatarUrl: (existingChannel && existingChannel.avatarUrl) || '',
              sourcePageType: 'channel',
              recoveredFromDownloads: true,
              childVideoIds: Array.isArray(existingChannel && existingChannel.childVideoIds)
                ? existingChannel.childVideoIds.slice()
                : []
            }
          );
          const videoId = getLibraryVideoId(item);

          if (videoId && parent.childVideoIds.indexOf(videoId) === -1) {
            parent.childVideoIds.push(videoId);
          }

          parent.knownVideoIds = parent.childVideoIds.slice();
          parent.savedVideoCount = parent.childVideoIds.length;
          parent.lastScannedAt = parent.lastScannedAt || item.lastSavedAt || item.firstSavedAt || '';
          pendingParents[parentId] = parent;
        });

        const parents = Object.keys(pendingParents).map((id) => pendingParents[id]);

        if (parents.length === 0) {
          return safeItems;
        }

        return Promise.all(parents.map((parent) => {
          const cleanParent = Object.assign({}, parent);
          const decorationFields = {
            tags: parent.tags,
            tagIds: parent.tagIds,
            tagList: parent.tagList,
            collectionIds: parent.collectionIds,
            collectionNames: parent.collectionNames
          };

          delete cleanParent.tags;
          delete cleanParent.tagIds;
          delete cleanParent.tagList;
          delete cleanParent.collectionIds;
          delete cleanParent.collectionNames;

          return store.saveTranscriptItem(cleanParent).then((savedParent) =>
            Object.assign(savedParent, decorationFields)
          );
        })).then(
          (savedParents) => {
            const byId = {};

            safeItems.forEach((item) => {
              if (item && item.id) {
                byId[item.id] = item;
              }
            });

            savedParents.forEach((parent) => {
              if (parent && parent.id) {
                byId[parent.id] = parent;
              }
            });

            return Object.keys(byId).map((id) => byId[id]);
          }
        );
      })
      .catch((error) => {
        reportSidePanelError(
          'sidepanel:library-channel-recovery',
          error && error.message ? error.message : 'Channel recovery failed'
        );
        return safeItems;
      });
  }

  function loadLibraryItems() {
    const store = getLibraryStore();
    const organizer = getLibraryOrganizer();
    const searchApi = window.YTTranscriptLibrarySearch;

    if (!store || !searchApi) {
      renderLibraryGrid();
      return Promise.resolve();
    }

    libraryReady = libraryReady
      .catch(() => {})
      .then(() => getLibraryItemSummaries(store))
      .then((items) => {
        const safeItems = Array.isArray(items) ? items : [];

        if (organizer && typeof organizer.decorateItems === 'function') {
          return organizer.decorateItems(safeItems);
        }

        return safeItems;
      })
      .then((decorated) => restoreMissingChannelParents(decorated, store))
      .then((decorated) => {
        libraryState.items = Array.isArray(decorated) ? decorated : [];
        libraryState.loaded = true;
        return organizer && typeof organizer.listCollections === 'function'
          ? organizer.listCollections()
          : [];
      })
      .then((collections) => {
        libraryState.collections = Array.isArray(collections) ? collections : [];
        renderLibraryGrid();
        updateLibraryTabCount();
      })
      .catch(() => {
        renderLibraryGrid();
      });

    return libraryReady;
  }

  // Called after any successful save/bulk save. Keeps the tab badge fresh, and
  // reloads the grid when the Library tab is currently on screen.
  function refreshLibraryAfterSave() {
    const store = getLibraryStore();

    if (!store) {
      return;
    }

    resetCollectionLibraryStatusSignatures();

    if (libraryState.activeTab === 'library') {
      loadLibraryItems();
      libraryReady = libraryReady
        .catch(() => {})
        .then(() => refreshVisibleCollectionLibraryStatus())
        .catch(() => {});
      return;
    }

    libraryReady = libraryReady
      .catch(() => {})
      .then(() => getLibraryItemSummaries(store))
      .then((items) => {
        libraryState.items = Array.isArray(items) ? items : [];
        updateLibraryTabCount();
        refreshVisibleCollectionLibraryStatus();
      })
      .catch(() => {});
  }

  function updateLibraryTabCount() {
    updateLibrarySavedCount();

    if (!libraryUi.tabLibraryCount) {
      return;
    }

    const count = libraryState.items.length;

    if (count > 0) {
      libraryUi.tabLibraryCount.textContent = count > 99 ? '99+' : String(count);
      libraryUi.tabLibraryCount.hidden = false;
    } else {
      libraryUi.tabLibraryCount.hidden = true;
    }
  }

  function updateLibrarySavedCount() {
    if (!libraryUi.savedCount) {
      return;
    }

    const count = libraryState.items.length;
    const searchApi = window.YTTranscriptLibrarySearch;
    const counts = searchApi && typeof searchApi.countByFilter === 'function'
      ? searchApi.countByFilter(libraryState.items)
      : { channels: 0 };
    const channelCount = Number(counts.channels) || 0;

    libraryUi.savedCount.textContent = libraryState.filter === 'channels'
      ? channelCount + ' channel' + (channelCount === 1 ? '' : 's') + ' · ' + count + ' total saved'
      : count + ' saved · ' + channelCount + ' channel' + (channelCount === 1 ? '' : 's');
  }

  // Single source of truth for refreshing the Library after any mutation
  // (tag/collection/favorite change, delete, clear, import). Reloads items from
  // the store, then re-renders the grid, counts, tab badge, empty state,
  // maintenance summary, and the open detail. loadLibraryItems() owns the
  // libraryReady chain; we append the extra UI updates to it.
  function refreshLibraryUi() {
    resetCollectionLibraryStatusSignatures();
    loadLibraryItems();

    libraryReady = libraryReady
      .catch(() => {})
      .then(() => {
        renderLibraryMaintenanceSummary();
        renderActiveDetail();
        refreshVisibleCollectionLibraryStatus();
      })
      .catch(() => {});

    return libraryReady;
  }

  // Builds a lookup of which library items belong inside a downloaded channel so
  // the top-level grid can hide them (they live under the channel card instead).
  // New saves carry sourceType/channelItemId directly; older libraries are
  // migrated on the fly by reading each channel parent's childVideoIds.
  function buildChannelChildIndex() {
    const identity = window.YTTranscriptLibraryIdentity;
    const childToChannel = {};

    // Pass 1: explicit links from newer saves.
    libraryState.items.forEach((item) => {
      if (item && item.sourceType === 'channel' && item.channelItemId) {
        childToChannel[item.id] = item.channelItemId;
      }
    });

    // Pass 2: migrate older channel children via the channel parent's stored
    // child video ids (raw 11-char ids) -> the "video:<id>" library id.
    libraryState.items.forEach((item) => {
      if (!item || item.type !== 'channel') {
        return;
      }

      const childIds = Array.isArray(item.childVideoIds) ? item.childVideoIds : [];
      childIds.forEach((rawId) => {
        const childItemId =
          identity && typeof identity.buildVideoItemId === 'function'
            ? identity.buildVideoItemId(rawId)
            : rawId
              ? 'video:' + rawId
              : '';

        // Only claim it if the item exists and is not already owned by another
        // channel (explicit links from pass 1 win).
        if (childItemId && !childToChannel[childItemId]) {
          childToChannel[childItemId] = item.id;
        }
      });
    });

    return childToChannel;
  }

  function getChannelChildIds(channelItemId) {
    const index = buildChannelChildIndex();

    return Object.keys(index).filter((childId) => index[childId] === channelItemId);
  }

  function getVisibleItems() {
    const searchApi = window.YTTranscriptLibrarySearch;

    if (!searchApi || typeof searchApi.queryLibraryItems !== 'function') {
      return libraryState.items.slice();
    }

    // Hide channel children from the top-level grid so a downloaded channel of
    // 100+ videos shows as one card, not 100 rows. Searching still surfaces
    // them so nothing becomes unfindable.
    const isSearching = Boolean(libraryState.query && libraryState.query.trim());
    let source = libraryState.items;

    if (!isSearching) {
      const childIndex = buildChannelChildIndex();
      source = libraryState.items.filter((item) => !(item && childIndex[item.id]));
    }

    return searchApi.queryLibraryItems(source, {
      filter: libraryState.filter,
      sort: libraryState.sort,
      query: libraryState.query
    });
  }

  function typeLabel(item) {
    switch (item && item.type) {
      case 'short':
        return 'Short';
      case 'playlist':
        return 'Playlist';
      case 'channel':
        return 'Channel';
      default:
        return 'Video';
    }
  }

  function joinCardBits(parts) {
    return parts.filter(Boolean).join(' \u00b7 ');
  }

  function savedTranscriptCountLabel(count) {
    const safeCount = Number(count) || 0;

    return safeCount + ' saved transcript' + (safeCount === 1 ? '' : 's');
  }

  function formatCardFormats(item) {
    if (!Array.isArray(item.formatsAvailable) || !item.formatsAvailable.length) {
      return '';
    }

    return item.formatsAvailable.map((format) => String(format).toUpperCase()).join(', ');
  }

  function buildCardMeta(item) {
    const parts = [typeLabel(item)];
    const savedDate = formatLibraryCardDate(item.lastSavedAt || item.lastScannedAt || item.firstSavedAt);

    if (savedDate) {
      parts.push(savedDate);
    }

    if (item.type === 'playlist' || item.type === 'channel') {
      parts.push(savedTranscriptCountLabel(item.savedVideoCount));
      return joinCardBits(parts);
    }

    if (item.languageLabel) {
      parts.push(item.languageLabel);
    }

    parts.push(formatCardFormats(item));

    return joinCardBits(parts);
  }

  function buildCardSub(item) {
    if (item.type === 'playlist') {
      const missing = Number(item.missingVideoCount) || 0;
      const noun = missing === 1 ? 'transcript' : 'transcripts';

      return missing > 0 ? missing + ' unsaved ' + noun + ' available' : '';
    }

    if (item.type === 'channel') {
      return '';
    }

    return '';
  }

  function createMediaSlot(item, slotClassName) {
    const isChannel = item.type === 'channel';
    const src = isChannel ? item.avatarUrl : item.thumbnailUrl;
    const slot = document.createElement('div');
    slot.className = slotClassName + (isChannel ? ' is-avatar' : '');

    if (src) {
      const img = document.createElement('img');
      img.className = 'library-card-thumb' + (isChannel ? ' is-avatar' : '');
      img.src = src;
      img.alt = '';
      img.loading = 'lazy';
      img.addEventListener('error', () => {
        const fallback = createThumbFallback(item);
        if (img.parentNode) {
          img.parentNode.replaceChild(fallback, img);
        }
      });
      slot.appendChild(img);
      return slot;
    }

    slot.appendChild(createThumbFallback(item));
    return slot;
  }

  function createThumb(item) {
    return createMediaSlot(item, 'library-card-media');
  }

  function createThumbFallback(item) {
    const fallback = document.createElement('div');
    fallback.className =
      'library-card-thumb library-card-thumb-fallback' +
      (item.type === 'channel' ? ' is-avatar' : '');
    const letter = (item.title || typeLabel(item) || '?').trim().charAt(0).toUpperCase();
    fallback.textContent = letter || '?';
    fallback.setAttribute('aria-hidden', 'true');
    return fallback;
  }

  function createActionButton(label, handler) {
    const button = document.createElement('button');
    button.className = 'library-card-btn';
    button.type = 'button';
    button.textContent = label;
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      handler();
    });
    return button;
  }

  // Renders a compact tag/collection strip for a card: at most 2 tags, then a
  // "+N" pill, then a single subtle collection pill. Returns null when empty so
  // cards without tags/collections stay clean.
  function buildCardChips(item) {
    const tags = Array.isArray(item.tags) ? item.tags : [];
    const collectionNames = Array.isArray(item.collectionNames) ? item.collectionNames : [];

    if (tags.length === 0 && collectionNames.length === 0) {
      return null;
    }

    const row = document.createElement('div');
    row.className = 'library-card-chips';

    tags.slice(0, 2).forEach((tag) => {
      const chip = document.createElement('span');
      chip.className = 'library-card-chip is-tag';
      chip.textContent = '#' + tag;
      row.appendChild(chip);
    });

    if (tags.length > 2) {
      const more = document.createElement('span');
      more.className = 'library-card-chip is-more';
      more.textContent = '+' + (tags.length - 2);
      more.title = tags.slice(2).map((tag) => '#' + tag).join(' ');
      row.appendChild(more);
    }

    if (collectionNames.length > 0) {
      const collection = document.createElement('span');
      collection.className = 'library-card-chip is-collection';
      collection.textContent = collectionNames[0];
      if (collectionNames.length > 1) {
        collection.textContent = collectionNames[0] + ' +' + (collectionNames.length - 1);
        collection.title = collectionNames.join(', ');
      }
      row.appendChild(collection);
    }

    return row;
  }

  function renderLibraryCard(item) {
    const card = document.createElement('div');
    card.className = 'library-card';
    card.setAttribute('role', 'listitem');
    card.dataset.itemId = item.id;

    if (libraryState.selected[item.id]) {
      card.classList.add('is-selected');
    }

    if (libraryState.selectMode) {
      card.classList.add('has-select');
      const selectWrap = document.createElement('div');
      selectWrap.className = 'library-card-select';
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.checked = Boolean(libraryState.selected[item.id]);
      checkbox.setAttribute('aria-label', 'Select ' + (item.title || 'item'));
      checkbox.addEventListener('click', (event) => {
        event.stopPropagation();
      });
      checkbox.addEventListener('change', () => {
        toggleSelection(item.id, checkbox.checked);
      });
      selectWrap.appendChild(checkbox);
      card.appendChild(selectWrap);
    }

    card.appendChild(createThumb(item));

    const main = document.createElement('div');
    main.className = 'library-card-main';

    const title = document.createElement('h3');
    title.className = 'library-card-title';
    title.textContent = item.title || 'Untitled';
    main.appendChild(title);

    const meta = document.createElement('div');
    meta.className = 'library-card-meta';
    meta.textContent = buildCardMeta(item);
    main.appendChild(meta);

    const sub = buildCardSub(item);
    if (sub) {
      const subEl = document.createElement('div');
      subEl.className = 'library-card-sub';
      subEl.textContent = sub;
      main.appendChild(subEl);
    }

    const chips = buildCardChips(item);
    if (chips) {
      main.appendChild(chips);
    }

    const actions = document.createElement('div');
    actions.className = 'library-card-actions';

    const favBtn = document.createElement('button');
    favBtn.className = 'library-card-fav' + (item.isFavorite ? ' is-favorite' : '');
    favBtn.type = 'button';
    favBtn.setAttribute('aria-label', item.isFavorite ? 'Remove favorite' : 'Add favorite');
    favBtn.setAttribute('aria-pressed', item.isFavorite ? 'true' : 'false');
    favBtn.textContent = item.isFavorite ? '\u2605' : '\u2606';
    favBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      toggleFavorite(item.id, !item.isFavorite);
    });
    actions.appendChild(favBtn);

    if (item.type === 'channel') {
      // A channel card opens the drill-in view of its downloaded videos.
      actions.appendChild(createActionButton('Open', () => openChannelDetail(item.id)));
    } else if (item.url) {
      actions.appendChild(createActionButton('Open', () => openItemUrl(item)));
    }

    if (item.type === 'video' || item.type === 'short') {
      actions.appendChild(createActionButton('Copy', () => copyItemTranscript(item)));
      actions.appendChild(createActionButton('Export', () => exportItemTranscript(item)));
    }

    // "Add to collection" is available on every card type so videos, playlists,
    // and channel groups can all be filed into a folder.
    actions.appendChild(
      createActionButton('Add to collection', () => promptMoveToCollection([item.id]))
    );

    actions.appendChild(createActionButton('Manage', () => openDetail(item.id)));

    main.appendChild(actions);
    card.appendChild(main);

    card.addEventListener('click', () => {
      if (libraryState.selectMode) {
        toggleSelection(item.id, !libraryState.selected[item.id]);
        renderLibraryGrid();
      } else if (item.type === 'channel') {
        openChannelDetail(item.id);
      } else {
        openDetail(item.id);
      }
    });

    return card;
  }

  // Counts how many library items belong to each collection so the folder
  // cards can show "N items".
  function countItemsByCollection() {
    const counts = {};

    libraryState.items.forEach((item) => {
      const ids = Array.isArray(item.collectionIds) ? item.collectionIds : [];
      ids.forEach((collectionId) => {
        counts[collectionId] = (counts[collectionId] || 0) + 1;
      });
    });

    return counts;
  }

  // Renders the Collections ("folders") strip above the grid. Hidden entirely
  // while searching so search results stay focused on transcripts.
  function renderCollectionsSection() {
    if (!libraryUi.collectionsSection || !libraryUi.collectionsGrid) {
      return;
    }

    const isSearching = Boolean(libraryState.query && libraryState.query.trim());
    const collections = Array.isArray(libraryState.collections)
      ? libraryState.collections
      : [];

    // Keep the section out of the way while searching or when the whole Library
    // is empty (the empty-state message covers that case).
    if (isSearching || libraryState.items.length === 0) {
      libraryUi.collectionsSection.hidden = true;
      return;
    }

    libraryUi.collectionsSection.hidden = false;
    libraryUi.collectionsGrid.textContent = '';

    if (collections.length === 0) {
      libraryUi.collectionsGrid.hidden = true;
      if (libraryUi.collectionsEmpty) {
        libraryUi.collectionsEmpty.hidden = false;
      }
      return;
    }

    libraryUi.collectionsGrid.hidden = false;
    if (libraryUi.collectionsEmpty) {
      libraryUi.collectionsEmpty.hidden = true;
    }

    const counts = countItemsByCollection();
    const fragment = document.createDocumentFragment();

    collections.forEach((collection) => {
      const card = document.createElement('button');
      card.className = 'library-collection-card';
      card.type = 'button';
      card.setAttribute('role', 'listitem');
      card.addEventListener('click', () => openCollectionDetail(collection.id));

      const icon = document.createElement('span');
      icon.className = 'library-collection-icon';
      icon.setAttribute('aria-hidden', 'true');
      icon.textContent = '📁'; // folder
      card.appendChild(icon);

      const text = document.createElement('span');
      text.className = 'library-collection-text';

      const name = document.createElement('span');
      name.className = 'library-collection-name';
      name.textContent = collection.name || 'Collection';
      text.appendChild(name);

      const count = counts[collection.id] || 0;
      const meta = document.createElement('span');
      meta.className = 'library-collection-meta';
      meta.textContent = count + ' item' + (count === 1 ? '' : 's');
      text.appendChild(meta);

      card.appendChild(text);
      fragment.appendChild(card);
    });

    libraryUi.collectionsGrid.appendChild(fragment);
  }

  function renderLibraryGrid() {
    if (!libraryUi.grid) {
      return;
    }

    updateLibrarySavedCount();
    renderCollectionsSection();

    const visible = getVisibleItems();

    libraryUi.grid.textContent = '';

    if (libraryUi.pagination) {
      libraryUi.pagination.hidden = true;
    }

    if (libraryState.items.length === 0) {
      libraryUi.empty.hidden = false;
      libraryUi.emptyText.textContent =
        'Saved transcripts appear here after you export them.';
      libraryUi.grid.hidden = true;
      return;
    }

    if (visible.length === 0) {
      libraryUi.empty.hidden = false;
      libraryUi.emptyText.textContent = 'No saved transcripts match your search or filter.';
      libraryUi.grid.hidden = true;
      return;
    }

    libraryUi.empty.hidden = true;
    libraryUi.grid.hidden = false;

    const pageCount = Math.max(1, Math.ceil(visible.length / LIBRARY_PAGE_SIZE));
    libraryState.page = Math.max(1, Math.min(libraryState.page, pageCount));
    const pageStart = (libraryState.page - 1) * LIBRARY_PAGE_SIZE;
    const pageItems = visible.slice(pageStart, pageStart + LIBRARY_PAGE_SIZE);
    const fragment = document.createDocumentFragment();
    pageItems.forEach((item) => {
      fragment.appendChild(renderLibraryCard(item));
    });
    libraryUi.grid.appendChild(fragment);

    if (libraryUi.pagination && libraryUi.pageInfo && libraryUi.pagePrev && libraryUi.pageNext) {
      const first = pageStart + 1;
      const last = Math.min(pageStart + pageItems.length, visible.length);

      libraryUi.pagination.hidden = false;
      libraryUi.pageInfo.textContent = 'Showing ' + first + '–' + last + ' of ' + visible.length;
      libraryUi.pagePrev.disabled = libraryState.page <= 1;
      libraryUi.pageNext.disabled = libraryState.page >= pageCount;
    }
  }

  function openItemUrl(item) {
    if (!item || !item.url) {
      return;
    }

    if (chrome && chrome.tabs && typeof chrome.tabs.create === 'function') {
      chrome.tabs.create({ url: item.url });
    } else {
      window.open(item.url, '_blank', 'noopener');
    }
  }

  function loadFullLibraryItem(item) {
    const store = getLibraryStore();

    if (!item || !item.id || !store || typeof store.getItem !== 'function') {
      return Promise.resolve(null);
    }

    if (item.transcriptText) {
      return Promise.resolve(item);
    }

    return store.getItem(item.id).catch(() => null);
  }

  async function copyItemTranscript(item) {
    const fullItem = await loadFullLibraryItem(item);
    const text = fullItem && fullItem.transcriptText ? fullItem.transcriptText : '';

    if (!text) {
      showLibraryToast('No transcript text stored for this item.');
      return;
    }

    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard
        .writeText(text)
        .then(() => showLibraryToast('Transcript copied.'))
        .catch(() => showLibraryToast('Copy failed.'));
    } else {
      showLibraryToast('Copy is not available here.');
    }
  }

  async function exportItemTranscript(item) {
    const exportHelpers = window.YTTranscriptExport;
    const fullItem = await loadFullLibraryItem(item);
    const text = fullItem && fullItem.transcriptText ? fullItem.transcriptText : '';

    if (!text || !exportHelpers || typeof exportHelpers.downloadTextFile !== 'function') {
      showLibraryToast('No transcript text stored for this item.');
      return;
    }

    const filename =
      typeof exportHelpers.createSafeFileName === 'function'
        ? exportHelpers.createSafeFileName(fullItem.title || 'transcript', 'txt')
        : 'transcript.txt';
    const didDownload = exportHelpers.downloadTextFile(filename, text, document);

    if (didDownload) {
      const store = getLibraryStore();

      if (store && typeof store.recordDownload === 'function') {
        libraryReady = libraryReady
          .catch(() => {})
          .then(() =>
            store.recordDownload({
              itemId: item.id,
              format: 'txt',
              filename,
              source: 'library-reexport'
            })
          )
          .catch(() => {});
      }

      showLibraryToast('Transcript exported.');
    }
  }

  function toggleFavorite(itemId, next) {
    const store = getLibraryStore();

    if (!store || typeof store.setFavorite !== 'function') {
      return;
    }

    libraryReady = libraryReady
      .catch(() => {})
      .then(() => store.setFavorite(itemId, next))
      .then(() => {
        const item = getItemById(itemId);
        if (item) {
          item.isFavorite = Boolean(next);
        }
        renderLibraryGrid();
        if (libraryState.detailItemId === itemId) {
          renderDetail(itemId);
        }
      })
      .catch(() => {});
  }

  function toggleSelection(itemId, next) {
    if (next) {
      libraryState.selected[itemId] = true;
    } else {
      delete libraryState.selected[itemId];
    }

    updateBulkbar();
  }

  function getSelectedIds() {
    return Object.keys(libraryState.selected);
  }

  function updateBulkbar() {
    if (!libraryUi.bulkbar) {
      return;
    }

    const count = getSelectedIds().length;
    libraryUi.bulkbar.hidden = !libraryState.selectMode;
    libraryUi.bulkCount.textContent = count + ' selected';
  }

  function setSelectMode(next) {
    libraryState.selectMode = Boolean(next);

    if (!libraryState.selectMode) {
      libraryState.selected = {};
    }

    if (libraryUi.selectToggle) {
      libraryUi.selectToggle.setAttribute('aria-pressed', libraryState.selectMode ? 'true' : 'false');
      libraryUi.selectToggle.textContent = libraryState.selectMode ? 'Done' : 'Select';
    }

    updateBulkbar();
    renderLibraryGrid();
  }


  // --- Detail view ---------------------------------------------------------

  function showDetailView() {
    if (libraryUi.viewLibrary) {
      libraryUi.viewLibrary.hidden = true;
    }

    if (libraryUi.viewDetail) {
      libraryUi.viewDetail.hidden = false;
    }
  }

  function openDetail(itemId) {
    libraryState.detailMode = 'item';
    libraryState.detailItemId = itemId;
    libraryState.detailGroupId = '';
    showDetailView();
    renderActiveDetail();
  }

  // Opens the drill-in view for a downloaded channel: one screen listing every
  // video saved under that channel, with its own search + sort.
  function openChannelDetail(channelItemId) {
    libraryState.detailMode = 'channel';
    libraryState.detailGroupId = channelItemId;
    libraryState.detailItemId = '';
    libraryState.groupQuery = '';
    libraryState.groupSort = 'newest';
    libraryState.groupPage = 1;
    showDetailView();
    renderActiveDetail();
  }

  // Opens a collection ("folder") detail view listing every item in it.
  function openCollectionDetail(collectionId) {
    libraryState.detailMode = 'collection';
    libraryState.detailGroupId = collectionId;
    libraryState.detailItemId = '';
    libraryState.groupQuery = '';
    libraryState.groupSort = 'newest';
    libraryState.groupPage = 1;
    showDetailView();
    renderActiveDetail();
  }

  // Re-renders whatever detail screen is currently open. Called after mutations.
  function renderActiveDetail() {
    if (libraryState.detailMode === 'channel') {
      renderChannelDetail(libraryState.detailGroupId);
    } else if (libraryState.detailMode === 'collection') {
      renderCollectionDetail(libraryState.detailGroupId);
    } else if (libraryState.detailItemId) {
      renderDetail(libraryState.detailItemId);
    }
  }

  function closeDetail() {
    libraryState.detailItemId = '';
    libraryState.detailMode = 'item';
    libraryState.detailGroupId = '';

    if (libraryUi.viewDetail) {
      libraryUi.viewDetail.hidden = true;
    }

    if (libraryUi.viewLibrary && libraryState.activeTab === 'library') {
      libraryUi.viewLibrary.hidden = false;
    }

    renderLibraryGrid();
  }

  function createDetailSection(titleText, extraClassName) {
    const section = document.createElement('div');
    section.className = 'library-detail-section' + (extraClassName ? ' ' + extraClassName : '');

    const title = document.createElement('h3');
    title.className = 'library-detail-section-title';
    title.textContent = titleText;
    section.appendChild(title);

    const body = document.createElement('div');
    body.className = 'library-detail-section-body';
    section.appendChild(body);

    return { section, body };
  }

  function appendDetailInfoRow(container, label, value) {
    if (value === '' || value === null || typeof value === 'undefined') {
      return;
    }

    const row = document.createElement('div');
    row.className = 'library-detail-info-row';

    const labelEl = document.createElement('span');
    labelEl.className = 'library-detail-info-label';
    labelEl.textContent = label;

    const valueEl = document.createElement('span');
    valueEl.className = 'library-detail-info-value';
    valueEl.textContent = value;

    row.appendChild(labelEl);
    row.appendChild(valueEl);
    container.appendChild(row);
  }

  function appendDetailControlLabel(container, text) {
    const label = document.createElement('div');
    label.className = 'library-detail-control-label';
    label.textContent = text;
    container.appendChild(label);
  }

  function renderDetail(itemId) {
    if (!libraryUi.detailBody) {
      return;
    }

    const item = getItemById(itemId);
    libraryUi.detailBody.textContent = '';

    if (!item) {
      const empty = document.createElement('p');
      empty.className = 'library-detail-meta';
      empty.id = 'library-detail-title';
      empty.textContent = 'This item is no longer in your Library.';
      libraryUi.detailBody.appendChild(empty);
      return;
    }

    const hero = document.createElement('div');
    hero.className = 'library-detail-hero';
    hero.appendChild(createMediaSlot(item, 'library-detail-media'));

    const heading = document.createElement('div');
    heading.className = 'library-detail-heading';

    const title = document.createElement('h2');
    title.className = 'library-detail-title';
    title.id = 'library-detail-title';
    title.textContent = item.title || 'Untitled';
    heading.appendChild(title);

    const summary = document.createElement('div');
    summary.className = 'library-detail-meta';
    summary.textContent = buildCardMeta(item);
    heading.appendChild(summary);

    if (item.channelName && item.type !== 'channel') {
      const channel = document.createElement('div');
      channel.className = 'library-detail-submeta';
      channel.textContent = item.channelName;
      heading.appendChild(channel);
    }

    hero.appendChild(heading);
    libraryUi.detailBody.appendChild(hero);

    const saved = createDetailSection('Saved info');
    appendDetailInfoRow(saved.body, 'Type', typeLabel(item));
    appendDetailInfoRow(
      saved.body,
      'Saved',
      formatLibraryDate(item.lastSavedAt || item.lastScannedAt || item.firstSavedAt)
    );
    if (item.type !== 'channel') {
      appendDetailInfoRow(saved.body, 'Channel', item.channelName);
    }
    appendDetailInfoRow(saved.body, 'Language', item.languageLabel);
    appendDetailInfoRow(saved.body, 'Format', formatCardFormats(item));
    if (Number(item.saveCount) > 1) {
      appendDetailInfoRow(saved.body, 'Times saved', String(item.saveCount));
    }
    if (item.type === 'playlist') {
      appendDetailInfoRow(saved.body, 'Saved videos', String(Number(item.savedVideoCount) || 0));
    }
    if (item.type === 'channel') {
      appendDetailInfoRow(saved.body, 'Saved transcripts', String(Number(item.savedVideoCount) || 0));
    }
    libraryUi.detailBody.appendChild(saved.section);

    const organization = createDetailSection('Organization');

    const favBtn = document.createElement('button');
    favBtn.className = 'library-manage-favorite' + (item.isFavorite ? ' is-favorite' : '');
    favBtn.type = 'button';
    favBtn.setAttribute('aria-pressed', item.isFavorite ? 'true' : 'false');
    favBtn.textContent = item.isFavorite ? '\u2605 Favorited' : '\u2606 Favorite';
    favBtn.addEventListener('click', () => toggleFavorite(item.id, !item.isFavorite));
    organization.body.appendChild(favBtn);

    const tagGroup = document.createElement('div');
    tagGroup.className = 'library-detail-control-group';
    appendDetailControlLabel(tagGroup, 'Tags');

    const tagRow = document.createElement('div');
    tagRow.className = 'library-chip-row';

    (Array.isArray(item.tags) ? item.tags : []).forEach((tag, index) => {
      const tagId = Array.isArray(item.tagIds) ? item.tagIds[index] : 'tag:' + tag;
      const chip = document.createElement('span');
      chip.className = 'library-chip';
      chip.textContent = '#' + tag;
      const remove = document.createElement('button');
      remove.className = 'library-chip-remove';
      remove.type = 'button';
      remove.setAttribute('aria-label', 'Remove tag ' + tag);
      remove.textContent = '\u00d7';
      remove.addEventListener('click', () => removeTagFromItem(item.id, tagId));
      chip.appendChild(remove);
      tagRow.appendChild(chip);
    });

    const addTag = document.createElement('button');
    addTag.className = 'library-chip-add';
    addTag.type = 'button';
    addTag.textContent = '+ Add tag';
    addTag.addEventListener('click', () => promptAddTag([item.id]));
    tagRow.appendChild(addTag);
    tagGroup.appendChild(tagRow);
    organization.body.appendChild(tagGroup);

    const collectionGroup = document.createElement('div');
    collectionGroup.className = 'library-detail-control-group';
    appendDetailControlLabel(collectionGroup, 'Collections');

    const colRow = document.createElement('div');
    colRow.className = 'library-chip-row';
    const itemCollectionIds = Array.isArray(item.collectionIds) ? item.collectionIds : [];

    libraryState.collections.forEach((collection) => {
      const active = itemCollectionIds.indexOf(collection.id) !== -1;
      const chip = document.createElement('button');
      chip.className = 'library-chip' + (active ? ' is-active' : '');
      chip.type = 'button';
      chip.textContent = collection.name;
      chip.setAttribute('aria-pressed', active ? 'true' : 'false');
      chip.addEventListener('click', () => {
        toggleItemCollection(item.id, collection.id, !active);
      });
      colRow.appendChild(chip);
    });

    const addCol = document.createElement('button');
    addCol.className = 'library-chip-add';
    addCol.type = 'button';
    addCol.textContent = '+ New collection';
    addCol.addEventListener('click', () => promptNewCollection([item.id]));
    colRow.appendChild(addCol);
    collectionGroup.appendChild(colRow);
    organization.body.appendChild(collectionGroup);

    libraryUi.detailBody.appendChild(organization.section);

    const danger = createDetailSection('Danger zone', 'is-danger-zone');
    const deleteBtn = document.createElement('button');
    deleteBtn.className = 'library-detail-danger-btn';
    deleteBtn.type = 'button';
    deleteBtn.textContent = 'Remove from Library';
    deleteBtn.addEventListener('click', () => deleteItems([item.id]));
    danger.body.appendChild(deleteBtn);
    libraryUi.detailBody.appendChild(danger.section);
  }

  // --- Group detail (channels + collections) -------------------------------

  // Applies the group's own search box + sort dropdown to a list of items and
  // returns the visible subset. Reuses the shared library search engine so
  // group views behave exactly like the main grid.
  function filterGroupItems(items) {
    const searchApi = window.YTTranscriptLibrarySearch;
    const safeItems = Array.isArray(items) ? items : [];

    if (!searchApi || typeof searchApi.queryLibraryItems !== 'function') {
      return safeItems.slice();
    }

    return searchApi.queryLibraryItems(safeItems, {
      filter: 'all',
      sort: libraryState.groupSort,
      query: libraryState.groupQuery
    });
  }

  // Builds the shared header + toolbar + item list for a channel or collection
  // detail screen. config supplies the title, subtitle, optional media item,
  // header action buttons, the item array, and a per-item action builder.
  function renderGroupDetail(config) {
    if (!libraryUi.detailBody) {
      return;
    }

    const safeConfig = config || {};
    const items = Array.isArray(safeConfig.items) ? safeConfig.items : [];
    libraryUi.detailBody.textContent = '';

    if (safeConfig.missing) {
      const empty = document.createElement('p');
      empty.className = 'library-detail-meta';
      empty.id = 'library-detail-title';
      empty.textContent = safeConfig.missingText || 'This item is no longer in your Library.';
      libraryUi.detailBody.appendChild(empty);
      return;
    }

    const hero = document.createElement('div');
    hero.className = 'library-detail-hero';

    if (safeConfig.mediaItem) {
      hero.appendChild(createMediaSlot(safeConfig.mediaItem, 'library-detail-media'));
    }

    const heading = document.createElement('div');
    heading.className = 'library-detail-heading';

    const title = document.createElement('h2');
    title.className = 'library-detail-title';
    title.id = 'library-detail-title';
    title.textContent = safeConfig.title || 'Untitled';
    heading.appendChild(title);

    const summary = document.createElement('div');
    summary.className = 'library-detail-meta';
    summary.textContent = safeConfig.subtitle || '';
    heading.appendChild(summary);

    hero.appendChild(heading);
    libraryUi.detailBody.appendChild(hero);

    // Header actions (Export all, Rename, Delete, etc.).
    const headerActions = Array.isArray(safeConfig.headerActions) ? safeConfig.headerActions : [];
    if (headerActions.length) {
      const actionRow = document.createElement('div');
      actionRow.className = 'library-group-actions';
      headerActions.forEach((action) => {
        if (!action) {
          return;
        }
        const btn = document.createElement('button');
        btn.className = 'library-card-btn' + (action.variant === 'danger' ? ' is-danger' : '');
        btn.type = 'button';
        btn.textContent = action.label;
        btn.addEventListener('click', action.onClick);
        actionRow.appendChild(btn);
      });
      libraryUi.detailBody.appendChild(actionRow);
    }

    // Search + sort toolbar.
    const toolbar = document.createElement('div');
    toolbar.className = 'library-group-toolbar';

    const search = document.createElement('input');
    search.className = 'library-group-search';
    search.type = 'search';
    search.placeholder = safeConfig.searchPlaceholder || 'Search in here…';
    search.value = libraryState.groupQuery;
    search.setAttribute('aria-label', safeConfig.searchPlaceholder || 'Search in here');
    search.addEventListener('input', (event) => {
      libraryState.groupQuery = event.target.value || '';
      libraryState.groupPage = 1;
      renderActiveDetail();
    });
    toolbar.appendChild(search);

    const sort = document.createElement('select');
    sort.className = 'library-group-sort';
    sort.setAttribute('aria-label', 'Sort items');
    [
      ['newest', 'Newest'],
      ['oldest', 'Oldest'],
      ['a-z', 'Title'],
      ['most-saved', 'Most saved']
    ].forEach(([value, label]) => {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = label;
      if (libraryState.groupSort === value) {
        option.selected = true;
      }
      sort.appendChild(option);
    });
    sort.addEventListener('change', (event) => {
      libraryState.groupSort = event.target.value || 'newest';
      libraryState.groupPage = 1;
      renderActiveDetail();
    });
    toolbar.appendChild(sort);

    libraryUi.detailBody.appendChild(toolbar);

    const countRow = document.createElement('div');
    countRow.className = 'library-group-count';
    const total = items.length;
    countRow.textContent = total + ' item' + (total === 1 ? '' : 's');
    libraryUi.detailBody.appendChild(countRow);

    const visible = filterGroupItems(items);
    const pageCount = Math.max(1, Math.ceil(visible.length / LIBRARY_PAGE_SIZE));
    libraryState.groupPage = Math.max(1, Math.min(libraryState.groupPage, pageCount));
    const pageStart = (libraryState.groupPage - 1) * LIBRARY_PAGE_SIZE;
    const pageItems = visible.slice(pageStart, pageStart + LIBRARY_PAGE_SIZE);
    const list = document.createElement('div');
    list.className = 'library-group-list';

    if (total === 0) {
      const empty = document.createElement('p');
      empty.className = 'library-detail-meta';
      empty.textContent = safeConfig.emptyText || 'Nothing here yet.';
      list.appendChild(empty);
    } else if (visible.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'library-detail-meta';
      empty.textContent = 'No items match your search.';
      list.appendChild(empty);
    } else {
      pageItems.forEach((item) => {
        list.appendChild(renderGroupRow(item, safeConfig.buildItemActions));
      });
    }

    libraryUi.detailBody.appendChild(list);

    if (visible.length > 0) {
      const pagination = document.createElement('nav');
      pagination.className = 'library-pagination';
      pagination.setAttribute('aria-label', 'Group pages');

      const previous = document.createElement('button');
      previous.className = 'library-page-btn';
      previous.type = 'button';
      previous.textContent = 'Previous';
      previous.disabled = libraryState.groupPage <= 1;
      previous.addEventListener('click', () => {
        libraryState.groupPage = Math.max(1, libraryState.groupPage - 1);
        renderActiveDetail();
      });

      const info = document.createElement('span');
      info.className = 'library-page-info';
      info.textContent =
        'Showing ' +
        (pageStart + 1) +
        '–' +
        Math.min(pageStart + pageItems.length, visible.length) +
        ' of ' +
        visible.length;

      const next = document.createElement('button');
      next.className = 'library-page-btn';
      next.type = 'button';
      next.textContent = 'Next';
      next.disabled = libraryState.groupPage >= pageCount;
      next.addEventListener('click', () => {
        libraryState.groupPage = Math.min(pageCount, libraryState.groupPage + 1);
        renderActiveDetail();
      });

      pagination.appendChild(previous);
      pagination.appendChild(info);
      pagination.appendChild(next);
      libraryUi.detailBody.appendChild(pagination);
    }
  }

  // One compact row inside a group detail list: thumbnail, title, meta, and a
  // caller-supplied set of action buttons (Open / Copy / Export / Remove).
  function renderGroupRow(item, buildItemActions) {
    const row = document.createElement('div');
    row.className = 'library-group-row';
    row.dataset.itemId = item.id;

    row.appendChild(createMediaSlot(item, 'library-group-row-media'));

    const main = document.createElement('div');
    main.className = 'library-group-row-main';

    const title = document.createElement('div');
    title.className = 'library-group-row-title';
    title.textContent = item.title || 'Untitled';
    main.appendChild(title);

    const meta = document.createElement('div');
    meta.className = 'library-group-row-meta';
    meta.textContent = buildCardMeta(item);
    main.appendChild(meta);

    const actions = document.createElement('div');
    actions.className = 'library-group-row-actions';
    const actionList =
      typeof buildItemActions === 'function' ? buildItemActions(item) || [] : [];
    actionList.forEach((action) => {
      if (!action) {
        return;
      }
      actions.appendChild(createActionButton(action.label, action.onClick));
    });
    main.appendChild(actions);

    row.appendChild(main);

    row.addEventListener('click', (event) => {
      // Let action buttons handle their own clicks.
      if (event.target.closest('.library-card-btn')) {
        return;
      }
      openDetail(item.id);
    });

    return row;
  }

  function renderChannelDetail(channelItemId) {
    const channel = getItemById(channelItemId);

    if (!channel) {
      renderGroupDetail({ missing: true, missingText: 'This channel is no longer in your Library.' });
      return;
    }

    const childIds = getChannelChildIds(channelItemId);
    const children = childIds
      .map((id) => getItemById(id))
      .filter(Boolean);

    renderGroupDetail({
      title: channel.title || 'Channel',
      subtitle: joinCardBits([
        savedTranscriptCountLabel(children.length),
        'Last updated ' + (formatLibraryCardDate(channel.lastScannedAt || channel.lastSavedAt) || '')
      ]),
      mediaItem: channel,
      searchPlaceholder: 'Search this channel…',
      emptyText: 'No transcripts saved from this channel yet.',
      items: children,
      headerActions: [
        channel.url
          ? { label: 'Open channel', onClick: () => openItemUrl(channel) }
          : null,
        children.length
          ? { label: 'Export all', onClick: () => exportItemsAsZip(children, channel.title || 'channel') }
          : null,
        { label: 'Add to collection', onClick: () => promptMoveToCollection([channel.id]) },
        { label: 'Delete channel', variant: 'danger', onClick: () => deleteChannel(channel, children) }
      ],
      buildItemActions: (item) => [
        item.url ? { label: 'Open', onClick: () => openItemUrl(item) } : null,
        item.type === 'video' || item.type === 'short'
          ? { label: 'Copy', onClick: () => copyItemTranscript(item) }
          : null,
        item.type === 'video' || item.type === 'short'
          ? { label: 'Export', onClick: () => exportItemTranscript(item) }
          : null,
        { label: 'Remove', onClick: () => removeVideoFromChannel(item, channel) }
      ]
    });
  }

  function renderCollectionDetail(collectionId) {
    const collection = libraryState.collections.filter(
      (entry) => entry && entry.id === collectionId
    )[0];

    if (!collection) {
      renderGroupDetail({ missing: true, missingText: 'This collection no longer exists.' });
      return;
    }

    const members = libraryState.items.filter(
      (item) => Array.isArray(item.collectionIds) && item.collectionIds.indexOf(collectionId) !== -1
    );

    renderGroupDetail({
      title: collection.name || 'Collection',
      subtitle: members.length + ' item' + (members.length === 1 ? '' : 's'),
      searchPlaceholder: 'Search this collection…',
      emptyText:
        'This collection is empty. Add videos, playlists, or channels from their “Add to collection” menu.',
      items: members,
      headerActions: [
        members.length
          ? { label: 'Export all', onClick: () => exportItemsAsZip(members, collection.name || 'collection') }
          : null,
        { label: 'Rename', onClick: () => promptRenameCollection(collection) },
        { label: 'Delete collection', variant: 'danger', onClick: () => confirmDeleteCollection(collection) }
      ],
      buildItemActions: (item) => [
        item.url ? { label: 'Open', onClick: () => openItemUrl(item) } : null,
        item.type === 'video' || item.type === 'short'
          ? { label: 'Export', onClick: () => exportItemTranscript(item) }
          : null,
        {
          label: 'Remove',
          onClick: () => {
            toggleItemCollection(item.id, collectionId, false);
            showLibraryToast('Removed from collection.');
          }
        }
      ]
    });
  }

  // --- Channel group mutations ---------------------------------------------

  // Deleting one video out of a channel removes only that transcript; the
  // channel group and its other videos stay put.
  function removeVideoFromChannel(item, channel) {
    if (!item) {
      return;
    }

    const confirmed = window.confirm(
      'Remove “' + (item.title || 'this video') + '” from this channel? ' +
        'The transcript will be deleted from your Library.'
    );

    if (!confirmed) {
      return;
    }

    const store = getLibraryStore();
    if (!store) {
      return;
    }

    libraryReady = libraryReady
      .catch(() => {})
      .then(() => store.deleteItem(item.id))
      .catch(() => {});

    refreshLibraryUi().then(() => showLibraryToast('Removed from channel.'));
  }

  // Deleting a whole channel asks whether to also delete the saved transcripts
  // inside it. "Cancel" keeps everything; confirm removes the group + children.
  function deleteChannel(channel, children) {
    const store = getLibraryStore();
    if (!store || !channel) {
      return;
    }

    const count = Array.isArray(children) ? children.length : 0;
    const confirmed = window.confirm(
      count > 0
        ? 'Delete the “' + (channel.title || 'channel') + '” channel and its ' +
            count + ' saved transcript' + (count === 1 ? '' : 's') + '? This cannot be undone.'
        : 'Delete the “' + (channel.title || 'channel') + '” channel from your Library?'
    );

    if (!confirmed) {
      return;
    }

    const ids = [channel.id].concat(
      (Array.isArray(children) ? children : []).map((child) => child.id)
    );

    libraryReady = libraryReady.catch(() => {});
    ids.forEach((id) => {
      libraryReady = libraryReady.then(() => store.deleteItem(id)).catch(() => {});
    });

    libraryReady = libraryReady
      .then(() => {
        closeDetail();
      })
      .catch(() => {});

    refreshLibraryUi().then(() => showLibraryToast('Channel deleted.'));
  }

  // --- Collection lifecycle ------------------------------------------------

  function promptRenameCollection(collection) {
    if (!collection) {
      return;
    }

    openPrompt({
      title: 'Rename collection',
      value: collection.name || '',
      placeholder: 'Collection name',
      confirmLabel: 'Rename',
      onConfirm: (value) => renameCollectionById(collection.id, value)
    });
  }

  function renameCollectionById(collectionId, name) {
    const organizer = getLibraryOrganizer();

    if (!organizer || typeof organizer.renameCollection !== 'function') {
      return;
    }

    libraryReady = libraryReady
      .catch(() => {})
      .then(() => organizer.renameCollection(collectionId, name))
      .catch(() => {});

    refreshLibraryUi().then(() => showLibraryToast('Collection renamed.'));
  }

  function confirmDeleteCollection(collection) {
    const organizer = getLibraryOrganizer();

    if (!organizer || !collection) {
      return;
    }

    const confirmed = window.confirm(
      'Delete the “' + (collection.name || 'collection') + '” collection?\n\n' +
        'This only deletes the collection. Your saved transcripts stay in your Library.'
    );

    if (!confirmed) {
      return;
    }

    libraryReady = libraryReady
      .catch(() => {})
      .then(() => organizer.deleteCollection(collection.id))
      .then(() => {
        if (
          libraryState.detailMode === 'collection' &&
          libraryState.detailGroupId === collection.id
        ) {
          closeDetail();
        }
      })
      .catch(() => {});

    refreshLibraryUi().then(() => showLibraryToast('Collection deleted.'));
  }

  // Exports a set of library items as a single ZIP of .txt transcripts. Items
  // without stored transcript text (playlist/channel parents) are skipped.
  async function exportItemsAsZip(items, baseName) {
    const exportHelpers = window.YTTranscriptExport;
    const JSZip = window.JSZip;
    const candidates = (Array.isArray(items) ? items : []).filter(
      (item) => item && (item.type === 'video' || item.type === 'short')
    );

    if (!exportHelpers || typeof exportHelpers.createSafeFileName !== 'function') {
      showLibraryToast('Export is not available here.');
      return;
    }

    if (candidates.length === 0) {
      showLibraryToast('No transcripts to export in here yet.');
      return;
    }

    if (typeof JSZip !== 'function') {
      // Fall back to exporting each transcript individually.
      for (const item of candidates) {
        await exportItemTranscript(item);
      }
      return;
    }

    const zip = new JSZip();
    const usedNames = {};
    let exportedCount = 0;

    // Hydrate one transcript at a time. The Library grid keeps metadata only,
    // and this avoids a second all-transcripts-in-memory array during export.
    for (const item of candidates) {
      const fullItem = await loadFullLibraryItem(item);

      if (!fullItem || !fullItem.transcriptText) {
        continue;
      }

      let name = exportHelpers.createSafeFileName(fullItem.title || 'transcript', 'txt');
      // Guard against duplicate file names within the ZIP.
      if (usedNames[name]) {
        usedNames[name] += 1;
        name = name.replace(/\.txt$/i, '') + '-' + usedNames[name] + '.txt';
      } else {
        usedNames[name] = 1;
      }
      zip.file(name, fullItem.transcriptText);
      exportedCount += 1;
    }

    if (exportedCount === 0) {
      showLibraryToast('No transcripts to export in here yet.');
      return;
    }

    const zipName = exportHelpers.createSafeFileName(baseName || 'transcripts', 'zip');

    zip
      .generateAsync({ type: 'blob', compression: 'DEFLATE' })
      .then((blob) => {
        if (typeof exportHelpers.downloadBlobWithChromeDownloads === 'function') {
          return exportHelpers.downloadBlobWithChromeDownloads(zipName, blob, {
            chromeApi: chrome,
            urlApi: URL
          });
        }

        if (typeof exportHelpers.downloadBlobFile === 'function') {
          exportHelpers.downloadBlobFile(zipName, blob, document);
        }

        return null;
      })
      .then(() => {
        showLibraryToast('Exported ' + exportedCount + ' transcripts.');
      })
      .catch(() => {
        showLibraryToast('Export failed.');
      });
  }

  // --- Tags + collections mutations ---------------------------------------

  function removeTagFromItem(itemId, tagId) {
    const organizer = getLibraryOrganizer();

    if (!organizer || !tagId) {
      return;
    }

    libraryReady = libraryReady
      .catch(() => {})
      .then(() => organizer.removeTagFromItem(itemId, tagId))
      .catch(() => {});

    refreshLibraryUi();
  }

  function toggleItemCollection(itemId, collectionId, next) {
    const organizer = getLibraryOrganizer();

    if (!organizer) {
      return;
    }

    libraryReady = libraryReady
      .catch(() => {})
      .then(() =>
        next
          ? organizer.addItemToCollection(itemId, collectionId)
          : organizer.removeItemFromCollection(itemId, collectionId)
      )
      .catch(() => {});

    refreshLibraryUi();
  }

  function applyTagToItems(itemIds, label) {
    const organizer = getLibraryOrganizer();
    const ids = Array.isArray(itemIds) ? itemIds.filter(Boolean) : [];

    if (!organizer || !label || ids.length === 0) {
      return;
    }

    libraryReady = libraryReady.catch(() => {});
    ids.forEach((itemId) => {
      libraryReady = libraryReady
        .then(() => organizer.addTagToItem(itemId, label))
        .catch(() => {});
    });

    refreshLibraryUi().then(() => {
      showLibraryToast(ids.length > 1 ? 'Tag added to ' + ids.length + ' items.' : 'Tag added.');
    });
  }

  function createCollectionAndAssign(itemIds, name) {
    const organizer = getLibraryOrganizer();
    const ids = Array.isArray(itemIds) ? itemIds.filter(Boolean) : [];

    if (!organizer || !name) {
      return;
    }

    libraryReady = libraryReady
      .catch(() => {})
      .then(() => organizer.createCollection(name))
      .then((collection) => {
        let chain = Promise.resolve();
        ids.forEach((itemId) => {
          chain = chain.then(() => organizer.addItemToCollection(itemId, collection.id));
        });
        return chain;
      })
      .catch(() => {});

    refreshLibraryUi().then(() => {
      showLibraryToast('Collection created.');
    });
  }

  function moveItemsToExistingCollection(itemIds, collectionId) {
    const organizer = getLibraryOrganizer();
    const ids = Array.isArray(itemIds) ? itemIds.filter(Boolean) : [];

    if (!organizer || !collectionId || ids.length === 0) {
      return;
    }

    libraryReady = libraryReady.catch(() => {});
    ids.forEach((itemId) => {
      libraryReady = libraryReady
        .then(() => organizer.addItemToCollection(itemId, collectionId))
        .catch(() => {});
    });

    refreshLibraryUi().then(() => {
      showLibraryToast('Moved to collection.');
    });
  }

  function deleteItems(itemIds) {
    const store = getLibraryStore();
    const ids = Array.isArray(itemIds) ? itemIds.filter(Boolean) : [];

    if (!store || ids.length === 0) {
      return;
    }

    const confirmed = window.confirm(
      ids.length === 1
        ? 'Remove this transcript from your Library?'
        : 'Remove ' + ids.length + ' transcripts from your Library?'
    );

    if (!confirmed) {
      return;
    }

    libraryReady = libraryReady.catch(() => {});
    ids.forEach((itemId) => {
      libraryReady = libraryReady
        .then(() => store.deleteItem(itemId))
        .catch(() => {});
    });
    libraryReady = libraryReady
      .then(() => {
        ids.forEach((itemId) => {
          delete libraryState.selected[itemId];
        });
        if (ids.indexOf(libraryState.detailItemId) !== -1) {
          closeDetail();
        }
      })
      .catch(() => {});

    refreshLibraryUi().then(() => {
      updateBulkbar();
      showLibraryToast('Removed from Library.');
    });
  }

  // --- Bulk actions --------------------------------------------------------

  function bulkExportSelected() {
    const ids = getSelectedIds();
    const items = ids
      .map((itemId) => getItemById(itemId))
      .filter((item) => item && (item.type === 'video' || item.type === 'short'));

    if (items.length === 0) {
      showLibraryToast('Selected items have no exportable transcript text.');
      return;
    }

    exportItemsAsZip(items, 'scribedock-selected');
  }

  // --- Prompt modal --------------------------------------------------------

  let promptHandler = null;

  function openPrompt(config) {
    if (!libraryUi.prompt) {
      return;
    }

    promptHandler = config.onConfirm || null;
    libraryUi.promptTitle.textContent = config.title || 'Enter value';
    libraryUi.promptInput.value = config.value || '';
    libraryUi.promptInput.placeholder = config.placeholder || '';
    libraryUi.promptConfirm.textContent = config.confirmLabel || 'Save';

    libraryUi.promptOptions.textContent = '';
    const options = Array.isArray(config.options) ? config.options : [];

    if (options.length) {
      options.forEach((option) => {
        const button = document.createElement('button');
        button.className = 'library-prompt-option';
        button.type = 'button';
        button.textContent = option.label;
        button.addEventListener('click', () => {
          closePrompt();
          if (typeof option.onSelect === 'function') {
            option.onSelect();
          }
        });
        libraryUi.promptOptions.appendChild(button);
      });
      libraryUi.promptOptions.hidden = false;
    } else {
      libraryUi.promptOptions.hidden = true;
    }

    libraryUi.prompt.hidden = false;
    libraryUi.promptInput.focus();
  }

  function closePrompt() {
    if (libraryUi.prompt) {
      libraryUi.prompt.hidden = true;
    }
    promptHandler = null;
  }

  function confirmPrompt() {
    const value = libraryUi.promptInput ? libraryUi.promptInput.value.trim() : '';
    const handler = promptHandler;

    closePrompt();

    if (handler && value) {
      handler(value);
    }
  }

  function promptAddTag(itemIds) {
    openPrompt({
      title: 'Add tag',
      placeholder: '#ai, #school, #research',
      confirmLabel: 'Add tag',
      onConfirm: (value) => applyTagToItems(itemIds, value)
    });
  }

  function promptNewCollection(itemIds) {
    openPrompt({
      title: 'New collection',
      placeholder: 'Coding, Business, Research',
      confirmLabel: 'Create',
      onConfirm: (value) => createCollectionAndAssign(itemIds, value)
    });
  }

  function promptMoveToCollection(itemIds) {
    const options = libraryState.collections.map((collection) => ({
      label: collection.name,
      onSelect: () => moveItemsToExistingCollection(itemIds, collection.id)
    }));

    openPrompt({
      title: 'Move to collection',
      placeholder: 'New collection name',
      confirmLabel: 'Create & move',
      options: options,
      onConfirm: (value) => createCollectionAndAssign(itemIds, value)
    });
  }

  // --- Library maintenance -------------------------------------------------

  function renderLibraryMaintenanceSummary() {
    const store = getLibraryStore();

    if (!store || !libraryUi.maintenanceSummary) {
      return;
    }

    libraryReady = libraryReady
      .catch(() => {})
      .then(() => getLibraryItemSummaries(store))
      .then((items) => {
        const safeItems = Array.isArray(items) ? items : [];
        const counts = window.YTTranscriptLibrarySearch &&
          typeof window.YTTranscriptLibrarySearch.countByFilter === 'function'
          ? window.YTTranscriptLibrarySearch.countByFilter(safeItems)
          : { all: safeItems.length, videos: 0, shorts: 0, playlists: 0, channels: 0 };

        libraryUi.maintenanceSummary.textContent =
          counts.all +
          ' saved (' +
          counts.videos + ' videos, ' +
          counts.shorts + ' Shorts, ' +
          counts.playlists + ' playlists, ' +
          counts.channels + ' channels).';
      })
      .catch(() => {
        libraryUi.maintenanceSummary.textContent = 'Could not read your Library.';
      });
  }

  function getBackupAdapter() {
    const store = getLibraryStore();
    const organizer = getLibraryOrganizer();

    if (organizer && organizer.adapter) {
      return organizer.adapter;
    }

    return store && store.adapter ? store.adapter : null;
  }

  function exportLibraryBackup() {
    const store = getLibraryStore();
    const organizer = getLibraryOrganizer();
    const adapter = getBackupAdapter();
    const exportHelpers = window.YTTranscriptExport;

    if (!store || !exportHelpers || typeof exportHelpers.downloadTextFile !== 'function') {
      return;
    }

    const readJoin = (name) =>
      adapter && typeof adapter.getAll === 'function'
        ? adapter.getAll(name).catch(() => [])
        : Promise.resolve([]);

    libraryReady = libraryReady
      .catch(() => {})
      .then(() =>
        Promise.all([
          store.getAllItems(),
          organizer && organizer.listCollections ? organizer.listCollections() : [],
          organizer && organizer.listTags ? organizer.listTags() : [],
          readJoin('itemTags'),
          readJoin('itemCollections')
        ])
      )
      .then((results) => {
        const backup = {
          version: 1,
          exportedAt: new Date().toISOString(),
          items: results[0] || [],
          collections: results[1] || [],
          tags: results[2] || [],
          itemTags: results[3] || [],
          itemCollections: results[4] || []
        };
        const filename = 'scribedock-library-' + new Date().toISOString().slice(0, 10) + '.json';
        const didDownload = exportHelpers.downloadTextFile(
          filename,
          JSON.stringify(backup, null, 2),
          document,
          'application/json;charset=utf-8'
        );

        if (didDownload) {
          showLibraryToast('Library backup exported.');
        }
      })
      .catch(() => {
        showLibraryToast('Backup failed.');
      });
  }

  // Validates a parsed backup object. A valid backup is an object with an
  // "items" array (older backups may lack collections/tags/join rows).
  function isValidLibraryBackup(data) {
    return Boolean(data) && typeof data === 'object' && Array.isArray(data.items);
  }

  function countValidBackupItems(data) {
    if (!isValidLibraryBackup(data)) {
      return 0;
    }

    return data.items.filter((item) => item && item.id).length;
  }

  function openImportFilePicker() {
    if (!libraryUi.importFile) {
      return;
    }

    libraryUi.importFile.value = '';
    libraryUi.importFile.click();
  }

  function handleImportFileSelected(event) {
    const input = event && event.target;
    const file = input && input.files && input.files[0];

    if (!file) {
      return;
    }

    const reader = new FileReader();

    reader.onload = () => {
      let data = null;

      try {
        data = JSON.parse(String(reader.result || ''));
      } catch (error) {
        showLibraryToast('This does not look like a valid ScribeDock backup.');
        return;
      }

      if (!isValidLibraryBackup(data)) {
        showLibraryToast('This does not look like a valid ScribeDock backup.');
        return;
      }

      const validCount = countValidBackupItems(data);

      if (validCount === 0) {
        showLibraryToast('No saved transcripts found in this backup.');
        return;
      }

      const confirmed = window.confirm(
        'Import ' + validCount + ' saved transcript' + (validCount === 1 ? '' : 's') +
        '? Existing matching items will be updated, not duplicated.'
      );

      if (!confirmed) {
        return;
      }

      importLibraryBackup(data);
    };

    reader.onerror = () => {
      showLibraryToast('Could not read that file.');
    };

    reader.readAsText(file);
  }

  // Merge-imports a validated backup. Items are upserted by stable id (never
  // duplicated), and collections/tags/links are restored when present. The
  // current Library is not cleared.
  function importLibraryBackup(data) {
    const store = getLibraryStore();
    const adapter = getBackupAdapter();

    if (!store || typeof store.saveTranscriptItem !== 'function') {
      return;
    }

    const items = Array.isArray(data.items) ? data.items.filter((item) => item && item.id) : [];
    const collections = Array.isArray(data.collections) ? data.collections : [];
    const tags = Array.isArray(data.tags) ? data.tags : [];
    const itemTags = Array.isArray(data.itemTags) ? data.itemTags : [];
    const itemCollections = Array.isArray(data.itemCollections) ? data.itemCollections : [];

    const putIfPresent = (name, rows) =>
      adapter && typeof adapter.put === 'function'
        ? rows
            .filter((row) => row && row.id)
            .reduce(
              (chain, row) => chain.then(() => adapter.put(name, row)).catch(() => {}),
              Promise.resolve()
            )
        : Promise.resolve();

    libraryReady = libraryReady.catch(() => {});

    items.forEach((item) => {
      libraryReady = libraryReady
        .then(() => store.saveTranscriptItem(item))
        .catch(() => {});
    });

    libraryReady = libraryReady
      .then(() => putIfPresent('collections', collections))
      .then(() => putIfPresent('tags', tags))
      .then(() => putIfPresent('itemTags', itemTags))
      .then(() => putIfPresent('itemCollections', itemCollections))
      .catch(() => {});

    refreshLibraryUi().then(() => {
      showLibraryToast('Imported ' + items.length + ' saved transcript' + (items.length === 1 ? '' : 's') + '.');
    });
  }

  function openLibrarySettings() {
    if (!libraryUi.settings) {
      return;
    }

    libraryUi.settings.hidden = false;

    if (libraryUi.settingsClose) {
      libraryUi.settingsClose.focus();
    }
  }

  function closeLibrarySettings() {
    if (libraryUi.settings) {
      libraryUi.settings.hidden = true;
    }

    if (libraryUi.settingsOpen) {
      libraryUi.settingsOpen.focus();
    }
  }

  function clearLibrary() {
    const store = getLibraryStore();

    if (!store || typeof store.clear !== 'function') {
      return;
    }

    const confirmed = window.confirm(
      'Clear your entire Library? This removes every saved transcript record and cannot be undone.'
    );

    if (!confirmed) {
      return;
    }

    libraryReady = libraryReady
      .catch(() => {})
      .then(() => store.clear())
      .then(() => {
        libraryState.selected = {};
        libraryState.detailItemId = '';
        if (libraryUi.viewDetail) {
          libraryUi.viewDetail.hidden = true;
        }
      })
      .catch(() => {});

    refreshLibraryUi().then(() => {
      updateBulkbar();
      showLibraryToast('Library cleared.');
    });
  }

  // --- Event wiring --------------------------------------------------------

  if (libraryUi.tabTranscript) {
    libraryUi.tabTranscript.addEventListener('click', () => switchTab('transcript'));
  }
  if (libraryUi.tabLibrary) {
    libraryUi.tabLibrary.addEventListener('click', () => switchTab('library'));
  }

  if (libraryUi.searchInput) {
    libraryUi.searchInput.addEventListener('input', (event) => {
      libraryState.query = event.target.value || '';
      libraryState.page = 1;
      renderLibraryGrid();
    });
  }

  if (libraryUi.filters) {
    libraryUi.filters.addEventListener('click', (event) => {
      const button = event.target.closest('[data-library-filter]');
      if (!button) {
        return;
      }

      libraryState.filter = button.getAttribute('data-library-filter') || 'all';
      libraryState.page = 1;

      Array.prototype.forEach.call(
        libraryUi.filters.querySelectorAll('[data-library-filter]'),
        (el) => {
          const active = el === button;
          el.classList.toggle('is-active', active);
          el.setAttribute('aria-selected', active ? 'true' : 'false');
        }
      );

      renderLibraryGrid();
    });
  }

  if (libraryUi.sortSelect) {
    libraryUi.sortSelect.addEventListener('change', (event) => {
      libraryState.sort = event.target.value || 'newest';
      libraryState.page = 1;
      renderLibraryGrid();
    });
  }

  if (libraryUi.pagePrev) {
    libraryUi.pagePrev.addEventListener('click', () => {
      libraryState.page = Math.max(1, libraryState.page - 1);
      renderLibraryGrid();
      if (libraryUi.body) {
        libraryUi.body.scrollTop = 0;
      }
    });
  }

  if (libraryUi.pageNext) {
    libraryUi.pageNext.addEventListener('click', () => {
      libraryState.page += 1;
      renderLibraryGrid();
      if (libraryUi.body) {
        libraryUi.body.scrollTop = 0;
      }
    });
  }

  if (libraryUi.selectToggle) {
    libraryUi.selectToggle.addEventListener('click', () => setSelectMode(!libraryState.selectMode));
  }

  if (libraryUi.bulkExport) {
    libraryUi.bulkExport.addEventListener('click', bulkExportSelected);
  }
  if (libraryUi.bulkTag) {
    libraryUi.bulkTag.addEventListener('click', () => {
      const ids = getSelectedIds();
      if (ids.length) {
        promptAddTag(ids);
      }
    });
  }
  if (libraryUi.bulkCollection) {
    libraryUi.bulkCollection.addEventListener('click', () => {
      const ids = getSelectedIds();
      if (ids.length) {
        promptMoveToCollection(ids);
      }
    });
  }
  if (libraryUi.bulkDelete) {
    libraryUi.bulkDelete.addEventListener('click', () => {
      const ids = getSelectedIds();
      if (ids.length) {
        deleteItems(ids);
      }
    });
  }

  if (libraryUi.collectionsCreate) {
    libraryUi.collectionsCreate.addEventListener('click', () => promptNewCollection([]));
  }

  if (libraryUi.detailBack) {
    libraryUi.detailBack.addEventListener('click', closeDetail);
  }

  if (libraryUi.settingsOpen) {
    libraryUi.settingsOpen.addEventListener('click', openLibrarySettings);
  }
  if (libraryUi.settingsClose) {
    libraryUi.settingsClose.addEventListener('click', closeLibrarySettings);
  }
  if (libraryUi.settings) {
    libraryUi.settings.addEventListener('click', (event) => {
      if (event.target === libraryUi.settings) {
        closeLibrarySettings();
      }
    });
    libraryUi.settings.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeLibrarySettings();
      }
    });
  }
  if (libraryUi.maintenanceBackup) {
    libraryUi.maintenanceBackup.addEventListener('click', exportLibraryBackup);
  }
  if (libraryUi.maintenanceImport) {
    libraryUi.maintenanceImport.addEventListener('click', openImportFilePicker);
  }
  if (libraryUi.importFile) {
    libraryUi.importFile.addEventListener('change', handleImportFileSelected);
  }
  if (libraryUi.maintenanceClear) {
    libraryUi.maintenanceClear.addEventListener('click', clearLibrary);
  }

  if (libraryUi.promptCancel) {
    libraryUi.promptCancel.addEventListener('click', closePrompt);
  }
  if (libraryUi.promptConfirm) {
    libraryUi.promptConfirm.addEventListener('click', confirmPrompt);
  }
  if (libraryUi.promptInput) {
    libraryUi.promptInput.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        confirmPrompt();
      } else if (event.key === 'Escape') {
        event.preventDefault();
        closePrompt();
      }
    });
  }
  if (libraryUi.prompt) {
    libraryUi.prompt.addEventListener('click', (event) => {
      if (event.target === libraryUi.prompt) {
        closePrompt();
      }
    });
  }


  switchTab("transcript");
  refreshLibraryAfterSave();

  syncToActiveTab();
});
