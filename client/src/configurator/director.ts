// Runs the page: a long scroll over one fixed 3D stage.
//
// Scrolling down moves through four sections. The robot stays put while the
// camera follows the scroll: down onto the knee, then through it into the
// IDE, then the spec sheet slides up over everything. Everything the scroll
// drives is a pure function of the scroll position, so scrolling back up
// plays it in reverse. Picking a payload or a knee actuator is a click, and
// runs a short timed swap.
import { type Fleet, type JointLoad, type KneeOption, type Robot, JOINT_LABEL, fmtKg, verdict, verdictText } from "./data";
import { type RobotView, Stage, lightStill, makeRobot, preload, view } from "./stage";
import { clamp, ease, lerp, logCurve, tween, wait } from "./tween";

export interface Shot { img: string; title: string; head: string; text: string; fx: number; fy: number }
type Release = { live: boolean; primary?: { label: string; file: string } };

const VCOL = { ok: "var(--ok)", near: "var(--near)", over: "var(--over)" };
const names2 = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(", ")} and ${l[l.length - 1]}` : l[0] ?? "");
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const PAYLOAD_R = logCurve([[0, 15], [0.25, 64], [0.53, 316]]);
const SHOT_R = logCurve([[0, 2.6], [0.15, 5], [0.22, 9], [0.3, 14], [0.39, 21], [0.45, 28], [0.54, 40],
  [0.62, 57], [0.69, 80], [0.77, 130], [0.84, 190], [0.92, 260], [0.99, 350]]);
const smooth01 = (a: number, b: number, x: number) => clamp((x - a) / (b - a), 0, 1);

export class Director {
  private el: Record<string, HTMLElement> = {};
  private stage: Stage;
  private views = new Map<string, Promise<RobotView>>();
  private pi: number;          // the payload
  private ki: number[];        // the knee option, per payload
  private si = 0;              // the IDE feature shown
  private want = 0;            // the feature the scroll asks for
  private busy = false;
  private queued: (() => Promise<void>) | null = null;
  private shotBusy = false;
  private vw = 0; private vh = 0; private hdr = 84;
  private mob = false; private tab = false;
  private tops = [0, 0, 0, 0];
  private sy = 0;              // the scroll, smoothed
  private open = 0;            // how far the IDE has opened, 0–1
  private stillKey = "";
  private stillBusy = false;
  private zoomAt = 0;
  private spinFrom = 0;
  private active = -1;
  private raf = 0;
  private dead = false;
  private onResizeBound = () => this.layout();

  private root: HTMLElement;
  private data: Fleet;
  private shots: Shot[];
  private release: Release;

  constructor(root: HTMLElement, data: Fleet, shots: Shot[], release: Release) {
    this.root = root; this.data = data; this.shots = shots; this.release = release;
    for (const n of root.querySelectorAll<HTMLElement>("[data-el]")) this.el[n.dataset.el!] = n;
    this.stage = new Stage(this.el.gl as HTMLCanvasElement);
    this.pi = Math.max(0, data.robots.findIndex((r) => r.payload === 10));
    // it opens as ANYbotics built it; the knee step offers pyros's pick
    this.ki = data.robots.map((r) => Math.max(0, r.kneeAlts.findIndex((k) => k.stock)));
  }

  // ---------- data
  private robot(i = this.pi): Robot { return this.data.robots[i]; }
  private knee(i = this.pi, k = this.ki[i]): KneeOption { return this.robot(i).kneeAlts[k]; }

  private robotView(i = this.pi, k = this.ki[i]): Promise<RobotView> {
    const key = `${i}:${k}`;
    let p = this.views.get(key);
    if (!p) {
      const r = this.robot(i), o = this.knee(i, k);
      p = Promise.all([preload(`/robot/${o.glb}`), preload(`/robot/${r.payloadBox.glb}`)]).then(([src, box]) =>
        makeRobot(src, box, { info: r.jointInfo, pose: this.data.pose, dims: this.data.dims, box: r.payloadBox, knee: o.knee, focus: this.data.focus }));
      this.views.set(key, p);
    }
    return p;
  }

  /** The drives to order: ANYdrive at the eight hip joints, the chosen part at the four knees. */
  private bom(i = this.pi, k = this.ki[i]) {
    const o = this.knee(i, k);
    const parts = o.stock ? [{ part: o.part, qty: 12 }] : [{ part: "ANYbotics ANYdrive", qty: 8 }, { part: o.part, qty: 4 }];
    const brands = [...new Set(o.stock ? [o.brand] : ["ANYbotics", o.brand])];
    return { parts, brands };
  }

  // ---------- start
  async start() {
    this.stage.setRobot(await this.robotView());
    this.build();
    await document.fonts.ready;
    this.layout();
    this.stage.frame();
    await Promise.all([...this.root.querySelectorAll<HTMLImageElement>(".shot img")].map((i) => i.decode().catch(() => {})));
    this.root.classList.add("ready");
    window.addEventListener("resize", this.onResizeBound);
    if (location.search.includes("debug")) (window as unknown as Record<string, unknown>).__cfg = { d: this, stage: this.stage, view };
    const loop = (now: number) => {
      if (this.dead) return;
      this.tick(now);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
    // the other knees of this payload first, then the other payloads
    void (async () => {
      for (let k = 0; k < this.robot().kneeAlts.length; k++) { if (this.dead) return; await this.robotView(this.pi, k); }
      for (let i = 0; i < this.data.robots.length; i++) { if (this.dead) return; await this.robotView(i, this.ki[i]); }
    })();
  }

  destroy() {
    this.dead = true;
    cancelAnimationFrame(this.raf);
    window.removeEventListener("resize", this.onResizeBound);
    this.stage.renderer.dispose();
  }

  // ---------- markup from data
  private build() {
    this.el.carryrows.innerHTML = this.data.robots.map((r, i) => `
      <button class="ld" data-i="${i}"><span class="kg">${esc(fmtKg(r.payload))}</span><span class="rm"></span></button>`).join("");
    this.el.carryrows.querySelectorAll<HTMLElement>(".ld").forEach((b) => b.addEventListener("click", () => {
      const i = Number(b.dataset.i);
      this.request(() => this.pickPayload(i));
    }));
    this.paintCarry();
    this.buildKnee();
    this.el.feats.querySelectorAll<HTMLElement>(".feat").forEach((b) => b.addEventListener("click", () => {
      const i = Number(b.dataset.i);
      window.scrollTo({ top: this.tops[2] + i * this.featureLen() + 2, behavior: "smooth" });
    }));
    this.root.querySelectorAll<HTMLElement>(".step").forEach((b) => b.addEventListener("click", () => this.go(Number(b.dataset.i))));
    this.root.querySelectorAll<HTMLElement>("[data-cta]").forEach((b) => b.addEventListener("click", () => {
      if (this.release.live && this.release.primary) { location.href = this.release.primary.file; return; }
      this.go(3);
      window.setTimeout(() => this.root.querySelector<HTMLInputElement>("#cfg-email")?.focus({ preventScroll: true }), 900);
    }));
  }

  private paintCarry() {
    this.el.carryrows.querySelectorAll<HTMLElement>(".ld").forEach((b, i) => {
      b.classList.toggle("on", i === this.pi);
      const k = this.knee(i).knee;
      const rm = b.querySelector<HTMLElement>(".rm")!;
      rm.textContent = `knee ${Math.round(k.load)}%`;
      rm.style.color = verdict(k) === "ok" ? "" : VCOL[verdict(k)];
    });
  }

  private buildKnee() {
    const r = this.robot();
    const base = this.knee(this.pi, r.kneeAlts.findIndex((k) => k.stock));
    this.el.opts.innerHTML = r.kneeAlts.map((o, i) => {
      const v = verdict(o.knee);
      const dm = o.mass - base.mass;
      const extra = o.stock ? " · as built" : o.chosen ? " · pyros's pick"
        : Math.abs(dm) < 0.05 ? "" : ` · ${dm > 0 ? "+" : "−"}${fmtKg(Math.abs(dm))} robot`;
      return `<button class="opt${i === this.ki[this.pi] ? " on" : ""}" data-i="${i}">
        <span class="n">${String(i + 1).padStart(2, "0")}</span>
        <span class="pt">${esc(o.part)}</span>
        <span class="pc">${Math.round(o.knee.load)}%</span>
        <span class="vd"><i style="background:${VCOL[v]}"></i>${esc(verdictText(o.knee))}${esc(extra)}</span>
      </button>`;
    }).join("");
    this.el.opts.querySelectorAll<HTMLElement>(".opt").forEach((b) => b.addEventListener("click", () => {
      const k = Number(b.dataset.i);
      this.request(() => this.pickKnee(k));
    }));
  }

  // ---------- layout
  private featureLen() { return this.vh * 0.7; }

  layout() {
    this.vw = window.innerWidth; this.vh = window.innerHeight;
    this.mob = this.vw <= 600; this.tab = this.vw <= 1100;
    this.hdr = this.el.hd.getBoundingClientRect().height;
    this.stage.resize(this.vw, this.vh);
    // the last vh is where the spec sheet slides over the pinned copy
    this.el.s3.style.height = `${2 * this.vh + this.shots.length * this.featureLen()}px`;
    this.tops = [this.el.s1, this.el.s2, this.el.s3, this.el.s4].map((s) => s.getBoundingClientRect().top + window.scrollY);
    const s = this.stage;
    if (!this.tab) {
      s.centerX = 0.56; s.carW = 0.34; s.carH = 0.78;
      s.centerY = (this.hdr + (this.vh - this.hdr) / 2 + 8) / this.vh;
      s.focusX = 0.36; s.focusY = 0.52;
    } else {
      const heroB = this.el.hero.getBoundingClientRect().bottom + window.scrollY;
      const carryT = this.el.carry.getBoundingClientRect().top + window.scrollY;
      const top = heroB + 12, bottom = carryT - 16;
      s.centerX = 0.5; s.carW = this.mob ? 0.8 : 0.6;
      s.carH = Math.max(0.25, (bottom - top) / this.vh);
      s.centerY = (top + bottom) / 2 / this.vh;
      const kneeTop = this.vh - this.el.knee.offsetHeight - (this.mob ? 16 : 28);
      s.focusX = 0.5; s.focusY = (this.hdr + kneeTop) / 2 / this.vh;
    }
    this.sy = window.scrollY;
    this.stillKey = "";
  }

  // ---------- every frame: the scroll drives it all
  private tick(now: number) {
    const y = window.scrollY;
    this.sy += (y - this.sy) * 0.22;
    if (Math.abs(y - this.sy) < 0.5) this.sy = y;
    const sy = this.sy, vh = this.vh, s = this.stage;
    const [, t1, t2, t3] = this.tops;
    // the hero's copy goes as the camera starts down
    const fade = String(1 - ease.inOutCubic(smooth01(0.05 * vh, 0.5 * vh, sy)));
    this.el.hero.style.opacity = fade;
    this.el.carry.style.opacity = fade;
    this.el.cue.style.opacity = fade;
    // 1 → 2: down onto the knee, its covers turning to glass
    s.zoom = ease.inOutCubic(smooth01(t1 - 0.9 * vh, t1, sy));
    s.ghost = ease.inOutCubic(smooth01(t1 - 0.3 * vh, t1 + 0.2 * vh, sy));
    // 2 → 3: closer, then the IDE opens out of the knee
    s.push = 0.22 * ease.outCubic(smooth01(t2 - 1.3 * vh, t2 - 0.2 * vh, sy));
    this.open = smooth01(t2 - 0.85 * vh, t2 - 0.1 * vh, sy);
    this.paintInside();
    this.el.knee.style.opacity = String(clamp(1 - this.open * 2.2, 0, 1));
    // the veil behind the knee's list
    this.el.veil.style.opacity = String(smooth01(t1 - 0.5 * vh, t1, sy) * clamp(1 - this.open * 2, 0, 1));
    // 3: one feature per stretch of scroll
    const f = clamp(Math.floor((y - t2) / this.featureLen()), 0, this.shots.length - 1);
    if (f !== this.want) { this.want = f; void this.runShots(); }
    // 4: the spec sheet; make it ready before it shows
    const sheetTop = t3 - y;
    if (sheetTop < vh * 1.6) void this.prepareBuild();
    this.el.hd.classList.toggle("light", sheetTop <= this.hdr);
    // the step under the header
    const at = sheetTop < vh * 0.5 ? 3 : t2 - y < vh * 0.5 ? 2 : t1 - y < vh * 0.5 ? 1 : 0;
    if (at !== this.active) this.setActive(at);
    // the knee's landing spin, after a swap
    if (this.zoomAt) {
      const t = (now - this.zoomAt) / 1000;
      if (t >= 3.2) this.zoomAt = 0;
      else s.spin = this.spinFrom + ((t < 0.3 ? 95 * t * t / 0.6 : 14.25 + 95 * (t - 0.3) - 95 * (t - 0.3) ** 2 / 5.8) * Math.PI) / 180;
    }
    // draw only while something of the stage shows
    if (this.open < 1 && sheetTop > 0) s.frame(now);
  }

  private paintInside() {
    const inside = this.el.inside, frame = this.el.frame;
    if (this.open <= 0) { inside.style.clipPath = "circle(0px at 50% 50%)"; inside.style.visibility = "hidden"; return; }
    inside.style.visibility = "visible";
    if (this.open >= 1) { inside.style.clipPath = "none"; frame.style.transform = ""; return; }
    const p = this.stage.toScreen(this.stage.focus());
    const rim = this.stage.focusRadiusPx();
    const far = Math.hypot(Math.max(p.x, this.vw - p.x), Math.max(p.y, this.vh - p.y));
    const t = ease.inOutCubic(this.open);
    const r = lerp(rim * 0.92, far, t);
    inside.style.clipPath = `circle(${r}px at ${p.x}px ${p.y}px)`;
    frame.style.transformOrigin = `${p.x}px ${p.y}px`;
    frame.style.transform = `scale(${lerp(1.6, 1, ease.outCubic(this.open))})`;
  }

  private setActive(i: number) {
    this.active = i;
    const steps = this.el.hd.querySelectorAll<HTMLElement>(".step");
    const bar = this.el.hd.querySelector<HTMLElement>(".bar")!;
    const b = steps[i];
    bar.style.transform = `translateX(${b.offsetLeft}px)`;
    bar.style.width = `${b.offsetWidth}px`;
    steps.forEach((st, k) => st.classList.toggle("on", k === i));
  }

  /** Scroll to a section, at the point where its move has finished. */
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

  /** A payload: the new robot opens in a circle from the old one's middle. */
  private async pickPayload(to: number) {
    if (to === this.pi) return;
    const next = await this.robotView(to, this.ki[to]);
    this.pi = to;
    this.paintCarry();
    this.buildKnee();
    this.stage.frame();
    const back = this.el.back, front = this.el.front;
    this.stage.snapshot(this.el.snap as HTMLCanvasElement);
    back.style.display = "block";
    this.stage.setRobot(next);
    const cx = this.stage.centerX * this.vw, cy = this.stage.centerY * this.vh;
    const far = Math.max(...[[0, 0], [this.vw, 0], [0, this.vh], [this.vw, this.vh]].map(([x, yy]) => Math.hypot(x - cx, yy - cy)));
    await tween(0.6, (_, raw) => {
      front.style.clipPath = `circle(${(PAYLOAD_R(raw * 0.53) / 316) * far}px at ${cx}px ${cy}px)`;
    });
    front.style.clipPath = "";
    back.style.display = "none";
    void this.robotViewsAround();
  }

  private async robotViewsAround() {
    for (let k = 0; k < this.robot().kneeAlts.length; k++) await this.robotView(this.pi, k);
  }

  /** A knee actuator: the old one spins up under a dip, the new one lands. */
  private async pickKnee(to: number) {
    if (to === this.ki[this.pi]) return;
    this.el.opts.querySelectorAll<HTMLElement>(".opt").forEach((c, k) => c.classList.toggle("on", k === to));
    const next = await this.robotView(this.pi, to);
    this.zoomAt = 0;
    const dip = this.el.dip;
    const placeDip = () => {
      const p = this.stage.toScreen(this.stage.focus());
      const r = this.stage.focusRadiusPx() * 1.7;
      Object.assign(dip.style, { width: `${2 * r}px`, height: `${2 * r}px`, transform: `translate(${p.x - r}px, ${p.y - r}px)` });
    };
    placeDip();
    const s0 = this.stage.spin;
    void tween(0.36, (_, raw) => { placeDip(); dip.style.opacity = String(0.95 * Math.sin(Math.PI * raw)); }, { delay: 0.05 });
    await tween(0.22, (_, raw) => {
      const t = raw * 0.22;
      this.stage.spin = s0 + 0.5 * ((1400 * Math.PI) / 180) * t * t;
    }, { delay: 0.12 });
    this.ki[this.pi] = to;
    this.stage.setRobot(next);
    this.paintCarry();
    await tween(0.3, (_, raw) => { this.stage.spin = ((210 * Math.PI) / 180) * (1 - raw) ** 2; });
    this.stage.spin = 0;
    this.spinFrom = 0;
    this.zoomAt = performance.now();
  }

  // ---------- the IDE: a feature per stretch of scroll
  private async runShots() {
    if (this.shotBusy) return;
    this.shotBusy = true;
    try {
      while (this.want !== this.si) await this.pickShot(this.want);
    } finally { this.shotBusy = false; }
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
    words.forEach((w) => { w.style.transition = "opacity 0.2s"; w.style.opacity = "0"; });
    const s = this.shots[to];
    shots.forEach((el, k) => {
      el.style.zIndex = k === to ? "2" : k === this.si ? "1" : "0";
      el.style.visibility = k === to || k === this.si ? "visible" : "hidden";
    });
    shots[to].style.transformOrigin = `${s.fx * 100}% ${s.fy * 100}%`;
    shots[to].style.clipPath = "circle(0px at 50% 50%)";
    const cx = this.vw * (this.tab ? 0.5 : 0.64), cy = this.vh / 2, half = Math.hypot(this.vw, this.vh) / 2;
    window.setTimeout(() => {
      this.paintShot(to);
      words.forEach((w) => { w.style.transition = "opacity 0.45s"; w.style.opacity = "1"; });
    }, 240);
    await tween(0.9, (_, raw) => {
      const r = (SHOT_R(raw * 0.99) / 316) * half * 1.3;
      shots[to].style.clipPath = `circle(${r}px at ${cx}px ${cy}px)`;
      shots[to].style.transform = `scale(${lerp(1.08, 1, ease.outCubic(raw))})`;
    });
    shots[to].style.clipPath = "";
    shots[to].style.transform = "";
    this.si = to;
    shots.forEach((el, k) => { el.style.visibility = k === to ? "visible" : "hidden"; });
  }

  // ---------- 4: the spec sheet
  private async prepareBuild() {
    const key = `${this.pi}:${this.ki[this.pi]}`;
    if (this.stillBusy || key === this.stillKey) return;
    this.stillBusy = true;
    try {
      this.fillSpecs();
      const r = this.robot(), o = this.knee();
      const [src, box] = await Promise.all([preload(`/robot/${o.glb}`), preload(`/robot/${r.payloadBox.glb}`)]);
      const copy = makeRobot(src, box, { info: r.jointInfo, pose: this.data.pose, dims: this.data.dims, box: r.payloadBox, knee: o.knee, focus: this.data.focus });
      const url = await lightStill(copy, this.tab ? 1000 : 1200, this.tab ? 1200 : 1500);
      const img = this.el.stillimg as HTMLImageElement;
      img.src = url;
      await img.decode().catch(() => {});
      this.stillKey = key;
    } finally { this.stillBusy = false; }
  }

  private fillSpecs() {
    const r = this.robot(), o = this.knee();
    const js = o.joints;
    const held = js.filter((j) => verdict(j) === "ok").length;
    const over = js.filter((j) => verdict(j) === "over");
    const near = js.filter((j) => verdict(j) === "near");
    const names = (l: JointLoad[]) => {
      const n = l.map((j) => JOINT_LABEL[j.joint].toLowerCase());
      return n.length > 1 ? `${n.slice(0, -1).join(", ")} and ${n[n.length - 1]}` : n[0];
    };
    const bom = this.bom();
    const has = (l: JointLoad[]) => (l.length > 1 ? "have" : "has");
    const fix = `<button data-fix>Choose another knee</button>`;
    const verdictLine = over.length
      ? `<p class="verdict"><i style="background:var(--over)"></i>The ${names(over)} ${over.length > 1 ? "run" : "runs"} over ${over.length > 1 ? "their" : "its"} rating. ${over.some((j) => j.joint === "KFE") ? fix : ""}</p>`
      : near.length
        ? `<p class="verdict"><i style="background:var(--near)"></i>It holds, but the ${names(near)} ${has(near)} too little margin. ${near.some((j) => j.joint === "KFE") ? fix : ""}</p>`
        : `<p class="verdict"><i style="background:var(--ok)"></i>Every joint holds its load.</p>`;
    this.el.sum.innerHTML = `<span class="label">Your robot</span><h2>Carries ${esc(fmtKg(r.payload))}</h2>
      <p class="sub">${esc(this.data.robot)}, ${esc(fmtKg(o.mass))}, on ${esc(names2(bom.brands))} drives.</p>${verdictLine}`;
    this.el.sum.querySelector("[data-fix]")?.addEventListener("click", () => this.go(1));
    const row = (k: string, val: string) => `<div class="rowx"><span>${k}</span><b>${val}</b></div>`;
    const v = verdict(o.knee);
    const cta = this.release.live && this.release.primary
      ? `<a class="pill" href="${esc(this.release.primary.file)}">Download pyros</a><a class="textlink" href="/docs">Read the docs</a>`
      : `<form><input type="email" required placeholder="Your email" aria-label="Email" id="cfg-email"><button class="pill" type="submit">Get early access</button></form><span class="msg" data-el="msg"></span>`;
    this.el.specs.innerHTML = `
      <div class="blk"><span class="label">The robot</span>
        ${row("Robot", `${esc(this.data.robot)}, ${esc(this.data.maker)}'s open model`)}
        ${row("Mass", esc(fmtKg(o.mass)))}
        ${row("Carries", esc(fmtKg(r.payload)))}
        ${row("Trot", `${this.data.trot} m/s`)}
        ${row("Knee", `${esc(o.part)} &nbsp;<span style="color:${v === "ok" ? "inherit" : VCOL[v]}">${Math.round(o.knee.load)}%</span>`)}
      </div>
      <div class="blk"><span class="label">Torque, worst of four legs, % of rating</span>
        <div class="torque">${js.map((j) => row(JOINT_LABEL[j.joint],
          `<span style="color:${verdict(j) === "ok" ? "inherit" : VCOL[verdict(j)]}">${Math.round(j.load)}%</span>`)).join("")}</div>
      </div>
      <div class="blk"><span class="label">Drives to order</span>
        ${bom.parts.map((b) => row(esc(b.part), `${b.qty}`)).join("")}
        ${row("Checked in", "MuJoCo, standing with the load")}
      </div>
      <div class="cta">${cta}</div>
      <p class="note">${held} of ${js.length} joints within pyros's margin. The robot is ${esc(this.data.maker)}'s open ${esc(this.data.robot)} model (MuJoCo Menagerie, BSD-3) in pyros's colours; pyros isn't affiliated with ${esc(this.data.maker)}. Loads: measured standing in MuJoCo, a trot taken as two legs carrying what four did. Ratings: the makers' datasheets.</p>`;
    const form = this.el.specs.querySelector<HTMLFormElement>("form");
    if (form) form.addEventListener("submit", (e) => { e.preventDefault(); this.root.dispatchEvent(new CustomEvent("signup", { detail: form })); });
  }
}

export { wait };
