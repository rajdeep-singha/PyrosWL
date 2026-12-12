// Runs the page: a long scroll over one fixed stage of studio renders.
//
// The renders come from Blender (Cycles), one per payload and knee, all from
// the same camera; a close-up of the knee is a crop of that camera rendered
// at 2.23×, so zooming into the photo and cutting to the close-up line up
// exactly. What the scroll drives is a pure function of the scroll position,
// so scrolling back plays it in reverse. Picks are clicks, and run timed
// moves: a circle that opens the new payload from the robot's middle, and a
// knee that spins up under a blur, swaps, and lands.
import { type Fleet, type JointLoad, type KneeOption, type Robot, JOINT_LABEL, fmtKg, verdict, verdictText } from "./data";
import { clamp, ease, lerp, logCurve, tween } from "./tween";

export interface Shot { img: string; title: string; head: string; text: string; fx: number; fy: number }
export interface Shots {
  hero: [number, number];                // px
  window: [number, number, number, number]; // the close-up, × the hero: x, y, w, h
  centre: [number, number];              // the robot's middle in the hero, for the payload reveal
  discs: Record<string, { x: number; y: number; r: number }>;  // the knee drive in the close-up; r × its height
}
type Release = { live: boolean; primary?: { label: string; file: string } };
type Rect = { x: number; y: number; w: number; h: number };

const VCOL = { ok: "var(--ok)", near: "var(--near)", over: "var(--over)" };
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const REVEAL = logCurve([[0, 6], [0.25, 64], [0.53, 316]]);
const SHOT_R = logCurve([[0, 2.6], [0.15, 5], [0.22, 9], [0.3, 14], [0.39, 21], [0.45, 28], [0.54, 40],
  [0.62, 57], [0.69, 80], [0.77, 130], [0.84, 190], [0.92, 260], [0.99, 350]]);
