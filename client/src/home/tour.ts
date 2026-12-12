// The scroll on the home page: the hero window flattening as it rises, and the tour, one pinned
// screenshot of the IDE that the camera moves across. Between steps it pulls back to the whole
// window, the screen changes underneath, and it pushes in on the next thing to look at.

export type Focus = { x: number; y: number; w: number; h: number }; // fractions of the screenshot

export type Cam = { s: number; tx: number; ty: number }; // scale, then translate in fractions

const FULL: Cam = { s: 1, tx: 0, ty: 0 };
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const inOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const band = (v: number, a: number, b: number) => clamp((v - a) / (b - a));

/** The camera that frames `f` in a window of the screenshot's own shape, never past its edges. */
export function camFor(f: Focus): Cam {
  const s = Math.min(1 / f.w, 1 / f.h);
  const tx = clamp(0.5 / s - (f.x + f.w / 2), 1 / s - 1, 0);
  const ty = clamp(0.5 / s - (f.y + f.h / 2), 1 / s - 1, 0);
  return { s, tx, ty };
}

export const camCss = (c: Cam) => `scale(${c.s}) translate(${c.tx * 100}%, ${c.ty * 100}%)`;

function mix(a: Cam, b: Cam, t: number): Cam {
  // scale moves in log space so a push-in feels even all the way
  return { s: Math.exp(lerp(Math.log(a.s), Math.log(b.s), t)), tx: lerp(a.tx, b.tx, t), ty: lerp(a.ty, b.ty, t) };
}

export class Tour {
  private raf = 0;
  private p = -1; // smoothed progress through the tour, in steps
  private vh = innerHeight;
  private readonly still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  private readonly cams: Cam[];
  private readonly q = <T extends Element>(s: string) => [...this.root.querySelectorAll<T>(s)];

  private readonly root: HTMLElement;

  constructor(root: HTMLElement, focus: Focus[]) {
    this.root = root;
    this.cams = focus.map(camFor);
    addEventListener("resize", this.resize);
    this.raf = requestAnimationFrame(this.tick);
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    removeEventListener("resize", this.resize);
  }

  private resize = () => { this.vh = innerHeight; };

  private tick = () => {
    this.raf = requestAnimationFrame(this.tick);
    this.hero();
    this.tour();
    this.header();
  };

  private header() {
    const hd = this.root.querySelector<HTMLElement>(".hd");
    hd?.classList.toggle("solid", scrollY > 24);
  }

  private hero() {
    const win = this.root.querySelector<HTMLElement>(".hwin");
    if (!win) return;
    const r = win.getBoundingClientRect();
    // flat by the time its top reaches a third of the way down
    const t = this.still ? 1 : band(this.vh - r.top, this.vh * 0.15, this.vh * 0.85);
    const e = 1 - (1 - t) ** 3;
    win.style.transform = `perspective(1800px) rotateX(${lerp(16, 0, e)}deg) scale(${lerp(0.9, 1, e)})`;
  }

  private tour() {
    const sec = this.root.querySelector<HTMLElement>(".tour");
    const frame = this.root.querySelector<HTMLElement>(".tframe");
    if (!sec || !frame || getComputedStyle(frame).display === "none") return;
    const n = this.cams.length;
    const top = sec.getBoundingClientRect().top;
    // a screen's height of scroll per step, and the first 0.4 of it to push in from the whole window
    const target = clamp(-top / this.vh, 0, n - 0.001);
    this.p = this.p < 0 || this.still ? target : this.p + (target - this.p) * 0.11;
    if (Math.abs(target - this.p) < 0.0005) this.p = target;
    const p = this.p;
    const i = Math.min(n - 1, Math.floor(p));
    const f = p - i;

    // the camera: in from the whole window on the first step; out and in again between the others
    let cam: Cam;
    let fade = 0; // how far the next screenshot has come in over this one
    if (i === 0 && f < 0.4) cam = mix(FULL, this.cams[0], inOut(band(f, 0.05, 0.4)));
    else if (i < n - 1 && f > 0.62) {
      const out = band(f, 0.62, 0.8), back = band(f, 0.8, 1);
      fade = band(f, 0.74, 0.84);
      cam = back > 0 ? mix(FULL, this.cams[i + 1], inOut(back)) : mix(this.cams[i], FULL, inOut(out));
    } else cam = this.cams[i];

    const base = fade >= 1 ? i + 1 : i;
    const over = fade > 0 && fade < 1 ? i + 1 : -1;
    const css = camCss(cam);
    this.q<HTMLElement>(".tframe .tshot").forEach((im, k) => {
      const on = k === base || k === over;
      im.style.visibility = on ? "visible" : "hidden";
      im.style.opacity = k === over ? String(fade) : "1";
      im.style.zIndex = k === over ? "2" : "1";
      if (on) im.style.transform = css;
    });

    // the words follow the step, switching at the moment the screen does
    const at = fade >= 0.5 ? i + 1 : i;
    this.q<HTMLElement>(".tcopy .tstep").forEach((el, k) => el.classList.toggle("on", k === at));
    this.q<HTMLElement>(".tdots i").forEach((el, k) => el.classList.toggle("on", k === at));
    const bar = this.root.querySelector<HTMLElement>(".tprog i");
    if (bar) bar.style.transform = `scaleX(${clamp(p / (n - 0.001))})`;
  }
}
