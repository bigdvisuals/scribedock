(function attachLibraryCollectionsHelpers(root) {
  "use strict";

  function nowIso() {
    return new Date().toISOString();
  }

  function slugify(value) {
    return String(value === undefined || value === null ? "" : value)
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  function normalizeTagLabel(value) {
    return String(value === undefined || value === null ? "" : value)
      .trim()
      .replace(/^#+/, "")
      .replace(/\s+/g, "-")
      .toLowerCase();
  }

  var joinIdCounter = 0;

  function createJoinId(prefix, itemId, refId) {
    joinIdCounter += 1;

    return (
      (prefix || "join") +
      ":" +
      slugify(refId || "ref") +
      ":" +
      slugify(itemId || "item") +
      "-" +
      joinIdCounter.toString(36)
    );
  }

  // Wraps a libraryStore adapter with collection/tag/favorite management. The adapter
  // is the same 6-store interface produced by libraryStore.js (memory or IndexedDB).
  function createLibraryOrganizer(options) {
    var safeOptions = options || {};
    var adapter =
      safeOptions.adapter ||
      (safeOptions.store && safeOptions.store.adapter) ||
      null;

    if (!adapter) {
      throw new Error("A library storage adapter is required");
    }

    function listCollections() {
      return adapter.getAll("collections").then(function sortByName(rows) {
        return (Array.isArray(rows) ? rows : []).slice().sort(function byName(a, b) {
          return String(a && a.name).localeCompare(String(b && b.name));
        });
      });
    }

    function createCollection(name) {
      var trimmed = String(name || "").trim();

      if (!trimmed) {
        return Promise.reject(new Error("A collection needs a name"));
      }

      var id = "collection:" + slugify(trimmed);

      return adapter.get("collections", id).then(function ensureUnique(existing) {
        if (existing) {
          return existing;
        }

        var record = {
          id: id,
          name: trimmed,
          createdAt: nowIso()
        };

        return adapter.put("collections", record).then(function done() {
          return record;
        });
      });
    }

    function renameCollection(id, name) {
      var trimmed = String(name || "").trim();

      if (!trimmed) {
        return Promise.reject(new Error("A collection needs a name"));
      }

      return adapter.get("collections", id).then(function apply(existing) {
        if (!existing) {
          return null;
        }

        existing.name = trimmed;

        return adapter.put("collections", existing).then(function done() {
          return existing;
        });
      });
    }

    function removeJoinRows(storeName, matcher) {
      return adapter.getAll(storeName).then(function removeMatches(rows) {
        var matches = (Array.isArray(rows) ? rows : []).filter(matcher);

        return matches.reduce(function deleteNext(chain, row) {
          return chain.then(function deleteRow() {
            return adapter.delete(storeName, row.id);
          });
        }, Promise.resolve());
      });
    }

    function deleteCollection(id) {
      return adapter.delete("collections", id).then(function removeLinks() {
        return removeJoinRows("itemCollections", function match(row) {
          return row && row.collectionId === id;
        });
      });
    }

    function addItemToCollection(itemId, collectionId) {
      if (!itemId || !collectionId) {
        return Promise.reject(new Error("itemId and collectionId are required"));
      }

      return adapter.getAll("itemCollections").then(function ensureNoDuplicate(rows) {
        var exists = (Array.isArray(rows) ? rows : []).some(function match(row) {
          return row && row.itemId === itemId && row.collectionId === collectionId;
        });

        if (exists) {
          return null;
        }

        var record = {
          id: createJoinId("itemCollection", itemId, collectionId),
          itemId: itemId,
          collectionId: collectionId,
          addedAt: nowIso()
        };

        return adapter.put("itemCollections", record).then(function done() {
          return record;
        });
      });
    }

    function removeItemFromCollection(itemId, collectionId) {
      return removeJoinRows("itemCollections", function match(row) {
        return row && row.itemId === itemId && row.collectionId === collectionId;
      });
    }

    function getCollectionsForItem(itemId) {
      return adapter.getAll("itemCollections").then(function filter(rows) {
        return (Array.isArray(rows) ? rows : [])
          .filter(function match(row) {
            return row && row.itemId === itemId;
          })
          .map(function toId(row) {
            return row.collectionId;
          });
      });
    }

    function getItemIdsInCollection(collectionId) {
      return adapter.getAll("itemCollections").then(function filter(rows) {
        return (Array.isArray(rows) ? rows : [])
          .filter(function match(row) {
            return row && row.collectionId === collectionId;
          })
          .map(function toId(row) {
            return row.itemId;
          });
      });
    }

    function listTags() {
      return adapter.getAll("tags").then(function sortByLabel(rows) {
        return (Array.isArray(rows) ? rows : []).slice().sort(function byLabel(a, b) {
          return String(a && a.label).localeCompare(String(b && b.label));
        });
      });
    }

    function ensureTag(label) {
      var normalized = normalizeTagLabel(label);

      if (!normalized) {
        return Promise.reject(new Error("A tag needs a label"));
      }

      var id = "tag:" + normalized;

      return adapter.get("tags", id).then(function ensure(existing) {
        if (existing) {
          return existing;
        }

        var record = {
          id: id,
          label: normalized,
          createdAt: nowIso()
        };

        return adapter.put("tags", record).then(function done() {
          return record;
        });
      });
    }

    function addTagToItem(itemId, label) {
      if (!itemId) {
        return Promise.reject(new Error("itemId is required"));
      }

      return ensureTag(label).then(function link(tag) {
        return adapter.getAll("itemTags").then(function ensureNoDuplicate(rows) {
          var exists = (Array.isArray(rows) ? rows : []).some(function match(row) {
            return row && row.itemId === itemId && row.tagId === tag.id;
          });

          if (exists) {
            return tag;
          }

          var record = {
            id: createJoinId("itemTag", itemId, tag.id),
            itemId: itemId,
            tagId: tag.id,
            addedAt: nowIso()
          };

          return adapter.put("itemTags", record).then(function done() {
            return tag;
          });
        });
      });
    }

    function removeTagFromItem(itemId, tagId) {
      return removeJoinRows("itemTags", function match(row) {
        return row && row.itemId === itemId && row.tagId === tagId;
      });
    }

    function getTagsForItem(itemId) {
      return adapter.getAll("itemTags").then(function filter(rows) {
        return (Array.isArray(rows) ? rows : [])
          .filter(function match(row) {
            return row && row.itemId === itemId;
          })
          .map(function toId(row) {
            return row.tagId;
          });
      });
    }

    // Hydrates library items with their tags and collections so the dashboard
    // can render, search, and edit them in one pass. tags/tagIds stay index-
    // aligned, and tagList carries {id, label} pairs so removal is reliable even
    // if a tag record is missing a label.
    function decorateItems(items) {
      var safeItems = Array.isArray(items) ? items : [];

      return Promise.all([
        adapter.getAll("itemTags"),
        adapter.getAll("tags"),
        adapter.getAll("itemCollections"),
        adapter.getAll("collections")
      ]).then(function combine(results) {
        var itemTagRows = Array.isArray(results[0]) ? results[0] : [];
        var tagRows = Array.isArray(results[1]) ? results[1] : [];
        var itemCollectionRows = Array.isArray(results[2]) ? results[2] : [];
        var collectionRows = Array.isArray(results[3]) ? results[3] : [];
        var tagLabelById = {};
        var collectionNameById = {};

        tagRows.forEach(function indexTag(tag) {
          if (tag && tag.id) {
            tagLabelById[tag.id] = tag.label;
          }
        });

        collectionRows.forEach(function indexCollection(collection) {
          if (collection && collection.id) {
            collectionNameById[collection.id] = collection.name;
          }
        });

        var tagListByItem = {};
        var collectionsByItem = {};
        var collectionListByItem = {};

        itemTagRows.forEach(function groupTag(row) {
          if (!row || !row.itemId || !row.tagId) {
            return;
          }

          if (!tagListByItem[row.itemId]) {
            tagListByItem[row.itemId] = [];
          }

          // Fall back to the tag id's slug when a label record is missing so a
          // tag is never silently dropped and stays removable.
          var label = tagLabelById[row.tagId];
          if (!label) {
            label = String(row.tagId).replace(/^tag:/, "");
          }

          tagListByItem[row.itemId].push({ id: row.tagId, label: label });
        });

        itemCollectionRows.forEach(function groupCollection(row) {
          if (!row || !row.itemId || !row.collectionId) {
            return;
          }

          if (!collectionsByItem[row.itemId]) {
            collectionsByItem[row.itemId] = [];
            collectionListByItem[row.itemId] = [];
          }

          collectionsByItem[row.itemId].push(row.collectionId);
          collectionListByItem[row.itemId].push({
            id: row.collectionId,
            name: collectionNameById[row.collectionId] || "Collection"
          });
        });

        return safeItems.map(function decorate(item) {
          if (!item || !item.id) {
            return item;
          }

          var decorated = {};

          Object.keys(item).forEach(function copyField(key) {
            decorated[key] = item[key];
          });

          var tagList = tagListByItem[item.id] || [];
          var collectionList = collectionListByItem[item.id] || [];

          decorated.tagList = tagList;
          decorated.tags = tagList.map(function toLabel(entry) {
            return entry.label;
          });
          decorated.tagIds = tagList.map(function toId(entry) {
            return entry.id;
          });
          decorated.collectionIds = collectionsByItem[item.id] || [];
          decorated.collectionList = collectionList;
          decorated.collectionNames = collectionList.map(function toName(entry) {
            return entry.name;
          });

          return decorated;
        });
      });
    }

    return {
      slugify: slugify,
      normalizeTagLabel: normalizeTagLabel,
      listCollections: listCollections,
      createCollection: createCollection,
      renameCollection: renameCollection,
      deleteCollection: deleteCollection,
      addItemToCollection: addItemToCollection,
      removeItemFromCollection: removeItemFromCollection,
      getCollectionsForItem: getCollectionsForItem,
      getItemIdsInCollection: getItemIdsInCollection,
      listTags: listTags,
      ensureTag: ensureTag,
      addTagToItem: addTagToItem,
      removeTagFromItem: removeTagFromItem,
      getTagsForItem: getTagsForItem,
      decorateItems: decorateItems
    };
  }

  var api = {
    createLibraryOrganizer: createLibraryOrganizer,
    slugify: slugify,
    normalizeTagLabel: normalizeTagLabel
  };

  root.YTTranscriptLibraryCollections = api;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : window);
