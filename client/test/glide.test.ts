// node --test test/   (Node runs the TypeScript itself)
import assert from "node:assert/strict";
import { test } from "node:test";
import { Glide } from "../src/home/glide.ts";

const STOPS = [2000, 5000, 6200, 9000];

/** A page with a clock: events and frames in the order a browser sends them. */
function page(stops: { y: number; busy?: () => boolean; hurry?: () => void }[] = STOPS.map((y) => ({ y }))) {
  const g = new Glide();
  g.stops = stops;
  g.max = 12000;
  g.fast = 3;
  let now = 1000;
  const wait = (ms: number) => { for (let t = 0; t < ms; t += 8) { now += 8; g.step(8, now); } };
  const send = (d: number, gap = 8) => { g.push(d, now); wait(gap); };
  /** A push of the fingers on a trackpad: quicker and quicker, then about a second of fading steps. */
  const flick = (top: number, gap = 8) => {
    const way = Math.sign(top), size = Math.abs(top);
    for (let i = 1; i <= 6; i++) send((way * size * i) / 6, gap);
    for (let v = size; v > 1; v *= 0.93) send(way * v, gap);
  };
  return { g, wait, send, flick };
}

test("one flick goes to the next scene and no further, however hard it is", () => {
  for (const hard of [200, 400, 900]) for (const gap of [8, 16, 33, 50]) {
    const { g, wait, flick } = page();
    const seen = STOPS.map(() => { flick(hard, gap); wait(1300); return g.y; });
    assert.deepEqual(seen, STOPS, `a push of ${hard}, a step every ${gap} ms`);
  }
});

test("the same going up", () => {
  const { g, wait, flick } = page();
  g.jump(12000);
  const seen = STOPS.map(() => { flick(-400); wait(1300); return g.y; });
  assert.deepEqual(seen, [...STOPS].reverse());
  flick(-400); wait(1300);
  assert.equal(g.y, 0);
});

test("a small movement goes as far as it asks, not to a scene", () => {
  const { g, wait, send } = page();
  for (let i = 0; i < 10; i++) send(12, 16);
  wait(900);
  assert.equal(g.y, 120);
});

test("slow scrolling is not held at a scene", () => {
  const { g, wait, send } = page();
  g.jump(1950);
  for (let i = 0; i < 6; i++) send(40, 200);
  wait(900);
  assert.ok(g.y > 2100, `stuck at ${g.y}`);
});

test("a mouse wheel that keeps turning gets past every scene", () => {
  const { g, send } = page();
  let ticks = 0;
  while (g.y < 11900 && ticks < 400) { send(120, 48); ticks++; }
  assert.ok(g.y >= 11900, `stuck at ${g.y}`);
});

test("turning round takes effect at once", () => {
  const { g, wait, send } = page();
  send(900); send(900);
  const y = g.y;
  send(-60);
  wait(900);
  assert.ok(g.y < y, `${g.y} is not above ${y}`);
});

test("a scene that's still playing is not left; a second push makes it play faster", () => {
  let busy = true, hurried = 0;
  const { g, wait, flick } = page([{ y: 2000, busy: () => busy, hurry: () => { hurried++; } }, { y: 5000 }]);
  flick(400); wait(300);
  flick(400); wait(300);
  assert.equal(g.y, 2000);
  assert.ok(hurried > 0);
  busy = false;
  flick(400); wait(1300);
  assert.equal(g.y, 5000);
});

test("and it never keeps anyone from going back", () => {
  const { g, wait, flick } = page([{ y: 2000, busy: () => true }]);
  flick(400); wait(300);
  flick(-400); wait(1300);
  assert.equal(g.y, 0);
});

test("keys, the scrollbar and links move the page as they always did", () => {
  const { g, wait, flick } = page();
  g.jump(7000);
  assert.equal(g.moving, false);
  flick(400); wait(1300);
  assert.equal(g.y, 9000);
});

test("it starts and stops softly, never too fast, and never swings past its place", () => {
  const { g, wait, send } = page([]);
  send(4000, 0);
  let before = g.y, most = 0, top = 0;
  let v = 0;
  for (let i = 0; i < 400; i++) {
    wait(8);
    const now = (g.y - before) / 8;
    most = Math.max(most, Math.abs(now - v));
    top = Math.max(top, now);
    assert.ok(now >= 0, "it swung back");
    v = now;
    before = g.y;
  }
  assert.equal(g.y, 4000);
  assert.ok(top <= 3.01, `${top} px/ms`);
  assert.ok(most < 1.2, `a jerk of ${most}`);
});

test("flicking again and again, faster than the page moves, still shows every scene", () => {
  const { g, flick } = page();
  const rested = new Set<number>();
  const step = g.step.bind(g);
  g.step = (dt, now) => {
    const y = g.y;
    step(dt, now);
    const speed = Math.abs(g.y - y) / dt;
    for (const s of STOPS) if (Math.abs(g.y - s) <= 61 && speed < g.fast / 4) rested.add(s);
  };
  for (let i = 0; i < 14; i++) flick(500, 4);
  for (const y of STOPS) assert.ok(rested.has(y), `went past ${y}`);
});
