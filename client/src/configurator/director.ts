// Runs the configurator: four steps, each change a scripted camera or mask move.
//
// The step links and the Next button are the only way to change step. Wheel,
// swipe and the arrow keys step through the current step's options and stop
// at the ends. Picking an option only previews it; nothing advances by itself.
import type * as THREE from "three";
import { type Arm, type Arms, type ElbowOption, type JointLoad, JOINT_LABEL, fmtKg, verdict, verdictText } from "./data";
import { type ArmView, POSE, Stage, lightStill, makeArm, preload, view } from "./stage";
import { clamp, ease, lerp, logCurve, tween, wait } from "./tween";

export interface Shot { img: string; title: string; head: string; text: string; fx: number; fy: number }

type Req = { kind: "step"; to: number } | { kind: "opt"; dir: number } | { kind: "pick"; i: number };

const STEP_NAMES = ["Payload", "Actuators", "Inside", "Build"];
const VCOL = { ok: "var(--ok)", near: "var(--near)", over: "var(--over)" };
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// Circle radius curves, measured as (seconds, value).
const PAYLOAD_R = logCurve([[0, 15], [0.25, 64], [0.53, 316]]);
const INSIDE_R = logCurve([[0, 9], [0.07, 14], [0.15, 19], [0.22, 25], [0.28, 29], [0.37, 38], [0.43, 62],
  [0.52, 110], [0.58, 200], [0.65, 330]]);
const SHOT_R = logCurve([[0, 2.6], [0.15, 5], [0.22, 9], [0.3, 14], [0.39, 21], [0.45, 28], [0.54, 40],
  [0.62, 57], [0.69, 80], [0.77, 130], [0.84, 190], [0.92, 260], [0.99, 350]]);

export class Director {
  private el: Record<string, HTMLElement> = {};
  private stage: Stage;
  private views = new Map<string, ArmView>();
  private stills = new Map<string, string>();
  private step = 0;
  private pi: number;
  private ei: number[];
  private si = 0;
  private framing = 0;
  private tickerPos: number;
  private busy = false;
  private busyStep = false;
  private queued: Req | null = null;
  private vw = 0; private vh = 0; private hdr = 84;
  private mob = false; private tab = false;
  private tickTop = 0; private heroRight = 0;
  private arrow = { x: -100, y: -100, tx: -100, ty: -100, rot: 0, vis: 0, ghost: 1 };
  private zoomAt = 0;     // ms when the elbow's landing spin began
  private spinFrom = 0;
  private lastStep = 0;
  private raf = 0;
  private dead = false;
  private wheel = { t: 0, dir: 0, start: 0, last: 0 };
  private touch: { x: number; y: number } | null = null;
  private onKeyBound = (e: KeyboardEvent) => this.onKey(e);
  private onResizeBound = () => this.layout();

  private root: HTMLElement;
  private data: Arms;
  private shots: Shot[];
  private release: { live: boolean; primary?: { label: string; file: string } };

  constructor(root: HTMLElement, data: Arms, shots: Shot[], release: { live: boolean; primary?: { label: string; file: string } }) {
    this.root = root; this.data = data; this.shots = shots; this.release = release;
    for (const n of root.querySelectorAll<HTMLElement>("[data-el]")) this.el[n.dataset.el!] = n;
    this.el.next = root.querySelector<HTMLElement>("[data-next]")!;
    this.stage = new Stage(this.el.gl as HTMLCanvasElement);
    this.pi = Math.max(0, data.arms.findIndex((a) => a.payload === 3));
    this.ei = data.arms.map((a) => Math.max(0, a.elbowAlts.findIndex((e) => e.chosen)));
    this.tickerPos = this.pi;
  }

  // ---------- data helpers
  private arm(i = this.pi): Arm { return this.data.arms[i]; }
  private option(i = this.pi, e = this.ei[i]): ElbowOption { return this.arm(i).elbowAlts[e]; }
  private joints(i = this.pi, e = this.ei[i]): JointLoad[] { return this.option(i, e).joints; }
  private key(i = this.pi, e = this.ei[i]) { return `${i}:${e}`; }

  private async armView(i = this.pi, e = this.ei[i]): Promise<ArmView> {
    const k = this.key(i, e);
    let v = this.views.get(k);
    if (!v) {
      const src = await preload(`/robot/${this.option(i, e).glb}`);
      v = makeArm(src, this.arm(i).jointInfo, this.joints(i, e));
      this.views.set(k, v);
    }
    return v;
  }

