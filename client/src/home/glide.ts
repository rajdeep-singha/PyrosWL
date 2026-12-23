// One push of the wheel or trackpad takes you to the next scene, however hard it is. A scene is a place worth stopping at: the end of
// a scroll-linked sequence, or an app clip in the middle of the screen. Small movements scroll the page as far as they ask for.

export type Stop = {
  /** Where the page rests, in pixels from its top. */
  y: number;
  /** Still playing: the page waits here. */
  busy?: () => boolean;
  /** Pushed again while it plays. */
  hurry?: () => void;
};

const PAUSE = 140; // ms without an event: the next one is a new push
const STEADY = 450; // ms at a stop after which a wheel that keeps turning just as fast goes on
const FAR = 60; // pixels: this close to a scene the page is nearly at rest, and a new push means the next one
const EASE = 90; // ms: how softly the page follows
const GATHER = 22; // ms: how softly it gets going. A quarter of EASE is the most that never swings past the place it goes to

/** Decides where the page goes. It knows nothing of the browser, so test/glide.test.ts can drive it. */
export class Glide {
  y: number;
  to: number;
  stops: Stop[] = [];
  max = Infinity;
  /** The fastest it goes, in pixels per ms. */
  fast = Infinity;
  private v = 0;
  private at: Stop | undefined; // the stop this push ends at
  private since = 0; // when the page got there
  private began = -1e9;
  private last = -1e9;
  private low = 0;
  private peak = 0;
  private way = 0;
  constructor(y = 0) { this.y = this.to = y; }

  get moving() { return this.y !== this.to; }

  /** The page was moved by something else: keys, the scrollbar, a link. */
  jump(y: number) { this.y = this.to = y; this.v = 0; this.at = undefined; }

  push(d: number, now: number) {
    if (!d) return;
    const size = Math.abs(d), way = Math.sign(d);
    // A trackpad goes on sending smaller and smaller steps after the fingers have left it. A step that's clearly bigger than the ones before is a new push.
    const fresh = now - this.last > PAUSE || way !== this.way || (now - this.began > 250 && size > this.low * 1.6 + 6);
    if (fresh) { this.began = now; this.low = size; this.peak = size; }
    if (size > this.peak) this.low = this.peak = size; // still gathering speed
    this.low = Math.min(this.low, size);
    if (way !== this.way) this.to = this.y; // turning round takes effect at once
    this.last = now;
    this.way = way;

    if (this.at) {
      const steady = !this.moving && now - this.since > STEADY && size > this.peak * 0.7;
      if (!fresh && !steady) return;
      if (way === this.held && Math.abs(this.to - this.y) > FAR) return; // still on the way there
      if (this.at.busy?.() && way === this.held) { this.at.hurry?.(); return; }
      this.at = undefined;
    }
    const want = Math.max(0, Math.min(this.max, this.to + d));
    const next = this.stops.filter((s) => (way > 0 ? s.y > this.to + 1 && s.y <= want : s.y < this.to - 1 && s.y >= want));
    this.at = way > 0 ? next[0] : next.at(-1);
    this.held = way;
    this.to = this.at?.y ?? want;
    this.since = now;
  }
  private held = 0;

  /** Moves the page for `dt` ms. */
  step(dt: number, now: number) {
    const left = this.to - this.y;
    if (!left) return;
    this.since = now;
    // in steps of at most 4 ms, so a slow screen gets the same movement as a fast one
    for (let t = dt; t > 0; t -= 4) {
      const ms = Math.min(t, 4), aim = Math.max(-this.fast, Math.min(this.fast, (this.to - this.y) / EASE));
      this.v += (aim - this.v) * (1 - Math.exp(-ms / GATHER));
      this.y += this.v * ms;
    }
    if ((this.to - this.y) * left <= 0 || Math.abs(this.to - this.y) < 0.4) { this.y = this.to; this.v = 0; }
  }
}

const scenes = new Map<Element, Pick<Stop, "busy" | "hurry">>();
/** Makes `el` a stop (it can be given as a React ref): its middle comes to the middle of the screen, or, for a .stop marker, its place comes to the top. */
export function scene(el: Element | null, play: Pick<Stop, "busy" | "hurry"> = {}) {
  if (!el) return;
  scenes.set(el, play);
  return () => { scenes.delete(el); };
}

/** Runs the wheel and trackpad for the page, until the returned function is called. Touch has the browser's own version: scroll snapping, in index.css. */
export function glide() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return () => {};
  const root = document.documentElement, g = new Glide(scrollY);
  let raf = 0, before = 0, set = scrollY;

  const measure = () => {
    g.max = root.scrollHeight - innerHeight;
    g.fast = innerHeight * 0.0034;
    g.stops = [...scenes].map(([el, play]) => {
      const r = el.getBoundingClientRect(), top = r.top + scrollY;
      const y = r.height <= 1 ? top : r.height > innerHeight ? top - 10 : top + r.height / 2 - innerHeight / 2;
      return { y: Math.round(Math.max(0, Math.min(g.max, y))), ...play };
    }).sort((a, b) => a.y - b.y);
  };
  const tick = (now: number) => {
    g.step(Math.min(now - before, 50), now);
    before = now;
    set = g.y;
    scrollTo({ top: g.y, behavior: "instant" });
    raf = g.moving ? requestAnimationFrame(tick) : 0;
  };
  const wheel = (e: WheelEvent) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.defaultPrevented || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    e.preventDefault();
    root.style.scrollSnapType = "none"; // a tablet with a trackpad: this one is in charge
    if (!raf) { measure(); if (Math.abs(scrollY - g.y) > 1) g.jump(scrollY); }
    g.push(e.deltaY * (e.deltaMode === 1 ? 18 : e.deltaMode === 2 ? innerHeight : 1), e.timeStamp);
    if (!raf && g.moving) { before = performance.now(); raf = requestAnimationFrame(tick); }
  };
  const moved = () => {
    if (Math.abs(scrollY - set) < 3) return;
    cancelAnimationFrame(raf);
    raf = 0;
    set = scrollY;
    g.jump(scrollY);
  };
  addEventListener("wheel", wheel, { passive: false });
  addEventListener("scroll", moved, { passive: true });
  root.classList.add("scenes");
  return () => {
    removeEventListener("wheel", wheel);
    removeEventListener("scroll", moved);
    cancelAnimationFrame(raf);
    root.classList.remove("scenes");
    root.style.scrollSnapType = "";
  };
}