const step01 = (a: number, b: number, x: number) => clamp((x - a) / (b - a), 0, 1);
const names = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(", ")} and ${l[l.length - 1]}` : l[0] ?? "");

export class Director {
  private el: Record<string, HTMLElement> = {};
  private pi: number;
  private ki: number;          // the knee option (the same three for every payload)
  private si = 0;
  private want = 0;
  private busy = false;
  private queued: (() => Promise<void>) | null = null;
  private shotBusy = false;
  private vw = 0; private vh = 0; private hdr = 84;
  private tab = false; private tall = false;
  private tops = [0, 0, 0, 0];
  private sy = 0;
  private open = 0;
  private zoom = 0;
  private hero: Rect = { x: 0, y: 0, w: 1, h: 1 };
  private close: Rect = { x: 0, y: 0, w: 1, h: 1 };
  private spin = 0;            // the drive's turn, rad
  private blur = 0;            // px
  private landed = false;
  private active = -1;
  private raf = 0;
  private dead = false;
  private mouse = { x: -100, y: -100, cx: -100, cy: -100, on: false };
  private cache = new Map<string, Promise<void>>();
  private listeners: [EventTarget, string, EventListener][] = [];
  private finishKey = "";

  private root: HTMLElement;
  private data: Fleet;
  private meta: Shots;
  private shots: Shot[];
  private release: Release;

  constructor(root: HTMLElement, data: Fleet, meta: Shots, shots: Shot[], release: Release) {
    this.root = root; this.data = data; this.meta = meta; this.shots = shots; this.release = release;
    for (const n of root.querySelectorAll<HTMLElement>("[data-el]")) this.el[n.dataset.el!] = n;
    this.pi = Math.max(0, data.robots.findIndex((r) => r.payload === 10));
    this.ki = Math.max(0, data.robots[this.pi].kneeAlts.findIndex((k) => k.stock));
  }

  // ---------- data
  private robot(i = this.pi): Robot { return this.data.robots[i]; }
  private knee(i = this.pi, k = this.ki): KneeOption { return this.robot(i).kneeAlts[k]; }
  private kneeId(k = this.ki) { return this.robot().kneeAlts[k].id; }
  private heroSrc(i = this.pi, k = this.ki) { return `/robot/hero-${this.robot(i).payload}kg-${this.kneeId(k)}.webp`; }
  private kneeSrc(k = this.ki) { return `/robot/knee-${this.kneeId(k)}.webp`; }
  private finishSrc(i = this.pi, k = this.ki) { return `/robot/finish-${this.robot(i).payload}kg-${this.kneeId(k)}.webp`; }

  private load(src: string): Promise<void> {
    let p = this.cache.get(src);
    if (!p) {
      const img = new Image();
      img.src = src;
      p = img.decode().catch(() => {});
      this.cache.set(src, p);
    }
    return p;
  }

  private on(t: EventTarget, type: string, fn: EventListener) {
    t.addEventListener(type, fn);
    this.listeners.push([t, type, fn]);
  }

  // ---------- start
  async start() {
    await Promise.all([this.heroSrc(), this.kneeSrc()].map((s) => this.load(s)));
    (this.el.heroFront as HTMLImageElement).src = this.heroSrc();
    (this.el.kneeImg as HTMLImageElement).src = this.kneeSrc();
    (this.el.discImg as HTMLImageElement).src = this.kneeSrc();
    this.build();
    await document.fonts.ready;
    this.layout();
    await Promise.all([...this.root.querySelectorAll<HTMLImageElement>(".shot img")].map((i) => i.decode().catch(() => {})));
    this.root.classList.add("ready");
    this.on(window, "resize", () => this.layout());
    this.on(window, "pointermove", (e) => {
      const p = e as PointerEvent;
      if (p.pointerType !== "mouse") return;
      this.mouse.x = p.clientX; this.mouse.y = p.clientY; this.mouse.on = true;
    });
    this.on(document, "pointerleave", () => { this.mouse.on = false; });
    if (location.search.includes("debug")) (window as unknown as Record<string, unknown>).__cfg = { d: this };
    const loop = () => {
      if (this.dead) return;
      this.tick();
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
    // the other payloads with this knee, then the other knees' close-ups, then the sheet
    void (async () => {
      for (let i = 0; i < this.data.robots.length; i++) await this.load(this.heroSrc(i));
      for (let k = 0; k < this.robot().kneeAlts.length; k++) await this.load(this.kneeSrc(k));
      await this.load(this.finishSrc());
    })();
  }

  destroy() {
    this.dead = true;
    cancelAnimationFrame(this.raf);
    for (const [t, type, fn] of this.listeners) t.removeEventListener(type, fn);
  }

  // ---------- markup from data
  private build() {
    this.el.ticker.innerHTML = this.data.robots.map((r, i) => `
      <button class="tk" data-i="${i}"><span class="nm">${esc(fmtKg(r.payload))}</span><span class="sb"></span></button>`).join("");
    this.el.ticker.querySelectorAll<HTMLElement>(".tk").forEach((b) => b.addEventListener("click", () => {
      const i = Number(b.dataset.i);
      this.request(() => this.pickPayload(i));
    }));
    this.paintTicker();
    this.buildKnee();
    this.el.feats.querySelectorAll<HTMLElement>(".feat").forEach((b) => b.addEventListener("click", () => {
      window.scrollTo({ top: this.tops[2] + Number(b.dataset.i) * this.featureLen() + 2, behavior: "smooth" });
    }));
    this.root.querySelectorAll<HTMLElement>(".step").forEach((b) => b.addEventListener("click", () => this.go(Number(b.dataset.i))));
    this.el.next.addEventListener("click", () => this.go(Math.min(3, this.active + 1)));
    this.root.querySelectorAll<HTMLElement>("[data-cta]").forEach((b) => b.addEventListener("click", () => {
      if (this.release.live && this.release.primary) { location.href = this.release.primary.file; return; }
      this.go(3);
      window.setTimeout(() => this.root.querySelector<HTMLInputElement>("#cfg-email")?.focus({ preventScroll: true }), 900);
    }));
  }

  private paintTicker() {
    this.el.ticker.querySelectorAll<HTMLElement>(".tk").forEach((b, i) => {
      b.classList.toggle("on", i === this.pi);
      const k = this.knee(i).knee;
      b.querySelector<HTMLElement>(".sb")!.innerHTML = `<i style="background:${VCOL[verdict(k)]}"></i>knee ${Math.round(k.load)}%`;
    });
  }

  private buildKnee() {
    const r = this.robot();
    const base = r.kneeAlts.find((k) => k.stock)!;
    this.el.opts.innerHTML = r.kneeAlts.map((o, i) => {
      const v = verdict(o.knee);
      const dm = o.mass - base.mass;
      const tag = o.stock ? "As built" : o.chosen ? "pyros's pick" : Math.abs(dm) < 0.05 ? "" : `${dm > 0 ? "+" : "−"}${fmtKg(Math.abs(dm))}`;
      return `<button class="opt${i === this.ki ? " on" : ""}" data-i="${i}">
        <span class="n">${String(i + 1).padStart(2, "0")}</span>
        <span class="pt">${esc(o.part)}${tag ? `<em>${esc(tag)}</em>` : ""}</span>
        <span class="pc">${Math.round(o.knee.load)}%</span>
        <span class="vd"><i style="background:${VCOL[v]}"></i>${esc(verdictText(o.knee))}</span>
      </button>`;
    }).join("");
    this.el.opts.querySelectorAll<HTMLElement>(".opt").forEach((b) => b.addEventListener("click", () => {
      const k = Number(b.dataset.i);
      this.request(() => this.pickKnee(k));
    }));
  }

  // ---------- layout
  private featureLen() { return this.vh * 0.7; }

  /** Where a 16:9 render sits: cover on wide screens; on tall ones wider than the screen, about `u`. */
  private fit(u: number, cy: number): Rect {
    const [W, H] = this.meta.hero;
    if (!this.tall) {
      const s = Math.max(this.vw / W, this.vh / H);
      return { x: (this.vw - W * s) / 2, y: (this.vh - H * s) / 2, w: W * s, h: H * s };
    }
    const w = this.vw * 1.55, h = (w * H) / W;
    return { x: clamp(this.vw / 2 - u * w, this.vw - w, 0), y: cy - h / 2, w, h };
  }

  layout() {
    this.vw = window.innerWidth; this.vh = window.innerHeight;
    this.tab = this.vw <= 1100; this.tall = this.vw / this.vh < 1.05;
    this.hdr = this.el.hd.getBoundingClientRect().height;
    this.el.s3.style.height = `${2 * this.vh + this.shots.length * this.featureLen()}px`;
    this.tops = [this.el.s1, this.el.s2, this.el.s3, this.el.s4].map((s) => s.getBoundingClientRect().top + window.scrollY);
    const k = this.meta.discs[this.kneeId()];
    if (!this.tall) {
      this.hero = this.fit(0.5, 0);
      this.close = this.fit(0.5, 0);
    } else {
      const top = this.el.hero.getBoundingClientRect().bottom, bottom = this.el.tickwrap.getBoundingClientRect().top;
      this.hero = this.fit(this.meta.centre[0], (top + bottom) / 2);
      const listTop = this.vh - this.el.knee.offsetHeight - 24;
      const h = (this.vw * 1.55 * this.meta.hero[1]) / this.meta.hero[0];
      this.close = this.fit(k.x, (this.hdr + listTop) / 2 + (0.5 - k.y) * h);
    }
    for (const [el, r] of [[this.el.plate, this.hero], [this.el.closeplate, this.close]] as const) {
      Object.assign(el.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });
    }
    this.placeDisc();
    this.sy = window.scrollY;
  }

  private discCentre(): { x: number; y: number; r: number } {
    const d = this.meta.discs[this.kneeId()], c = this.close;
    return { x: c.x + d.x * c.w, y: c.y + d.y * c.h, r: d.r * c.h };
  }

  private placeDisc() {
    const c = this.close, d = this.discCentre(), r = d.r * 1.04;
    Object.assign(this.el.disc.style, { left: `${d.x - r}px`, top: `${d.y - r}px`, width: `${2 * r}px`, height: `${2 * r}px` });
    Object.assign(this.el.discImg.style, { left: `${c.x - (d.x - r)}px`, top: `${c.y - (d.y - r)}px`, width: `${c.w}px`, height: `${c.h}px` });
  }

  // ---------- every frame
  private tick() {
    const y = window.scrollY;
    this.sy += (y - this.sy) * 0.2;
    if (Math.abs(y - this.sy) < 0.5) this.sy = y;
    const sy = this.sy, vh = this.vh;
    const [, t1, t2, t3] = this.tops;
    // the headline and the payloads go as the camera starts in
    const fade = 1 - ease.inOutCubic(step01(0.04 * vh, 0.45 * vh, sy));
    for (const n of [this.el.hero, this.el.tickwrap, this.el.cue]) n.style.opacity = String(fade);
    // 1 → 2: into the knee, then the close-up
    this.zoom = ease.inOutCubic(step01(t1 - 0.95 * vh, t1 - 0.05 * vh, sy));
    this.paintZoom();
    if (this.zoom >= 0.999 && !this.landed) { this.landed = true; void this.land(); }
    if (this.zoom < 0.6) this.landed = false;
    this.el.veil.style.opacity = String(step01(t1 - 0.4 * vh, t1, sy) * clamp(1 - this.open * 2));
    // 2 → 3: the IDE opens out of the drive's hub
    this.open = step01(t2 - 0.9 * vh, t2 - 0.08 * vh, sy);
    this.paintInside();
    this.el.knee.style.opacity = String(step01(0.8, 1, this.zoom) * clamp(1 - this.open * 2.4));
    this.el.knee.style.visibility = this.zoom < 0.8 ? "hidden" : "visible";
    // 3: a feature per stretch of scroll
    const f = clamp(Math.floor((y - t2) / this.featureLen()), 0, this.shots.length - 1);
    if (f !== this.want) { this.want = f; void this.runShots(); }
    // 4: the sheet, its render sliding in from the right
    const sheetTop = t3 - y;
    if (sheetTop < vh * 1.6) void this.prepareFinish();
    const inP = ease.outCubic(step01(vh * 0.95, vh * 0.15, sheetTop));
    this.el.finimg.style.transform = `translateX(${(1 - inP) * 28}vw)`;
    this.el.finimg.style.opacity = String(inP);
    this.el.hd.classList.toggle("light", sheetTop <= this.hdr);
    const at = sheetTop < vh * 0.5 ? 3 : t2 - y < vh * 0.5 ? 2 : t1 - y < vh * 0.5 ? 1 : 0;
    if (at !== this.active) this.setActive(at);
    // the drive
    this.el.disc.style.transform = `rotate(${this.spin}rad)`;
    this.el.discImg.style.filter = this.blur > 0.2 ? `blur(${this.blur.toFixed(1)}px)` : "";
    // the cursor in the first section
    const m = this.mouse;
    m.cx += (m.x - m.cx) * 0.18; m.cy += (m.y - m.cy) * 0.18;
    this.el.cursor.style.opacity = m.on && this.active === 0 && fade > 0.5 && !this.tab ? "1" : "0";
    this.el.cursor.style.transform = `translate(${m.cx}px, ${m.cy}px)`;
  }

  /** The hero zooms about the point where it becomes the close-up; the close-up fades in at the end. */
  private paintZoom() {
    const [wx, wy, ww] = this.meta.window;
    const h = this.hero, c = this.close;
    const af = c.w / (ww * h.w);
    const bx = c.x - af * (h.x + wx * h.w), by = c.y - af * (h.y + wy * h.h);
    // the plate is placed at (h.x, h.y) and scaled about its own top-left
    const z = this.zoom;
    const a = Math.exp(Math.log(af) * z);
    const k = af === 1 ? 0 : (a - 1) / (af - 1);
    // screen = a·p + b(k); the plate's top-left moves from h to af·h + b
    const tx = (bx + (af - 1) * h.x) * k, ty = (by + (af - 1) * h.y) * k;
    this.el.plate.style.transform = `translate(${tx}px, ${ty}px) scale(${a})`;
    const o = String(step01(0.82, 1, z));
    this.el.closeplate.style.opacity = o;
    this.el.disc.style.opacity = o;
  }

  private paintInside() {
    const inside = this.el.inside, frame = this.el.frame;
    if (this.open <= 0) { inside.style.visibility = "hidden"; return; }
    inside.style.visibility = "visible";
    if (this.open >= 1) { inside.style.clipPath = "none"; frame.style.transform = ""; return; }
    const d = this.discCentre();
    const far = Math.hypot(Math.max(d.x, this.vw - d.x), Math.max(d.y, this.vh - d.y));
    const t = ease.inOutCubic(this.open);
    inside.style.clipPath = `circle(${lerp(d.r * 0.3, far, t)}px at ${d.x}px ${d.y}px)`;
    frame.style.transformOrigin = `${d.x}px ${d.y}px`;
    frame.style.transform = `scale(${lerp(3, 1, ease.outCubic(this.open))})`;
  }

  private setActive(i: number) {
    this.active = i;
    const steps = this.el.hd.querySelectorAll<HTMLElement>(".step");
    const bar = this.el.hd.querySelector<HTMLElement>(".bar")!;
    bar.style.transform = `translateX(${steps[i].offsetLeft}px)`;
    bar.style.width = `${steps[i].offsetWidth}px`;
    steps.forEach((st, k) => st.classList.toggle("on", k === i));
    this.el.next.classList.toggle("gone", i === 3);
    if (i < 3) this.el.nextlabel.textContent = ["Next: the knee", "Next: inside pyros", "Next: your robot"][i];
  }

  private go(i: number) {
    const top = i === 0 ? 0 : i === 2 ? this.tops[2] + 2 : this.tops[i];
    window.scrollTo({ top, behavior: "smooth" });
  }

  // ---------- picks: one running, the newest waiting
  private request(job: () => Promise<void>) {
    if (this.busy) { this.queued = job; return; }
    void this.run(job);
  }

  private async run(job: () => Promise<void>) {
    this.busy = true;
    try { await job(); } finally {
      this.busy = false;
      const q = this.queued;
      this.queued = null;
      if (q) void this.run(q);
    }
  }

  /** A payload: the new render opens in a circle from the robot's middle. */
  private async pickPayload(to: number) {
    if (to === this.pi) return;
    const src = this.heroSrc(to);
    await this.load(src);
    const front = this.el.heroFront as HTMLImageElement, back = this.el.heroBack as HTMLImageElement;
    back.src = front.src;
    back.style.visibility = "visible";
    await back.decode().catch(() => {});
    front.style.clipPath = "circle(0px at 50% 50%)";
    front.src = src;
    await front.decode().catch(() => {});
    this.pi = to;
    this.paintTicker();
    this.buildKnee();
    const [cu, cv] = this.meta.centre;
    const h = this.hero;
    const far = Math.hypot(Math.max(cu, 1 - cu) * h.w, Math.max(cv, 1 - cv) * h.h);
    await tween(0.66, (_, raw) => {
      front.style.clipPath = `circle(${(REVEAL(raw * 0.53) / 316) * far}px at ${cu * 100}% ${cv * 100}%)`;
    });
    front.style.clipPath = "";
    back.style.visibility = "hidden";
  }

  /** The drive arriving: a quick turn that slows to rest. */
  private async land() {
    if (this.busy) return;
    const from = 1.1 * Math.PI;
    await tween(1.6, (t) => { this.spin = from * (1 - t); this.blur = 3 * (1 - t) ** 2; }, { ease: ease.outCubic });
    this.spin = 0; this.blur = 0;
  }

  /** A knee part: the old drive spins up under a blur and a dip, the new one lands. */
  private async pickKnee(to: number) {
    if (to === this.ki) return;
    this.el.opts.querySelectorAll<HTMLElement>(".opt").forEach((c, k) => c.classList.toggle("on", k === to));
    await Promise.all([this.load(this.kneeSrc(to)), this.load(this.heroSrc(this.pi, to))]);
    const dip = this.el.dip, d = this.discCentre(), R = d.r * 1.8;
    Object.assign(dip.style, { left: `${d.x - R}px`, top: `${d.y - R}px`, width: `${2 * R}px`, height: `${2 * R}px` });
    void tween(0.75, (_, raw) => { dip.style.opacity = String(0.9 * Math.sin(Math.PI * raw)); });
    const s0 = this.spin;
    await tween(0.34, (t) => { this.spin = s0 + 7 * Math.PI * t * t; this.blur = 7 * t; });
    this.ki = to;
    for (const n of [this.el.kneeImg, this.el.discImg] as HTMLImageElement[]) n.src = this.kneeSrc(to);
    (this.el.heroFront as HTMLImageElement).src = this.heroSrc();
    this.placeDisc();
    this.paintTicker();
    await tween(0.9, (t) => { this.spin = 2.4 * Math.PI * (1 - t); this.blur = 7 * (1 - t) ** 2; }, { ease: ease.outCubic });
    this.spin = 0; this.blur = 0;
  }

  // ---------- 3: the IDE, a feature per stretch of scroll
  private async runShots() {
    if (this.shotBusy) return;
    this.shotBusy = true;
    try { while (this.want !== this.si) await this.pickShot(this.want); } finally { this.shotBusy = false; }
  }

  private async pickShot(to: number) {
    const shots = [...this.el.frame.querySelectorAll<HTMLElement>(".shot")];
    const words = [this.el.inhead, this.el.intext];
    const from = this.si;
    this.el.feats.querySelectorAll(".feat").forEach((d, k) => d.classList.toggle("on", k === to));
    words.forEach((w) => { w.style.transition = "opacity 0.2s"; w.style.opacity = "0"; });
    const s = this.shots[to];
    shots.forEach((el, k) => {
      el.style.zIndex = k === to ? "2" : k === from ? "1" : "0";
      el.style.visibility = k === to || k === from ? "visible" : "hidden";
    });
    // a cut to a close-up of the old one, then the new grows out of a dot
    shots[from].style.transformOrigin = `${s.fx * 100}% ${s.fy * 100}%`;
    void tween(0.5, (t) => { shots[from].style.transform = `scale(${lerp(1, 1.35, t)})`; }, { ease: ease.inOutCubic });
    shots[to].style.transformOrigin = `${s.fx * 100}% ${s.fy * 100}%`;
    shots[to].style.clipPath = "circle(0px at 50% 50%)";
    const cx = this.vw * s.fx, cy = this.vh * s.fy, far = Math.hypot(this.vw, this.vh);
    window.setTimeout(() => {
      this.el.inhead.textContent = s.head;
      this.el.intext.textContent = s.text;
      words.forEach((w) => { w.style.transition = "opacity 0.45s"; w.style.opacity = "1"; });
    }, 240);
    await tween(0.95, (_, raw) => {
      shots[to].style.clipPath = `circle(${(SHOT_R(raw * 0.99) / 350) * far}px at ${cx}px ${cy}px)`;
      shots[to].style.transform = `scale(${lerp(1.12, 1, ease.outCubic(raw))})`;
    }, { delay: 0.12 });
    shots[to].style.clipPath = "";
    shots[to].style.transform = "";
    shots[from].style.transform = "";
    this.si = to;
    shots.forEach((el, k) => { el.style.visibility = k === to ? "visible" : "hidden"; });
  }

  // ---------- 4: the sheet
  private async prepareFinish() {
    const key = `${this.pi}:${this.ki}`;
    if (key === this.finishKey) return;
    this.finishKey = key;
    this.fillSpecs();
    const src = this.finishSrc();
    await this.load(src);
    if (this.finishKey === key) (this.el.finimg as HTMLImageElement).src = src;
  }

  private fillSpecs() {
    const r = this.robot(), o = this.knee();
    const js = o.joints;
    const over = js.filter((j) => verdict(j) === "over");
    const near = js.filter((j) => verdict(j) === "near");
    const label = (l: JointLoad[]) => names(l.map((j) => JOINT_LABEL[j.joint].toLowerCase()));
    const fix = `<button data-fix>Choose another knee</button>`;
    const vline = over.length
      ? `<i style="background:var(--over)"></i>The ${label(over)} ${over.length > 1 ? "run" : "runs"} over ${over.length > 1 ? "their" : "its"} rating. ${over.some((j) => j.joint === "KFE") ? fix : ""}`
      : near.length
        ? `<i style="background:var(--near)"></i>It holds, but the ${label(near)} ${near.length > 1 ? "have" : "has"} under 1.25× margin. ${near.some((j) => j.joint === "KFE") ? fix : ""}`
        : `<i style="background:var(--ok)"></i>Every joint holds its load.`;
    const v = verdict(o.knee);
    const drives = o.stock ? `12 × ${o.part}` : `8 × ANYdrive, 4 × ${o.part}`;
    this.el.sum.innerHTML = `<span class="label">Your robot</span><h2>${esc(this.data.robot)}, carrying ${esc(fmtKg(r.payload))}</h2>
      <p class="verdict">${vline}</p>`;
    this.el.sum.querySelector("[data-fix]")?.addEventListener("click", () => this.go(1));
    const card = (k: string, val: string, sub: string, colour = "") =>
      `<div class="card"><span class="label">${k}</span><b${colour ? ` style="color:${colour}"` : ""}>${val}</b><span class="cs">${sub}</span></div>`;
    this.el.cards.innerHTML =
      card("Mass", esc(fmtKg(o.mass)), "with the drives you chose") +
      card("Carries", esc(fmtKg(r.payload)), `trotting at ${this.data.trot} m/s`) +
      card("Knee", esc(o.part.replace(/^ANYbotics /, "")), esc(drives)) +
      card("Knee load", `${Math.round(o.knee.load)}%`, esc(verdictText(o.knee)), v === "ok" ? "" : VCOL[v]);
    const row = (k: string, val: string) => `<div class="rowx"><span>${k}</span><b>${val}</b></div>`;
    const cta = this.release.live && this.release.primary
      ? `<a class="pill" href="${esc(this.release.primary.file)}">Download pyros</a><a class="textlink" href="/docs">Read the docs</a>`
      : `<form><input type="email" required placeholder="Your email" aria-label="Email" id="cfg-email"><button class="pill" type="submit">Get early access</button></form><span class="msg" data-el="msg"></span>`;
    this.el.specs.innerHTML = `
      <div class="blk"><span class="label">Torque, worst of four legs, % of rating</span>
        ${js.map((j) => row(`${JOINT_LABEL[j.joint]} <em>${esc(j.part.replace(/^ANYbotics /, ""))}</em>`,
          `<span style="color:${verdict(j) === "ok" ? "inherit" : VCOL[verdict(j)]}">${Math.round(j.load)}%</span>`)).join("")}
      </div>
      <div class="cta">${cta}</div>
      <p class="note">The robot is ${esc(this.data.maker)}'s open ${esc(this.data.robot)} model (MuJoCo Menagerie, BSD-3) in pyros's colours, rendered in Blender; pyros isn't affiliated with ${esc(this.data.maker)}. Loads: measured standing in MuJoCo, a trot taken as two legs carrying what four did. Ratings: the makers' datasheets.</p>`;
    const form = this.el.specs.querySelector<HTMLFormElement>("form");
    if (form) form.addEventListener("submit", (e) => { e.preventDefault(); this.root.dispatchEvent(new CustomEvent("signup", { detail: form })); });
  }
}