  // ---------- start
  async start() {
    const heaviest = this.data.arms.reduce((a, b, k) => (b.mass > this.data.arms[a].mass ? k : a), 0);
    this.stage.setArm(await this.armView(heaviest, this.ei[heaviest]));   // fixes the framing
    this.stage.setArm(await this.armView());
    this.build();
    this.setStepState(0);
    await document.fonts.ready;
    this.layout();
    this.stage.frame();
    await Promise.all([...this.root.querySelectorAll<HTMLImageElement>(".shot img")].map((i) => i.decode().catch(() => {})));
    this.root.classList.add("ready");
    this.bind();
    if (location.search.includes("debug")) (window as unknown as Record<string, unknown>).__cfg = { d: this, stage: this.stage, POSE, view };
    const loop = (now: number) => {
      if (this.dead) return;
      this.tickFrame(now);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
    // warm the rest in the background
    void (async () => {
      for (let i = 0; i < this.data.arms.length; i++)
        for (let e = 0; e < this.arm(i).elbowAlts.length; e++) {
          if (this.dead) return;
          await this.armView(i, e);
        }
    })();
  }

  destroy() {
    this.dead = true;
    cancelAnimationFrame(this.raf);
    window.removeEventListener("keydown", this.onKeyBound);
    window.removeEventListener("resize", this.onResizeBound);
    this.stage.renderer.dispose();
  }

  // ---------- markup made from data
  private build() {
    this.el.track.innerHTML = this.data.arms.map((a, i) => `
      <button class="tk" data-i="${i}" aria-label="${esc(fmtKg(a.payload))} payload">
        <span class="nm">${esc(fmtKg(a.payload))}</span>
        <span class="sb"></span>
      </button>`).join("");
    this.el.track.querySelectorAll<HTMLElement>(".tk").forEach((b) => b.addEventListener("click", (ev) => {
      ev.stopPropagation();
      if (this.step === 0) this.request({ kind: "pick", i: Number(b.dataset.i) });
    }));
    this.buildOptions();
    this.el.feats.querySelectorAll<HTMLElement>(".feat").forEach((b) => b.addEventListener("click", () => {
      if (this.step === 2) this.request({ kind: "pick", i: Number(b.dataset.i) });
    }));
    this.root.querySelectorAll<HTMLElement>(".step").forEach((b) => b.addEventListener("click", () => {
      this.request({ kind: "step", to: Number(b.dataset.i) });
    }));
    this.el.next.addEventListener("click", () => {
      if (this.step < 3) this.request({ kind: "step", to: this.step + 1 });
    });
    this.root.querySelectorAll<HTMLElement>("[data-cta]").forEach((b) => b.addEventListener("click", () => {
      if (this.release.live && this.release.primary) { location.href = this.release.primary.file; return; }
      if (this.step === 3) { this.root.querySelector<HTMLInputElement>("#cfg-email")?.focus(); return; }
      this.request({ kind: "step", to: 3 });
    }));
    this.paintTicker();
  }

  private buildOptions() {
    const a = this.arm();
    this.el.opts.innerHTML = a.elbowAlts.map((o, i) => {
      const v = verdict(o.elbow);
      return `<button class="opt${i === this.ei[this.pi] ? " on" : ""}" data-i="${i}">
        <span class="n">${String(i + 1).padStart(2, "0")}</span>
        <span class="pt">${esc(o.part)}</span>
        <span class="pc">${Math.round(o.elbow.load)}%</span>
        <span class="vd"><i style="background:${VCOL[v]}"></i>${esc(verdictText(o.elbow))}${o.chosen ? " · pyros's pick" : ""}</span>
      </button>`;
    }).join("");
    this.el.opts.querySelectorAll<HTMLElement>(".opt").forEach((b) => b.addEventListener("click", () => {
      if (this.step === 1) this.request({ kind: "pick", i: Number(b.dataset.i) });
    }));
  }

  private paintTicker() {
    const spacing = this.mob ? 120 : 170;
    const cx = this.stage.centerX * this.vw;
    this.el.track.style.transform = `translateX(${cx - this.tickerPos * spacing}px)`;
    this.el.ticklabel.style.left = `${cx}px`;
    this.el.track.querySelectorAll<HTMLElement>(".tk").forEach((b, i) => {
      b.style.left = `${i * spacing}px`;
      b.classList.toggle("on", i === this.pi);
      const mass = fmtKg(this.option(i).mass);
      b.querySelector(".sb")!.textContent = i === this.pi ? `${mass} arm · ${this.arm(i).brands.join(" + ")}` : `${mass} arm`;
    });
  }

  /** The line under the current step, `t` of the way from `from`. */
  private setBar(i: number, t = 1, from?: number) {
    for (const nav of this.root.querySelectorAll<HTMLElement>(".steps")) {
      const steps = nav.querySelectorAll<HTMLElement>(".step");
      const bar = nav.querySelector<HTMLElement>(".bar")!;
      const a = steps[from ?? i], b = steps[i];
      bar.style.transform = `translateX(${lerp(a.offsetLeft, b.offsetLeft, t)}px)`;
      bar.style.width = `${lerp(a.offsetWidth, b.offsetWidth, t)}px`;
      steps.forEach((s, k) => s.classList.toggle("on", k === i));
    }
    if (i < 3) this.el.nextlabel.textContent = `Next: ${STEP_NAMES[i + 1]}`;
  }

  // ---------- layout
  layout() {
    this.vw = window.innerWidth; this.vh = window.innerHeight;
    this.mob = this.vw <= 600; this.tab = this.vw <= 1100;
    this.hdr = this.root.querySelector<HTMLElement>(".hd")!.getBoundingClientRect().bottom;
    this.stage.resize(this.vw, this.vh);
    const s = this.stage, hero = this.el.hero, elbow = this.el.elbow;
    this.tickTop = this.vh - (this.mob ? 92 : this.tab ? 108 : 122);
    this.el.ticker.style.top = `${this.tickTop}px`;
    if (!this.tab) {
      hero.style.top = `${this.hdr + Math.max(24, (this.vh - this.hdr - hero.offsetHeight) / 2 - 24)}px`;
      this.heroRight = hero.getBoundingClientRect().right;
      s.centerX = 0.69; s.carW = 0.4; s.carH = 0.6;
      s.centerY = (this.hdr + (this.tickTop - 48 - this.hdr) / 2) / this.vh;
      s.focusX = 0.36; s.focusY = 0.5;
      Object.assign(elbow.style, { right: "56px", top: `${this.hdr + Math.max(16, (this.vh - this.hdr - elbow.offsetHeight) / 2)}px` });
    } else {
      hero.style.top = `${this.hdr + 22}px`;
      this.heroRight = 0;
      const top = this.hdr + 22 + hero.offsetHeight + 8, bottom = this.tickTop - 44;
      s.centerX = 0.5; s.carW = this.mob ? 0.9 : 0.72;
      s.carH = Math.max(0.2, (bottom - top) / this.vh);
      s.centerY = (top + bottom) / 2 / this.vh;
      const et = this.vh - elbow.offsetHeight - (this.mob ? 16 : 28);
      Object.assign(elbow.style, { right: "", top: `${et}px` });
      s.focusX = 0.5; s.focusY = (this.hdr + et) / 2 / this.vh;
    }
    this.placeSpecs();
    this.setBar(this.step);
    this.paintTicker();
    this.setFraming(this.framing, this.si);
  }

  // ---------- frame loop
  private tickFrame(now: number) {
    const a = this.arrow;
    a.x += (a.tx - a.x) * 0.22; a.y += (a.ty - a.y) * 0.22;
    const want = a.tx < this.stage.centerX * this.vw ? 180 : 0;
    a.rot += (want - a.rot) * 0.18;
    a.vis += ((this.overArm(a.tx, a.ty) ? 1 : 0) - a.vis) * 0.14;
    this.el.arrow.style.transform = `translate(${a.x + 14}px, ${a.y + 12}px) rotate(${a.rot}deg)`;
    this.el.arrow.style.opacity = String(a.vis * a.ghost);
    if (this.zoomAt) {
      const t = (now - this.zoomAt) / 1000;
      if (t >= 3.2) { this.zoomAt = 0; }
      else {
        const deg = t < 0.3 ? 95 * t * t / 0.6 : 14.25 + 95 * (t - 0.3) - 95 * (t - 0.3) ** 2 / 5.8;
        this.stage.spin = this.spinFrom + (deg * Math.PI) / 180;
      }
    }
    // the stage is hidden behind the IDE on step 3 and the light panel on step 4
    if (this.step < 2 || this.busy) this.stage.frame(now);
  }

  /** Whether a point is over the arm's part of the stage, where a click steps the payload. */
  private overArm(x: number, y: number) {
    return this.step === 0 && !this.busyStep && !this.tab && x > this.heroRight + 40 && y > this.hdr + 10 && y < this.tickTop - 50;
  }

  // ---------- input
  private bind() {
    this.root.addEventListener("pointermove", (e) => { this.arrow.tx = e.clientX; this.arrow.ty = e.clientY; });
    this.root.addEventListener("pointerleave", () => { this.arrow.tx = -100; this.arrow.ty = -100; });
    this.el.stagehit.addEventListener("click", (e) => {
      if (!this.overArm(e.clientX, e.clientY)) return;
      this.request({ kind: "opt", dir: e.clientX < this.stage.centerX * this.vw ? -1 : 1 });
    });
    this.root.addEventListener("wheel", (e) => this.onWheel(e), { passive: false });
    this.root.addEventListener("touchstart", (e) => { const t = e.touches[0]; this.touch = { x: t.clientX, y: t.clientY }; }, { passive: true });
    this.root.addEventListener("touchend", (e) => {
      if (!this.touch) return;
      const t = e.changedTouches[0];
      const dx = t.clientX - this.touch.x, dy = t.clientY - this.touch.y;
      this.touch = null;
      if (this.step === 3) return;
      if (Math.abs(dx) >= 50 && Math.abs(dx) > 1.2 * Math.abs(dy)) this.request({ kind: "opt", dir: dx < 0 ? 1 : -1 });
      else if (Math.abs(dy) >= 50 && Math.abs(dy) > 1.2 * Math.abs(dx)) this.request({ kind: "opt", dir: dy < 0 ? 1 : -1 });
    });
    window.addEventListener("keydown", this.onKeyBound);
    window.addEventListener("resize", this.onResizeBound);
  }

  private onWheel(e: WheelEvent) {
    if (this.step === 3) return;           // the summary scrolls natively
    e.preventDefault();
    const now = performance.now();
    const v = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    if (Math.abs(v) < 2) return;
    const dir = Math.sign(v);
    const w = this.wheel;
    const fresh = now - w.t > 180 || dir !== w.dir ||
      (Math.abs(v) >= 12 && Math.abs(v) > 1.6 * w.last && now - w.start > 250);
    w.t = now; w.last = Math.abs(v);
    if (!fresh) return;
    w.dir = dir; w.start = now;
    this.request({ kind: "opt", dir });
  }

  private onKey(e: KeyboardEvent) {
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA") return;
    if (this.step === 3) return;
    let dir = 0;
    if (["ArrowDown", "PageDown", "ArrowRight"].includes(e.key)) dir = 1;
    if (["ArrowUp", "PageUp", "ArrowLeft"].includes(e.key)) dir = -1;
    if (!dir) return;
    e.preventDefault();
    this.request({ kind: "opt", dir });
  }

  // ---------- the request queue: one running, the newest one waiting
  request(r: Req) {
    if (this.busy) { this.queued = r; return; }
    void this.run(r);
  }

  private async run(r: Req) {
    this.busy = true;
    try {
      if (r.kind === "step") await this.goStep(r.to);
      else {
        const opts = this.step === 0 ? this.data.arms.length : this.step === 1 ? this.arm().elbowAlts.length : this.shots.length;
        const cur = this.step === 0 ? this.pi : this.step === 1 ? this.ei[this.pi] : this.si;
        const to = r.kind === "pick" ? r.i : clamp(cur + r.dir, 0, opts - 1);
        if (to !== cur) {
          // options can't step faster than one per 1.1 s
          const gap = 1100 - (performance.now() - this.lastStep);
          if (r.kind === "opt" && gap > 0) await wait(gap / 1000);
          this.lastStep = performance.now();
          if (this.step === 0) await this.pickPayload(to);
          else if (this.step === 1) await this.pickElbow(to);
          else if (this.step === 2) await this.pickShot(to);
        }
      }
    } finally {
      this.busy = false;
      const q = this.queued;
      this.queued = null;
      if (q) void this.run(q);
    }
  }

  // ---------- step 1: payload
  private async pickPayload(to: number) {
    const from = this.pi;
    const next = await this.armView(to, this.ei[to]);
    const a = this.arrow;
    void tween(0.55, (_, raw) => { a.ghost = 1 - 0.75 * Math.sin(Math.PI * raw); }, { delay: 0.05 });
    this.pi = to;
    void tween(0.62, (t) => { this.tickerPos = lerp(from, to, t); this.paintTicker(); }, { ease: ease.glide });
    await wait(0.1);
    // the old arm stays behind as a still; the new one opens in a circle from the arm's centre
    this.stage.frame();
    const back = this.el.back, front = this.el.front;
    this.stage.snapshot(this.el.snap as HTMLCanvasElement);
    back.style.display = "block";
    this.stage.setArm(next);
    this.buildOptions();
    const cx = this.stage.centerX * this.vw, cy = this.stage.centerY * this.vh;
    const far = Math.max(...[[0, 0], [this.vw, 0], [0, this.vh], [this.vw, this.vh]].map(([x, y]) => Math.hypot(x - cx, y - cy)));
    await tween(0.53, (_, raw) => {
      const r = (PAYLOAD_R(raw * 0.53) / 316) * far;
      front.style.clipPath = `circle(${r}px at ${cx}px ${cy}px)`;
    });
    front.style.clipPath = "";
    back.style.display = "none";
  }

  // ---------- step 2: the elbow's actuator
  private async pickElbow(to: number) {
    this.el.opts.querySelectorAll<HTMLElement>(".opt").forEach((c, k) => c.classList.toggle("on", k === to));
    const next = await this.armView(this.pi, to);
    this.zoomAt = 0;
    const dip = this.el.dip;
    const placeDip = () => {
      const p = this.stage.toScreen(this.stage.elbow());
      const r = this.stage.elbowRadiusPx() * 1.7;
      Object.assign(dip.style, { width: `${2 * r}px`, height: `${2 * r}px`, transform: `translate(${p.x - r}px, ${p.y - r}px)` });
    };
    placeDip();
    const s0 = this.stage.spin;
    void tween(0.36, (_, raw) => { placeDip(); dip.style.opacity = String(0.95 * Math.sin(Math.PI * raw)); }, { delay: 0.05 });
    // the old one spins up under the dip
    await tween(0.22, (_, raw) => {
      const t = raw * 0.22;
      this.stage.spin = s0 + 0.5 * ((1400 * Math.PI) / 180) * t * t;
    }, { delay: 0.12 });
    // swapped; the new one lands from 210° and stops dead
    this.ei[this.pi] = to;
    this.stage.setArm(next);
    this.paintTicker();
    await tween(0.3, (_, raw) => {
      this.stage.spin = ((210 * Math.PI) / 180) * (1 - raw) ** 2;
    });
    this.stage.spin = 0;
  }

  // ---------- step 3: inside the IDE
  private setFraming(f: number, top: number) {
    this.framing = f;
    const s = this.shots[top];
    this.el.frame.querySelectorAll<HTMLElement>(".shot").forEach((el) => {
      el.style.transformOrigin = `${s.fx * 100}% ${s.fy * 100}%`;
      el.style.transform = `scale(${f === 0 ? 1 : 1.45})`;
    });
  }

  private paintShot(i: number) {
    const s = this.shots[i];
    this.el.inhead.textContent = s.head;
    this.el.intext.textContent = s.text;
    this.el.dashes.querySelectorAll("i").forEach((d, k) => d.classList.toggle("on", k === i));
    this.el.feats.querySelectorAll(".feat").forEach((d, k) => d.classList.toggle("on", k === i));
  }

  private async pickShot(to: number) {
    const shots = [...this.el.frame.querySelectorAll<HTMLElement>(".shot")];
    const words = [this.el.inhead, this.el.intext];
    this.el.dashes.querySelectorAll("i").forEach((d, k) => d.classList.toggle("on", k === to));
    this.el.feats.querySelectorAll(".feat").forEach((d, k) => d.classList.toggle("on", k === to));
    void this.fade(words, 0, 0.22);
    await wait(0.13);
    this.setFraming(1, to);
    shots.forEach((el, k) => { el.style.zIndex = k === to ? "2" : k === this.si ? "1" : "0"; el.style.visibility = k === to || k === this.si ? "visible" : "hidden"; });
    const cx = this.vw * (this.tab ? 0.5 : 0.62), cy = this.vh / 2, half = Math.hypot(this.vw, this.vh) / 2;
    shots[to].style.clipPath = "circle(0px at 50% 50%)";
    await wait(0.12);
    this.paintShot(to);
    void this.fade(words, 1, 0.45, [0.25, 0.32]);
    await tween(0.99, (_, raw) => {
      const r = (SHOT_R(raw * 0.99) / 316) * half * 1.3;
      shots[to].style.clipPath = `circle(${r}px at ${cx}px ${cy}px)`;
    });
    shots[to].style.clipPath = "";
    this.si = to;
    shots.forEach((el, k) => { el.style.visibility = k === to ? "visible" : "hidden"; });
  }

  // ---------- steps
  private fade(nodes: Iterable<HTMLElement>, to: number, dur: number, delays: number[] = [], e = ease.outCubic, lift = 0) {
    return Promise.all([...nodes].map((n, k) => {
      const from = Number(getComputedStyle(n).opacity);
      return tween(dur, (t) => {
        n.style.opacity = String(lerp(from, to, t));
        if (lift) n.style.translate = `0 ${lift * (to > from ? 1 - t : t)}px`;
      }, { delay: delays[k] ?? 0, ease: e });
    }));
  }

  private show(n: HTMLElement, on: boolean) {
    n.style.opacity = on ? "1" : "0";
    n.style.pointerEvents = on ? "auto" : "none";
    n.style.translate = "";
  }

  /** Put the dark scene straight into step `s`. */
  private setStepState(s: number) {
    const st = this.stage;
    st.zoom = s >= 1 ? 1 : 0;
    st.ghost = s >= 1 ? 1 : 0;
    st.push = s >= 2 ? 0.22 : 0;
    this.show(this.el.hero, s === 0);
    this.show(this.el.ticker, s === 0);
    this.el.ticker.style.pointerEvents = "none";
    this.show(this.el.elbow, s === 1);
    this.show(this.el.veil, s === 1);
    this.show(this.el.incopy, s === 2);
    this.el.inside.style.clipPath = s === 2 ? "none" : "circle(0px at 50% 50%)";
    this.el.frame.style.transform = "";
    if (s === 2) { this.setFraming(0, this.si); this.paintShot(this.si); }
    this.step = s;
    this.setBar(s);
  }

  private async goStep(to: number) {
    if (to === this.step) return;
    if (to === 3) return this.toBuild();
    if (this.step === 3) return this.fromBuild(to);
    // walk one step at a time
    while (this.step !== to) {
      const next = this.step + Math.sign(to - this.step);
      await this.transition(this.step, next);
    }
  }

  private async transition(from: number, to: number) {
    const st = this.stage;
    this.busyStep = true;
    const bar = tween(0.6, (t) => this.setBar(to, t, from), { ease: ease.outCubic });
    const { hero, ticker, elbow, incopy } = this.el;
    const out = (n: HTMLElement) => { n.style.pointerEvents = "none"; return this.fade([n], 0, 0.4, [], ease.outCubic, -10); };
    const inn = async (n: HTMLElement, delay: number) => { await this.fade([n], 1, 0.6, [delay], ease.outCubic, 14); n.style.pointerEvents = "auto"; };
    if (from === 0 && to === 1) {
      void out(hero); void out(ticker);
      void this.fade([this.el.veil], 1, 0.8, [0.9]);
      void tween(1.35, (t) => { st.zoom = t; }, { delay: 0.35, ease: ease.inOutQuart });
      void tween(0.7, (t) => { st.ghost = t; }, { delay: 1.3, ease: ease.inOutCubic });
      await inn(elbow, 1.15);
      this.spinFrom = st.spin;
      this.zoomAt = performance.now();
    } else if (from === 1 && to === 0) {
      void out(elbow); void this.fade([this.el.veil], 0, 0.5);
      this.zoomAt = 0;
      void tween(0.5, (t) => { st.ghost = 1 - t; }, { ease: ease.inOutCubic });
      await tween(1.35, (t) => { st.zoom = 1 - t; }, { delay: 0.2, ease: ease.inOutQuart });
      st.spin = 0;
      await Promise.all([inn(hero, 0), inn(ticker, 0.1)]);
      ticker.style.pointerEvents = "none";
    } else if (from === 1 && to === 2) {
      void out(elbow); void this.fade([this.el.veil], 0, 0.5, [0.4]);
      this.setFraming(0, this.si);
      this.paintShot(this.si);
      const frame = this.el.frame, inside = this.el.inside;
      void tween(1.3, (t) => { st.push = 0.22 * t; }, { ease: ease.outCubic });
      await wait(0.42);
      await tween(0.65, (_, raw) => {
        const p = st.toScreen(st.elbow());
        const rim = st.elbowRadiusPx();
        const v = INSIDE_R(raw * 0.65);
        const r = Math.min((v / 25) * rim, 1.2 * Math.hypot(this.vw, this.vh));
        inside.style.clipPath = `circle(${r}px at ${p.x}px ${p.y}px)`;
        frame.style.transformOrigin = `${p.x}px ${p.y}px`;
        frame.style.transform = `scale(${Math.max(1, 330 / v) ** 0.45})`;
      });
      inside.style.clipPath = "none";
      frame.style.transformOrigin = "50% 50%";
      void tween(0.25, (t) => { frame.style.transform = `scale(${lerp(1.02, 1, t)})`; }, { ease: ease.outCubic });
      await inn(incopy, 0.1);
    } else if (from === 2 && to === 1) {
      void out(incopy);
      const frame = this.el.frame, inside = this.el.inside;
      await wait(0.2);
      void tween(1.1, (t) => { st.push = 0.22 * (1 - t); }, { delay: 0.3, ease: ease.inOutCubic });
      await tween(0.65, (_, raw) => {
        const p = st.toScreen(st.elbow());
        const rim = st.elbowRadiusPx();
        let v = INSIDE_R((1 - raw) * 0.65);
        if (raw > 0.85) v *= (1 - raw) / 0.15;
        const r = Math.min((v / 25) * rim, 1.2 * Math.hypot(this.vw, this.vh));
        inside.style.clipPath = `circle(${Math.max(0, r)}px at ${p.x}px ${p.y}px)`;
        frame.style.transformOrigin = `${p.x}px ${p.y}px`;
        frame.style.transform = `scale(${Math.max(1, 330 / Math.max(v, 1)) ** 0.45})`;
      });
      inside.style.clipPath = "circle(0px at 50% 50%)";
      void this.fade([this.el.veil], 1, 0.5);
      await inn(elbow, 0.35);
    }
    await bar;
    this.step = to;
    this.busyStep = false;
  }

  // ---------- step 4: build
  private async still(): Promise<string> {
    const k = this.key();
    let url = this.stills.get(k);
    if (!url) {
      const src: THREE.Group = await preload(`/robot/${this.option().glb}`);
      url = await lightStill(src, this.arm().jointInfo, this.joints(), 1600, 1150);
      this.stills.set(k, url);
    }
    return url;
  }

  /** The summary at the top left, the render under it, the spec sheet beside it (or below, on narrow screens). */
  private placeSpecs() {
    const sum = this.el.sum, still = this.el.still, specs = this.el.specs;
    const top = this.hdr + (this.tab ? 22 : 40);
    sum.style.top = `${top}px`;
    const below = top + sum.offsetHeight + 12;
    if (this.tab) {
      const w = this.mob ? this.vw * 0.96 : Math.min(this.vw * 0.84, this.vh - this.hdr);
      const h = w * 0.62;
      Object.assign(still.style, { width: `${w}px`, height: `${h}px`, left: `${(this.vw - w) / 2}px`, top: `${below}px` });
      const sw = Math.min(640, this.vw - (this.mob ? 32 : 56));
      Object.assign(specs.style, { width: `${sw}px`, left: `${(this.vw - sw) / 2}px`, top: `${below + h + 8}px`, paddingBottom: "40px" });
      return;
    }
    const sw = Math.min(520, this.vw * 0.36);
    const sx = this.vw - sw - 56;
    const w = sx - 72, h = this.vh - below - 24;
    Object.assign(still.style, { width: `${w}px`, height: `${h}px`, left: "28px", top: `${below}px` });
    const sh = specs.offsetHeight, room = this.vh - this.hdr - 24;
    Object.assign(specs.style, { width: `${sw}px`, left: `${sx}px`,
      top: `${this.hdr + 12 + Math.max(0, (room - sh) / 2)}px`, paddingBottom: sh > room ? "32px" : "" });
  }

  private fillSpecs() {
    const a = this.arm(), o = this.option();
    const js = o.joints;
    const held = js.filter((j) => verdict(j) === "ok").length;
    const parts = a.bom.reduce((n, r) => n + r.qty, 0);
    const v = verdict(o.elbow);
    const over = js.filter((j) => verdict(j) === "over");
    const near = js.filter((j) => verdict(j) === "near");
    const names = (l: JointLoad[]) => l.map((j) => JOINT_LABEL[j.joint].toLowerCase()).join(" and ");
    const verdictLine = over.length
      ? `<p class="verdict"><i style="background:var(--over)"></i>The ${names(over)} can't hold it. <button data-fix>Choose another actuator</button></p>`
      : near.length
        ? `<p class="verdict"><i style="background:var(--near)"></i>It holds, but the ${names(near)} has too little margin. <button data-fix>Choose another actuator</button></p>`
        : `<p class="verdict"><i style="background:var(--ok)"></i>Every joint holds its load.</p>`;
    this.el.sum.innerHTML = `<span class="label">Your arm</span><h2>${esc(fmtKg(a.payload))} at ${this.data.reach} m</h2>
      <p class="sub">${esc(fmtKg(o.mass))}, built from ${esc(a.brands.join(" and "))} actuators</p>${verdictLine}`;
    this.el.sum.querySelector("[data-fix]")?.addEventListener("click", () => this.request({ kind: "step", to: 1 }));
    const row = (k: string, val: string) => `<div class="rowx"><span>${k}</span><b>${val}</b></div>`;
    const cta = this.release.live && this.release.primary
      ? `<a class="pill" href="${esc(this.release.primary.file)}">Download pyros</a><a class="textlink" href="/docs">Read the docs</a>`
      : `<form><input type="email" required placeholder="Your email" aria-label="Email" id="cfg-email"><button class="pill" type="submit">Get early access</button></form><span class="msg" data-el="msg"></span>`;
    this.el.specs.innerHTML = `
      <div class="sec"><span class="label">The arm</span>
        ${row("Payload", `${esc(fmtKg(a.payload))} at ${this.data.reach} m`)}
        ${row("Mass", esc(fmtKg(o.mass)))}
        ${a.gripper ? row("Gripper", esc(a.gripper)) : ""}
        ${row("Elbow", `${esc(o.part)} &nbsp;<span style="color:${v === "ok" ? "inherit" : VCOL[v]}">${Math.round(o.elbow.load)}%</span>`)}
      </div>
      <div class="sec"><span class="label">Worst-case torque, % of rating</span>
        <div class="torque">${js.map((j) => row(JOINT_LABEL[j.joint],
          `<span style="color:${verdict(j) === "ok" ? "inherit" : VCOL[verdict(j)]}">${Math.round(j.load)}%</span>`)).join("")}</div>
      </div>
      <div class="sec"><span class="label">To build it</span>
        ${row("Actuators to order", `${parts}`)}
        ${row("Parts to make", `${a.made}`)}
        ${row("Files", "STEP, STL, URDF, BOM")}
      </div>
      <div class="cta">${cta}</div>
      <p class="note">${held} of ${js.length} joints within pyros's margin. Every number on this page is pyros's own output for this arm.</p>`;
    this.placeSpecs();
    const form = this.el.specs.querySelector<HTMLFormElement>("form");
    if (form) form.addEventListener("submit", (e) => { e.preventDefault(); this.root.dispatchEvent(new CustomEvent("signup", { detail: form })); });
  }

  private async toBuild() {
    const from = this.step;
    const url = await this.still();
    const img = this.el.stillimg as HTMLImageElement;
    img.src = url;
    await img.decode().catch(() => {});
    this.fillSpecs();
    const lp = this.el.lightp;
    const slide = this.vw * (this.tab ? 0.16 : 0.3);
    const { still, specs, sum } = this.el;
    specs.style.opacity = "0";
    sum.style.opacity = "0";
    void tween(0.6, (t) => { sum.style.opacity = String(t); sum.style.translate = `0 ${12 * (1 - t)}px`; }, { delay: 0.55, ease: ease.outCubic });
    void tween(0.6, (t) => this.setBar(3, t, from), { delay: 0.05, ease: ease.outCubic });
    void tween(1.8, (t) => { still.style.translate = `${-slide * (1 - t)}px 0`; }, { ease: ease.outCubic });
    void tween(0.6, (t) => { specs.style.opacity = String(t); }, { delay: 0.5 });
    await tween(1.4, (t) => { lp.style.clipPath = `inset(0 0 0 ${100 * (1 - t)}%)`; }, { ease: ease.wipe });
    lp.style.clipPath = "inset(0 0 0 0)";
    await wait(0.3);
    this.step = 3;
  }

  private async fromBuild(to: number) {
    const lp = this.el.lightp;
    this.setStepState(to);
    this.step = 3;
    const slide = this.vw * (this.tab ? 0.16 : 0.3);
    const moving = [this.el.stagewrap, this.el.ticker, this.el.elbow, this.el.veil, this.el.inside, this.el.incopy, this.el.hero];
    void tween(0.6, (t) => this.setBar(to, t, 3), { delay: 0.05, ease: ease.outCubic });
    void tween(1.8, (t) => { moving.forEach((m) => (m.style.translate = `${slide * (1 - t)}px 0`)); }, { ease: ease.outCubic });
    await tween(1.4, (t) => { lp.style.clipPath = `inset(0 ${100 * t}% 0 0)`; }, { ease: ease.wipe });
    lp.style.clipPath = "inset(0 0 0 100%)";
    this.step = to;
    if (to === 1) { this.spinFrom = this.stage.spin; this.zoomAt = performance.now(); }
  }
}
