const assert = require("node:assert/strict");
const test = require("node:test");

const store = require("../src/utils/libraryStore.js");
const collections = require("../src/utils/libraryCollections.js");

function makeOrganizer() {
  const adapter = store.createMemoryAdapter();
  const organizer = collections.createLibraryOrganizer({ adapter });

  return { adapter, organizer };
}

test("creates a collection and lists it", async () => {
  const { organizer } = makeOrganizer();

  const created = await organizer.createCollection("Coding");

  assert.equal(created.name, "Coding");
  assert.equal(created.id, "collection:coding");

  const all = await organizer.listCollections();
  assert.equal(all.length, 1);
});

test("creating a collection with the same name is idempotent", async () => {
  const { organizer } = makeOrganizer();

  await organizer.createCollection("School");
  await organizer.createCollection("School");

  const all = await organizer.listCollections();
  assert.equal(all.length, 1);
});

test("renames a collection", async () => {
  const { organizer } = makeOrganizer();

  const created = await organizer.createCollection("Old Name");
  await organizer.renameCollection(created.id, "New Name");

  const all = await organizer.listCollections();
  assert.equal(all[0].name, "New Name");
});

test("adds and removes an item from a collection without duplicates", async () => {
  const { organizer } = makeOrganizer();
  const collection = await organizer.createCollection("Research");

  await organizer.addItemToCollection("video:aaa", collection.id);
  await organizer.addItemToCollection("video:aaa", collection.id);

  let members = await organizer.getItemIdsInCollection(collection.id);
  assert.deepEqual(members, ["video:aaa"]);

  await organizer.removeItemFromCollection("video:aaa", collection.id);
  members = await organizer.getItemIdsInCollection(collection.id);
  assert.equal(members.length, 0);
});

test("deleting a collection removes its item links", async () => {
  const { adapter, organizer } = makeOrganizer();
  const collection = await organizer.createCollection("Temp");

  await organizer.addItemToCollection("video:aaa", collection.id);
  await organizer.deleteCollection(collection.id);

  const remainingLinks = await adapter.getAll("itemCollections");
  assert.equal(remainingLinks.length, 0);

  const remainingCollections = await organizer.listCollections();
  assert.equal(remainingCollections.length, 0);
});

test("tags are normalized (strips #, lowercases, dashes spaces)", async () => {
  const { organizer } = makeOrganizer();

  const tag = await organizer.addTagToItem("video:aaa", "#YouTube Research");

  assert.equal(tag.label, "youtube-research");
  assert.equal(tag.id, "tag:youtube-research");
});

test("adding the same tag twice does not duplicate the join row", async () => {
  const { adapter, organizer } = makeOrganizer();

  await organizer.addTagToItem("video:aaa", "ai");
  await organizer.addTagToItem("video:aaa", "ai");

  const links = await adapter.getAll("itemTags");
  assert.equal(links.length, 1);

  const tags = await organizer.listTags();
  assert.equal(tags.length, 1);
});

test("removes a tag from an item", async () => {
  const { organizer } = makeOrganizer();

  const tag = await organizer.addTagToItem("video:aaa", "ai");
  await organizer.removeTagFromItem("video:aaa", tag.id);

  const tagIds = await organizer.getTagsForItem("video:aaa");
  assert.equal(tagIds.length, 0);
});

test("decorateItems hydrates tags and collection ids", async () => {
  const { organizer } = makeOrganizer();
  const collection = await organizer.createCollection("Coding");

  await organizer.addTagToItem("video:aaa", "ai");
  await organizer.addTagToItem("video:aaa", "essay");
  await organizer.addItemToCollection("video:aaa", collection.id);

  const decorated = await organizer.decorateItems([
    { id: "video:aaa", type: "video", title: "Example" },
    { id: "video:bbb", type: "video", title: "No tags" }
  ]);

  assert.deepEqual(decorated[0].tags.sort(), ["ai", "essay"]);
  assert.deepEqual(decorated[0].collectionIds, [collection.id]);
  assert.deepEqual(decorated[1].tags, []);
  assert.deepEqual(decorated[1].collectionIds, []);
});

