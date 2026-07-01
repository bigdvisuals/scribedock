(function attachLibraryStoreHelpers(root) {
  "use strict";

  var DB_NAME = "scribedock-library";
  var DB_VERSION = 1;
  var STORE_NAMES = [
    "libraryItems",
    "downloads",
    "collections",
    "tags",
    "itemCollections",
    "itemTags"
  ];

  function nowIso() {
    return new Date().toISOString();
  }

  function isPlainObject(value) {
    return Boolean(value) && typeof value === "object" && !Array.isArray(value);
  }

  function cloneRecord(record) {
    return isPlainObject(record) ? JSON.parse(JSON.stringify(record)) : record;
  }

  // A key generator for join/download rows that do not carry a natural id.
  var autoIdCounter = 0;

  function createAutoId(prefix) {
    autoIdCounter += 1;

    return (
      (prefix || "row") +
      ":" +
      Date.now().toString(36) +
      "-" +
      autoIdCounter.toString(36)
    );
  }

  // --- In-memory adapter (tests + fallback when IndexedDB is unavailable) ---

  function createMemoryAdapter() {
    var stores = {};

    STORE_NAMES.forEach(function initStore(storeName) {
      stores[storeName] = {};
    });

    function ensureStore(storeName) {
      if (!stores[storeName]) {
        stores[storeName] = {};
      }

      return stores[storeName];
    }

    return {
      getAll: function getAll(storeName) {
        var store = ensureStore(storeName);

        return Promise.resolve(
          Object.keys(store).map(function readValue(key) {
            return cloneRecord(store[key]);
          })
        );
      },
      get: function get(storeName, id) {
        var store = ensureStore(storeName);

        return Promise.resolve(
          Object.prototype.hasOwnProperty.call(store, id)
            ? cloneRecord(store[id])
            : null
        );
      },
      put: function put(storeName, record) {
        var store = ensureStore(storeName);

        if (!record || record.id === undefined || record.id === null) {
          return Promise.reject(new Error("Record requires an id"));
        }

        store[record.id] = cloneRecord(record);

        return Promise.resolve(cloneRecord(record));
      },
      bulkPut: function bulkPut(storeName, records) {
        var store = ensureStore(storeName);
        var safeRecords = Array.isArray(records) ? records : [];

        safeRecords.forEach(function putRecord(record) {
          if (record && record.id !== undefined && record.id !== null) {
            store[record.id] = cloneRecord(record);
          }
        });

        return Promise.resolve(safeRecords.length);
      },
      delete: function deleteRecord(storeName, id) {
        var store = ensureStore(storeName);

        delete store[id];

        return Promise.resolve();
      },
      clear: function clear(storeName) {
        if (storeName) {
          stores[storeName] = {};
        } else {
          STORE_NAMES.forEach(function resetStore(name) {
            stores[name] = {};
          });
        }

        return Promise.resolve();
      }
    };
  }

  // --- IndexedDB adapter (browser only) ---

  function createIndexedDbAdapter(options) {
    var safeOptions = options || {};
    var indexedDbApi =
      safeOptions.indexedDB ||
      (root && root.indexedDB) ||
      null;
    var dbName = safeOptions.dbName || DB_NAME;
    var dbVersion = safeOptions.dbVersion || DB_VERSION;
    var openPromise = null;

    if (!indexedDbApi || typeof indexedDbApi.open !== "function") {
      return null;
    }

    function openDatabase() {
      if (openPromise) {
        return openPromise;
      }

      openPromise = new Promise(function openDb(resolve, reject) {
        var request = indexedDbApi.open(dbName, dbVersion);

        request.onupgradeneeded = function handleUpgrade(event) {
          var db = event.target.result;
          var itemStore;

          if (!db.objectStoreNames.contains("libraryItems")) {
            itemStore = db.createObjectStore("libraryItems", { keyPath: "id" });
            itemStore.createIndex("type", "type", { unique: false });
            itemStore.createIndex("channelKey", "channelKey", { unique: false });
            itemStore.createIndex("lastSavedAt", "lastSavedAt", { unique: false });
            itemStore.createIndex("isFavorite", "isFavorite", { unique: false });
          }

          if (!db.objectStoreNames.contains("downloads")) {
            db
              .createObjectStore("downloads", { keyPath: "id" })
              .createIndex("itemId", "itemId", { unique: false });
          }

          if (!db.objectStoreNames.contains("collections")) {
            db.createObjectStore("collections", { keyPath: "id" });
          }

          if (!db.objectStoreNames.contains("tags")) {
            db.createObjectStore("tags", { keyPath: "id" });
          }

          if (!db.objectStoreNames.contains("itemCollections")) {
            db
              .createObjectStore("itemCollections", { keyPath: "id" })
              .createIndex("itemId", "itemId", { unique: false });
          }

          if (!db.objectStoreNames.contains("itemTags")) {
            db
              .createObjectStore("itemTags", { keyPath: "id" })
              .createIndex("itemId", "itemId", { unique: false });
          }
        };

        request.onsuccess = function handleSuccess(event) {
          resolve(event.target.result);
        };

        request.onerror = function handleError() {
          reject(request.error || new Error("Failed to open library database"));
        };
      });

      return openPromise;
    }

    function runTransaction(storeName, mode, executor) {
      return openDatabase().then(function withDb(db) {
        return new Promise(function runTx(resolve, reject) {
          var transaction = db.transaction(storeName, mode);
          var store = transaction.objectStore(storeName);
          var outcome;

          transaction.oncomplete = function handleComplete() {
            resolve(outcome);
          };

          transaction.onerror = function handleTxError() {
            reject(transaction.error || new Error("Library transaction failed"));
          };

          transaction.onabort = function handleTxAbort() {
            reject(transaction.error || new Error("Library transaction aborted"));
          };

          outcome = executor(store);
        });
      });
    }

    function requestToPromise(request) {
      return new Promise(function resolveRequest(resolve, reject) {
        request.onsuccess = function handleRequestSuccess() {
          resolve(request.result);
        };

        request.onerror = function handleRequestError() {
          reject(request.error || new Error("Library request failed"));
        };
      });
    }

    return {
      getAll: function getAll(storeName) {
        return openDatabase().then(function withDb(db) {
          var transaction = db.transaction(storeName, "readonly");
          var store = transaction.objectStore(storeName);

          return requestToPromise(store.getAll());
        });
      },
      get: function get(storeName, id) {
        return openDatabase().then(function withDb(db) {
          var transaction = db.transaction(storeName, "readonly");
          var store = transaction.objectStore(storeName);

          return requestToPromise(store.get(id)).then(function toNull(value) {
            return value === undefined ? null : value;
          });
        });
      },
      put: function put(storeName, record) {
        return runTransaction(storeName, "readwrite", function putRecord(store) {
          store.put(record);
          return record;
        });
      },
      bulkPut: function bulkPut(storeName, records) {
        var safeRecords = Array.isArray(records) ? records : [];

        return runTransaction(storeName, "readwrite", function putRecords(store) {
          safeRecords.forEach(function putRecord(record) {
            if (record && record.id !== undefined && record.id !== null) {
              store.put(record);
            }
          });

          return safeRecords.length;
        });
      },
      delete: function deleteRecord(storeName, id) {
        return runTransaction(storeName, "readwrite", function removeRecord(store) {
          store.delete(id);
        });
      },
      clear: function clear(storeName) {
        var names = storeName ? [storeName] : STORE_NAMES.slice();

        return names.reduce(function clearNext(chain, name) {
          return chain.then(function clearStore() {
            return runTransaction(name, "readwrite", function clearOne(store) {
              store.clear();
            });
          });
        }, Promise.resolve());
      }
    };
  }

  function resolveDefaultAdapter(options) {
    var safeOptions = options || {};

    if (safeOptions.adapter) {
      return safeOptions.adapter;
    }

    return (
      createIndexedDbAdapter(safeOptions) ||
      createMemoryAdapter()
    );
  }

  // --- High-level library store ---

  function mergeFormats(existing, incoming) {
    var seen = {};
    var result = [];

    (Array.isArray(existing) ? existing : []).forEach(addFormat);
    (Array.isArray(incoming) ? incoming : []).forEach(addFormat);

    function addFormat(format) {
      var safeFormat = String(format || "").toLowerCase();

      if (safeFormat && !seen[safeFormat]) {
        seen[safeFormat] = true;
        result.push(safeFormat);
      }
    }

    return result;
  }

  function mergeSavedItem(existing, incoming, timestamp) {
    var safeIncoming = incoming || {};
    var stamp = timestamp || nowIso();

    if (!existing) {
      var created = cloneRecord(safeIncoming);

      created.firstSavedAt = safeIncoming.firstSavedAt || stamp;
      created.lastSavedAt = stamp;
      created.saveCount = 1;
      created.isFavorite = Boolean(safeIncoming.isFavorite);
      created.formatsAvailable = mergeFormats([], safeIncoming.formatsAvailable);

      return created;
    }

    var merged = cloneRecord(existing);

    Object.keys(safeIncoming).forEach(function copyField(key) {
      var value = safeIncoming[key];

      if (
        value === undefined ||
        value === null ||
        value === "" ||
        key === "firstSavedAt" ||
        key === "saveCount" ||
        key === "isFavorite" ||
        key === "formatsAvailable"
      ) {
        return;
      }

      merged[key] = value;
    });

    merged.formatsAvailable = mergeFormats(
      existing.formatsAvailable,
      safeIncoming.formatsAvailable
    );
    merged.firstSavedAt = existing.firstSavedAt || stamp;
    merged.lastSavedAt = stamp;
    merged.saveCount = (Number(existing.saveCount) || 0) + 1;

    return merged;
  }

  function createLibraryStore(options) {
    var adapter = resolveDefaultAdapter(options);

    if (!adapter) {
      throw new Error("A library storage adapter is required");
    }

    function saveTranscriptItem(record) {
      var safeRecord = record || {};

      if (!safeRecord.id) {
        return Promise.reject(new Error("A library item requires an id"));
      }

      return adapter.get("libraryItems", safeRecord.id).then(function upsert(existing) {
        var merged = mergeSavedItem(existing, safeRecord, nowIso());

        return adapter.put("libraryItems", merged).then(function returnMerged() {
          return merged;
        });
      });
    }

    function recordDownload(download) {
      var safeDownload = download || {};
      var row = cloneRecord(safeDownload);

      row.id = safeDownload.id || createAutoId("download");
      row.downloadedAt = safeDownload.downloadedAt || nowIso();

      return adapter.put("downloads", row).then(function returnRow() {
        return row;
      });
    }

    function getItem(id) {
      return adapter.get("libraryItems", id);
    }

    function getAllItems() {
      return adapter.getAll("libraryItems");
    }

    function getDownloadsForItem(itemId) {
      return adapter.getAll("downloads").then(function filterRows(rows) {
        return (Array.isArray(rows) ? rows : []).filter(function matchItem(row) {
          return row && row.itemId === itemId;
        });
      });
    }

    function removeJoinRowsForItem(storeName, itemId) {
      return adapter.getAll(storeName).then(function removeMatches(rows) {
        var matches = (Array.isArray(rows) ? rows : []).filter(function matchItem(row) {
          return row && row.itemId === itemId;
        });

        return matches.reduce(function deleteNext(chain, row) {
          return chain.then(function deleteRow() {
            return adapter.delete(storeName, row.id);
          });
        }, Promise.resolve());
      });
    }

    function deleteItem(id) {
      return adapter
        .delete("libraryItems", id)
        .then(function removeDownloads() {
          return getDownloadsForItem(id).then(function deleteDownloads(rows) {
            return rows.reduce(function deleteNext(chain, row) {
              return chain.then(function deleteRow() {
                return adapter.delete("downloads", row.id);
              });
            }, Promise.resolve());
          });
        })
        .then(function removeCollectionLinks() {
          return removeJoinRowsForItem("itemCollections", id);
        })
        .then(function removeTagLinks() {
          return removeJoinRowsForItem("itemTags", id);
        });
    }

    function setFavorite(id, isFavorite) {
      return getItem(id).then(function updateFavorite(existing) {
        if (!existing) {
          return null;
        }

        existing.isFavorite = Boolean(isFavorite);

        return adapter.put("libraryItems", existing).then(function returnItem() {
          return existing;
        });
      });
    }

    return {
      adapter: adapter,
      saveTranscriptItem: saveTranscriptItem,
      recordDownload: recordDownload,
      getItem: getItem,
      getAllItems: getAllItems,
      getDownloadsForItem: getDownloadsForItem,
      deleteItem: deleteItem,
      setFavorite: setFavorite,
      clear: function clear(storeName) {
        return adapter.clear(storeName);
      }
    };
  }

  var api = {
    DB_NAME: DB_NAME,
    DB_VERSION: DB_VERSION,
    STORE_NAMES: STORE_NAMES,
    createMemoryAdapter: createMemoryAdapter,
    createIndexedDbAdapter: createIndexedDbAdapter,
    createLibraryStore: createLibraryStore,
    mergeSavedItem: mergeSavedItem,
    mergeFormats: mergeFormats
  };

  root.YTTranscriptLibraryStore = api;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : window);
