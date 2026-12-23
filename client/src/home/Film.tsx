import { useEffect, useRef, useState } from "react";
import { ARM, MAX_KG, pct, stateOf, type Joint } from "./arm";
import { Get } from "./Get";
import { Reel, during, isTall, onScrub, pad, paint, ramp, type Fit } from "./reel";
import MARKS from "./marks.json";

const FRAMES = { w: MARKS.w.film.length, t: MARKS.t.film.length };
// The film's clock, in screens scrolled: it runs from T0 to T1, then the app takes over until A1.
const T0 = 0.1, T1 = 4.3, A1 = 5.5, END = 6.1;

type XY = number[];
// Where each joint's label sits on the opening shot, as fractions of the frame: the point on the ring, then the label.
const PINS: Record<"w" | "t", Record<string, [XY, XY]>> = {
  w: {
    shoulder_pan_joint: [[0.518, 0.843], [0.565, 0.843]],
    shoulder_lift_joint: [[0.54, 0.65], [0.61, 0.69]],
    elbow_joint: [[0.689, 0.285], [0.705, 0.178]],
    wrist_1_joint: [[0.87, 0.352], [0.9, 0.245]],
    wrist_2_joint: [[0.768, 0.316], [0.8, 0.2]],
    wrist_3_joint: [[0.805, 0.444], [0.85, 0.47]],
  },
  t: {
    shoulder_pan_joint: [[0.16, 0.868], [0.19, 0.885]],
    shoulder_lift_joint: [[0.21, 0.744], [0.3, 0.765]],
    elbow_joint: [[0.52, 0.52], [0.585, 0.482]],
    wrist_1_joint: [[0.885, 0.54], [0.872, 0.42]],
    wrist_3_joint: [[0.756, 0.603], [0.815, 0.625]],
  },
};
// The same two points of the arm in the app recording and at the end of the film, so one can dissolve into the other.
const APP = { w: [[0.525, 0.4207], [0.5467, 0.1767]], t: [[0.399, 0.385], [0.45, 0.1105]] };

const list = (names: string[]) => (names.length < 2 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`);

function verdict(kg: number) {
  const over = ARM.filter((j) => pct(j, kg) > 100);
  const near = ARM.filter((j) => stateOf(pct(j, kg)) === "near");
  if (over.length) return `${list(over.map((j) => j.say))} can't hold it`;
  if (near.length) return `${list(near.map((j) => j.say))} ${near.length > 1 ? "are" : "is"} close to the limit`;
  return "every joint holds";
}

const Pin = ({ j, kg }: { j: Joint; kg: number }) => (
  <div className={`pin-label is-${stateOf(pct(j, kg))}`} data-joint={j.name}>
    <i /><b>{pct(j, kg)}%</b><span>{j.say.replace("the ", "")}</span>
  </div>
);

