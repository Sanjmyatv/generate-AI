import assert from "node:assert/strict";
import { test } from "node:test";
import { hotFirst, wallSpan } from "./template-order";

const tpl = (id: string, trendingFeaturedAt: string | null = null) => ({ id, trendingFeaturedAt });

test("hot order: the admin's picks in the order added, then the most used, then the rest, each once", () => {
  const list = [tpl("new"), tpl("b", "2026-12-02"), tpl("used"), tpl("a", "2026-12-01"), tpl("old")];
  assert.deepEqual(hotFirst(list, ["used", "b", "gone"]).map((t) => t.id), ["a", "b", "used", "new", "old"]);
  assert.deepEqual(hotFirst(list.slice(0, 1), []).map((t) => t.id), ["new"]);
});

test("a tall template takes more rows than a wide one, and an unreadable shape counts as 3:4", () => {
  assert.equal(wallSpan("9:16"), 37);
  assert.equal(wallSpan("16:9"), 12);
  assert.equal(wallSpan("auto"), wallSpan("3:4"));
});
