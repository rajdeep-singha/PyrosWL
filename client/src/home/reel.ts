// The page's film is a stack of still frames drawn to a canvas as you scroll. Each one is the arm pyros designed, rendered from
// the files pyros wrote. There are two cuts: wide (1920×1200) and tall (900×1800) for phones.
export const isTall = () => innerWidth / innerHeight < 0.8;

/** Where a frame lands on the screen, so labels can be pinned to joints. */
export type Fit = { x: number; y: number; w: number; h: number };

export class Reel {
  private imgs: HTMLImageElement[] = [];
  private ready: boolean[] = [];
  private started = false;
  private url: (i: number) => string;
  readonly n: number;
  onframe: () => void = () => {};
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
      img.onload = () => { this.ready[i] = true; this.onframe(); next(); };
      img.onerror = next;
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

/** Fills the canvas with a frame, moved `right` by a share of the screen. Very wide screens get the frame a little over full height, with its sides faded out. */
export function paint(canvas: HTMLCanvasElement, img: HTMLImageElement | undefined, tall: boolean, right = 0): Fit {
  const vw = canvas.clientWidth, vh = canvas.clientHeight, dpr = Math.min(devicePixelRatio || 1, tall ? 2 : 1.5);
  const [iw, ih] = tall ? [900, 1800] : [1920, 1200];
  // squarer screens get it a little under full height, so the arm stays clear of the words
  const s = Math.min(Math.max(vw / iw, (vh / ih) * (tall ? 1 : 0.86)), (vh / ih) * 1.16);
  const fit = { w: iw * s, h: ih * s, x: (vw - iw * s) * (iw * s < vw && !tall ? 0.8 : 0.5) + right * vw, y: tall ? vh - ih * s : (vh - ih * s) * (ih * s < vh ? 0.8 : 0.6) };
  const W = Math.round(vw * dpr), H = Math.round(vh * dpr);
  if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
  if (!img) return fit;
  const c = canvas.getContext("2d", { alpha: false })!;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.fillStyle = "#000";
  c.fillRect(0, 0, vw, vh);
  c.imageSmoothingQuality = "high";
  c.drawImage(img, fit.x, fit.y, fit.w, fit.h);
  for (const [from, to] of fit.y > 0 ? [[fit.y, fit.y + fit.h * 0.14], [fit.y + fit.h, fit.y + fit.h * 0.94]] : []) {
    const g = c.createLinearGradient(0, from, 0, to);
    g.addColorStop(0, "#000");
    g.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = g;
    c.fillRect(0, Math.min(from, to) - 1, vw, Math.abs(to - from) + 2);
  }
  if (fit.x > 0) {
    const edge = fit.w * (tall ? 0.03 : 0.14), end = Math.min(vw, fit.x + fit.w);
    for (const [from, to] of [[fit.x, fit.x + edge], [end, end - edge]]) {
      const g = c.createLinearGradient(from, 0, to, 0);
      g.addColorStop(0, "#000");
      g.addColorStop(1, "rgba(0,0,0,0)");
      c.fillStyle = g;
      c.fillRect(Math.min(from, to) - 1, 0, Math.abs(to - from) + 2, vh);
    }
  }
  return fit;
}

const clamp = (x: number) => Math.max(0, Math.min(1, x));
export const ramp = (x: number, a: number, b: number) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
/** 0 → 1 → 0: in between a and b, out between c and d. */
export const during = (x: number, a: number, b: number, c: number, d: number) => ramp(x, a, b) * (1 - ramp(x, c, d));

/**
 * Calls draw(p) as the page scrolls, where p is how many screens of `root` have gone by. It eases towards the scroll position, so
 * a mouse wheel's steps don't show. With reduced motion it goes straight there.
 */
export function onScrub(root: HTMLElement, draw: (p: number) => void) {
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let at = NaN, raf = 0;
  const want = () => Math.max(0, -root.getBoundingClientRect().top / innerHeight);
  const tick = () => {
    const to = want();
    at = Number.isNaN(at) || still || Math.abs(to - at) < 0.0015 || Math.abs(to - at) > 2.5 ? to : at + (to - at) * 0.16;
    draw(at);
    raf = at === to ? 0 : requestAnimationFrame(tick);
  };
  const wake = () => { if (!raf) raf = requestAnimationFrame(tick); };
  const redraw = () => { at = NaN; wake(); };
  addEventListener("scroll", wake, { passive: true });
  addEventListener("resize", redraw);
  wake();
  return { redraw: wake, stop: () => { cancelAnimationFrame(raf); removeEventListener("scroll", wake); removeEventListener("resize", redraw); } };
}