test("decorateItems keeps tags and tagIds index-aligned and exposes tagList", async () => {
  const { organizer } = makeOrganizer();

  const aiTag = await organizer.addTagToItem("video:aaa", "ai");
  const essayTag = await organizer.addTagToItem("video:aaa", "essay");

  const decorated = await organizer.decorateItems([
    { id: "video:aaa", type: "video", title: "Example" }
  ]);
  const item = decorated[0];

  // tags[i] must correspond to tagIds[i] so removal by index is reliable.
  assert.equal(item.tags.length, item.tagIds.length);
  item.tags.forEach((label, i) => {
    const entry = item.tagList.find((t) => t.id === item.tagIds[i]);
    assert.ok(entry, "tagList has an entry for tagIds[" + i + "]");
    assert.equal(entry.label, label);
  });

  const ids = item.tagIds.slice().sort();
  assert.deepEqual(ids, [aiTag.id, essayTag.id].sort());
});

test("decorateItems exposes collection names for card display", async () => {
  const { organizer } = makeOrganizer();
  const research = await organizer.createCollection("Research");

  await organizer.addItemToCollection("video:aaa", research.id);

  const decorated = await organizer.decorateItems([
    { id: "video:aaa", type: "video", title: "Example" }
  ]);

  assert.deepEqual(decorated[0].collectionNames, ["Research"]);
  assert.equal(decorated[0].collectionList[0].id, research.id);
});

test("decorateItems still surfaces a tag whose label record is missing", async () => {
  // Simulate an orphaned itemTags row (label record absent) and confirm the tag
  // is not silently dropped and stays removable via its id.
  const { adapter, organizer } = makeOrganizer();
  await adapter.put("itemTags", {
    id: "itemTag:orphan",
    itemId: "video:aaa",
    tagId: "tag:missing-label",
    addedAt: new Date().toISOString()
  });

  const decorated = await organizer.decorateItems([
    { id: "video:aaa", type: "video", title: "Example" }
  ]);
  const item = decorated[0];

  assert.equal(item.tags.length, 1);
  assert.equal(item.tagIds.length, 1);
  assert.equal(item.tags[0], "missing-label");
  assert.equal(item.tagIds[0], "tag:missing-label");
});

test("a collection can hold videos, playlists, and channel groups together", async () => {
  const { organizer } = makeOrganizer();
  const folder = await organizer.createCollection("AI Research");

  await organizer.addItemToCollection("video:abc12345678", folder.id);
  await organizer.addItemToCollection("playlist:PL123", folder.id);
  await organizer.addItemToCollection("channel:UC123456789012345678901", folder.id);

  const members = await organizer.getItemIdsInCollection(folder.id);
  assert.deepEqual(members.sort(), [
    "channel:UC123456789012345678901",
    "playlist:PL123",
    "video:abc12345678"
  ]);
});

test("deleting a collection removes only the folder, not the saved items", async () => {
  const adapter = store.createMemoryAdapter();
  const libraryStore = store.createLibraryStore({ adapter });
  const organizer = collections.createLibraryOrganizer({ adapter });

  await libraryStore.saveTranscriptItem({
    id: "video:abc12345678",
    type: "video",
    title: "Kept video",
    transcriptText: "hello"
  });

  const folder = await organizer.createCollection("Temp folder");
  await organizer.addItemToCollection("video:abc12345678", folder.id);

  await organizer.deleteCollection(folder.id);

  // Collection is gone...
  const remaining = await organizer.listCollections();
  assert.equal(remaining.length, 0);

  // ...but the saved transcript survives.
  const item = await libraryStore.getItem("video:abc12345678");
  assert.ok(item, "saved transcript must remain after collection delete");
  assert.equal(item.title, "Kept video");
});
