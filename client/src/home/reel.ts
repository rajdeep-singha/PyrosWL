// The opening film is a stack of still frames drawn to a canvas. Each one is Apptronik's open Apollo
// model, posed and lit in Blender; its arms turn orange when pyros says they are overloaded. There are two cuts: wide (1920×1200) and tall (900×1800) for phones.
export const GROUND = "#0a0909";
export const isTall = () => innerWidth / innerHeight < 0.8;

/** Where a frame lands on the screen. */
export type Fit = { x: number; y: number; w: number; h: number };

export class Reel {
  private imgs: HTMLImageElement[] = [];
  private ready: boolean[] = [];
  private started = false;
  private got = 0;
  private url: (i: number) => string;
  readonly n: number;
  onframe: () => void = () => {};
  get mostly() { return this.got >= this.n * 0.5; }
  constructor(url: (i: number) => string, n: number) { this.url = url; this.n = n; }

  /** Every 16th frame, then the gaps, so a fast scroll always has something close to show. */
  load(first: number[] = []) {
    if (this.started) return;
    this.started = true;
    const order = new Set(first);
    for (let step = 16; step >= 1; step >>= 1) for (let i = 0; i < this.n; i += step) order.add(i);
    const queue = [...order];
    const next = () => {
      const i = queue.shift();
      if (i === undefined) return;
      const img = new Image();
      // decoded before it's needed, so drawing it never holds up the scroll
      img.onload = () => { img.decode().catch(() => {}).then(() => { this.ready[i] = true; this.got++; this.onframe(); next(); }); };
      img.onerror = () => { this.got++; next(); };
      img.src = this.url(i);
      this.imgs[i] = img;
    };
    for (let k = 0; k < 8; k++) next();
  }

  /** Frame i, or the nearest one that has arrived. */
  at(i: number) {
    for (let d = 0; d < this.n; d++) {
      if (this.ready[i - d]) return this.imgs[i - d];
      if (this.ready[i + d]) return this.imgs[i + d];
    }
  }
}

export const pad = (i: number, n: number) => String(i).padStart(n, "0");

/** Where a frame lies to fill the screen. Very wide screens get it a little over full height, with its sides faded out. */
export function screenFit(vw: number, vh: number, tall: boolean, keep = 0.12, low = 0.1): Fit {
  const [iw, ih] = tall ? [900, 1800] : [1920, 1200];
  const s = Math.min(Math.max(vw / iw, vh / ih), (vh / ih) * 1.16);
  return { w: iw * s, h: ih * s, x: (vw - iw * s) * (iw * s < vw ? 0.5 : keep), y: (vh - ih * s) * (tall ? 0.5 : low) };
}

/** Draws a frame at `fit`, seen through `view` (the whole canvas when there is none). Wherever the view is bigger than the frame, the frame's edge fades into the ground. */
export function paint(canvas: HTMLCanvasElement, img: HTMLImageElement | undefined, tall: boolean, fit: Fit, view?: Fit, alpha = 1) {
  const vw = canvas.clientWidth, vh = canvas.clientHeight, dpr = Math.min(devicePixelRatio || 1, tall ? 2 : 1.5);
  const W = Math.round(vw * dpr), H = Math.round(vh * dpr);
  if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
  const c = canvas.getContext("2d")!;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, vw, vh);
  if (alpha <= 0) return;
  const v = view ?? { x: 0, y: 0, w: vw, h: vh };
  c.save();
  c.globalAlpha = alpha;
  c.beginPath();
  c.rect(v.x, v.y, v.w, v.h);
  c.clip();
  c.fillStyle = GROUND;
  c.fillRect(v.x, v.y, v.w, v.h);
  if (img) {
    c.imageSmoothingQuality = "high";
    c.drawImage(img, fit.x, fit.y, fit.w, fit.h);
    const right = fit.x + fit.w, bottom = fit.y + fit.h, across = fit.w * (tall ? 0.03 : 0.14), down = fit.h * 0.14;
    const fade = (x0: number, y0: number, x1: number, y1: number) => {
      const g = c.createLinearGradient(x0, y0, x1, y1);
      g.addColorStop(0, GROUND);
      g.addColorStop(1, "rgba(10,9,9,0)");
      c.fillStyle = g;
      if (x0 === x1) c.fillRect(v.x, Math.min(y0, y1) - 1, v.w, Math.abs(y1 - y0) + 2);
      else c.fillRect(Math.min(x0, x1) - 1, v.y, Math.abs(x1 - x0) + 2, v.h);
    };
    if (fit.y > v.y + 1) fade(0, fit.y, 0, fit.y + down);
    if (bottom < v.y + v.h - 1) fade(0, bottom, 0, bottom - down);
    if (fit.x > v.x + 1) fade(fit.x, 0, fit.x + across, 0);
    if (right < v.x + v.w - 1) fade(right, 0, right - across, 0);
  }
  c.restore();
}

const clamp = (x: number) => Math.max(0, Math.min(1, x));
export const ramp = (x: number, a: number, b: number) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
/** 0 → 1 → 0: in between a and b, out between c and d. */
export const during = (x: number, a: number, b: number, c: number, d: number) => ramp(x, a, b) * (1 - ramp(x, c, d));

type Follow = {
  /** p goes below 0 while the root is still on its way up the screen, and nothing is drawn while it's far away. */
  early?: boolean;
  /** Between these two values of p the picture never runs faster than `secs` for the whole way, however fast the page moves. */
  span?: [number, number];
  secs?: number;
};

/**
 * Calls draw(p) as the page scrolls, where p is how many screens of `root` have gone by. It eases towards the scroll position, so
 * a mouse wheel's steps don't show, and it takes its time over a sequence, so a hard flick shows it instead of skipping it. With
 * reduced motion it goes straight there.
 */
export function onScrub(root: HTMLElement, draw: (p: number) => void, { early = false, span: [a, b] = [0, 0], secs = 1.8 }: Follow = {}) {
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let at = NaN, raf = 0, before = 0, rate = 1;
  const want = () => {
    const p = -root.getBoundingClientRect().top / innerHeight;
    return early ? Math.max(-3, Math.min(root.offsetHeight / innerHeight + 2, p)) : Math.max(0, p);
  };
  const tick = (now: number) => {
    const to = want(), dt = Math.min(now - before, 50) / 1000;
    before = now;
    if (Number.isNaN(at) || still || Math.abs(to - at) < 0.0015 || to < a - 1.5 || to > b + 1.5) at = to;
    else {
      const next = at + (to - at) * (1 - Math.exp(-dt / 0.08)), most = ((b - a) / secs) * rate * dt;
      if (at < a) at = Math.min(next, a + 1e-6);
      else if (at > b) at = Math.max(next, b - 1e-6);
      else at += Math.max(-most, Math.min(most, next - at));
    }
    if (at === to) rate = 1;
    draw(at);
    raf = at === to ? 0 : requestAnimationFrame(tick);
  };
  const wake = () => { if (!raf) { before = performance.now() - 16; raf = requestAnimationFrame(tick); } };
  const redraw = () => { at = NaN; wake(); };
  addEventListener("scroll", wake, { passive: true });
  addEventListener("resize", redraw);
  wake();
  return {
    redraw: wake,
    /** Still on its way through the sequence. */
    busy: () => !still && Math.min(want(), b) - at > 0.06,
    hurry: () => { rate = 2.2; },
    stop: () => { cancelAnimationFrame(raf); removeEventListener("scroll", wake); removeEventListener("resize", redraw); },
  };
}