export function Film() {
  const [kg, setKg] = useState(5);
  const kgNow = useRef(5);
  const touched = useRef(false);
  const root = useRef<HTMLElement>(null);
  const wake = useRef<() => void>(() => {});

  const load = (k: number) => { kgNow.current = k; setKg(k); wake.current(); };

  useEffect(() => {
    const el = root.current!;
    const $ = <T extends HTMLElement>(q: string) => el.querySelector<T>(q)!;
    const head = document.querySelector<HTMLElement>(".top")!;
    const canvas = $<HTMLCanvasElement>("canvas"), svg = el.querySelector("svg")!, win = $(".win"), videos = { w: $<HTMLVideoElement>(".win .wide"), t: $<HTMLVideoElement>(".win .tall") };
    const beats = [...el.querySelectorAll<HTMLElement>("[data-beat]")];
    const pins = [...el.querySelectorAll<HTMLElement>("[data-joint]")];
    const lines = [...svg.querySelectorAll<SVGLineElement>("line")];
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const reels: Partial<Record<"w" | "t", { hero: Reel; film: Reel }>> = {};
    const get = (k: "w" | "t") => (reels[k] ??= (() => {
      const r = { hero: new Reel((i) => `/film/${k}h${pad(i, 2)}.webp`, MAX_KG + 1), film: new Reel((i) => `/film/${k}f${pad(i, 3)}.webp`, FRAMES[k]) };
      r.hero.onframe = r.film.onframe = () => wake.current();
      r.hero.load([5, 6, 7, 8, 9, 10]);
      r.film.load([0]);
      return r;
    })());

    const place = (line: SVGLineElement, label: HTMLElement, from: XY, to: XY, fit: Fit, a: number) => {
      const p = (q: XY) => [fit.x + q[0] * fit.w, fit.y + q[1] * fit.h];
      const [x1, y1] = p(from), [x2, y2] = p(to);
      line.setAttribute("x1", `${x1}`); line.setAttribute("y1", `${y1}`); line.setAttribute("x2", `${x2}`); line.setAttribute("y2", `${y2}`);
      line.style.opacity = `${a * 0.7}`;
      label.style.transform = `translate(${x2}px, ${y2}px)`;
      label.style.opacity = `${a}`;
    };

    const draw = (p: number) => {
      const k = isTall() ? "t" : "w", { hero, film } = get(k), M = MARKS[k];
      let t = Math.max(0, Math.min(1, (p - T0) / (T1 - T0)));
      if (still) t = t < 0.12 ? 0 : t < 0.42 ? 0.3 : t < 0.62 ? 0.56 : t < 0.9 ? 0.74 : 1; // four stills instead of a moving camera
      const f = Math.round(t * (FRAMES[k] - 1));
      const fit = paint(canvas, t === 0 ? hero.at(kgNow.current) : film.at(f), k === "t");

      for (const b of beats) {
        const [a0, a1, b0, b1] = b.dataset.beat!.split(" ").map(Number);
        const v = during(p, a0, a1, b0, b1);
        b.style.opacity = `${v}`;
        b.style.visibility = v < 0.01 ? "hidden" : "visible";
        b.style.transform = `translateY(${(p < (a1 + b0) / 2 ? 1 - v : v - 1) * 22}px)`;
      }

      const open = 1 - ramp(p, 0.04, 0.28);
      pins.forEach((el, i) => {
        const at = PINS[k][el.dataset.joint!];
        if (at) place(lines[i], el, at[0], at[1], fit, open);
        else { el.style.opacity = "0"; lines[i].style.opacity = "0"; }
      });
      // the two motors, followed as they move
      const m = M.film[f] as Record<string, XY>, top = k === "t" ? 0.045 : 0.09, up = k === "t" ? 0.1 : 0.19;
      place(lines[6], $("[data-motor=old]"), [m.old[0] - 0.01, m.old[1] - top], [m.old[0] - 0.01, m.old[1] - up], fit, during(t, 0.24, 0.3, 0.4, 0.44));
      place(lines[7], $("[data-motor=new]"), [m.new[0] - 0.01, m.new[1] - top], [m.new[0] - 0.01, m.new[1] - up], fit, during(t, 0.57, 0.62, 0.7, 0.76));

      // the film's last frame dissolves into the same arm in the real app, and the rest of the window comes into view
      const show = ramp(p, T1 - 0.12, T1 + 0.12), out = ramp(p, T1, A1);
      const last = M.film[M.film.length - 1] as Record<string, XY>;
      const at = (q: XY) => [fit.x + q[0] * fit.w, fit.y + q[1] * fit.h];
      const [bx, by] = at(last.shoulder_pan_joint), [ex, ey] = at(last.elbow_new);
      const W = win.offsetWidth, H = win.offsetHeight, [vb, ve] = APP[k];
      const s0 = Math.hypot(ex - bx, ey - by) / Math.hypot((ve[0] - vb[0]) * W, (ve[1] - vb[1]) * H);
      const x0 = bx - vb[0] * W * s0 - win.offsetLeft, y0 = by - vb[1] * H * s0 - win.offsetTop;
      const z = Math.exp(Math.log(s0) * (1 - out)), q = s0 === 1 ? out : (z - s0) / (1 - s0);
      win.style.transform = `translate(${x0 * (1 - q)}px, ${y0 * (1 - q)}px) scale(${z})`;
      win.style.opacity = `${show}`;
      win.style.visibility = show < 0.01 ? "hidden" : "visible";
      canvas.style.opacity = `${1 - ramp(p, T1 + 0.05, T1 + 0.5)}`;
      // the app's own menu bar passes under the header on its way in
      head.style.opacity = `${1 - during(p, T1 - 0.1, T1 + 0.15, A1 - 0.35, A1 - 0.1)}`;
      const video = videos[k];
      if (out > 0.75) { if (video.paused && !still) video.play().catch(() => {}); }
      else if (!video.paused || video.currentTime > 0) { video.pause(); video.currentTime = 0; }
    };

    const scrub = onScrub(el, draw);
    wake.current = scrub.redraw;
    // It opens at 5 kg, what the arm was designed for, then loads itself to 10. Touching the slider stops that.
    let kgs = 5;
    const timer = setInterval(() => {
      if (touched.current || kgs >= 10) { clearInterval(timer); return; }
      load(still ? (kgs = 10) : ++kgs);
    }, 620);
    return () => { scrub.stop(); clearInterval(timer); head.style.opacity = ""; };
  }, []);

  return (
    <section className="film" ref={root} style={{ height: `${(END + 1) * 100}svh` }} aria-labelledby="hero-h">
      <div className="pin">
        <canvas aria-hidden="true" />
        <div className="shade" />
        <svg aria-hidden="true">{[...ARM, 0, 0].map((_, i) => <line key={i} />)}</svg>
        <div className="pins" aria-hidden="true">
          {ARM.map((j) => <Pin key={j.name} j={j} kg={kg} />)}
          <div className="pin-label motor is-over" data-motor="old"><b>92 N·m</b><span>SHA32A-51-SG</span></div>
          <div className="pin-label motor is-ok" data-motor="new"><b>178 N·m</b><span>SHA32A-101-SG</span></div>
        </div>

        <div className="beat open" data-beat="-2 -1 0.1 0.42">
          <h1 id="hero-h">See which joint fails before you build it.</h1>
          <p>pyros is a code editor for robots. It works out the load on every joint, checks it against the real motor, and finds one that fits.</p>
          <Get />
        </div>
        <div className="dial" data-beat="-2 -1 0.06 0.3">
          <label htmlFor="kg">Put weight on it <output htmlFor="kg">{kg} kg</output></label>
          <input id="kg" type="range" min={0} max={MAX_KG} step={1} value={kg} style={{ "--at": `${(kg / MAX_KG) * 100}%` } as React.CSSProperties}
            onPointerDown={() => { touched.current = true; }} onKeyDown={() => { touched.current = true; }}
            onChange={(e) => { touched.current = true; load(+e.target.value); }} />
          <p role="status">At {kg} kg, {verdict(kg)}.</p>
        </div>

        <div className="beat step" data-beat="0.95 1.25 1.75 2">
          <h2>At 10 kg, the elbow gives out.</h2>
          <p>It needs 104 N·m. Its motor holds 92.</p>
        </div>
        <div className="beat step" data-beat="2.2 2.45 2.8 3">
          <h2>So pyros finds one that can.</h2>
          <p>A real part, from its maker's datasheet.</p>
        </div>
        <div className="beat step" data-beat="3.15 3.35 3.8 4.05">
          <h2>113% becomes <em>58%.</em></h2>
          <p>Same arm, same 10 kg, one motor changed.</p>
        </div>

        <div className="win">
          <video src="/media/fix.mp4" poster="/media/fix.webp" muted loop playsInline preload="none" width={2400} height={1500} className="wide"
            aria-label="pyros with the arm open. The elbow is at 113% of its motor's rating, in red. One click fits a stronger motor and it drops to 58%." />
          <video src="/media/fix-phone.mp4" poster="/media/fix-phone.webp" muted loop playsInline preload="none" width={960} height={1222} className="tall"
            aria-label="The arm in pyros. The elbow's load bar goes from red, 113%, to green, 58%, when a stronger motor is fitted." />
        </div>
        <div className="caption" data-beat="5.05 5.4 90 91">
          <h2>Click the red joint. Pick a motor that fits.</h2>
          <p>That's the real app. It writes the new part into your robot's file.</p>
        </div>
      </div>
    </section>
  );
}
