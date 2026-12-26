// An invite works for one person, and each person gets seven of their own.
import assert from "node:assert/strict";
import { test } from "node:test";
import { BROWSERS, EACH, GET, Invites, POST, type Reply, type Store } from "../api/invite.ts";

function setUp() {
  const kept = new Map<string, string>();
  const store: Store = {
    create: async (key, value) => !kept.has(key) && !!kept.set(key, value),
    read: async (key) => kept.get(key),
    keys: async (prefix) => [...kept.keys()].filter((key) => key.startsWith(prefix)),
    link: async (path) => `https://bucket/${path}?signed`,
  };
  const invites = new Invites(store, "a secret");
  return { kept, invites, first: invites.sign("i", "0123456789abcdef", 0) };
}
const who = (n: number) => String(n).padStart(36, "0");
const inside = (r: Reply) => {
  assert.equal(r.state, "in");
  return r as Extract<Reply, { state: "in" }>;
};

test("of many people accepting one invite at once, one gets in", async () => {
  const { invites, first } = setUp();
  const all = await Promise.all(Array.from({ length: 20 }, (_, n) => invites.answer({ do: "accept", code: first, who: who(n) })));
  assert.deepEqual(all.map((a) => a.reply.state).sort(), ["in", ...Array(19).fill("used")]);
  assert.equal(all.filter((a) => a.cookie).length, 1);
  assert.equal((await invites.answer({ do: "look", code: first })).reply.state, "used");
});

test("looking at an invite doesn't use it, and trying again after a lost answer works", async () => {
  const { invites, first, kept } = setUp();
  assert.equal((await invites.answer({ do: "look", code: first })).reply.state, "invite");
  assert.equal(kept.size, 0);
  const once = await invites.answer({ do: "accept", code: first, who: who(1) });
  assert.deepEqual(await invites.answer({ do: "accept", code: first, who: who(1) }), once);
});

test("everyone who accepts gets seven invites, and so do the people they invite", async () => {
  const { invites, first } = setUp();
  let code = first;
  const seen = new Set<string>();
  for (let level = 0; level < 4; level++) {
    const { reply, cookie } = await invites.answer({ do: "accept", code, who: who(level) });
    const mine = inside(reply).invites;
    assert.equal(mine.length, EACH);
    mine.forEach((i) => seen.add(i.code));
    code = mine[level].code;
    await invites.answer({ do: "accept", code, who: who(level + 1) });
    assert.deepEqual(inside((await invites.answer({}, cookie)).reply).invites.map((i) => i.used), mine.map((_, n) => n === level));
    code = mine[level + 1].code;
  }
  assert.equal(seen.size, 4 * EACH);
});

test("someone who is in doesn't use up another invite", async () => {
  const { invites, first } = setUp();
  const { reply, cookie } = await invites.answer({ do: "accept", code: first, who: who(1) });
  const mine = inside(reply).invites[0].code;
  inside((await invites.answer({ do: "accept", code: mine, who: who(1) }, cookie)).reply);
  assert.equal((await invites.answer({ do: "look", code: mine })).reply.state, "invite");
});

test("a personal link opens in three browsers and no more", async () => {
  const { invites, first } = setUp();
  const { link } = inside((await invites.answer({ do: "accept", code: first, who: who(1) })).reply);
  assert.equal((await invites.answer({ do: "look", code: link })).reply.state, "personal");
  const more = await Promise.all(Array.from({ length: 6 }, () => invites.answer({ do: "accept", code: link })));
  assert.equal(more.filter((a) => a.reply.state === "in").length, BROWSERS - 1);
  assert.equal(more.filter((a) => a.reply.state === "full").length, 6 - (BROWSERS - 1));
});

test("made-up, altered and misused codes are refused", async () => {
  const { invites, first } = setUp();
  const { reply, cookie } = await invites.answer({ do: "accept", code: first, who: who(1) });
  const { link } = inside(reply);
  const other = new Invites(setUp().invites.store, "another secret").sign("i", "0123456789abcdef", 1);
  for (const code of [undefined, 7, "", "i", first.replace(/.$/, (c) => (c === "0" ? "1" : "0")), other, cookie, `i${link.slice(1)}`])
    assert.equal((await invites.answer({ do: "accept", code, who: who(2) })).reply.state, "wrong", String(code));
  for (const fake of [link, first, `c${link.slice(1)}`, "nonsense"]) assert.equal(invites.me(fake), undefined);
});

test("only someone who is in gets a download, and only a release's file", async () => {
  const { invites, first } = setUp();
  const { cookie } = await invites.answer({ do: "accept", code: first, who: who(1) });
  assert.match((await invites.download("v2.3.2/pyros-2.3.2-win32-x64.exe", cookie))!, /signed$/);
  assert.equal(await invites.download("v2.3.2/pyros-2.3.2-win32-x64.exe"), undefined);
  for (const path of [null, "", "release.json", "invites/used/x", "v2.3.2/../release.json", "v2.3.2/pyros-/../../release.json"])
    assert.equal(await invites.download(path, cookie), undefined, String(path));
});

test("an email is kept once, under a name that doesn't give it away", async () => {
  const { invites, kept } = setUp();
  const leave = async (email: unknown) => (await invites.answer({ do: "list", email })).reply.state;
  assert.equal(await leave("Asha@Example.com "), "listed");
  assert.equal(await leave("asha@example.com"), "listed before");
  for (const no of [undefined, "", "asha", "a@b", "a b@c.de", "a,b@c.de", `${"a".repeat(250)}@b.de`]) assert.equal(await leave(no), "not an email", String(no));
  assert.deepEqual((await invites.waiting()).map((w) => w.email), ["asha@example.com"]);
  assert.match([...kept.keys()].join(), /^waitlist\/[0-9a-f]{64}$/);
});

test("without its settings the server says so and gives nothing away", async () => {
  const url = "https://www.getpyros.com/api/invite";
  assert.equal((await POST(new Request(url, { method: "POST", body: "{}" }))).status, 503);
  assert.equal((await GET(new Request(`${url}?file=v2.3.2/SHA256SUMS`))).headers.get("location"), "/invite");
});
