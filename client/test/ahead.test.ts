import assert from "node:assert/strict";
import { test } from "node:test";
import { Ahead, order } from "../src/home/ahead.ts";

test("frames come coarse first, each of them once", () => {
  assert.deepEqual(order(40).slice(0, 5), [0, 16, 32, 8, 24]);
  assert.equal(order(40, [7])[0], 7);
  assert.deepEqual([...order(40, [7])].sort((a, b) => a - b), Array.from({ length: 40 }, (_, i) => i));
});

test("sequences are fetched from the top of the page down, a few files at a time, and one failing doesn't stop the rest", async () => {
  const got: string[] = [];
  let now = 0, most = 0;
  const a = new Ahead(async (url) => {
    most = Math.max(most, ++now);
    await new Promise((r) => setTimeout(r, 1));
    now--;
    got.push(url);
    if (url === "b1") throw new Error("offline");
  }, 3);
  const part = (name: string, top: number) => ({ top: () => top, urls: () => Array.from({ length: 5 }, (_, i) => name + i) });
  a.add(part("c", 900));
  a.add(part("a", 100));
  const forget = a.add(part("gone", 300));
  a.add(part("b", 500));
  forget();
  await a.run();
  assert.deepEqual(got.map((u) => u[0]).join(""), "aaaaabbbbbccccc");
  assert.equal(most, 3);
});
