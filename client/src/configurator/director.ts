// Runs the configurator: four steps, each change a scripted camera or mask move.
//
// Tabs and the Next button are the only way to change step. Wheel, swipe and
// the arrow keys step through the current step's options and stop at the
// ends. Picking an option only previews it; nothing advances by itself.
import type * as THREE from "three";
import { type Arm, type Arms, type ElbowOption, type JointLoad, JOINT_LABEL, fmtKg, verdict, verdictText } from "./data";
import { type ArmView, Stage, lightStill, makeArm, preload } from "./stage";
import { clamp, ease, lerp, logCurve, tween, wait } from "./tween";

export interface Shot { img: string; title: string; sub: string; head: string; text: string; fx: number; fy: number }

type Req = { kind: "step"; to: number } | { kind: "opt"; dir: number } | { kind: "pick"; i: number };

// Each payload has its own ground, as each paint has in a car configurator:
// the stage colour, and the pool of light the arm stands in.
const TINTS = ["#0b1520", "#0a1716", "#12112a", "#1b1210"];
const POOLS = ["#2c5f8a", "#22665a", "#4b44a0", "#8a4a2c"];

const TITLES = [
  { eyebrow: "pyros · the IDE for building robots", head: "Physical AI needs physical engineering.",
    text: "Pick a payload. pyros builds the arm from makers' actuators and checks every joint against its rating." },
  { eyebrow: "The elbow", head: "Will it hold?",
    text: "Three actuators that fit. The engine loads each one over 400 poses, payload moving at 2 m/s²." },
  null, null,
];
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
  private queued: Req | null = null;
  private vw = 0; private vh = 0; private hdr = 100;
  private mob = false; private tab = false;
  private arrow = { x: -100, y: -100, tx: -100, ty: -100, rot: 0, vis: 1, ghost: 1 };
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

  private async view(i = this.pi, e = this.ei[i]): Promise<ArmView> {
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
    this.stage.setArm(await this.view(heaviest, this.ei[heaviest]));   // fixes the framing
    this.stage.setArm(await this.view());
    this.stage.setTint(POOLS[this.pi % POOLS.length]);
    (this.el.front as HTMLElement).style.background = TINTS[this.pi % TINTS.length];
    this.buildStatic();
    this.layout();
    this.render();
    this.setStepState(0);
    await document.fonts.ready;
    this.layout();
    await Promise.all([...this.root.querySelectorAll<HTMLImageElement>(".shot img")].map((i) => i.decode().catch(() => {})));
    this.root.classList.add("ready");
    this.bind();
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
          await this.view(i, e);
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
  private buildStatic() {
    const t = this.el.track;
    t.innerHTML = this.data.arms.map((a, i) => `
      <button class="tk" data-i="${i}" aria-label="${esc(fmtKg(a.payload))} payload">
        <span class="n num">${String(i + 1).padStart(2, "0")}</span>
        <span class="nm">${esc(fmtKg(a.payload))}</span>
        <span class="sb">${esc(a.brands.join(" + "))} · ${esc(fmtKg(a.mass))} arm</span>
        <span class="dot"></span>
        ${i < this.data.arms.length - 1 ? '<span class="sep"></span>' : ""}
      </button>`).join("");
    t.querySelectorAll<HTMLElement>(".tk").forEach((b) => b.addEventListener("click", (ev) => {
      ev.stopPropagation();
      if (this.step === 0) this.request({ kind: "pick", i: Number(b.dataset.i) });
    }));
    this.el.budget.innerHTML = `<h4>Torque budget</h4><p>Worst of 400 poses, payload moved at 2 m/s²</p>` +
      ["shoulder_pan_joint", "shoulder_lift_joint", "elbow_joint", "wrist_1_joint", "wrist_2_joint", "wrist_3_joint"]
        .map((j) => `<div class="brow" data-j="${j}"><span class="jn">${JOINT_LABEL[j]}</span><span class="bar"><i></i></span><span class="pc num"></span></div>`).join("");
    this.buildElbowCards();
    this.el.mcards.querySelectorAll<HTMLElement>(".mc").forEach((b) => b.addEventListener("click", () => {
      if (this.step === 2) this.request({ kind: "pick", i: Number(b.dataset.i) });
    }));
    this.root.querySelectorAll<HTMLElement>(".tab").forEach((b) => b.addEventListener("click", () => {
      this.request({ kind: "step", to: Number(b.dataset.i) });
    }));
    this.root.querySelectorAll<HTMLElement>("[data-next]").forEach((b) => b.addEventListener("click", () => {
      if (this.step < 3) this.request({ kind: "step", to: this.step + 1 });
    }));
    this.paintBudget();
    this.paintStat();
    this.paintTicker();
  }

  private buildElbowCards() {
    const a = this.arm();
    this.el.ecards.innerHTML = a.elbowAlts.map((o, i) => {
      const v = verdict(o.elbow);
      return `<button class="ec${i === this.ei[this.pi] ? " on" : ""}" data-i="${i}">
        <span class="t"><em class="num">${String(i + 1).padStart(2, "0")}</em>${esc(o.part)}</span>
        <span class="v"><i style="background:${VCOL[v]}"></i>${esc(verdictText(o.elbow))}</span>
        <span class="pct num" style="color:${VCOL[v]}">${Math.round(o.elbow.load)}%</span>
        <span class="lb"><i style="width:${clamp(o.elbow.load / 200) * 100}%;background:${VCOL[v]}"></i><b title="rating"></b></span>
        <span class="l num">needs ${o.elbow.holding.toFixed(0)} · rated ${o.elbow.continuous} N·m · arm ${esc(fmtKg(o.mass))}${o.chosen ? ' · <span class="tag">pyros\'s pick</span>' : ""}</span>
      </button>`;
    }).join("");
    this.el.ecards.querySelectorAll<HTMLElement>(".ec").forEach((b) => b.addEventListener("click", () => {
      if (this.step === 1) this.request({ kind: "pick", i: Number(b.dataset.i) });
    }));
  }

  private paintBudget(into: HTMLElement = this.el.budget) {
    const loads = new Map(this.joints().map((j) => [j.joint, j]));
    into.querySelectorAll<HTMLElement>(".brow").forEach((r) => {
      const j = loads.get(r.dataset.j!);
      if (!j) return;
      const bar = r.querySelector("i")!;
      bar.style.width = `${clamp(j.load / 140) * 100}%`;
      bar.style.background = VCOL[verdict(j)];
      r.querySelector(".pc")!.textContent = `${Math.round(j.load)}%`;
    });
  }

  private paintStat() {
    const o = this.option();
    const over = o.joints.filter((j) => verdict(j) === "over").length;
    const txt = `${fmtKg(o.mass)} arm`;
    const sub = over ? `${over} joint can't hold` : `${fmtKg(this.arm().payload)} at ${this.data.reach} m`;
    this.root.querySelectorAll<HTMLElement>("[data-stat]").forEach((s) => {
      s.querySelector("b")!.textContent = txt;
      s.querySelector("span")!.textContent = sub;
    });
  }

  private paintTicker() {
    const spacing = this.mob ? 130 : 242;
    this.el.track.style.transform = `translateX(${this.vw / 2 - this.tickerPos * spacing}px)`;
    this.el.track.querySelectorAll<HTMLElement>(".tk").forEach((b, i) => {
      b.style.left = `${i * spacing}px`;
      const d = Math.min(1, Math.abs(i - this.tickerPos));
      b.style.opacity = String(lerp(1, 0.38, d));
      b.style.transform = `scale(${lerp(1, 0.86, d)})`;
      b.classList.toggle("on", i === this.pi);
    });
  }

  private setPill(i: number, t = 1, from?: number) {
    for (const bar of this.root.querySelectorAll<HTMLElement>(".tabs")) {
      const tabs = bar.querySelectorAll<HTMLElement>(".tab");
      const pill = bar.querySelector<HTMLElement>(".pill")!;
      const a = tabs[from ?? i], b = tabs[i];
      const x = lerp(a.offsetLeft, b.offsetLeft, t), w = lerp(a.offsetWidth, b.offsetWidth, t);
      pill.style.transform = `translateX(${x}px)`;
      pill.style.width = `${w}px`;
      tabs.forEach((tb, k) => tb.classList.toggle("on", k === i));
    }
  }

  // ---------- layout
  layout() {
    this.vw = window.innerWidth; this.vh = window.innerHeight;
    this.mob = this.vw <= 600; this.tab = this.vw <= 1100;
    const hd = this.root.querySelector<HTMLElement>(".hd")!;
    this.hdr = hd.getBoundingClientRect().bottom;
    this.stage.resize(this.vw, this.vh);
    const s = this.stage;
    s.carW = this.mob ? 0.86 : this.tab ? 0.7 : 0.42;
    s.carH = this.mob ? 0.4 : this.tab ? 0.42 : 0.56;
    s.centerY = this.mob ? (this.hdr + 0.4 * (this.vh - this.hdr)) / this.vh
      : this.tab ? (this.hdr + 0.42 * (this.vh - this.hdr)) / this.vh : 0.45;
    s.focusX = this.tab ? 0.5 : 0.36;
    const tick = this.el.ticker;
    const top = this.mob ? this.vh - 150 : this.tab ? this.vh - 170 : Math.min(this.vh - 140, this.vh * 0.8);
    tick.style.top = `${top}px`;
    const b = this.el.budget;
    b.style.left = "52px";
    const ttl = this.el.title;
    ttl.style.top = `${this.hdr + (this.tab ? 18 : 34)}px`;
    b.style.top = `${Math.max(this.hdr + 260, ttl.offsetTop + ttl.offsetHeight + 44)}px`;
    const ec = this.el.ecards;
    if (this.tab) {
      Object.assign(ec.style, { left: this.mob ? "16px" : "28px", right: this.mob ? "16px" : "28px", top: "", bottom: this.mob ? "18px" : "28px" });
    } else {
      Object.assign(ec.style, { right: "40px", left: "", bottom: "", top: `${Math.max(this.hdr + 190, this.vh * 0.5 - 200)}px` });
    }
    // build panel
    this.placeSpecs();
    this.setPill(this.step);
    this.paintTicker();
    this.setFraming(this.framing, this.si);
  }

  // ---------- frame loop
  private tickFrame(now: number) {
    const a = this.arrow;
    a.x += (a.tx - a.x) * 0.22; a.y += (a.ty - a.y) * 0.22;
    const want = a.tx < this.vw / 2 ? 180 : 0;
    a.rot += (want - a.rot) * 0.18;
    a.vis += ((this.step === 0 && !this.busyStep ? 1 : 0) - a.vis) * 0.12;
    this.el.arrow.style.transform = `translate(${a.x + 16}px, ${a.y + 14}px) rotate(${a.rot}deg)`;
    this.el.arrow.style.opacity = String(a.vis * a.ghost);
    if (this.zoomAt) {
      const t = (now - this.zoomAt) / 1000;
      if (t >= 3.2) { this.zoomAt = 0; }
      else {
        const deg = t < 0.3 ? 95 * t * t / 0.6 : 14.25 + 95 * (t - 0.3) - 95 * (t - 0.3) ** 2 / 5.8;
        this.stage.spin = this.spinFrom + (deg * Math.PI) / 180;
      }
    }
    if (this.step !== 3 || this.busy) {
      this.stage.frame(now);
      this.placeHalo();
    }
  }

  /** The ring round the elbow, in its verdict's colour, while the housing is X-rayed. */
  private haloPulse = 0;
  private placeHalo() {
    const h = this.el.halo, g = this.stage.ghost;
    if (g < 0.01) { h.style.opacity = "0"; return; }
    const p = this.stage.toScreen(this.stage.elbow());
    const r = this.stage.elbowRadiusPx() * (1.32 + 0.12 * this.haloPulse);
    h.style.width = h.style.height = `${2 * r}px`;
    h.style.transform = `translate(${p.x - r}px, ${p.y - r}px)`;
    h.style.opacity = String(g * (1 - 0.6 * this.haloPulse));
    h.style.color = VCOL[verdict(this.option().elbow)];
  }
  private busyStep = false;

  private render() { this.stage.frame(); }

  // ---------- input
  private bind() {
    const st = this.el.stagehit;
    this.root.addEventListener("pointermove", (e) => { this.arrow.tx = e.clientX; this.arrow.ty = e.clientY; });
    st.addEventListener("click", (e) => {
      if (this.step !== 0) return;
      this.request({ kind: "opt", dir: e.clientX < this.vw / 2 ? -1 : 1 });
    });
    this.root.addEventListener("wheel", (e) => this.onWheel(e), { passive: false });
    this.root.addEventListener("touchstart", (e) => { const t = e.touches[0]; this.touch = { x: t.clientX, y: t.clientY }; }, { passive: true });
    this.root.addEventListener("touchend", (e) => {
      if (!this.touch) return;
      const t = e.changedTouches[0];
      const dx = t.clientX - this.touch.x, dy = t.clientY - this.touch.y;
      this.touch = null;
      if (this.step === 3) return;
      if (Math.abs(dy) >= 50 && Math.abs(dy) > 1.2 * Math.abs(dx)) this.request({ kind: "opt", dir: dy < 0 ? 1 : -1 });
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
    if (["ArrowDown", "PageDown", " "].includes(e.key)) dir = 1;
    if (["ArrowUp", "PageUp"].includes(e.key)) dir = -1;
    if (e.key === "ArrowRight") dir = 1;
    if (e.key === "ArrowLeft") dir = -1;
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
    const next = await this.view(to, this.ei[to]);
    const a = this.arrow;
    void tween(0.55, (_, raw) => { a.ghost = 1 - 0.75 * Math.sin(Math.PI * raw); }, { delay: 0.05 });
    void tween(0.62, (t) => { this.tickerPos = lerp(from, to, t); this.paintTicker(); }, { ease: ease.glide });
    this.pi = to;
    this.paintTicker();
    await wait(0.1);
    // the old arm stays behind as a still; the new one opens in a circle from the arm's centre
    this.stage.frame();
    const back = this.el.back, front = this.el.front;
    this.stage.snapshot(this.el.snap as HTMLCanvasElement);
    back.style.background = TINTS[from % TINTS.length];
    back.style.display = "block";
    this.stage.setArm(next);
    this.stage.setTint(POOLS[to % POOLS.length]);
    front.style.background = TINTS[to % TINTS.length];
    this.paintBudget();
    this.paintStat();
    this.buildElbowCards();
    const cx = this.vw / 2, cy = this.stage.centerY * this.vh;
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
    const cards = this.el.ecards.querySelectorAll<HTMLElement>(".ec");
    cards.forEach((c, k) => c.classList.toggle("on", k === to));
    const next = await this.view(this.pi, to);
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
    // the old one spins up and darkens
    await tween(0.22, (_, raw) => {
      const t = raw * 0.22;
      this.stage.spin = s0 + 0.5 * ((1400 * Math.PI) / 180) * t * t;
    }, { delay: 0.12 });
    // swapped under the dip; the new one lands from 210° and stops dead
    this.ei[this.pi] = to;
    this.stage.setArm(next);
    void tween(0.6, (_, raw) => { this.haloPulse = Math.sin(Math.PI * raw); });
    this.paintBudget();
    this.paintStat();
    await tween(0.3, (_, raw) => {
      this.stage.spin = ((210 * Math.PI) / 180) * (1 - raw) ** 2;
    });
    this.stage.spin = 0;
  }

  // ---------- step 3: inside the IDE
  private setFraming(f: number, top: number) {
    this.framing = f;
    const shots = this.el.frame.querySelectorAll<HTMLElement>(".shot");
    const s = this.shots[top];
    const scale = f === 0 ? 1 : 1.5;
    shots.forEach((el) => {
      el.style.transformOrigin = `${s.fx * 100}% ${s.fy * 100}%`;
      el.style.transform = `scale(${scale})`;
    });
  }

  private async pickShot(to: number) {
    const cards = this.el.mcards.querySelectorAll<HTMLElement>(".mc");
    cards.forEach((c, k) => c.classList.toggle("on", k === to));
    const shots = [...this.el.frame.querySelectorAll<HTMLElement>(".shot")];
    const cap = this.el.caption;
    void tween(0.25, (t) => { cap.style.opacity = String(1 - t); });
    await wait(0.13);
    this.setFraming(1, to);
    shots.forEach((el, k) => { el.style.zIndex = k === to ? "2" : k === this.si ? "1" : "0"; el.style.visibility = k === to || k === this.si ? "visible" : "hidden"; });
    const cx = this.vw / 2, cy = this.vh / 2, half = Math.hypot(this.vw, this.vh) / 2;
    shots[to].style.clipPath = "circle(0px at 50% 50%)";
    await wait(0.23);
    this.setCaption(to);
    void tween(0.4, (t) => { cap.style.opacity = String(t); }, { delay: 0.3 });
    await tween(0.99, (_, raw) => {
      const r = (SHOT_R(raw * 0.99) / 316) * half;
      shots[to].style.clipPath = `circle(${r}px at ${cx}px ${cy}px)`;
    });
    shots[to].style.clipPath = "";
    this.si = to;
    shots.forEach((el, k) => { el.style.visibility = k === to ? "visible" : "hidden"; });
  }

  private setCaption(i: number) {
    const s = this.shots[i];
    this.el.caption.innerHTML = `<h3>${esc(s.head)}</h3><p>${esc(s.text)}</p>`;
  }

  // ---------- the step's title
  private paintTitle(s: number) {
    const t = TITLES[s];
    const el = this.el.title;
    el.classList.toggle("right", s === 1);
    if (!t) return;
    el.innerHTML = `<span class="eb">${esc(t.eyebrow)}</span><h1>${esc(t.head)}</h1><p>${esc(t.text)}</p>`;
  }

  private async swapTitle(s: number) {
    const el = this.el.title;
    await tween(0.25, (t) => { el.style.opacity = String(1 - t); el.style.translate = `0 ${-8 * t}px`; });
    if (!TITLES[s]) return;
    this.paintTitle(s);
    await tween(0.5, (t) => { el.style.opacity = String(t); el.style.translate = `0 ${10 * (1 - t)}px`; }, { delay: 0.35, ease: ease.outCubic });
  }

  // ---------- steps
  private fade(nodes: Iterable<HTMLElement>, to: number, dur: number, delays: number[] = [], e = ease.outCubic) {
    return Promise.all([...nodes].map((n, k) => {
      const from = Number(getComputedStyle(n).opacity);
      return tween(dur, (t) => { n.style.opacity = String(lerp(from, to, t)); }, { delay: delays[k] ?? 0, ease: e });
    }));
  }

  /** Put the dark scene straight into step `s`. */
  private setStepState(s: number) {
    const st = this.stage;
    st.zoom = s >= 1 ? 1 : 0;
    st.ghost = s >= 1 ? 1 : 0;
    this.paintTitle(s);
    this.el.title.style.opacity = TITLES[s] ? "1" : "0";
    st.push = s >= 2 ? 0.22 : 0;
    this.el.ticker.style.opacity = s === 0 ? "1" : "0";
    this.el.ticker.style.pointerEvents = s === 0 ? "" : "none";
    this.el.budget.style.opacity = s === 0 ? "1" : "0";
    this.el.ecards.querySelectorAll<HTMLElement>(".ec").forEach((c) => { c.style.opacity = s === 1 ? "1" : "0"; c.style.pointerEvents = s === 1 ? "auto" : "none"; });
    this.el.inside.style.clipPath = s === 2 ? "none" : "circle(0px at 50% 50%)";
    this.el.mcards.querySelectorAll<HTMLElement>(".mc").forEach((c) => { c.style.opacity = s === 2 ? "1" : "0"; c.style.pointerEvents = s === 2 ? "auto" : "none"; });
    this.el.caption.style.opacity = s === 2 ? "1" : "0";
    this.el.frame.style.transform = "";
    if (s === 2) { this.setFraming(0, this.si); this.setCaption(this.si); }
    this.step = s;
    this.setPill(s);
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
    const pill = tween(0.6, (t) => this.setPill(to, t, from), { ease: ease.outCubic });
    const ecs = [...this.el.ecards.querySelectorAll<HTMLElement>(".ec")];
    const mcs = [...this.el.mcards.querySelectorAll<HTMLElement>(".mc")];
    if (from === 0 && to === 1) {
      this.el.ticker.style.pointerEvents = "none";
      void this.fade([this.el.ticker, this.el.budget], 0, 0.6);
      void this.swapTitle(1);
      void tween(1.25, (t) => { st.zoom = t; }, { delay: 0.6, ease: ease.inOutQuart });
      void tween(0.7, (t) => { st.ghost = t; }, { delay: 1.35, ease: ease.inOutCubic });
      await this.fade(ecs, 1, 0.5, [0.71, 0.81, 0.88]);
      ecs.forEach((c) => (c.style.pointerEvents = "auto"));
      await wait(0.6);
      this.spinFrom = st.spin;
      this.zoomAt = performance.now();
    } else if (from === 1 && to === 0) {
      ecs.forEach((c) => (c.style.pointerEvents = "none"));
      void this.fade(ecs, 0, 0.5, [0.2, 0.13, 0]);
      this.zoomAt = 0;
      void this.swapTitle(0);
      void tween(0.5, (t) => { st.ghost = 1 - t; }, { ease: ease.inOutCubic });
      await tween(1.25, (t) => { st.zoom = 1 - t; }, { delay: 0.25, ease: ease.inOutQuart });
      st.spin = 0;
      this.el.ticker.style.pointerEvents = "";
      await this.fade([this.el.ticker, this.el.budget], 1, 0.6);
    } else if (from === 1 && to === 2) {
      ecs.forEach((c) => (c.style.pointerEvents = "none"));
      void this.swapTitle(2);
      void this.fade(ecs, 0, 0.5, [0, 0.13, 0.2]);
      this.setFraming(0, this.si);
      this.setCaption(this.si);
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
      void tween(0.2, (t) => { frame.style.transform = `scale(${lerp(1.02, 1, t)})`; }, { ease: ease.outCubic });
      void this.fade([this.el.caption], 1, 0.5, [0.2]);
      await this.fade(mcs, 1, 0.2, mcs.map((_, k) => 0.08 + 0.075 * k));
      mcs.forEach((c) => (c.style.pointerEvents = "auto"));
    } else if (from === 2 && to === 1) {
      mcs.forEach((c) => (c.style.pointerEvents = "none"));
      void this.fade([this.el.caption], 0, 0.3);
      void this.fade(mcs.slice().reverse(), 0, 0.2, mcs.map((_, k) => 0.075 * k));
      const frame = this.el.frame, inside = this.el.inside;
      await wait(0.2);
      void tween(1.1, (t) => { st.push = 0.22 * (1 - t); }, { delay: 0.3, ease: ease.inOutCubic });
      await tween(0.65, (_, raw) => {
        const p = st.toScreen(st.elbow());
        const rim = st.elbowRadiusPx();
        const k = 1 - raw;
        let v = INSIDE_R(k * 0.65);
        if (raw > 0.85) v *= (1 - raw) / 0.15;
        const r = Math.min((v / 25) * rim, 1.2 * Math.hypot(this.vw, this.vh));
        inside.style.clipPath = `circle(${Math.max(0, r)}px at ${p.x}px ${p.y}px)`;
        frame.style.transformOrigin = `${p.x}px ${p.y}px`;
        frame.style.transform = `scale(${Math.max(1, 330 / Math.max(v, 1)) ** 0.45})`;
      });
      inside.style.clipPath = "circle(0px at 50% 50%)";
      await wait(0.4);
      void this.swapTitle(1);
      await this.fade(ecs, 1, 0.5, [0, 0.1, 0.17]);
      ecs.forEach((c) => (c.style.pointerEvents = "auto"));
    }
    await pill;
    this.step = to;
    this.busyStep = false;
  }

  private async still(): Promise<string> {
    const k = this.key();
    let url = this.stills.get(k);
    if (!url) {
      const src: THREE.Group = await preload(`/robot/${this.option().glb}`);
      url = await lightStill(src, this.arm().jointInfo, this.joints(), 1600, 1100);
      this.stills.set(k, url);
    }
    return url;
  }

  /** The Build panel: the summary at the top left, the render under it, the specs beside (or below). */
  private placeSpecs() {
    const sum = this.el.sum, still = this.el.still, specs = this.el.specs;
    const top = this.hdr + (this.tab ? 18 : 34);
    sum.style.top = `${top}px`;
    const below = top + sum.offsetHeight + 8;
    if (this.tab) {
      const w = this.mob ? this.vw * 0.96 : Math.min(this.vw * 0.8, this.vh - this.hdr);
      const h = w * 0.66;
      Object.assign(still.style, { width: `${w}px`, height: `${h}px`, left: `${(this.vw - w) / 2}px`, top: `${below}px` });
      const sw = Math.min(640, this.vw - (this.mob ? 32 : 56));
      Object.assign(specs.style, { width: `${sw}px`, left: `${(this.vw - sw) / 2}px`, top: `${below + h + 4}px`, transform: "", paddingBottom: "32px" });
      return;
    }
    const sw = Math.min(600, this.vw * 0.4);
    const sx = this.vw - sw - Math.max(40, this.vw * 0.035);
    const w = sx - 24, h = this.vh - below - 12;
    Object.assign(still.style, { width: `${w}px`, height: `${h}px`, left: "12px", top: `${below}px` });
    const sh = specs.offsetHeight, room = this.vh - this.hdr - 16;
    Object.assign(specs.style, { width: `${sw}px`, left: `${sx}px`, transform: "",
      top: `${this.hdr + 8 + Math.max(0, (room - sh) / 2)}px`, paddingBottom: sh > room ? "24px" : "" });
  }

  private fillSpecs() {
    const a = this.arm(), o = this.option();
    const js = o.joints;
    const ok = js.filter((j) => verdict(j) === "ok").length;
    const parts = a.bom.reduce((n, r) => n + r.qty, 0);
    const v = verdict(o.elbow);
    const cta = this.release.live && this.release.primary
      ? `<a class="go" href="${esc(this.release.primary.file)}">Download pyros <span aria-hidden="true">→</span></a><a class="alt" href="/docs">Read the docs</a>`
      : `<form data-el="form"><input type="email" required placeholder="you@lab.org" aria-label="Email" id="cfg-email"><button class="go" type="submit">Get early access</button></form><a class="alt" href="/docs">Read the docs</a><span class="msg" data-el="msg"></span>`;
    const over = js.filter((j) => verdict(j) === "over");
    const verdictLine = over.length
      ? `<p class="bad"><i></i>The ${over.map((j) => JOINT_LABEL[j.joint].toLowerCase()).join(" and ")} can't hold it. <button data-fix>Choose another actuator</button></p>`
      : `<p class="good"><i></i>Every joint holds its load. Ready to build.</p>`;
    this.el.sum.innerHTML = `<span class="eb">Your arm</span><h2>${esc(fmtKg(a.payload))} at ${this.data.reach} m</h2>
      <p class="sub">${esc(fmtKg(o.mass))} · ${esc(a.brands.join(" + "))} · ${a.made} parts to make</p>${verdictLine}`;
    this.el.sum.querySelector("[data-fix]")?.addEventListener("click", () => this.request({ kind: "step", to: 1 }));
    this.el.specs.innerHTML = `
      <div class="spec"><label>Payload and reach</label><div class="val">${esc(fmtKg(a.payload))} <small>at ${this.data.reach} m${a.gripper ? `, ${esc(a.gripper)}` : ""}</small></div></div>
      <div class="spec"><label>Arm mass</label><div class="val">${esc(fmtKg(o.mass))} <small>from the solids, cored</small></div></div>
      <div class="spec"><label>Elbow actuator · <span style="color:${VCOL[v]}">${Math.round(o.elbow.load)}% of rating</span></label><div class="val">${esc(o.part)}</div></div>
      <div class="spec"><label>Joints within pyros's margin</label><div class="val">${ok} of ${js.length} <small>${esc(verdictText(o.elbow))} at the elbow</small></div></div>
      <div class="spec wide"><label>Torque budget, every joint</label><div class="bars">${js.map((j) =>
        `<div class="brow" data-j="${j.joint}"><span class="jn">${JOINT_LABEL[j.joint]}</span><span class="bar"><i style="width:${clamp(j.load / 140) * 100}%;background:${VCOL[verdict(j)]}"></i></span><span class="pc num">${Math.round(j.load)}%</span></div>`).join("")}</div></div>
      <div class="spec"><label>To order</label><div class="val">${parts} actuators <small>${esc(a.brands.join(", "))}</small></div></div>
      <div class="spec"><label>To make</label><div class="val">${a.made} parts <small>STEP, STL, URDF, BOM</small></div></div>
      <div class="cta">${cta}</div>
      <p class="note">Every number here is pyros's engine output for this exact arm. Open it in the IDE to change it.</p>`;
    this.placeSpecs();
    const form = this.el.specs.querySelector<HTMLFormElement>("form");
    if (form) form.addEventListener("submit", (e) => { e.preventDefault(); this.root.dispatchEvent(new CustomEvent("signup", { detail: form })); });
  }

  private async toBuild() {
    const from = this.step;
    const url = await this.still();
    (this.el.stillimg as HTMLImageElement).src = url;
    await (this.el.stillimg as HTMLImageElement).decode().catch(() => {});
    this.fillSpecs();
    this.paintStat();
    const lp = this.el.lightp;
    const slide = this.vw * (this.tab ? 0.16 : 0.3125);
    const still = this.el.still, specs = this.el.specs;
    specs.style.opacity = "0";
    const sum = this.el.sum;
    sum.style.opacity = "0";
    void tween(0.6, (t) => { sum.style.opacity = String(t); sum.style.translate = `0 ${12 * (1 - t)}px`; }, { delay: 0.55, ease: ease.outCubic });
    void tween(0.6, (t) => this.setPill(3, t, from), { delay: 0.05, ease: ease.outCubic });
    void tween(1.8, (t) => { still.style.translate = `${-slide * (1 - t)}px 0`; }, { ease: ease.outCubic });
    void tween(0.5, (t) => { specs.style.opacity = String(t); }, { delay: 0.45 });
    await tween(1.4, (t) => { lp.style.clipPath = `inset(0 0 0 ${100 * (1 - t)}%)`; }, { ease: ease.wipe });
    lp.style.clipPath = "inset(0 0 0 0)";
    await wait(0.4);
    this.step = 3;
  }

  private async fromBuild(to: number) {
    const lp = this.el.lightp;
    this.setStepState(to);
    this.step = 3;
    const slide = this.vw * (this.tab ? 0.16 : 0.3125);
    const moving = [this.el.stagewrap, this.el.ticker, this.el.ecards, this.el.inside, this.el.mcards, this.el.budget, this.el.title];
    void tween(0.6, (t) => this.setPill(to, t, 3), { delay: 0.05, ease: ease.outCubic });
    void tween(1.8, (t) => { moving.forEach((m) => (m.style.translate = `${slide * (1 - t)}px 0`)); }, { ease: ease.outCubic });
    await tween(1.4, (t) => { lp.style.clipPath = `inset(0 ${100 * t}% 0 0)`; }, { ease: ease.wipe });
    lp.style.clipPath = "inset(0 0 0 100%)";
    this.step = to;
    if (to === 1) { this.spinFrom = this.stage.spin; this.zoomAt = performance.now(); }
  }
}
