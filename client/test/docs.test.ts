// Every page of /docs builds, its links lead somewhere, and its numbers come from the engine (docs/check/engine.py compares those with it).
import assert from "node:assert/strict";
import { test } from "node:test";
import { build, contents, GROUPS, render, source } from "../docs/build.ts";

const pages = contents().map((p) => build(p.slug));
/** A page without the TeX that KaTeX keeps beside each equation for screen readers and copying. */
const shown = (html: string) => html.replace(/<annotation[^>]*>[\s\S]*?<\/annotation>/g, "");

test("every page builds: its equations typeset, its facts and figures exist", () => {
  assert.ok(pages.length >= 20);
  for (const p of pages) {
    assert.ok(p.title && p.summary && GROUPS.includes(p.group), p.slug);
    assert.ok(p.headings.length > 1, `${p.slug} has no headings`);
    const bad = shown(p.html).match(/\{\{|\}\}|katex-error|undefined|NaN/);
    assert.equal(bad, null, `${p.slug}: ${bad?.[0]}`);
    const prose = shown(p.html).replace(/<(pre|code)[^>]*>[\s\S]*?<\/\1>/g, "").replace(/<[^>]+>/g, "");
    assert.ok(!prose.includes("$"), `${p.slug} shows an equation's source`);
  }
});

test("a wrong equation, an unknown fact and an unknown figure stop the build", () => {
  assert.throws(() => render("$\\frac{1$"));
  assert.throws(() => render("{{arm.elbow.colour}}"), /no fact/);
  assert.throws(() => render("{{figure nothing}}\n"), /no figure/);
});

test("the pages stay in the order of their groups", () => {
  const order = pages.map((p) => GROUPS.indexOf(p.group));
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
});

test("links lead to a page and a heading that exist", () => {
  const ids = new Map(pages.map((p) => [p.slug, new Set(p.headings.map((h) => h.id))]));
  for (const p of pages) for (const [, href] of p.html.matchAll(/href="([^"]+)"/g)) {
    if (/^(https:|mailto:)/.test(href) || ["/download", "/invite"].includes(href)) continue;
    const [path, hash] = href.split("#"), slug = path ? path.replace("/docs/", "") : p.slug;
    assert.ok(ids.has(slug), `${p.slug} links to ${href}`);
    if (hash) assert.ok(ids.get(slug)!.has(hash), `${p.slug} links to ${href}`);
  }
});

test("a page has no two headings with one address", () => {
  for (const p of pages) assert.equal(new Set(p.headings.map((h) => h.id)).size, p.headings.length, p.slug);
});

test("torques of the sample robot are never typed by hand", () => {
  // Inputs of an example are the author's to choose; what pyros answers is not.
  const chosen = ["5 N·m", "2 N·m", "40 N·m", "0.5 N·m", "0.1 N·m"];
  for (const p of pages) {
    const typed = [...source(p.slug).markdown.replace(/\{\{[^}]*\}\}/g, "#").matchAll(/(?<![\d.#])\d+(?:\.\d+)? N·m/g)].map((m) => m[0]);
    assert.deepEqual(typed.filter((t) => !chosen.includes(t)), [], p.slug);
  }
});
