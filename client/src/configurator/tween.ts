// Every animation runs on one requestAnimationFrame clock (performance.now()).

export type Ease = (t: number) => number;

export const ease = {
  linear: ((t) => t) as Ease,
  outCubic: ((t) => 1 - (1 - t) ** 3) as Ease,
  inOutCubic: ((t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2)) as Ease,
  inOutQuart: ((t) => (t < 0.5 ? 8 * t ** 4 : 1 - (-2 * t + 2) ** 4 / 2)) as Ease,
  // cubic-bezier(.6,0,.2,1), solved numerically
  glide: bezier(0.6, 0, 0.2, 1),
  // the wipe: a measured curve, linear between points
  wipe: table([[0, 0], [0.03, 0.03], [0.086, 0.26], [0.157, 0.53], [0.229, 0.68], [0.3, 0.77],
    [0.371, 0.85], [0.443, 0.895], [0.57, 0.945], [0.72, 0.975], [1, 1]]),
};

export function bezier(x1: number, y1: number, x2: number, y2: number): Ease {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const x = (s: number) => ((ax * s + bx) * s + cx) * s;
  const y = (s: number) => ((ay * s + by) * s + cy) * s;
  return (t) => {
    let lo = 0, hi = 1;
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2;
      if (x(mid) < t) lo = mid; else hi = mid;
    }
    return y((lo + hi) / 2);
  };
}

export function table(points: number[][]): Ease {
  return (t) => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    for (let i = 1; i < points.length; i++) {
      const [t1, v1] = points[i];
      if (t <= t1) {
        const [t0, v0] = points[i - 1];
        return v0 + ((t - t0) / (t1 - t0)) * (v1 - v0);
      }
    }
    return 1;
  };
}

/** A radius curve interpolated in log space between (seconds, value) points. */
export function logCurve(points: number[][]): (s: number) => number {
  return (s) => {
    if (s <= points[0][0]) return points[0][1];
    const last = points[points.length - 1];
    if (s >= last[0]) return last[1];
    for (let i = 1; i < points.length; i++) {
      const [s1, v1] = points[i];
      if (s <= s1) {
        const [s0, v0] = points[i - 1];
        const k = (s - s0) / (s1 - s0);
        return Math.exp(Math.log(v0) + k * (Math.log(v1) - Math.log(v0)));
      }
    }
    return last[1];
  };
}

export const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Run `frame(t)` for `dur` seconds after `delay`, t eased 0→1. Resolves when done. */
export function tween(dur: number, frame: (t: number, raw: number) => void,
  opts: { delay?: number; ease?: Ease } = {}): Promise<void> {
  const { delay = 0, ease: e = ease.linear } = opts;
  const start = performance.now() + delay * 1000;
  return new Promise((resolve) => {
    const step = (now: number) => {
      if (now < start) { requestAnimationFrame(step); return; }
      const raw = dur <= 0 ? 1 : clamp((now - start) / (dur * 1000));
      frame(e(raw), raw);
      if (raw < 1) requestAnimationFrame(step); else resolve();
    };
    requestAnimationFrame(step);
  });
}

export const wait = (s: number) => new Promise<void>((r) => setTimeout(r, s * 1000));
